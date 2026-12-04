// Visit: fly over a 3D model of the real site, land at a spot, and look around at eye level.
// Two modes share one canvas:
//   "above"  the 3D model (twin.js): real outlines and aerial photo, the plan fading in over them
//   "pano"   a generated 360-degree view at one standpoint, with spots to walk to the next one
// A visit built by code for a card (src/orbit/visit-build.js) has no eye-level views: it is "above" only.
// No libraries. Data comes from /assets/orbit/visit/; nothing is requested from other hosts.
import { createTwin, LIMITS } from "./twin.js";
import { getRoof, mountRunSwitch } from "./lib.js";
// On the public copy the bar of screens carries the switch between the real campaign and the sample run, as on every page.
mountRunSwitch();

// Which site: the first one, or the one named in the address (?site=<cadastre reference of a roof that has a visit>).
const SITE = (new URLSearchParams(location.search).get("site") || "").match(/^[A-Za-z0-9][A-Za-z0-9_-]{5,39}$/)?.[0] || "";
const BASE = `/assets/orbit/visit/${SITE ? `${SITE}/` : ""}`;
const $ = (s) => document.querySelector(s);
// Does this roof have a page of its own? The server's list of visits says which roofs do (`pages`).
// In the sample run, or where the list does not say, the roof itself is asked for.
async function roofHasPage(id, sample) {
  if (!sample) {
    try {
      const res = await fetch("/assets/orbit/visit/index.json", { cache: "no-cache" });
      const list = res.ok ? await res.json() : null;
      if (Array.isArray(list?.pages)) return list.pages.includes(id);
    } catch {}
  }
  return !!(await getRoof(id)).roof;
}
const canvas = $("#view");
const spotsEl = $("#spots");
const fade = $("#fade");
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const portrait = () => canvas.clientWidth < canvas.clientHeight;

const cam = { yaw: 0, pitch: 0, fov: 1.25 }; // eye-level camera, radians; fov is vertical
// A tall phone screen needs a taller field of view, otherwise the sideways view is a slit.
const restFov = () => (portrait() ? 1.55 : 1.25);
const aboveFov = () => (portrait() ? 1.2 : LIMITS.fov);
let site = null;
let node = null;
let twin = null;
let mode = "pano";
let gl, prog, uni, tex, quad, quadLoc;
let busy = false;
let motionOn = false;
let motionZero = null;
let canMove = false; // this device can report how it is held
let spin = true; // the model turns slowly until someone touches it
let drift = true; // an eye-level view pans slowly until someone touches it
let tweenId = 0;

// ---------- WebGL: the eye-level view ----------
const VERT = "attribute vec2 p; varying vec2 ndc; void main(){ ndc = p; gl_Position = vec4(p, 0.0, 1.0); }";
const FRAG = `precision highp float;
varying vec2 ndc;
uniform sampler2D pano;
uniform float yaw, pitch, tanHalf, aspect;
const float PI = 3.141592653589793;
void main(){
  vec3 d = normalize(vec3(ndc.x * tanHalf * aspect, ndc.y * tanHalf, -1.0));
  float cp = cos(pitch), sp = sin(pitch);
  d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  d = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  float lon = atan(d.x, -d.z);
  float lat = asin(clamp(d.y, -1.0, 1.0));
  gl_FragColor = texture2D(pano, vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI));
}`;

function initGL() {
  gl = canvas.getContext("webgl", { antialias: true, alpha: false });
  if (!gl) return false;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  quadLoc = gl.getAttribLocation(prog, "p");
  uni = Object.fromEntries(["yaw", "pitch", "tanHalf", "aspect", "pano"].map((n) => [n, gl.getUniformLocation(prog, n)]));
  tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([11, 13, 18, 255]));
  return true;
}

function setTexture(img) {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  const pot = (n) => (n & (n - 1)) === 0;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, pot(img.width) && pot(img.height) ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  }
}

// ---------- geometry shared by the eye-level shader and its hotspots ----------
// A direction in the panorama, given as yaw (0 = centre of the image, positive to the right) and pitch (positive up).
const dirOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

