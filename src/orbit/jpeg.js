// Reads the brightness of a JPEG photo, with no library: the aerial tiles the inspector looks at are
// plain baseline JPEGs, and the panels' layout needs to know what stands on a roof (src/orbit/keepout.js).
// Only the brightness (the Y channel) is decoded; the colour channels are read past, not decoded.
// Supports baseline and extended sequential Huffman JPEGs (SOF0, SOF1), any sampling factors and
// restart intervals. A progressive or arithmetic-coded file throws, and the caller goes without.
//   decodeJpegLuma(buffer) -> { width, height, data: Uint8Array (width x height, 0..255) }

const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];

// cos((2x + 1) u pi / 16) * c(u) / 2, for the separable inverse transform.
const IDCT = (() => {
  const t = new Float64Array(64);
  for (let x = 0; x < 8; x++) for (let u = 0; u < 8; u++) t[x * 8 + u] = (u === 0 ? Math.SQRT1_2 : 1) * Math.cos(((2 * x + 1) * u * Math.PI) / 16) / 2;
  return t;
})();

function buildHuffman(counts, symbols) {
  // Canonical codes: for each length, the smallest and largest code and where its symbols start.
  const maxcode = new Int32Array(18).fill(-1), valptr = new Int32Array(17), mincode = new Int32Array(17);
  let code = 0, k = 0;
  for (let len = 1; len <= 16; len++) {
    valptr[len] = k;
    mincode[len] = code;
    code += counts[len - 1];
    k += counts[len - 1];
    maxcode[len] = counts[len - 1] ? code - 1 : -1;
    code <<= 1;
  }
  maxcode[17] = 0x7fffffff;
  return { maxcode, valptr, mincode, symbols };
}

export function decodeJpegLuma(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error("not a JPEG");
  const qt = [], dc = [], ac = [];
  let frame = null, restart = 0, pos = 2;
  const u16 = (i) => (b[i] << 8) | b[i + 1];
  while (pos < b.length) {
    if (b[pos] !== 0xff) { pos++; continue; }
    const m = b[pos + 1];
    if (m === 0xff) { pos++; continue; }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { pos += 2; continue; }
    if (m === 0xd9) break;
    const len = u16(pos + 2), seg = pos + 4, end = pos + 2 + len;
    if (m === 0xdb) {
      for (let i = seg; i < end;) {
        const pq = b[i] >> 4, id = b[i] & 15;
        i++;
        const t = new Int32Array(64);
        for (let k = 0; k < 64; k++) { t[ZIGZAG[k]] = pq ? u16(i + 2 * k) : b[i + k]; }
        i += pq ? 128 : 64;
        qt[id] = t;
      }
    } else if (m === 0xc4) {
      for (let i = seg; i < end;) {
        const cls = b[i] >> 4, id = b[i] & 15;
        const counts = b.subarray(i + 1, i + 17);
        const n = counts.reduce((s, c) => s + c, 0);
        const table = buildHuffman(counts, b.slice(i + 17, i + 17 + n));
        (cls ? ac : dc)[id] = table;
        i += 17 + n;
      }
    } else if (m === 0xc0 || m === 0xc1) {
      const comps = [];
      for (let k = 0; k < b[seg + 5]; k++) {
        const o = seg + 6 + 3 * k;
        comps.push({ id: b[o], h: b[o + 1] >> 4, v: b[o + 1] & 15, tq: b[o + 2] });
      }
      frame = { height: u16(seg + 1), width: u16(seg + 3), comps };
    } else if (m >= 0xc2 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      throw new Error("only sequential Huffman JPEGs are read");
    } else if (m === 0xdd) {
      restart = u16(seg);
    } else if (m === 0xda) {
      if (!frame) throw new Error("scan before frame");
      const ns = b[seg], scan = [];
      for (let k = 0; k < ns; k++) {
        const id = b[seg + 1 + 2 * k], tables = b[seg + 2 + 2 * k];
        const c = frame.comps.find((x) => x.id === id);
        scan.push({ c, dc: dc[tables >> 4], ac: ac[tables & 15] });
      }
      return decodeScan(b, seg + 1 + 2 * ns + 3, frame, scan, qt, restart);
    }
    pos = end;
  }
  throw new Error("no image data");
}

