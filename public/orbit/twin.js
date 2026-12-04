// The site from above, in 3D: real building outlines raised to an estimated height, the real aerial
// photo laid over ground and roofs, and the picture of the plan that spreads over it. That picture is
// either a generated one (the two hand-made visits) or drawn here by rule from the blocks of panels
// listed in twin.json (every visit built by src/orbit/visit-build.js).
// Light comes from one fixed late-afternoon sun: its shadows are worked out once by the builder
// and read here from a picture, so the model stays light enough for a phone.
// No libraries. Data: /assets/orbit/visit/twin.json.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- small vector and matrix helpers (matrices are column-major, as WebGL expects) ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(eye, at) {
  const z = norm(sub(eye, at)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return { m: [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1], right: x, up: y, fwd: [-z[0], -z[1], -z[2]] };
}
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

// ---------- shaders ----------
const SKY_VERT = "attribute vec2 p; varying vec2 ndc; void main(){ ndc = p; gl_Position = vec4(p, 0.0, 1.0); }";
const SKY_FRAG = `precision highp float;
varying vec2 ndc;
uniform sampler2D sky, haze;
uniform vec3 fwd, right, up, glow;
uniform float tanHalf, aspect, rot, skyFloor;
const float PI = 3.141592653589793;
void main(){
  vec3 d = normalize(fwd + ndc.x * tanHalf * aspect * right + ndc.y * tanHalf * up);
  float u = fract((atan(d.x, -d.z) - rot) / (2.0 * PI) + 0.5);
  vec3 h = texture2D(haze, vec2(u, 0.5)).rgb;
  float lat = asin(clamp(d.y, 0.0, 1.0));
  vec3 s = texture2D(sky, vec2(u, 1.0 - lat / (PI * 0.5))).rgb;
  vec3 c = mix(h, s, smoothstep(skyFloor, skyFloor + 0.04, d.y));  // below this the sky picture shows things that stood near its camera
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.3);
  float g = max(dot(d, glow), 0.0);                       // toward the low sun: a wide warm glow and a tighter one
  c += vec3(1.0, 0.70, 0.40) * (pow(g, 5.0) * 0.16 + pow(g, 40.0) * 0.30);
  gl_FragColor = vec4(c, 1.0);
}`;