// Where that direction lands on screen for the current camera, or null if it is behind the viewer.
export function project(yaw, pitch, c = cam, aspect = canvas.clientWidth / canvas.clientHeight) {
  const [x, y, z] = dirOf(yaw, pitch);
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const y2 = y * cp + z1 * sp;
  const z2 = -y * sp + z1 * cp;
  if (z2 > -0.05) return null;
  const t = Math.tan(c.fov / 2);
  return { x: (x1 / -z2 / (t * aspect)) * 0.5 + 0.5, y: 0.5 - (y2 / -z2 / t) * 0.5 };
}

// The shortest way round from one direction to another, in radians (positive = to the right).
function turnOf(d) {
  d %= TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// ---------- drawing ----------
let last = 0;
function draw(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  resize();
  if (mode === "above" && twin) {
    if (spin && !busy && !still()) twin.cam.yaw += dt * 0.03;
    twin.frame(canvas.width, canvas.height, dt, aboveFov());
    placeBeacons();
  } else {
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(quadLoc);
    gl.vertexAttribPointer(quadLoc, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1f(uni.yaw, cam.yaw);
    gl.uniform1f(uni.pitch, cam.pitch);
    gl.uniform1f(uni.tanHalf, Math.tan(cam.fov / 2));
    gl.uniform1f(uni.aspect, canvas.width / canvas.height);
    gl.uniform1i(uni.pano, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (drift && !busy && !motionOn && !still()) cam.yaw += dt * 0.022;
    placeSpots();
  }
  requestAnimationFrame(draw);
}

// A place in view gets a circle on the spot. A place behind you or off to the side gets a small
// label on the nearer edge of the screen, so no standpoint ever looks like a dead end.
function placeSpots() {
  let slot = 0;
  for (const el of spotsEl.children) {
    const yaw = Number(el.dataset.yaw);
    const p = project(yaw, Number(el.dataset.pitch));
    const away = !p || p.x < 0.05 || p.x > 0.95 || p.y < 0.1 || p.y > 0.9;
    el.classList.toggle("away", away);
    if (!away) {
      el.classList.remove("left", "right");
      el.style.left = `${p.x * 100}%`;
      el.style.right = "auto";
      el.style.top = `${p.y * 100}%`;
      continue;
    }
    const right = turnOf(yaw - cam.yaw) > 0;
    el.classList.toggle("right", right);
    el.classList.toggle("left", !right);
    el.style.left = right ? "auto" : "10px";
    el.style.right = right ? "10px" : "auto";
    el.style.top = `${44 + slot * 9}%`;
    slot += 1;
  }
}

// From above, each standpoint is a circle floating over its real position, on a stem that reaches the ground there.
function placeBeacons() {
  const lift = clamp(twin.cam.dist * 0.07, 6, 30); // metres; the stem keeps about the same length on screen
  for (const el of spotsEl.children) {
    const x = Number(el.dataset.x), y = Number(el.dataset.y), z = Number(el.dataset.z);
    const foot = twin.project(x, y, z), head = twin.project(x, y + lift, z);
    const off = !foot || !head || foot.x < 0.02 || foot.x > 0.98 || head.y < 0.1 || foot.y > 0.96;
    el.hidden = off;
    if (off) continue;
    el.style.left = `${foot.x * 100}%`;
    el.style.top = `${foot.y * 100}%`;
    el.style.setProperty("--stem", `${Math.max(0, (foot.y - head.y) * canvas.clientHeight).toFixed(1)}px`);
  }
}

// ---------- camera moves ----------
// Turn the eye-level camera toward a direction. With lean, also move in, so a step feels like walking.
function turnToward(yaw, pitch, ms, lean = 0) {
  const from = { ...cam };
  const dy = turnOf(yaw - from.yaw);
  const t0 = performance.now();
  return new Promise((done) => {
    const tick = (now) => {
      const t = clamp((now - t0) / ms, 0, 1);
      const e = t * t * (3 - 2 * t);
      cam.yaw = from.yaw + dy * e;
      cam.pitch = from.pitch + (pitch - from.pitch) * e;
      cam.fov = from.fov * (1 - lean * e);
      if (t < 1) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
}

// Move the camera of the 3D model to new values. A newer move, or a touch, cancels an older one.
function flyTo(to, ms) {
  const c = twin.cam, from = { ...c }, id = ++tweenId;
  if (still()) ms = 0;
  const t0 = performance.now();
  return new Promise((done) => {
    const tick = (now) => {
      if (id !== tweenId) return done(false);
      const t = ms ? clamp((now - t0) / ms, 0, 1) : 1;
      const e = t * t * t * (t * (6 * t - 15) + 10);
      for (const k of Object.keys(to)) c[k] = k === "yaw" ? from.yaw + turnOf(to.yaw - from.yaw) * e : from[k] + (to[k] - from[k]) * e;
      if (t < 1) requestAnimationFrame(tick);
      else done(true);
    };
    requestAnimationFrame(tick);
  });
}

// Tapping an edge label turns you to face that place; tapping its circle walks there.
async function face(link) {
  if (busy) return;
  busy = true;
  motionZero = null;
  drift = false;
  await turnToward(link.yaw, link.pitch || 0, 650);
  busy = false;
}

// ---------- the two modes ----------
const loadImage = (src) =>
  new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => bad(new Error(`could not load ${src}`));
    img.src = src;
  });

const setHash = (id) => history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
// The resting view from above: far enough to see the whole window the plan covers, and a little more on a tall screen.
function overview() {
  const w = twin.data.afterWindow;
  const far = clamp(Math.hypot(w.x1 - w.x0, w.z1 - w.z0) * 0.88, 170, 420);
  return { ty: 0, dist: far * (portrait() ? 1.3 : 1), pitch: 0.7 };
}

function showKicker() {
  const place = site.place || site.name || "Visit";
  $("#siteName").textContent = mode === "above" ? `${place} · ${twin.plan ? "after the plan" : "today"}` : site.name || place;
}

// Put one eye-level view on screen (the picture, its title, its spots and the small map).
async function showNode(next) {
  setTexture(await loadImage(BASE + next.src));
  mode = "pano";
  document.body.classList.remove("above");
  node = next;
  cam.yaw = next.startYaw || 0;
  cam.pitch = 0;
  cam.fov = restFov();
  motionZero = null;
  drift = true;
  $("#nodeTitle").textContent = next.title;
  $("#hint").textContent = "Drag to look around. Tap a circle to walk there.";
  $("#disclosure").textContent = site.disclosure || "";
  $("#up").hidden = !twin;
  $("#plan").hidden = true;
  $("#motion").hidden = !canMove;
  showKicker();
  spotsEl.replaceChildren(
    ...(next.links || []).map((l) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "spot";
      b.dataset.yaw = l.yaw;
      b.dataset.pitch = l.pitch || 0;
      const ring = document.createElement("i");
      const label = document.createElement("span");
      label.textContent = l.label;
      b.append(ring, label);
      b.addEventListener("click", () => (b.classList.contains("away") ? face(l) : go(l.to, { toward: l })));
      return b;
    })
  );
  drawMap();
  setHash(next.id);
}

// Put the 3D model on screen.
function showAbove() {
  mode = "above";
  document.body.classList.add("above");
  node = null;
  motionOn = false;
  $("#nodeTitle").textContent = "From above";
  $("#hint").textContent = `Drag to turn. Scroll or pinch to zoom. Double-tap the ground to go there.${twin.data.spots.length ? " Tap a circle to land." : ""}`;
  $("#disclosure").textContent = site.aboveDisclosure || "";
  $("#up").hidden = true;
  $("#plan").hidden = false;
  $("#motion").hidden = true;
  showPlan();
  spotsEl.replaceChildren(
    ...twin.data.spots.map((s) => {
      const n = site.nodes.find((x) => x.id === s.id);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "spot beacon";
      b.dataset.x = s.x;
      b.dataset.y = s.y;
      b.dataset.z = s.z;
      const ring = document.createElement("i");
      const label = document.createElement("span");
      label.textContent = n?.short || n?.title || s.id;
      b.setAttribute("aria-label", `Land here: ${n?.title || s.id}`);
      b.append(ring, label);
      b.addEventListener("click", () => land(s.id));
      return b;
    })
  );
  setHash("above");
}

function showPlan() {
  for (const b of $("#plan").children) b.setAttribute("aria-pressed", String((b.dataset.plan === "1") === twin.plan));
  showKicker();
}

// Walk from one eye-level view to another.
async function go(id, { instant = false, toward = null } = {}) {
  const next = site.nodes.find((n) => n.id === id);
  if (!next || busy || next === node) return;
  busy = true;
  if (!instant) {
    fade.classList.remove("clear");
    await Promise.all([wait(430), toward && !still() ? turnToward(toward.yaw, toward.pitch || 0, 430, 0.42) : null]);
  }
  try {
    await showNode(next);
  } catch {
    $("#hint").textContent = "That view could not be loaded.";
  }
  fade.classList.add("clear");
  busy = false;
}

// Come down from the model to one standpoint.
async function land(id) {
  const next = site.nodes.find((n) => n.id === id);
  const s = twin?.data.spots.find((x) => x.id === id);
  if (!next || !s || busy) return;
  busy = true;
  spin = false;
  const picture = loadImage(BASE + next.src).catch(() => null); // start fetching while we come down
  const down = flyTo({ tx: s.x, tz: s.z, ty: s.y + 1.7, dist: 26, pitch: 0.16 }, 1500);
  await wait(still() ? 0 : 1000);
  fade.classList.remove("clear");
  await Promise.all([down, wait(460), picture]);
  try {
    await showNode(next);
  } catch {
    $("#hint").textContent = "That view could not be loaded.";
  }
  fade.classList.add("clear");
  busy = false;
}

// Go back up from a standpoint to the model.
async function flyUp() {
  if (!twin || busy || mode === "above") return;
  busy = true;
  const s = twin.data.spots.find((x) => x.id === node?.id) || { x: 0, y: 0, z: 0 };
  fade.classList.remove("clear");
  await wait(430);
  Object.assign(twin.cam, { tx: s.x, tz: s.z, ty: s.y + 1.7, dist: 30, pitch: 0.2 });
  showAbove();
  fade.classList.add("clear");
  spin = false;
  await flyTo(overview(), 1900);
  busy = false;
}

// The first seconds: the real site as it is today, then the plan arrives.
async function intro() {
  Object.assign(twin.cam, { tx: 0, ty: 0, tz: 0, yaw: 0.55, pitch: 1.2, dist: Math.min(LIMITS.distMax, overview().dist * 1.9) });
  twin.setPlan(false, true);
  showAbove();
  fade.classList.add("clear");
  const moved = flyTo({ ...overview(), yaw: 0.95 }, 3200);
  await wait(still() ? 0 : 1700);
  if (mode === "above") {
    twin.setPlan(true);
    showPlan();
  }
  await moved;
}

// ---------- small map (eye-level mode) ----------
// Dots only: the generated views do not share one exact geometry with the map,
// so a direction cone would claim a precision that is not there.
function drawMap() {
  const dots = $("#mapDots");
  dots.replaceChildren(
    ...site.nodes.filter((n) => n.map).map((n) => {
      const here = n.id === node.id;
      const d = document.createElement("button");
      d.type = "button";
      d.className = `dot${here ? " here" : ""}`;
      d.style.left = `${n.map.x * 100}%`;
      d.style.top = `${n.map.y * 100}%`;
      d.title = here ? `You are here: ${n.title}` : n.title;
      d.setAttribute("aria-label", here ? `You are here: ${n.title}` : `Go to: ${n.title}`);
      if (here) d.setAttribute("aria-current", "location");
      d.addEventListener("click", () => go(n.id));
      return d;
    })
  );
}

// ---------- controls ----------
function controls() {
  const ptrs = new Map();
  let drag = null, pinch = null, lastTap = { t: 0, x: 0, y: 0 };
  const touched = () => {
    spin = false;
    if (!busy) tweenId += 1; // a touch stops a move that is under way
  };
  // Metres of ground under one pixel, roughly, at the point the camera looks at.
  const perPx = () => (2 * twin.cam.dist * Math.tan(aboveFov() / 2)) / canvas.clientHeight;
  // Slide the ground with the pointer. Over the ground, "right" is (cos yaw, sin yaw) and "forward" is (sin yaw, -cos yaw).
  const pan = (dx, dy) => {
    const c = twin.cam, k = perPx();
    const fwd = (dy * k) / Math.max(0.35, Math.sin(c.pitch));
    c.tx += -Math.cos(c.yaw) * dx * k + Math.sin(c.yaw) * fwd;
    c.tz += -Math.sin(c.yaw) * dx * k - Math.cos(c.yaw) * fwd;
    twin.keepInside();
  };
  // Two quick taps on the model: go to that point on the ground.
  const moveTo = (px, py) => {
    if (busy) return;
    const r = canvas.getBoundingClientRect();
    const g = twin.ground((px - r.left) / r.width, (py - r.top) / r.height, r.width / r.height);
    if (!g) return;
    const half = twin.data.core.half;
    flyTo({ tx: clamp(g.x, -half, half), tz: clamp(g.z, -half, half), ty: 0, dist: clamp(twin.cam.dist * 0.62, LIMITS.distMin, LIMITS.distMax) }, 900);
  };

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("dragging");
    if (mode === "above") touched();
    else drift = false;
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, pan: e.shiftKey || e.button === 2, moved: 0 };
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      drag = null;
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const was = ptrs.get(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mode === "above") {
      if (busy) return;
      const c = twin.cam;
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        c.dist *= pinch.d / Math.max(1, d);
        pan(cx - pinch.cx, cy - pinch.cy);
        pinch = { d, cx, cy };
      } else if (drag) {
        const dx = e.clientX - was.x, dy = e.clientY - was.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        if (drag.pan) pan(dx, dy);
        else {
          c.yaw -= dx * 0.0055;
          c.pitch += dy * 0.0045;
        }
      }
      twin.keepInside();
      return;
    }
    if (!drag) return;
    const k = cam.fov / canvas.clientHeight;
    cam.yaw = drag.yaw - (e.clientX - drag.x) * k;
    cam.pitch = clamp(drag.pitch + (e.clientY - drag.y) * k, -1.35, 1.35);
    motionZero = null;
  });
  const end = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size) return;
    if (mode === "above" && drag && drag.moved < 8 && e.type === "pointerup") {
      const now = performance.now();
      if (now - lastTap.t < 380 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) moveTo(e.clientX, e.clientY);
      lastTap = { t: now, x: e.clientX, y: e.clientY };
    }
    drag = null;
    canvas.classList.remove("dragging");
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (mode === "above") {
      if (busy) return;
      touched();
      twin.cam.dist *= Math.exp(e.deltaY * 0.0012);
      twin.keepInside();
    } else {
      drift = false;
      cam.fov = clamp(cam.fov + e.deltaY * 0.0012, 0.6, 1.7);
    }
  }, { passive: false });
  window.addEventListener("keydown", (e) => {
    const step = 0.08;
    if (mode === "above") {
      if (busy) return;
      const move = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
      if (move) { touched(); pan(move[0], move[1]); e.preventDefault(); }
      else if (e.key === "+" || e.key === "=") { touched(); twin.cam.dist *= 0.88; twin.keepInside(); }
      else if (e.key === "-") { touched(); twin.cam.dist *= 1.14; twin.keepInside(); }
      else if (e.key === "q" || e.key === "e") { touched(); twin.cam.yaw += e.key === "q" ? -0.12 : 0.12; }
      return;
    }
    if (e.key.startsWith("Arrow")) drift = false;
    if (e.key === "ArrowLeft") cam.yaw -= step;
    else if (e.key === "ArrowRight") cam.yaw += step;
    else if (e.key === "ArrowUp") cam.pitch = clamp(cam.pitch + step, -1.35, 1.35);
    else if (e.key === "ArrowDown") cam.pitch = clamp(cam.pitch - step, -1.35, 1.35);
  });

  $("#up").addEventListener("click", flyUp);
  $("#plan").addEventListener("click", (e) => {
    const b = e.target.closest("[data-plan]");
    if (!b || !twin) return;
    twin.setPlan(b.dataset.plan === "1");
    showPlan();
  });

  // Phone tilt (eye-level views). iOS asks for permission, and only after a tap.
  const btn = $("#motion");
  canMove = ("ontouchstart" in window || navigator.maxTouchPoints > 0) && "DeviceOrientationEvent" in window;
  btn.addEventListener("click", async () => {
    if (motionOn) {
      motionOn = false;
      btn.textContent = "Move your phone to look";
      return;
    }
    try {
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        if ((await DeviceOrientationEvent.requestPermission()) !== "granted") throw new Error("denied");
      }
      motionOn = true;
      motionZero = null;
      btn.textContent = "Stop following the phone";
    } catch {
      btn.textContent = "Motion is not available here";
    }
  });
  window.addEventListener("deviceorientation", (e) => {
    if (!motionOn || mode !== "pano" || e.alpha === null || e.beta === null) return;
    const a = (-e.alpha * Math.PI) / 180; // turning the phone to the right lowers alpha
    const b = ((e.beta - 90) * Math.PI) / 180; // upright phone looks at the horizon
    if (!motionZero) motionZero = { a, yaw: cam.yaw };
    cam.yaw = motionZero.yaw + (a - motionZero.a);
    cam.pitch = clamp(b, -1.35, 1.35);
  });
}