function decodeScan(b, start, frame, scan, qt, restart) {
  const { width, height, comps } = frame;
  const hmax = Math.max(...comps.map((c) => c.h)), vmax = Math.max(...comps.map((c) => c.v));
  const mcusX = Math.ceil(width / (8 * hmax)), mcusY = Math.ceil(height / (8 * vmax));
  const luma = comps[0];
  const out = new Uint8Array(width * height);
  let pos = start, bitBuf = 0, bitCnt = 0;
  const readBit = () => {
    if (bitCnt === 0) {
      if (pos >= b.length) return 0;
      let byte = b[pos++];
      if (byte === 0xff) {
        const next = b[pos];
        if (next === 0) pos++;
        else if (next >= 0xd0 && next <= 0xd7) { byte = 0; } // a marker: pad with zeros until the restart is handled
        else { pos--; byte = 0; }
      }
      bitBuf = byte;
      bitCnt = 8;
    }
    bitCnt--;
    return (bitBuf >> bitCnt) & 1;
  };
  const receive = (n) => { let v = 0; for (let i = 0; i < n; i++) v = (v << 1) | readBit(); return v; };
  const extend = (v, n) => (n && v < 1 << (n - 1) ? v - (1 << n) + 1 : v);
  const decodeSym = (t) => {
    let code = readBit(), len = 1;
    while (code > t.maxcode[len]) { code = (code << 1) | readBit(); len++; if (len > 16) return 0; }
    return t.symbols[t.valptr[len] + code - t.mincode[len]];
  };
  const pred = scan.map(() => 0);
  const coef = new Float64Array(64), tmp = new Float64Array(64);
  const block = (si, write, bx, by) => {
    const s = scan[si];
    coef.fill(0);
    const t = s.dc ? decodeSym(s.dc) : 0;
    pred[si] += t ? extend(receive(t), t) : 0;
    const q = qt[s.c.tq];
    coef[0] = pred[si] * q[0];
    for (let k = 1; k < 64;) {
      const rs = decodeSym(s.ac), r = rs >> 4, sz = rs & 15;
      if (!sz) { if (r !== 15) break; k += 16; continue; }
      k += r;
      if (k > 63) break;
      coef[ZIGZAG[k]] = extend(receive(sz), sz) * q[ZIGZAG[k]];
      k++;
    }
    if (!write) return;
    // Rows, then columns.
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      let s2 = 0;
      for (let u = 0; u < 8; u++) s2 += IDCT[x * 8 + u] * coef[y * 8 + u];
      tmp[y * 8 + x] = s2;
    }
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
      let s2 = 0;
      for (let v = 0; v < 8; v++) s2 += IDCT[y * 8 + v] * tmp[v * 8 + x];
      const px = bx + x, py = by + y;
      if (px < width && py < height) out[py * width + px] = Math.max(0, Math.min(255, Math.round(s2 + 128)));
    }
  };
  // The luma plane is written at full size only when luma is not subsampled (h, v equal to the max).
  const full = luma.h === hmax && luma.v === vmax;
  let mcu = 0;
  for (let my = 0; my < mcusY; my++) for (let mx = 0; mx < mcusX; mx++) {
    if (restart && mcu && mcu % restart === 0) {
      bitCnt = 0;
      while (pos + 1 < b.length && !(b[pos] === 0xff && b[pos + 1] >= 0xd0 && b[pos + 1] <= 0xd7)) pos++;
      pos += 2;
      pred.fill(0);
    }
    mcu++;
    for (let si = 0; si < scan.length; si++) {
      const c = scan[si].c;
      for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) {
        const isLuma = c === luma && full;
        block(si, isLuma, (mx * c.h + h) * 8, (my * c.v + v) * 8);
      }
    }
  }
  if (!full) throw new Error("subsampled luma is not read");
  return { width, height, data: out };
}