// What every vertex carries: pos (3), nrm (3), misc (4), off (3).
//   ground  misc = (0, 0, 0, 0)
//   roof    misc = (1, floors, 0, height)
//   wall    misc = (2, floors, metres along the outline, height)
//   crown   misc = (3, height inside the crown 0..1, tint 0..1, 1 if the plan adds this tree)
//   trunk   misc = (4, 0, tint, 1 if the plan adds this tree)
// For trees, pos is the foot of the tree and off is the vertex measured from it, so a tree can grow and sway.
const MESH_VERT = `attribute vec3 pos; attribute vec3 nrm; attribute vec4 misc; attribute vec3 off;
uniform mat4 vp;
uniform float mixv, time;
uniform vec4 win;
varying vec3 vPos, vNrm; varying vec4 vMisc;
void main(){
  vec3 p = pos;
  if (misc.x > 2.5) {
    float g = 1.0;
    if (misc.w > 0.5) {
      // New trees come up a moment after the plan has reached them.
      vec2 wc = 0.5 * (win.xy + win.zw);
      float reach = length(win.zw - win.xy) * 0.62;
      float m = clamp((mixv * (reach + 110.0) - length(pos.xz - wc) - 50.0) / 60.0, 0.0, 1.0);
      g = m * m * (3.0 - 2.0 * m);
      g *= 1.0 + 0.16 * sin(g * 3.14159);
    }
    vec3 o = off;
    o.xz += sin(time * 1.3 + pos.x * 0.37 + pos.z * 0.21) * 0.035 * max(o.y - 1.0, 0.0);
    p += o * g;
  }
  vPos = p; vNrm = nrm; vMisc = misc;
  gl_Position = vp * vec4(p, 1.0);
}`;
const MESH_FRAG = `precision highp float;
varying vec3 vPos, vNrm; varying vec4 vMisc;
uniform sampler2D today, after, ctx, haze, light, dToday, dAfter;
uniform float mixv, coreHalf, ctxHalf, rot;
uniform vec4 win;
uniform vec3 eye, sun, glow;
const float PI = 3.141592653589793;
const vec3 SUN = vec3(1.16, 1.07, 0.93);   // warm direct light
const vec3 SKY = vec3(0.57, 0.61, 0.70);   // cool light in the shade
float hash(float n){ return fract(sin(n) * 43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main(){
  float kind = vMisc.x;
  vec3 n = normalize(vNrm);
  vec3 toEye = eye - vPos;
  float dist = length(toEye);
  vec3 V = toEye / dist;

  // How far the plan has arrived here: it spreads outward from the middle of its window.
  vec2 wc = 0.5 * (win.xy + win.zw);
  float reach = length(win.zw - win.xy) * 0.62;
  float m = clamp((mixv * (reach + 110.0) - length(vPos.xz - wc)) / 60.0, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);

  // The photo, seen straight down: a wide blurry one far out, a sharp one near, a sharper one on the plan's window.
  vec2 uc = (vPos.xz + coreHalf) / (2.0 * coreHalf);
  vec2 cc = clamp(uc, 0.0, 1.0);
  vec2 e = min(uc, 1.0 - uc);
  float inCore = smoothstep(0.0, 0.03, min(e.x, e.y));
  vec2 ux = (vPos.xz + ctxHalf) / (2.0 * ctxHalf);
  // Beyond the wide photo the city goes on: the same photo mirrored over and over, blurred, so the land reaches the horizon.
  vec2 ex = min(ux, 1.0 - ux);
  vec3 beyond = texture2D(ctx, abs(fract(ux * 0.5 + 0.5) * 2.0 - 1.0), 3.0).rgb;
  vec3 wide = mix(beyond, texture2D(ctx, clamp(ux, 0.0, 1.0)).rgb, smoothstep(0.0, 0.08, min(ex.x, ex.y)));
  vec3 sharp = mix(texture2D(today, cc).rgb, texture2D(after, cc).rgb, m);
  vec2 ud = (vPos.xz - win.xy) / (win.zw - win.xy);
  vec2 ed = min(ud, 1.0 - ud);
  float inWin = smoothstep(0.0, 0.07, min(ed.x, ed.y));
  vec2 dd = clamp(ud, 0.0, 1.0);
  vec3 fine = mix(texture2D(dToday, dd).rgb, texture2D(dAfter, dd).rgb, m);
  sharp = mix(sharp, fine, inWin);
  vec3 base = mix(wide, sharp, inCore);

  // Light: one picture holds, for every point, the height below which it is in shadow.
  float isWall = step(1.5, kind) * step(kind, 2.5);
  vec2 lp = vPos.xz + n.xz * 0.8 * isWall;
  vec3 L = texture2D(light, clamp((lp + coreHalf) / (2.0 * coreHalf), 0.0, 1.0)).rgb;
  float sh = L.r * 51.0;
  float lit = mix(1.0, smoothstep(sh - 0.38, sh - 0.04, vPos.y), inCore);

  // Each kind of surface is worked out in turn and the right one kept. (No texture is read inside a branch.)
  float y = vPos.y;
  float flat_ = step(kind, 0.5);

  // Ground and roofs: the photo, warmed where the sun reaches and cooled in the shade.
  float litG = lit * (1.0 - 0.6 * L.b * m * inCore);              // shade of the trees the plan adds
  vec3 cG = base * mix(SKY * 0.95, SUN * 0.97, litG);
  cG *= 1.0 - 0.46 * L.g * flat_ * inCore;                        // darker where ground meets a wall
  // Up close the photo runs out of detail: a fine grain keeps asphalt and roofing from looking smeared.
  float grain = noise(vPos.xz * 2.7) * 0.55 + noise(vPos.xz * 9.0) * 0.45 - 0.5;
  cG *= 1.0 + grain * 0.13 * smoothstep(260.0, 30.0, dist);
  // The plan arrives behind a warm bright front.
  cG += vec3(1.0, 0.84, 0.52) * m * (1.0 - m) * 1.15 * inWin;
  // Panels: where the plan put dark blue glass on a roof, let it mirror the sky and catch the sun.
  float blue = base.b - max(base.r, base.g) * 0.96;
  float lum = dot(base, vec3(0.3, 0.59, 0.11));
  float glass = smoothstep(0.0, 0.07, blue) * smoothstep(0.55, 0.35, lum) * m * inWin * (1.0 - flat_);
  vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
  float fres = pow(1.0 - max(V.y, 0.0), 3.0);
  vec3 skyAt = mix(texture2D(haze, vec2(fract((atan(R.x, -R.z) - rot) / (2.0 * PI) + 0.5), 0.5)).rgb, vec3(0.42, 0.58, 0.86), clamp(R.y * 1.6, 0.0, 1.0));
  cG = mix(cG, skyAt, glass * (0.14 + 0.62 * fres));
  cG += SUN * (pow(max(dot(R, sun), 0.0), 90.0) * 1.9 + pow(max(dot(R, sun), 0.0), 12.0) * 0.22) * glass * litG;

  // A wall. Its colour leans on the roof behind it; its surface is drawn by rule.
  float fl = vMisc.y, s = vMisc.z, bh = vMisc.w;
  vec2 ui = clamp((vPos.xz - n.xz * 6.0 + coreHalf) / (2.0 * coreHalf), 0.0, 1.0);
  vec3 behind = texture2D(today, ui, 5.0).rgb;
  vec3 wall = mix(vec3(0.84, 0.82, 0.78), behind, 0.26);
  float near_ = smoothstep(520.0, 160.0, dist);                   // fine patterns fade out with distance
  // a hall: ribbed cladding, and now and then a loading door
  vec3 hall = wall * (1.0 - 0.11 * near_ * smoothstep(0.88, 0.96, fract(s / 1.25)));
  float bay = floor(s / 13.0), fb = fract(s / 13.0);
  float door = step(0.55, hash(bay * 7.13 + bh * 3.1)) * step(0.28, fb) * step(fb, 0.56) * step(y, 4.1) * step(7.0, bh);
  vec3 shutter = vec3(0.26, 0.28, 0.31) * (0.86 + 0.14 * step(0.5, fract(y / 0.42)));
  hall = mix(hall, shutter, door * near_);
  // offices: rows of windows
  float fy = fract((y - 1.0) / 3.4), fx = fract(s / 2.7);
  float glassAt = step(0.24, fy) * step(fy, 0.68) * step(0.10, fx) * step(fx, 0.90) * step(1.0, y) * step(y, bh - 0.9);
  vec3 pane = mix(vec3(0.10, 0.14, 0.20), SKY, 0.35 + 0.35 * pow(1.0 - abs(dot(V, n)), 2.0));
  vec3 office = mix(mix(wall, pane, 0.45 * step(1.0, y) * step(y, bh - 0.9)), mix(wall, pane, glassAt), near_);
  wall = mix(hall, office, step(1.5, fl));
  wall *= 0.95 + 0.10 * noise(vec2(s * 0.33, y * 0.5));           // big walls are never one flat tone
  wall *= mix(0.72, 1.0, smoothstep(0.0, 1.0, y));                // darker foot
  wall *= 1.0 + 0.10 * smoothstep(bh - 0.05, bh + 0.1, y);        // the rim above the roof
  vec3 cW = wall * (SKY * 0.80 + SUN * max(dot(n, sun), 0.0) * lit * 0.95);

  // A crown: two greens, lit from the sun side, darker underneath. And its trunk.
  vec3 leaf = mix(vec3(0.15, 0.27, 0.09), vec3(0.36, 0.46, 0.15), vMisc.z);
  float wrap = 0.45 + 0.55 * max(dot(n, sun), -0.2);
  leaf *= 0.84 + 0.34 * noise(vPos.xz * 2.1 + vPos.y * 1.7);
  vec3 cT = leaf * (SKY * 0.70 + SUN * wrap * mix(0.35, 1.0, lit)) * mix(0.50, 1.10, vMisc.y);
  cT += SUN * vec3(0.55, 0.62, 0.22) * pow(1.0 - max(dot(n, V), 0.0), 3.0) * max(dot(n, sun), 0.0) * 0.35 * lit;
  vec3 cK = vec3(0.30, 0.23, 0.17) * (SKY * 0.8 + SUN * 0.5 * lit);

  vec3 col = cG;
  col = mix(col, cW, isWall);
  col = mix(col, cT, step(2.5, kind) * step(kind, 3.5));
  col = mix(col, cK, step(3.5, kind));

  // A touch more contrast and colour, then the air between here and the eye.
  col = clamp(col, 0.0, 1.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.38);
  col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 1.14);
  vec3 d = vPos - eye;
  vec3 hz = texture2D(haze, vec2(fract((atan(d.x, -d.z) - rot) / (2.0 * PI) + 0.5), 0.5)).rgb;
  float toSun = pow(max(dot(normalize(d), glow), 0.0), 3.0);
  hz = mix(hz, vec3(1.0, 0.80, 0.56), toSun * 0.45);
  float f = 1.0 - exp(-dist * 0.00017 * (1.0 + toSun * 0.9));
  gl_FragColor = vec4(mix(col, hz, clamp(f, 0.0, 1.0)), 1.0);
}`;

