// The deck's engine: one 1920x1080 stage scaled to the screen, sheets that animate as they arrive, the film,
// the speaker's notes, a presenter window, and the drawings made from the repo's own data (data/deck-data.js).
// Keys: right, space or click = next; left = back; Home, End; a number then Enter = go to that sheet;
// N = notes on this screen; P = presenter window (notes, timer, next sheet); F = full screen; K = play or pause the film.
// ?still shows every sheet in its finished state (used to export the PDF); #7 opens sheet 7.
(() => {
  const D = window.DECK;
  const stage = document.getElementById("stage");
  const slides = [...document.querySelectorAll(".slide")];
  const params = new URLSearchParams(location.search);
  const STILL = params.has("still"), PRESENTER = params.has("presenter");
  if (STILL) document.documentElement.classList.add("still");
  const n0 = (n, d = 0) => Number(n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
  const clamp01 = (k) => Math.min(1, Math.max(0, k));

  // ---------- the stage fits the screen ----------
  const fit = () => { stage.style.transform = `scale(${Math.min(innerWidth / 1920, innerHeight / 1080)})`; };
  addEventListener("resize", fit); fit();

  // ---------- every sheet gets its frame and its number ----------
  slides.forEach((s, i) => {
    if (s.classList.contains("film")) return;
    const f = document.createElement("div"); f.className = "sheet-frame"; f.innerHTML = "<i></i><i></i><i></i><i></i>"; s.prepend(f);
    const foot = s.querySelector(".foot") || Object.assign(document.createElement("div"), { className: "foot" });
    if (!foot.parentNode) s.append(foot);
    if (!foot.querySelector(".left")) foot.insertAdjacentHTML("afterbegin", `<span class="left">${s.dataset.part || "Postcards from Orbit"}</span>`);
    foot.insertAdjacentHTML("beforeend", `<span>Sheet ${String(i + 1).padStart(2, "0")} / ${slides.length}</span>`);
  });

  // ---------- count-ups and bars ----------
  const counters = (s) => s.querySelectorAll("[data-count]").forEach((el) => {
    const to = Number(el.dataset.count), dec = Number(el.dataset.dec || 0), delay = Number(el.dataset.delay || 0.2) * 1000, dur = 1400;
    if (STILL) { el.textContent = n0(to, dec); return; }
    el.textContent = n0(0, dec);
    const t0 = performance.now() + delay;
    const step = (t) => { const k = ease((t - t0) / dur); el.textContent = n0(to * k, dec); if (k < 1 && s.classList.contains("current")) requestAnimationFrame(step); else el.textContent = n0(to, dec); };
    requestAnimationFrame(step);
  });

  // ---------- drawings from the data ----------
  const HOOKS = {};
  const canvasIn = (host) => {
    let c = host.querySelector("canvas");
    if (!c) { c = document.createElement("canvas"); host.prepend(c); }
    const w = host.clientWidth, h = host.clientHeight, r = 2;
    c.width = w * r; c.height = h * r;
    const g = c.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0);
    return { g, w, h };
  };
  const animate = (s, dur, frame) => {
    if (STILL) { frame(1); return; }
    const t0 = performance.now();
    const step = (t) => { const k = clamp01((t - t0) / dur); frame(k); if (k < 1 && s.classList.contains("current")) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };

  // Catalonia: every industrial area the AI found and every building of the register, where it is.
  HOOKS.map = (s) => {
    const host = s.querySelector(".cv.map"); const { g, w, h } = canvasIn(host);
    host.querySelectorAll(".lab").forEach((e) => e.remove());
    let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
    for (const a of D.areas) for (const [la, lo] of a.outline.length ? a.outline : [[a.lat, a.lon]]) { minLat = Math.min(minLat, la); maxLat = Math.max(maxLat, la); minLon = Math.min(minLon, lo); maxLon = Math.max(maxLon, lo); }
    const pad = 0.12; minLat -= pad; maxLat += pad; minLon -= pad; maxLon += pad;
    const kx = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
    const sc = Math.min((w - 90) / ((maxLon - minLon) * kx), (h - 70) / (maxLat - minLat));
    const ox = 70 + ((w - 90) - (maxLon - minLon) * kx * sc) / 2, oy = 20 + ((h - 70) - (maxLat - minLat) * sc) / 2;
    const P = (la, lo) => [ox + (lo - minLon) * kx * sc, oy + (maxLat - la) * sc];
    const order = [...D.areas].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
    const rankOf = new Map(order.map((a, i) => [a.id, i]));
    const pts = D.points, nb = pts.length / 4;
    const colours = ["#3b6bff", "rgba(242,244,243,.5)", "rgba(242,244,243,.5)", "rgba(242,244,243,.5)", "rgba(242,244,243,.5)", "rgba(242,244,243,.5)", "rgba(242,244,243,.28)"];
    const cards = D.run.cards;
    const scanned = D.run.scanned;
    // the three places the AI chose, in its order; each label sits clear of the others and of the margin's figures
    const offs = [[40, -70], [34, 28], [-6, 78]];
    const labs = scanned.map((p, i) => {
      const [x, y] = P(p.lat, p.lon), [dx, dy] = offs[i] || [24, 24];
      const nCards = cards.filter((c) => c.place === p.name).length;
      const el = document.createElement("div"); el.className = "lab m rise"; el.style.setProperty("--i", 18 + i * 3);
      const lx = Math.max(ox + 12, x + dx), ly = y + dy;
      el.style.left = `${lx}px`; el.style.top = `${ly}px`;
      el.innerHTML = `${i + 1} · ${p.name}<span class="s">score ${p.score} · ${nCards === 1 ? "1 card" : `${nCards} cards`}</span>`;
      host.append(el);
      return { x, y, ax: lx - 6, ay: dy < 0 ? ly + 26 : ly + 2 };
    });
    animate(s, 3600, (k) => {
      g.clearRect(0, 0, w, h);
      // graticule, with its coordinates in the margin, like a map sheet
      g.strokeStyle = "rgba(242,244,243,.09)"; g.lineWidth = 1; g.font = "500 15px 'IBM Plex Mono'"; g.fillStyle = "rgba(242,244,243,.42)";
      for (let lo = Math.ceil(minLon * 2) / 2; lo <= maxLon; lo += 0.5) { const [x] = P(minLat, lo); g.beginPath(); g.moveTo(x, oy); g.lineTo(x, oy + (maxLat - minLat) * sc); g.stroke(); g.textAlign = "center"; g.fillText(`${Math.abs(lo).toFixed(1)}°${lo < 0 ? "W" : "E"}`, x, h - 8); }
      for (let la = Math.ceil(minLat * 2) / 2; la <= maxLat; la += 0.5) { const [, y] = P(la, minLon); g.beginPath(); g.moveTo(ox, y); g.lineTo(ox + (maxLon - minLon) * kx * sc, y); g.stroke(); g.textAlign = "right"; g.fillText(`${la.toFixed(1)}°N`, ox - 10, y + 5); }
      // the areas, best ranked first
      const ka = ease(k / 0.35);
      for (const a of D.areas) {
        const r = rankOf.get(a.id) / D.areas.length; if (r > ka) continue;
        const ring = a.outline.length ? a.outline : [[a.lat, a.lon]];
        g.beginPath(); ring.forEach(([la, lo], i) => { const [x, y] = P(la, lo); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
        g.strokeStyle = a.scanned ? "#ff3da5" : "rgba(242,244,243,.55)"; g.lineWidth = a.scanned ? 2.5 : 1.2; g.stroke();
      }
      // every building of the register, coloured by its verdict
      const kb = clamp01((k - 0.25) / 0.55), upto = Math.floor(nb * ease(kb));
      for (let i = 0; i < upto; i++) {
        const [x, y] = P(pts[i * 4] / 1e5, pts[i * 4 + 1] / 1e5), c = pts[i * 4 + 2];
        g.fillStyle = colours[c]; const sz = c === 0 ? 3 : 2.2; g.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      }
      // the six roofs the AI put panels on, and their visits
      const kc = clamp01((k - 0.82) / 0.18);
      if (kc > 0) for (const c of cards) { const [x, y] = P(c.lat, c.lon); g.globalAlpha = kc; g.fillStyle = "#ff3da5"; g.fillRect(x - 5, y - 5, 10, 10); g.strokeStyle = "#ffd400"; g.lineWidth = 2; g.strokeRect(x - 10, y - 10, 20, 20); g.globalAlpha = 1; }
      // a hairline from each chosen place to its label, drawn with the labels
      const kl = clamp01((k - 0.55) / 0.25);
      if (kl > 0) { g.strokeStyle = "rgba(255,61,165,.85)"; g.lineWidth = 1.5; for (const L of labs) { g.beginPath(); g.moveTo(L.x, L.y); g.lineTo(L.x + (L.ax - L.x) * kl, L.y + (L.ay - L.y) * kl); g.stroke(); } }
    });
  };

  // One area whole: every footprint of Constantí, and what the register and the AI did with each.
  HOOKS.focus = (s) => {
    const host = s.querySelector(".cv.focus"); const { g, w, h } = canvasIn(host);
    const B = D.focus.buildings;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const b of B) for (const r of b.rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
    const sc = Math.min((w - 20) / (x1 - x0), (h - 20) / (y1 - y0)), ox = (w - (x1 - x0) * sc) / 2, oy = (h - (y1 - y0) * sc) / 2;
    const P = (x, y) => [ox + (x - x0) * sc, oy + (y1 - y) * sc];
    const cx = (b) => { const r = b.rings[0] || [0, 0]; let s = 0, n = 0; for (let i = 0; i < r.length; i += 2) { s += r[i]; n++; } return s / Math.max(1, n); };
    const order = [...B].sort((a, b) => cx(a) - cx(b));
    const path = (b) => { g.beginPath(); for (const r of b.rings) { for (let i = 0; i < r.length; i += 2) { const [x, y] = P(r[i], r[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); } };
    // scale bar: computed, like every scale bar of the product
    const metres = 500, px = metres * sc;
    animate(s, 3800, (k) => {
      g.clearRect(0, 0, w, h);
      const ka = ease(k / 0.45), upto = Math.floor(order.length * ka);
      for (let i = 0; i < upto; i++) {
        const b = order[i]; path(b);
        if (b.s === 0) { g.fillStyle = "rgba(59,107,255,.55)"; g.fill(); g.strokeStyle = "#3b6bff"; g.lineWidth = 1.2; g.setLineDash([]); g.stroke(); }
        else if (b.s === 6) { g.strokeStyle = "rgba(242,244,243,.7)"; g.lineWidth = 1.2; g.setLineDash([2, 4]); g.stroke(); }
        else { g.strokeStyle = "rgba(242,244,243,.75)"; g.lineWidth = 1.2; g.setLineDash([]); g.stroke(); }
      }
      g.setLineDash([]);
      const kl = clamp01((k - 0.45) / 0.15);
      if (kl > 0) for (const b of B) if (b.looked) { path(b); g.globalAlpha = kl; g.strokeStyle = "#ff3da5"; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1; }
      const kp = clamp01((k - 0.62) / 0.14), ky = clamp01((k - 0.82) / 0.16);
      for (const b of B) if (b.card && kp > 0) { path(b); g.globalAlpha = kp; g.fillStyle = ky > 0 ? `rgba(${255},${Math.round(61 + (212 - 61) * ky)},${Math.round(165 * (1 - ky))},.95)` : "rgba(255,61,165,.9)"; g.fill(); g.globalAlpha = 1; }
      g.fillStyle = "rgba(242,244,243,.85)"; g.fillRect(16, h - 22, px, 4); g.font = "500 16px 'IBM Plex Mono'"; g.textAlign = "left"; g.fillText(`${metres} m`, 16, h - 32);
    });
  };

  // ---------- the film ----------
  const film = document.querySelector(".slide.film video");
  const filmSlide = film && film.closest(".slide");
  const toggleFilm = () => { if (!film) return; if (film.paused) film.play().catch(() => {}); else film.pause(); };
  if (film) {
    film.addEventListener("play", () => filmSlide.classList.add("playing"));
    film.addEventListener("pause", () => filmSlide.classList.remove("playing"));
    film.addEventListener("ended", () => filmSlide.classList.add("ended"));
    film.addEventListener("timeupdate", () => { const bar = filmSlide.querySelector(".progress"); if (bar && film.duration) bar.style.width = `${(film.currentTime / film.duration) * 100}%`; });
  }

  // ---------- moving between sheets ----------
  let cur = -1, startedAt = null;
  const sweep = document.getElementById("sweep");
  const planned = slides.map((s) => Number(s.dataset.time || 0));
  const chan = "BroadcastChannel" in window ? new BroadcastChannel("postcards-deck") : null;
  function go(i, { quiet = false } = {}) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    if (i === cur) return;
    if (cur >= 0) {
      const old = slides[cur];
      old.classList.remove("current", "on");
      old.querySelectorAll("video").forEach((v) => v.pause());
    }
    cur = i;
    const s = slides[i];
    s.classList.remove("on"); void s.offsetWidth;
    s.classList.add("current", "on");
    if (!STILL && sweep) { sweep.classList.remove("go"); void sweep.offsetWidth; sweep.classList.add("go"); }
    s.querySelectorAll("video[data-bg]").forEach((v) => { v.currentTime = 0; if (!STILL) v.play().catch(() => {}); });
    if (s === filmSlide && !STILL) { filmSlide.classList.remove("ended"); setTimeout(() => { if (slides[cur] === filmSlide) film.play().catch(() => {}); }, 700); }
    counters(s);
    if (s.dataset.enter && HOOKS[s.dataset.enter]) requestAnimationFrame(() => HOOKS[s.dataset.enter](s));
    if (i > 0 && startedAt === null) startedAt = Date.now();
    history.replaceState(null, "", `${location.pathname}${location.search}#${i + 1}`);
    renderNotes();
    if (chan && !quiet) chan.postMessage({ go: i, startedAt });
  }
  window.deckGo = (i) => go(i - 1);
  window.deckCount = slides.length;

  // ---------- notes, here (N) and in a presenter window (P) ----------
  const notesBox = document.getElementById("notes");
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  function renderNotes() {
    if (!notesBox) return;
    const s = slides[cur], a = s.querySelector("aside.notes"), next = slides[cur + 1];
    const plannedSoFar = planned.slice(0, cur).reduce((x, y) => x + y, 0), el = startedAt ? (Date.now() - startedAt) / 1000 : 0;
    const title = (x) => x ? (x.querySelector("h2, h1")?.textContent || x.dataset.title || "").replace(/\s+/g, " ").trim() : "end";
    notesBox.innerHTML = `<div class="bar"><span>Sheet <b>${cur + 1}</b> / ${slides.length}</span><span>Elapsed <b>${mmss(el)}</b></span><span>Plan at this sheet <b>${mmss(plannedSoFar)}</b></span><span>This sheet ${mmss(planned[cur])}</span><span>Next: ${title(next)}</span></div><div class="who">${a?.dataset.who || ""}</div><div class="txt">${a ? a.innerHTML.trim() : ""}</div>`;
  }
  setInterval(() => { if (notesBox?.classList.contains("show")) renderNotes(); }, 1000);
  if (chan) chan.onmessage = (e) => { if (typeof e.data?.go === "number") { if (e.data.startedAt) startedAt = e.data.startedAt; go(e.data.go, { quiet: true }); } if (e.data?.film) toggleFilm(); };
  if (PRESENTER) { document.body.classList.add("presenter"); notesBox.classList.add("show"); }

  // ---------- keys, clicks, the pointer ----------
  let typed = "";
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) { typed += k; return; }
    if (k === "Enter" && typed) { go(Number(typed) - 1); typed = ""; return; }
    typed = "";
    if (["ArrowRight", "PageDown", " ", "Enter"].includes(k)) { e.preventDefault(); go(cur + 1); }
    else if (["ArrowLeft", "PageUp", "Backspace"].includes(k)) { e.preventDefault(); go(cur - 1); }
    else if (k === "Home") go(0);
    else if (k === "End") go(slides.length - 1);
    else if (k === "n" || k === "N") { notesBox.classList.toggle("show"); renderNotes(); }
    else if (k === "f" || k === "F") { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); }
    else if (k === "k" || k === "K") { toggleFilm(); if (chan) chan.postMessage({ film: true }); }
    else if (k === "p" || k === "P") { window.open(`${location.pathname}?presenter#${cur + 1}`, "postcards-presenter", "width=1280,height=820"); }
  });
  stage.addEventListener("click", (e) => { if (slides[cur] === filmSlide) { toggleFilm(); return; } if (e.target.closest("a")) return; go(cur + 1); });
  let idle; addEventListener("mousemove", () => { document.body.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add("idle"), 2200); });

  // fonts first, so the first sheet's letters and canvases use the real faces
  (document.fonts?.ready || Promise.resolve()).then(() => { go(Math.max(0, Number(location.hash.slice(1) || 1) - 1), { quiet: true }); window.deckReady = true; });
})();
