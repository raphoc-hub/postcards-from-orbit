// Writes an MP4 file (ISO BMFF, moov before mdat, so it plays from the first byte) from encoded samples:
// one H.264 track (AVC samples, as WebCodecs' VideoEncoder gives them with avc.format "avc") and one AAC-LC
// track (raw frames, as AudioEncoder gives them). Samples are interleaved by time, about every half second.
// No library: the boxes are those of ISO/IEC 14496-12 and -14, the H.264 sample entry of 14496-15.
import fs from "node:fs";

const u8 = (v) => Buffer.from([v & 255]);
const u16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16BE(v & 0xffff); return b; };
const i16 = (v) => { const b = Buffer.alloc(2); b.writeInt16BE(v); return b; };
const u24 = (v) => Buffer.from([(v >> 16) & 255, (v >> 8) & 255, v & 255]);
const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); return b; };
const zeros = (n) => Buffer.alloc(n);
const box = (type, ...parts) => { const body = Buffer.concat(parts.flat(Infinity)); return Buffer.concat([u32(body.length + 8), Buffer.from(type, "latin1"), body]); };
const full = (type, version, flags, ...parts) => box(type, u8(version), u24(flags), ...parts);
const MATRIX = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].map(u32);
// MPEG-4 descriptors carry their length in the four-byte form, as most writers do.
const desc = (tag, ...parts) => { const body = Buffer.concat(parts.flat(Infinity)); const n = body.length; return Buffer.concat([u8(tag), Buffer.from([0x80 | ((n >> 21) & 127), 0x80 | ((n >> 14) & 127), 0x80 | ((n >> 7) & 127), n & 127]), body]); };
const runs = (values) => { const out = []; for (const v of values) { const last = out[out.length - 1]; if (last && last[1] === v) last[0]++; else out.push([1, v]); } return out; };

/**
 * @param {string} file
 * @param {{ width:number, height:number, fps:number, avcC:Buffer, samples:{ ts:number, key:boolean, data:Buffer }[] }} video  ts in µs
 * @param {{ rate:number, channels:number, bitrate:number, asc:Buffer, samples:{ ts:number, frames:number, data:Buffer }[] }} audio  ts in µs
 */
export function writeMp4(file, video, audio) {
  const VT = video.fps * 1000, VD = 1000; // video timescale and one frame's duration in it
  const vDur = video.samples.length * VD, aDur = audio.samples.reduce((n, s) => n + s.frames, 0);
  // the audio track's heard length: its frames less the encoder's priming, which the edit list skips
  const aMs = Math.round(((aDur - (audio.priming || 0)) / audio.rate) * 1000);
  const movieMs = Math.max(Math.round((vDur / VT) * 1000), aMs);
  // the order of the samples in the file: by time, a track switching about every half second
  const order = [];
  let ai = 0;
  video.samples.forEach((s, vi) => {
    while (ai < audio.samples.length && audio.samples[ai].ts <= s.ts) order.push(["a", ai++]);
    order.push(["v", vi]);
  });
  while (ai < audio.samples.length) order.push(["a", ai++]);
  const build = (vOff, aOff) => {
    const stbl = (entry, deltas, sizes, offsets, sync) => box("stbl",
      full("stsd", 0, 0, u32(1), entry),
      full("stts", 0, 0, u32(runs(deltas).length), runs(deltas).map(([n, d]) => [u32(n), u32(d)])),
      sync ? full("stss", 0, 0, u32(sync.length), sync.map(u32)) : [],
      full("stsc", 0, 0, u32(1), u32(1), u32(1), u32(1)),
      full("stsz", 0, 0, u32(0), u32(sizes.length), sizes.map(u32)),
      full("stco", 0, 0, u32(offsets.length), offsets.map(u32)));
    const trak = (id, handler, name, durMs, mediaScale, mediaDur, mhd, entry, deltas, sizes, offsets, sync, w = 0, h = 0, vol = 0, skip = 0) => box("trak",
      full("tkhd", 0, 3, u32(0), u32(0), u32(id), u32(0), u32(durMs), zeros(8), i16(0), i16(0), u16(vol), u16(0), MATRIX, u32(w * 65536), u32(h * 65536)),
      skip ? box("edts", full("elst", 0, 0, u32(1), u32(durMs), u32(skip), u16(1), u16(0))) : [],
      box("mdia",
        full("mdhd", 0, 0, u32(0), u32(0), u32(mediaScale), u32(mediaDur), u16(0x55c4), u16(0)),
        full("hdlr", 0, 0, u32(0), Buffer.from(handler, "latin1"), zeros(12), Buffer.from(name + "\0", "latin1")),
        box("minf", mhd, box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))), stbl(entry, deltas, sizes, offsets, sync))));
    const name = Buffer.alloc(32); name[0] = 9; name.write("WebCodecs", 1, "latin1");
    const avc1 = box("avc1", zeros(6), u16(1), zeros(16), u16(video.width), u16(video.height), u32(0x00480000), u32(0x00480000), u32(0), u16(1), name, u16(0x18), i16(-1), box("avcC", video.avcC));
    const esds = full("esds", 0, 0, desc(3, u16(1), u8(0), desc(4, u8(0x40), u8(0x15), u24(0), u32(audio.bitrate), u32(audio.bitrate), desc(5, audio.asc)), desc(6, u8(2))));
    const mp4a = box("mp4a", zeros(6), u16(1), zeros(8), u16(audio.channels), u16(16), u16(0), u16(0), u32(audio.rate * 65536), esds);
    const vSync = video.samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean);
    return box("moov",
      full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(movieMs), u32(0x00010000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(3)),
      trak(1, "vide", "Postcards from Orbit picture", Math.round((vDur / VT) * 1000), VT, vDur, full("vmhd", 0, 1, zeros(8)), avc1,
        video.samples.map(() => VD), video.samples.map((s) => s.data.length), vOff, vSync, video.width, video.height, 0),
      trak(2, "soun", "Postcards from Orbit score", aMs, audio.rate, aDur, full("smhd", 0, 0, zeros(4)), mp4a,
        audio.samples.map((s) => s.frames), audio.samples.map((s) => s.data.length), aOff, null, 0, 0, 0x0100, audio.priming || 0));
  };
  const ftyp = box("ftyp", Buffer.from("isom", "latin1"), u32(512), Buffer.from("isomiso2avc1mp41", "latin1"));
  const vOff = new Array(video.samples.length).fill(0), aOff = new Array(audio.samples.length).fill(0);
  const size = build(vOff, aOff).length; // offsets are four bytes each whatever their value: the size is known first
  let at = ftyp.length + size + 8;
  for (const [k, i] of order) { const s = (k === "v" ? video : audio).samples[i]; (k === "v" ? vOff : aOff)[i] = at; at += s.data.length; }
  if (at > 0xffffffff) throw new Error("the film is over 4 GB: stco cannot address it");
  const moov = build(vOff, aOff);
  if (moov.length !== size) throw new Error("moov changed size");
  const fd = fs.openSync(file, "w");
  fs.writeSync(fd, ftyp); fs.writeSync(fd, moov); fs.writeSync(fd, Buffer.concat([u32(at - ftyp.length - size), Buffer.from("mdat", "latin1")]));
  for (const [k, i] of order) fs.writeSync(fd, (k === "v" ? video : audio).samples[i].data);
  fs.closeSync(fd);
  return { bytes: at, videoSeconds: vDur / VT, audioSeconds: aDur / audio.rate, keyframes: video.samples.filter((s) => s.key).length };
}