function program(gl, vs, fs, names) {
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return { p, u: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) };
}

const loadImage = (src) =>
  new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => bad(new Error(`could not load ${src}`));
    img.src = src;
  });

// ---------- pictures made by rule (visits built with no image model) ----------
export const PLAN_BLUE = "#17338c";   // panel glass: dark and blue enough for the shader to treat it as glass
export const PLAN_LINE = "#3a58b8";   // the joints between panels
export const PLAN_MARK = "#ff3da5";   // the outline of the roof the plan is for
// Where the blocks of a plan fall on a square picture that covers [x0, x1] by [z0, z1] metres:
// [{ cx, cy, w, h, angle }] in pixels. Kept apart from the drawing so it can be checked without a screen.
export function planRects(plan, size, x0, z0, x1, z1) {
  const kx = size / (x1 - x0), kz = size / (z1 - z0);
  // a block on a part that stands at an angle to the building carries its own direction
  return (plan?.blocks || []).map(([x, z, own]) => ({ cx: (x - x0) * kx, cy: (z - z0) * kz, w: plan.pw * kx, h: plan.ph * kz, angle: own ?? plan.angle }));
}
// The photo with the plan drawn on it: blocks of panels, and the outline of the roof they sit on.
function drawPlan(img, size, plan, x0, z0, x1, z1) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, size, size);
  const k = size / (x1 - x0);
  for (const r of planRects(plan, size, x0, z0, x1, z1)) {
    g.save();
    g.translate(r.cx, r.cy);
    g.rotate(r.angle);
    g.fillStyle = PLAN_BLUE;
    g.fillRect(-r.w / 2, -r.h / 2, r.w, r.h);
    if (k > 6) {
      // close up, the joints between panels show: one along the block, and one every 1.13 m across it
      g.strokeStyle = PLAN_LINE;
      g.lineWidth = Math.max(1, k * 0.05);
      g.beginPath();
      g.moveTo(-r.w / 2, 0); g.lineTo(r.w / 2, 0);
      for (let x = -r.w / 2 + 1.13 * k; x < r.w / 2 - 0.2 * k; x += 1.13 * k) { g.moveTo(x, -r.h / 2); g.lineTo(x, r.h / 2); }
      g.stroke();
    }
    g.restore();
  }
  g.strokeStyle = PLAN_MARK;
  g.lineWidth = Math.max(1.5, k * 0.4);
  g.lineJoin = "miter";
  for (const ring of plan.outline || []) {
    g.beginPath();
    ring.forEach(([x, z], i) => (i ? g.lineTo((x - x0) * k, (z - z0) * k) : g.moveTo((x - x0) * k, (z - z0) * k)));
    g.closePath();
    g.stroke();
  }
  return c;
}
// A plain clear sky for a low sun: deep blue overhead, pale at the horizon. Row 0 is straight up.
export const RULE_SKY = { zenith: [62, 108, 178], mid: [128, 166, 212], horizon: [208, 217, 222], haze: [203, 210, 214] };
function ruleSky() {
  const sky = document.createElement("canvas");
  sky.width = 4; sky.height = 256;
  const g = sky.getContext("2d"), grad = g.createLinearGradient(0, 0, 0, 256), css = (c) => `rgb(${c.join(",")})`;
  grad.addColorStop(0, css(RULE_SKY.zenith)); grad.addColorStop(0.62, css(RULE_SKY.mid)); grad.addColorStop(1, css(RULE_SKY.horizon));
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const haze = document.createElement("canvas");
  haze.width = haze.height = 2;
  const h = haze.getContext("2d");
  h.fillStyle = css(RULE_SKY.haze);
  h.fillRect(0, 0, 2, 2);
  return { sky, haze };
}