// ---------- start ----------
async function start() {
  try {
    const res = await fetch(`${BASE}visit.json`, { cache: "no-cache" });
    if (!res.ok) {
      // No visit under this name: say so, and say when there is one. (Not the device's fault.)
      const el = $("#fail"), say = document.createElement("span"), back = document.createElement("a");
      say.textContent = SITE ? `There is no visit of roof ${SITE} yet. A roof gets its visit once it has a card: code builds it a few seconds after the card is proposed.` : "There is no visit here yet.";
      back.href = `/orbit${location.search}`;
      back.textContent = "Back to the map";
      say.append(document.createElement("br"), document.createElement("br"), back);
      el.replaceChildren(say);
      el.hidden = false;
      return;
    }
    if (!initGL()) throw new Error("no webgl");
    site = await res.json();
    site.nodes = Array.isArray(site.nodes) ? site.nodes : [];
  } catch {
    $("#fail").hidden = false;
    return;
  }
  // Go back to the same projector view you came from (a recorded run keeps its ?demo=1 or ?run=).
  const keep = new URLSearchParams([...new URLSearchParams(location.search)].filter(([k]) => k === "demo" || k === "run")).toString();
  $("#back").href = `/orbit${keep ? `?${keep}` : ""}`;
  // A visit of one roof links to that roof's own page, where every number and assumption is, when
  // that page exists. A visit prepared by hand can outlive the campaign its roof had a card in:
  // then there are no numbers to show, and no link to a page that would say "no such roof".
  if (site.roofId) {
    roofHasPage(site.roofId, new URLSearchParams(location.search).has("demo")).then((yes) => {
      if (!yes) return;
      $("#numbers").href = `/roof/${encodeURIComponent(site.roofId)}${keep ? `?${keep}` : ""}`;
      $("#numbers").hidden = false;
    }).catch(() => {});
  }
  if (site.map?.src) $("#mapImg").src = BASE + site.map.src;
  else $("#map").hidden = true;
  controls();
  const wanted = location.hash.slice(1);
  const isNode = (id) => site.nodes.some((n) => n.id === id);
  // The 3D model is the way in. If it cannot be built on this device, the eye-level views still work.
  const model = site.twin
    ? createTwin(gl, BASE, site.twin)
        .then((t) => {
          twin = t;
          twin.setPlan(true, true); // the eye-level views show the plan, so the model does too (the opening shows today first)
        })
        .catch((e) => console.warn("3D model unavailable:", e.message))
    : null;
  if (site.nodes.length && (isNode(wanted) || !model)) {
    requestAnimationFrame(draw);
    await go(isNode(wanted) ? wanted : site.nodes[0].id, { instant: true });
    await model;
    $("#up").hidden = !twin || mode !== "pano";
  } else {
    await model;
    // A visit with no eye-level views is the model or nothing: say so plainly if it cannot be built here.
    if (!twin && !site.nodes.length) {
      $("#fail").hidden = false;
      return;
    }
    requestAnimationFrame(draw);
    if (twin) await intro();
    else await go(site.nodes[0].id, { instant: true });
  }
  window.addEventListener("hashchange", () => {
    const id = location.hash.slice(1);
    if (id === "above" && twin) flyUp();
    else if (isNode(id)) (mode === "above" ? land(id) : go(id));
    else setHash(mode === "above" || !node ? "above" : node.id);
  });
}
if (canvas) start();