function texture(gl, img, { repeatS = false, mip = true } = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  const pot = (n) => (n & (n - 1)) === 0;
  const both = pot(img.width) && pot(img.height);
  if (mip && both) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeatS && both ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

// ---------- the mesh ----------
export const FLOATS = 13;       // numbers per vertex
export const RIM = 0.45;        // walls rise this far above their roof, as a low rim
export const CROWN_VERTS = 240; // one crown: 80 triangles
export const TRUNK_VERTS = 24;  // one trunk: 4 sides
// An 80-sided ball (a 20-sided one with every face split in four), the starting shape of every crown.
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  const f20 = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = new Map();
  const half = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!mid.has(key)) mid.set(key, v.push(norm([v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]])) - 1);
    return mid.get(key);
  };
  const f = [];
  for (const [a, b, c] of f20) {
    const ab = half(a, b), bc = half(b, c), ca = half(c, a);
    f.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  return { v, f };
})();
const rnd = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// Ground, every building part and every tree as one triangle list.
export function buildMesh(data) {
  const v = [];
  const put = (x, y, z, nx, ny, nz, kind, a, b, c, ox = 0, oy = 0, oz = 0) => v.push(x, y, z, nx, ny, nz, kind, a, b, c, ox, oy, oz);
  const G = 30000; // far beyond the photo, so the haze reaches the horizon
  for (const [x, z] of [[-G, -G], [G, -G], [G, G], [-G, -G], [G, G], [-G, G]]) put(x, -0.05, z, 0, 1, 0, 0, 0, 0, 0);
  for (const part of data.parts) {
    const r = part.ring, h = part.h, fl = part.floors, top = h + RIM;
    for (const i of part.tris) put(r[i][0], h, r[i][1], 0, 1, 0, 1, fl, 0, h);
    // Walls: the stretches the builder marked (open air or a lower roof beyond), or, for a
    // model made before that, the whole outline.
    const segs = [];
    if (Array.isArray(part.walls)) for (const [ax, az, bx, bz, s0] of part.walls) segs.push([[ax, az], [bx, bz], s0 || 0]);
    else {
      let s = 0;
      for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        segs.push([a, b, s]);
        s += Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      }
    }
    for (const [a, b, s] of segs) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      const nx = dz / l, nz = -dx / l; // outward, for a ring that runs counter-clockwise in (x, z)
      const s1 = s + l;
      put(a[0], 0, a[1], nx, 0, nz, 2, fl, s, h); put(b[0], 0, b[1], nx, 0, nz, 2, fl, s1, h); put(b[0], top, b[1], nx, 0, nz, 2, fl, s1, h);
      put(a[0], 0, a[1], nx, 0, nz, 2, fl, s, h); put(b[0], top, b[1], nx, 0, nz, 2, fl, s1, h); put(a[0], top, a[1], nx, 0, nz, 2, fl, s, h);
    }
  }
  for (const [x, z, y0, rad, th, isNew] of data.trees || []) {
    const tint = rnd(x, z), shrub = y0 > 0;
    const ry = shrub ? rad * 0.7 : rad * 1.12, cy = shrub ? ry * 0.8 : th - ry;
    const turn = rnd(z, x) * TAU, ct = Math.cos(turn), st = Math.sin(turn);
    // Each corner of the ball is pushed in or out a little, the same way every time, so no two crowns match.
    const pts = ICO.v.map((p, i) => {
      const k = 0.78 + 0.44 * rnd(x + i * 1.7, z - i * 2.3);
      const px = (p[0] * ct - p[2] * st) * rad * k, pz = (p[0] * st + p[2] * ct) * rad * k;
      return { o: [px, cy + p[1] * ry * k, pz], n: norm([p[0] * ct - p[2] * st, p[1] * 0.9 + 0.25, p[0] * st + p[2] * ct]), up: p[1] * 0.5 + 0.5 };
    });
    for (const f of ICO.f) for (const i of f) put(x, y0, z, pts[i].n[0], pts[i].n[1], pts[i].n[2], 3, pts[i].up, tint, isNew, pts[i].o[0], pts[i].o[1], pts[i].o[2]);
    if (shrub) continue;
    const w = Math.max(0.12, rad * 0.09), hT = cy;
    const c4 = [[-w, -w], [w, -w], [w, w], [-w, w]];
    for (let i = 0; i < 4; i++) {
      const a = c4[i], b = c4[(i + 1) % 4];
      const nn = norm([a[0] + b[0], 0, a[1] + b[1]]);
      const quad = [[a, 0], [b, 0], [b, hT], [a, 0], [b, hT], [a, hT]];
      for (const [q, y] of quad) put(x, y0, z, nn[0], 0, nn[2], 4, 0, tint, isNew, q[0], y, q[1]);
    }
  }
  return new Float32Array(v);
}

// Where the camera is, from what it looks at (tx, ty, tz), which way (yaw, clockwise from north),
// how steeply down (pitch) and from how far (dist).
export function eyeOf(c) {
  const ch = Math.cos(c.pitch) * c.dist;
  return [c.tx - Math.sin(c.yaw) * ch, c.ty + Math.sin(c.pitch) * c.dist, c.tz + Math.cos(c.yaw) * ch];
}

export const LIMITS = { pitchMin: 0.14, pitchMax: 1.45, distMin: 45, distMax: 900, fov: 0.9 };
export const PLAN_SECONDS = 2.8; // how long the plan takes to spread over its window

export async function createTwin(gl, base, file) {
  const data = await (await fetch(base + file, { cache: "no-cache" })).json();
  // A file that is not named is made here by rule: the picture of the plan from its blocks, the sky as a plain gradient.
  const files = [data.core.today, data.core.after, data.context.src, data.sky.src, data.sky.haze, data.light, data.detail.today, data.detail.after];
  let [today, after, ctx, sky, haze, light, dToday, dAfter] = await Promise.all(files.map((s) => (s ? loadImage(base + s) : null)));
  const hc = data.core.half, aw = data.afterWindow;
  if (!after) after = data.plan ? drawPlan(today, 2048, data.plan, -hc, -hc, hc, hc) : today;
  if (!dAfter) dAfter = data.plan ? drawPlan(dToday, 2048, data.plan, aw.x0, aw.z0, aw.x1, aw.z1) : dToday;
  if (!sky || !haze) ({ sky, haze } = ruleSky());
  const skyP = program(gl, SKY_VERT, SKY_FRAG, ["sky", "haze", "fwd", "right", "up", "glow", "tanHalf", "aspect", "rot", "skyFloor"]);
  const meshP = program(gl, MESH_VERT, MESH_FRAG, ["vp", "today", "after", "ctx", "haze", "light", "dToday", "dAfter", "mixv", "time", "coreHalf", "ctxHalf", "rot", "win", "eye", "sun", "glow"]);
  const tex = {
    today: texture(gl, today), after: texture(gl, after), ctx: texture(gl, ctx),
    sky: texture(gl, sky, { repeatS: true, mip: false }), haze: texture(gl, haze, { repeatS: true, mip: false }),
    light: texture(gl, light, { mip: false }), dToday: texture(gl, dToday), dAfter: texture(gl, dAfter),
  };
  const tri = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tri);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const mesh = buildMesh(data);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  const loc = { skyP: gl.getAttribLocation(skyP.p, "p"), pos: gl.getAttribLocation(meshP.p, "pos"), nrm: gl.getAttribLocation(meshP.p, "nrm"), misc: gl.getAttribLocation(meshP.p, "misc"), off: gl.getAttribLocation(meshP.p, "off") };
  const rot = data.sky.sunAz - data.sky.sunLon; // turns the sky picture so its sun sits where the model's sun is
  const el = data.sky.sunEl;
  const sun = [Math.sin(data.sky.sunAz) * Math.cos(el), Math.sin(el), -Math.cos(data.sky.sunAz) * Math.cos(el)];
  // Where the sky picture's own sun sits: same side as the model's sun, but low on the horizon.
  const glow = [Math.sin(data.sky.sunAz) * Math.cos(0.07), Math.sin(0.07), -Math.cos(data.sky.sunAz) * Math.cos(0.07)];
  const half = data.core.half;
  const w = data.afterWindow;

  const cam = { tx: 0, ty: 0, tz: 0, yaw: 0.6, pitch: 1.1, dist: 640 };
  let view = null, vpm = null, mixv = 0, mixTo = 0, fov = LIMITS.fov, clock = 0;

  function frame(wd, ht, dt, fovNow = LIMITS.fov) {
    fov = fovNow;
    clock += dt;
    mixv += clamp(mixTo - mixv, -dt / PLAN_SECONDS, dt / PLAN_SECONDS);
    const aspect = wd / ht;
    const eye = eyeOf(cam);
    view = lookAt(eye, [cam.tx, cam.ty, cam.tz]);
    vpm = mul(perspective(fov, aspect, Math.max(1.5, cam.dist * 0.02), 60000), view.m);
    const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };

    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(skyP.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    gl.enableVertexAttribArray(loc.skyP);
    gl.vertexAttribPointer(loc.skyP, 2, gl.FLOAT, false, 0, 0);
    bind(0, tex.sky); bind(1, tex.haze);
    gl.uniform1i(skyP.u.sky, 0); gl.uniform1i(skyP.u.haze, 1);
    gl.uniform3fv(skyP.u.fwd, view.fwd); gl.uniform3fv(skyP.u.right, view.right); gl.uniform3fv(skyP.u.up, view.up);
    gl.uniform1f(skyP.u.tanHalf, Math.tan(fov / 2)); gl.uniform1f(skyP.u.aspect, aspect); gl.uniform1f(skyP.u.rot, rot); gl.uniform1f(skyP.u.skyFloor, data.sky.floor || 0); gl.uniform3fv(skyP.u.glow, glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(loc.skyP);

    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(meshP.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.nrm); gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc.misc); gl.vertexAttribPointer(loc.misc, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(loc.off); gl.vertexAttribPointer(loc.off, 3, gl.FLOAT, false, stride, 40);
    const units = ["today", "after", "ctx", "haze", "light", "dToday", "dAfter"];
    units.forEach((name, i) => { bind(i, tex[name]); gl.uniform1i(meshP.u[name], i); });
    gl.uniformMatrix4fv(meshP.u.vp, false, new Float32Array(vpm));
    gl.uniform1f(meshP.u.mixv, mixv); gl.uniform1f(meshP.u.time, clock);
    gl.uniform1f(meshP.u.coreHalf, half); gl.uniform1f(meshP.u.ctxHalf, data.context.half); gl.uniform1f(meshP.u.rot, rot);
    gl.uniform4f(meshP.u.win, w.x0, w.z0, w.x1, w.z1);
    gl.uniform3fv(meshP.u.eye, eye); gl.uniform3fv(meshP.u.sun, sun); gl.uniform3fv(meshP.u.glow, glow);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / FLOATS);
    for (const l of [loc.pos, loc.nrm, loc.misc, loc.off]) gl.disableVertexAttribArray(l);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
  }

  // A point in the model -> where it is on screen (0..1), or null when behind the camera.
  function project(x, y, z) {
    if (!vpm) return null;
    const m = vpm;
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.01) return null;
    return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw) * 0.5 + 0.5, y: 0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / cw) * 0.5 };
  }

  // A point on screen (0..1) -> the spot on the ground under it, or null when it is sky.
  function ground(sx, sy, aspect) {
    if (!view) return null;
    const t = Math.tan(fov / 2), nx = sx * 2 - 1, ny = 1 - sy * 2;
    const d = norm([0, 1, 2].map((i) => view.fwd[i] + nx * t * aspect * view.right[i] + ny * t * view.up[i]));
    if (d[1] > -0.02) return null;
    const eye = eyeOf(cam), k = -eye[1] / d[1];
    return { x: eye[0] + d[0] * k, z: eye[2] + d[2] * k };
  }

  const keepInside = () => {
    cam.tx = clamp(cam.tx, -half, half);
    cam.tz = clamp(cam.tz, -half, half);
    cam.pitch = clamp(cam.pitch, LIMITS.pitchMin, LIMITS.pitchMax);
    cam.dist = clamp(cam.dist, LIMITS.distMin, LIMITS.distMax);
  };

  return {
    data, cam, frame, project, ground, keepInside,
    get plan() { return mixTo > 0.5; },
    setPlan(on, now = false) { mixTo = on ? 1 : 0; if (now) mixv = mixTo; },
    triangles: mesh.length / FLOATS / 3,
  };
}

export { TAU };
