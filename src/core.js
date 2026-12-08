// core.js: the shared toolbox and the engine of the lab.
//
// What lives here:
//   1. Vec        a small 2D vector, like p5.Vector in The Nature of Code (ch 1)
//   2. noise      Perlin noise, like p5's noise() (Introduction + ch 0)
//   3. buildTree  makes a ready-made, noise-bent branch network (used by d and e)
//   4. LAB        the engine: the floor in metres, canvases, the glow look, the camera
//                 (zoom and pan), footsteps and visitors, the screen wall, the frame loop
//
// The panels and buttons around the stage live in src/ui/, the filters in filters.js,
// the footstep trails (a layer on top of every experiment) in footsteps.js.
// Every experiment file calls LAB.add({...}) to plug itself in.

// ---------- 1. Vec: a 2D vector ----------
// The book uses vectors for everything: position, velocity, acceleration, forces.
// These methods change the vector itself (like p5), so v.add(w) moves v.
class Vec {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  copy() { return new Vec(this.x, this.y); }
  set(x, y) { this.x = x; this.y = y; return this; }
  add(v) { this.x += v.x; this.y += v.y; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; return this; }
  mult(n) { this.x *= n; this.y *= n; return this; }
  div(n) { this.x /= n; this.y /= n; return this; }
  mag() { return Math.hypot(this.x, this.y); }
  magSq() { return this.x * this.x + this.y * this.y; }
  normalize() { const m = this.mag(); if (m > 0) this.div(m); return this; }
  setMag(n) { return this.normalize().mult(n); }
  limit(max) { const m2 = this.magSq(); if (m2 > max * max) this.mult(max / Math.sqrt(m2)); return this; }
  heading() { return Math.atan2(this.y, this.x); }
  rotate(a) { const c = Math.cos(a), s = Math.sin(a); return this.set(this.x * c - this.y * s, this.x * s + this.y * c); }
  dist(v) { return Math.hypot(this.x - v.x, this.y - v.y); }
  static sub(a, b) { return new Vec(a.x - b.x, a.y - b.y); }
  static fromAngle(a, len = 1) { return new Vec(Math.cos(a) * len, Math.sin(a) * len); }
}

// ---------- 2. Perlin noise ----------
// noise(x, y, z) gives a smooth random number between 0 and 1. Points that are
// close together give similar numbers, which is why it looks organic instead of jittery.
// Four layers ("octaves") are stacked, each one finer and quieter, like p5 does.
const noise = (() => {
  const perm = new Uint8Array(512);
  function seed(s) {
    const p = Array.from({ length: 256 }, (_, i) => i);
    let a = s >>> 0;
    const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  function grad(h, x, y, z) {
    const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  }
  function perlin(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(perm[AA] & 15, x, y, z), grad(perm[BA] & 15, x - 1, y, z), u),
           lerp(grad(perm[AB] & 15, x, y - 1, z), grad(perm[BB] & 15, x - 1, y - 1, z), u), v),
      lerp(lerp(grad(perm[AA + 1] & 15, x, y, z - 1), grad(perm[BA + 1] & 15, x - 1, y, z - 1), u),
           lerp(grad(perm[AB + 1] & 15, x, y - 1, z - 1), grad(perm[BB + 1] & 15, x - 1, y - 1, z - 1), u), v), w);
  }
  function noise(x, y = 0, z = 0) {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let o = 0; o < 4; o++) { sum += perlin(x * freq, y * freq, z * freq) * amp; norm += amp; amp *= 0.5; freq *= 2; }
    return Math.min(1, Math.max(0, 0.5 + 0.5 * sum / norm * 1.4));   // stretched a bit so it uses more of 0..1
  }
  noise.seed = seed;
  seed(8);
  return noise;
})();

// small random helpers so the experiment code reads like the book
const rand = (lo = 1, hi) => (hi === undefined ? Math.random() * lo : lo + Math.random() * (hi - lo));
const randSign = () => (Math.random() < 0.5 ? -1 : 1);
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));   // shortest turn from b to a

// ---------- 3. buildTree: a finished branch network in one go ----------
// Same recipe as the growing tree in experiment a, but computed instantly.
// Returns a list of branches. Each branch: { pts: [Vec...], depth, width, parent, kids: [] }.
// Experiments d (springy) and e (flowing particles) start from this.
// opts.starts: where the roots go, as {x, y, h} with h the direction (optional).
// opts.shape: (heading, depth) => a shaper from lines.js, so the branches can take other shapes than noise.
// Without it, roots spread evenly. LAB.treeStarts() makes starts at the keystones.
function buildTree(opts) {
  const o = Object.assign({
    roots: 6, depth: 4, step: 9, length: 260, shrink: 0.62, spread: 0.55,
    bend: 0.5, noiseScale: 0.004, kids: 2, W: 1600, H: 900, seed: Math.random() * 1000, starts: null
  }, opts);
  const branches = [];
  function grow(start, heading, length, depth, width, parent) {
    const b = { pts: [start.copy()], depth, width, parent, kids: [] };
    branches.push(b);
    if (parent) parent.kids.push(b);
    let pos = start.copy(), h = heading;
    const n = Math.max(2, Math.round(length / o.step));
    const sh = o.shape ? o.shape(h, depth) : null;      // a line shape from lines.js, if the experiment gives one
    for (let i = 0; i < n; i++) {
      // the shape decides how much the branch turns here. Without one, Perlin noise does (the whiplash look).
      h += sh ? sh.turn(pos, h, o.step) : (noise(pos.x * o.noiseScale, pos.y * o.noiseScale, o.seed) - 0.5) * o.bend;
      pos = pos.copy().add(Vec.fromAngle(h, o.step));
      b.pts.push(pos);
    }
    if (depth < o.depth) {
      const k = o.kids + (Math.random() < 0.25 ? 1 : 0);
      for (let j = 0; j < k; j++) {
        const off = (k === 1 ? 0 : (j / (k - 1) - 0.5) * 2) * o.spread + rand(-0.15, 0.15);
        grow(pos, h + off, length * o.shrink * rand(0.8, 1.15), depth + 1, width * 0.7, b);
      }
    }
  }
  let spots = o.starts ? o.starts.map(s => Object.assign(new Vec(s.x, s.y), { h: s.h })) : [];
  if (!spots.length) {
    // roots on a jittered grid so the network covers the whole floor evenly
    const cols = Math.max(1, Math.round(Math.sqrt(o.roots * o.W / o.H)));
    const rows = Math.max(1, Math.ceil(o.roots / cols));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++)
      spots.push(new Vec((i + rand(0.2, 0.8)) / cols * o.W, (j + rand(0.2, 0.8)) / rows * o.H));
    spots.sort(() => Math.random() - 0.5);
    spots = spots.slice(0, o.roots);
  }
  for (const s of spots) grow(s, s.h === undefined ? rand(Math.PI * 2) : s.h, o.length, 0, 2.2, null);
  return branches;
}

// ---------- 4. LAB: the engine ----------
// Everything is measured in metres, like the real installation. The "world" is the floor
// seen from above (7 × 3 m to start), drawn at a fixed number of pixels per metre.
// The experiments draw in world pixels; the camera then fits that world on your screen,
// in the free space between the floating panels, and you can zoom and pan like in Figma.
//
// Settings ("params") come in three kinds, and that is what stops the constant restarting:
//   live      (default) read every frame, so you see the change right away
//   grow      only used when something new grows, so old and new sit side by side
//   rebuild   needs a new structure. The old picture crossfades out while the new one starts.
const LAB = (() => {
  const WHITE = "246,244,238";            // the same warm white as the style lab
  const mk = () => document.createElement("canvas");
  let view, vctx;                         // the full-window canvas you look at
  // "ink" is where an experiment draws its white lines. The glow is a blurred copy
  // of the ink, added on top (the same trick as the style lab's Photogram look).
  const ink = mk(), ictx = ink.getContext("2d");
  const ghost = mk(), hctx = ghost.getContext("2d");     // the old picture during a crossfade
  const mix = mk(), mctx = mix.getContext("2d");         // ink + ghost, clipped to the zones
  const out = mk(), octx = out.getContext("2d");         // the finished frame, before filters
  const glow = mk(), gctx = glow.getContext("2d");
  const canFilter = "filter" in gctx;

  const L = {
    W: 0, H: 0, q: 1, dpr: 1, ppm: 200, frame: 0, time: 0, paused: false, fps: 0,
    mouse: { x: -9999, y: -9999, px: -9999, py: -9999, down: false, inside: false },
    look: { weight: 1, glow: 0.55, glowSize: 6 },
    LOOK_PARAMS: [
      { id: "weight", label: "Line weight", min: 0.3, max: 3, step: 0.05, value: 1, hint: "How thick every line is drawn, in all experiments." },
      { id: "glow", label: "Glow", min: 0, max: 2, step: 0.05, value: 0.55, hint: "How strong the soft light around the lines is. Above 1 it gets added twice, for a burnt-in look." },
      { id: "glowSize", label: "Glow size", min: 1, max: 24, step: 0.5, value: 6, hint: "How far the glow spreads out from the lines." }
    ],
    WHITE, Vec, noise, rand, buildTree,
    white: a => "rgba(" + WHITE + "," + a + ")",
    exps: [], cur: null,
    FILTERS: {}, filters: [],     // filters.js fills FILTERS, the Filters panel fills the stack
    ghostA: 0,
    view: "floor",                // "floor" (top view) or "screens" (the screen wall)
    cam: { zoom: 1, panX: 0, panY: 0, scale: 1, ox: 0, oy: 0 },
    free: { x: 0, y: 0, w: 100, h: 100 },   // the part of the window not covered by panels
    editLayout: false,            // true while the Layout tab is open: dragging edits zones and stones
    footsteps: [], visitors: [],
    touched: new Set(),           // ids of the keystones someone is touching right now
    layers: []                    // extra drawing layers that run in every experiment (footsteps.js)
  };

  // ----- the installation: size, zones, keystones, visitors, screen wall (all in metres) -----
  L.layout = {
    width: 7, depth: 3,
    zones: [
      { id: "z1", name: "Interaction zone", kind: "interaction", x: 0, y: 0, w: 2.4, h: 3, color: "#0d99ff" },
      { id: "z2", name: "Main canvas", kind: "canvas", x: 2.4, y: 0, w: 4.6, h: 3, color: "#14ae5c" }
    ],
    // a zigzag that fits the rules on the 7 × 3 m floor: inside the main canvas, 1.8 m gaps
    stones: [
      { id: "k1", x: 2.9, y: 0.5 }, { id: "k2", x: 4.1, y: 2.45 },
      { id: "k3", x: 5.3, y: 0.5 }, { id: "k4", x: 6.5, y: 2.45 }
    ],
    stoneSize: 0.45,      // diameter of a keystone, metres
    ring: 0.4,            // interaction zone around each stone
    minGap: 1.8,          // edge to edge between stones
    clip: true,           // branches only show inside the zones
    showLayout: true, showGrid: true, showSteps: true,
    stride: 0.7,          // metres between two footsteps
    visitors: 0, walkSpeed: 1.2,
    screens: { count: 4, w: 1.5, h: 2, gap: 0.1, source: "Main canvas", gaps: "Hide content" }
  };
  L.m = metres => metres * L.ppm;                       // metres to world pixels
  L.u = px => px / L.ppm;                               // world pixels to metres
  L.zonesOf = kind => L.layout.zones.filter(z => !kind || z.kind === kind);
  L.inZone = (x, y, kind) => L.zonesOf(kind).some(z => x >= L.m(z.x) && x <= L.m(z.x + z.w) && y >= L.m(z.y) && y <= L.m(z.y + z.h));
  // a random point inside the zones of one kind (falls back to the whole floor)
  L.randomIn = kind => {
    const zs = L.zonesOf(kind);
    if (!zs.length) return new Vec(rand(L.W), rand(L.H));
    const area = zs.reduce((s, z) => s + z.w * z.h, 0);
    let r = rand(area);
    for (const z of zs) { r -= z.w * z.h; if (r <= 0) return new Vec(L.m(z.x + rand(z.w)), L.m(z.y + rand(z.h))); }
    const z = zs[0]; return new Vec(L.m(z.x + rand(z.w)), L.m(z.y + rand(z.h)));
  };
  L.stonesPx = () => L.layout.stones.map(s => ({ id: s.id, touched: L.touched.has(s.id), x: L.m(s.x), y: L.m(s.y), r: L.m(L.layout.stoneSize / 2), ring: L.m(L.layout.stoneSize / 2 + L.layout.ring) }));
  // root positions for buildTree(): trunks around the rim of every keystone, pointing outward,
  // plus "extra" roots at random spots inside the zones
  L.treeStarts = (fromStones, perStone, extra) => {
    const st = [];
    if (fromStones) for (const k of L.stonesPx()) {
      const a0 = rand(Math.PI * 2);
      for (let i = 0; i < perStone; i++) { const a = a0 + i / perStone * Math.PI * 2 + rand(-0.3, 0.3); st.push({ x: k.x + Math.cos(a) * k.r, y: k.y + Math.sin(a) * k.r, h: a, pin: true }); }
    }
    for (let i = 0; i < extra; i++) { const p = L.randomIn(); st.push({ x: p.x, y: p.y }); }
    return st;
  };

  // ----- touching the keystones -----
  // In the installation people touch the stones. In the tool you click a stone to touch it and
  // click it again to let go, so you can touch 1, 2, 3 or all 4 at the same time.
  // An experiment can react with onTouch(stone, on, L), and everything else hears the "touch" event.
  L.touchedPx = () => L.stonesPx().filter(s => s.touched);
  L.setTouch = (id, on) => {
    if (on === L.touched.has(id)) return;
    on ? L.touched.add(id) : L.touched.delete(id);
    const s = L.stonesPx().find(k => k.id === id);
    if (s && L.cur.onTouch) L.cur.onTouch(s, on, L);
    L.emit("touch", { id, on, count: L.touched.size });
    if (L.paused) render();
  };
  // which keystone is under this point (world pixels), if any: the stone itself plus half its ring
  L.stoneAt = (x, y) => L.stonesPx().find(s => Math.hypot(s.x - x, s.y - y) < s.r + (s.ring - s.r) * 0.5);

  // ----- tiny event system, so the interface can listen to the engine -----
  const handlers = {};
  L.on = (ev, fn) => (handlers[ev] = handlers[ev] || []).push(fn);
  L.emit = (ev, data) => (handlers[ev] || []).forEach(fn => fn(data));

  // a layer: { canvas, sim(), live(ctx)?, reset()?, resize()? }. sim draws into its canvas every frame,
  // live draws things that aren't kept (like the foot glow) straight into the frame.
  L.addLayer = ly => { L.layers.push(ly); if (L.W) sizeLayer(ly); };
  const sizeLayer = ly => { ly.canvas.width = Math.round(L.W * L.q); ly.canvas.height = Math.round(L.H * L.q); if (ly.resize) ly.resize(); };

  // an experiment is an object with: id, name, chapter, about, params, setup(), frame(ctx)
  // and optional: click(x, y), onStep(x, y), overlay(ctx), persist, fade(), stats(), onParam(id)
  L.add = exp => { exp.P = {}; for (const p of exp.params || []) exp.P[p.id] = p.value; L.exps.push(exp); };

  // ----- world size: the floor in pixels -----
  function sizeWorld() {
    const lay = L.layout;
    // 1 m is always 200 world pixels (1 px = 5 mm), so every setting means the same size on
    // a 7 × 3 m floor and on a bigger one. A bigger floor just gets drawn with fewer real pixels (q).
    L.ppm = 200;
    L.W = Math.round(lay.width * L.ppm); L.H = Math.round(lay.depth * L.ppm);
    L.dpr = Math.min(2, window.devicePixelRatio || 1);
    L.q = Math.min(L.dpr, Math.sqrt(4.5e6 / (L.W * L.H)));               // retina sharp, but never huge
    for (const c of [ink, ghost, mix, out]) { c.width = Math.round(L.W * L.q); c.height = Math.round(L.H * L.q); }
    for (const ly of L.layers) sizeLayer(ly);
    glow.width = Math.max(1, Math.round(L.W / 2)); glow.height = Math.max(1, Math.round(L.H / 2));   // half size: cheaper, and it gets blurred anyway
  }
  L.resizeWorld = () => { sizeWorld(); fitCamera(); L.footsteps = []; L.visitors = []; for (const ly of L.layers) if (ly.reset) ly.reset(); L.rebuild(false); L.emit("world"); };

  // ----- camera: fit the artboard in the free space, then apply your zoom and pan -----
  function sizeView() {
    view.width = Math.round(innerWidth * L.dpr); view.height = Math.round(innerHeight * L.dpr);
  }
  // the size of what is shown: the floor, or the screen wall in screen view
  L.artSize = () => {
    if (L.view === "screens") { const s = L.layout.screens; return [(s.count * s.w + (s.count - 1) * s.gap) * L.ppm, s.h * L.ppm]; }
    return [L.W, L.H];
  };
  function fitCamera() {
    const f = L.free, [aw, ah] = L.artSize(), c = L.cam;
    const base = Math.min((f.w - 64) / aw, (f.h - 80) / ah);       // room for the labels around the artboard
    c.scale = Math.max(0.02, base * c.zoom);
    c.ox = f.x + f.w / 2 - aw * c.scale / 2 + c.panX;
    c.oy = f.y + f.h / 2 - ah * c.scale / 2 + c.panY;
  }
  L.fit = () => { L.cam.zoom = 1; L.cam.panX = L.cam.panY = 0; fitCamera(); L.emit("camera"); };
  L.setFree = rect => { L.free = rect; fitCamera(); };
  L.zoomAt = (factor, sx, sy) => {
    const c = L.cam, wx = (sx - c.ox) / c.scale, wy = (sy - c.oy) / c.scale;
    c.zoom = Math.min(20, Math.max(0.1, c.zoom * factor));
    fitCamera();
    c.panX += sx - (c.ox + wx * c.scale); c.panY += sy - (c.oy + wy * c.scale);   // keep the point under the cursor in place
    fitCamera(); L.emit("camera");
  };
  L.pan = (dx, dy) => { L.cam.panX += dx; L.cam.panY += dy; fitCamera(); L.emit("camera"); };
  L.toWorld = (clientX, clientY) => [(clientX - L.cam.ox) / L.cam.scale, (clientY - L.cam.oy) / L.cam.scale];
  L.toScreen = (x, y) => [L.cam.ox + x * L.cam.scale, L.cam.oy + y * L.cam.scale];

  // start the current experiment again. With fade, the old picture dissolves over ~1.5 s.
  L.rebuild = (fade = true) => {
    hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.clearRect(0, 0, ghost.width, ghost.height);
    if (fade) { hctx.drawImage(ink, 0, 0); L.ghostA = 1; } else L.ghostA = 0;
    ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.clearRect(0, 0, ink.width, ink.height);
    L.frame = 0;
    L.cur.setup(L);
    if (L.paused) render();
  };

  L.choose = i => {
    L.cur = L.exps[i];
    localStorage.setItem("noc-lab-exp", String(i));
    L.rebuild(true);
    L.emit("exp", L.cur);
  };

  // change one setting. store is exp.P, L.look, a filter's settings or part of the layout.
  L.setParam = (store, p, value) => {
    store[p.id] = value;
    if (store === L.cur.P) {
      if (p.kind === "rebuild") L.rebuild(true);
      else if (L.cur.onParam) L.cur.onParam(p.id, L);
    }
    if (L.paused) render();
    L.emit("param", { store, p, value });
  };

  // ----- footsteps: your mouse, or simulated visitors, walking through the interaction zone -----
  let lastStep = null, stepSide = 1;
  L.addStep = (x, y, heading) => {
    const s = { x, y, h: heading, t: L.time };
    L.footsteps.push(s);
    if (L.footsteps.length > 400) L.footsteps.shift();
    if (L.cur.onStep && !(L.trails && L.trails.own === false)) L.cur.onStep(x, y, L);   // footsteps.js can switch this off
    L.emit("step", s);
  };
  // a walker leaves a step every "stride" metres, a bit to the left, then a bit to the right
  function walk(w, x, y) {
    if (!w.last) { w.last = [x, y]; return; }
    const dx = x - w.last[0], dy = y - w.last[1], d = Math.hypot(dx, dy);
    if (d < L.m(L.layout.stride)) return;
    const h = Math.atan2(dy, dx), off = L.m(0.09) * (w.side = -(w.side || 1));
    const sx = x - Math.sin(h) * off, sy = y + Math.cos(h) * off;
    if (L.inZone(sx, sy, "interaction")) L.addStep(sx, sy, h);
    w.last = [x, y];
  }
  const mouseWalker = {};
  // visitors walk along the long side of the floor (left to right on 7 × 3 m, top to bottom
  // when the floor is deeper than it is wide), sway a little, avoid the stones and stop at some
  function updateVisitors() {
    const lay = L.layout, V = L.visitors, along = lay.width >= lay.depth ? "x" : "y", len = along === "x" ? L.W : L.H;
    while (V.length < lay.visitors) V.push(newVisitor(V.length ? rand(len) : 0));
    if (V.length > lay.visitors) V.length = lay.visitors;
    const speed = L.m(lay.walkSpeed) / 60, stones = L.stonesPx();
    for (const v of V) {
      if (v.pause > 0) { v.pause -= 1 / 60; continue; }
      const sway = Math.sin(L.time * 0.7 + v.seed) * 0.35;
      v.h = (along === "x" ? 0 : Math.PI / 2) + sway;
      const across = along === "x" ? v.y : v.x;
      let ax = Math.cos(v.h), ay = Math.sin(v.h);
      if (along === "x") ay += (v.lane - across) * 0.004; else ax += (v.lane - across) * 0.004;
      for (const s of stones) {
        const dx = v.x - s.x, dy = v.y - s.y, d = Math.hypot(dx, dy);
        if (d < s.ring + L.m(0.15) && !v.visited.has(s)) { v.visited.add(s); if (Math.random() < 0.6) v.pause = rand(1.5, 4); }
        if (d < s.ring + L.m(0.35) && d > 0) { ax += dx / d * 1.2; ay += dy / d * 1.2; }
      }
      const m = Math.hypot(ax, ay) || 1;
      v.x += ax / m * speed; v.y += ay / m * speed;
      v.h = Math.atan2(ay, ax);
      walk(v, v.x, v.y);
      if ((along === "x" ? v.x : v.y) > len + 20) Object.assign(v, newVisitor(0));
    }
  }
  function newVisitor(at) {
    const lay = L.layout, along = lay.width >= lay.depth ? "x" : "y";
    const lane = L.m(rand(0.35, (along === "x" ? lay.depth : lay.width) - 0.35));
    const v = { seed: rand(100), pause: 0, visited: new Set(), side: 1, last: null, h: 0, lane };
    if (along === "x") { v.x = at - 10; v.y = lane; } else { v.x = lane; v.y = at - 10; }
    return v;
  }

  // ----- one frame: simulate (the experiment draws into the ink), then render -----
  function simulate() {
    const e = L.cur;
    L.time += 1 / 60; L.frame++;          // simulated time, so "Skip ahead" runs exactly like normal frames
    if (L.mouse.inside && !L.editLayout && L.view === "floor") walk(mouseWalker, L.mouse.x, L.mouse.y);
    else mouseWalker.last = null;
    if (L.layout.visitors > 0 || L.visitors.length) updateVisitors();
    // experiments draw in world pixels; q scales that up so lines stay sharp on retina screens
    ictx.setTransform(L.q, 0, 0, L.q, 0, 0);
    ictx.lineCap = "round"; ictx.lineJoin = "round";
    if (!e.persist) ictx.clearRect(0, 0, L.W, L.H);
    else if (e.fade && e.fade() > 0) {
      // slowly erase old trails. A tiny fade every frame leaves grey ghosts (the canvas
      // only has 256 brightness steps, so 0.4% of a dim pixel rounds back to nothing).
      // So we save it up and do a bigger fade every k frames instead: same speed, no ghosts.
      const f = e.fade(), k = Math.max(1, Math.ceil(0.08 / f));
      if (L.frame % k === 0) {
        ictx.globalCompositeOperation = "destination-out";
        ictx.fillStyle = "rgba(0,0,0," + (1 - Math.pow(1 - f, k)) + ")"; ictx.fillRect(0, 0, L.W, L.H);
        ictx.globalCompositeOperation = "source-over";
      }
    }
    e.frame(ictx, L);
    for (const ly of L.layers) ly.sim(L);
    if (L.ghostA > 0) L.ghostA = Math.max(0, L.ghostA - 1 / 90);
    L.mouse.px = L.mouse.x; L.mouse.py = L.mouse.y;
  }

  // the zones as one path (world pixels), used to clip the branches
  function zonePath(ctx) {
    ctx.beginPath();
    for (const z of L.layout.zones) ctx.rect(L.m(z.x), L.m(z.y), L.m(z.w), L.m(z.h));
  }

  // compose the finished frame into "out": black, glow, sharp lines, then the filters
  function compose() {
    let src = ink;
    const clip = L.layout.clip && L.layout.zones.length;
    if (L.ghostA > 0 || clip || L.layers.length) {
      mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.globalAlpha = 1; mctx.globalCompositeOperation = "source-over";
      mctx.clearRect(0, 0, mix.width, mix.height); mctx.drawImage(ink, 0, 0);
      if (L.ghostA > 0) { mctx.globalAlpha = L.ghostA; mctx.drawImage(ghost, 0, 0); mctx.globalAlpha = 1; }
      // the shared layers (footstep trails) sit on top of the experiment, before the glow and the clipping
      for (const ly of L.layers) {
        mctx.drawImage(ly.canvas, 0, 0);
        if (ly.live) { mctx.setTransform(L.q, 0, 0, L.q, 0, 0); ly.live(mctx); mctx.setTransform(1, 0, 0, 1, 0, 0); }
      }
      if (clip) {     // keep only what is inside a zone
        mctx.setTransform(L.q, 0, 0, L.q, 0, 0); mctx.globalCompositeOperation = "destination-in";
        zonePath(mctx); mctx.fillStyle = "#fff"; mctx.fill();
        mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.globalCompositeOperation = "source-over";
      }
      src = mix;
    }
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.globalCompositeOperation = "source-over"; octx.globalAlpha = 1;
    octx.fillStyle = "#000"; octx.fillRect(0, 0, out.width, out.height);
    if (canFilter && L.look.glow > 0) {
      gctx.clearRect(0, 0, glow.width, glow.height);
      gctx.filter = "blur(" + L.look.glowSize * 0.5 + "px)";
      gctx.drawImage(src, 0, 0, glow.width, glow.height);
      gctx.filter = "none";
      octx.globalCompositeOperation = "lighter";
      octx.globalAlpha = Math.min(1, L.look.glow); octx.drawImage(glow, 0, 0, out.width, out.height);
      if (L.look.glow > 1) { octx.globalAlpha = L.look.glow - 1; octx.drawImage(glow, 0, 0, out.width, out.height); }
      octx.globalAlpha = 1;
    }
    octx.drawImage(src, 0, 0);
    octx.globalCompositeOperation = "source-over";
    // the filter stack (filters.js) works on the finished picture, top to bottom
    return L.applyFilters ? L.applyFilters(out) : out;
  }
  L.frameCanvas = () => compose();      // the finished picture (used for snapshots and previews)

  // where each screen of the wall takes its picture from (world pixels)
  L.screenSlices = () => {
    const s = L.layout.screens, n = s.count;
    const z = L.layout.zones.find(z => z.name === s.source);
    const src = z ? [L.m(z.x), L.m(z.y), L.m(z.w), L.m(z.h)] : [0, 0, L.W, L.H];
    const wallW = n * s.w + (n - 1) * s.gap, wallH = s.h;
    // crop the source to the wall's shape (like "cover" in CSS), centred
    let [sx, sy, sw, sh] = src;
    if (sw / sh > wallW / wallH) { const nw = sh * wallW / wallH; sx += (sw - nw) / 2; sw = nw; }
    else { const nh = sw * wallH / wallW; sy += (sh - nh) / 2; sh = nh; }
    const slices = [];
    for (let i = 0; i < n; i++) {
      const wx = i * (s.w + s.gap);                                  // where screen i sits on the wall (m)
      const from = s.gaps === "Hide content" ? wx / wallW : i / n;  // hide: gaps swallow content. squeeze: no gaps
      const to = s.gaps === "Hide content" ? (wx + s.w) / wallW : (i + 1) / n;
      slices.push({ src: [sx + from * sw, sy, (to - from) * sw, sh], wall: [wx * L.ppm, 0, s.w * L.ppm, s.h * L.ppm] });
    }
    return { slices, crop: [sx, sy, sw, sh] };
  };

  function render() {
    const pic = compose(), c = L.cam, r = pic.width / L.W;
    vctx.setTransform(1, 0, 0, 1, 0, 0);
    vctx.clearRect(0, 0, view.width, view.height);
    vctx.setTransform(L.dpr * c.scale, 0, 0, L.dpr * c.scale, L.dpr * c.ox, L.dpr * c.oy);
    vctx.imageSmoothingEnabled = c.scale * L.dpr < r * 1.5;   // zoomed far in: show crisp pixels
    if (L.view === "screens") {
      for (const sl of L.screenSlices().slices) {
        const [sx, sy, sw, sh] = sl.src, [wx, wy, ww, wh] = sl.wall;
        vctx.fillStyle = "#000"; vctx.fillRect(wx, wy, ww, wh);
        vctx.drawImage(pic, sx * r, sy * r, sw * r, sh * r, wx, wy, ww, wh);
      }
    } else {
      vctx.drawImage(pic, 0, 0, L.W, L.H);
      if (L.cur.overlay) L.cur.overlay(vctx, L);
    }
    vctx.imageSmoothingEnabled = true;
    L.emit("overlay", vctx);          // the interface draws the layout, grid, footsteps and handles on top
  }
  L.render = () => render();

  let fpsT = 0, fpsN = 0;
  function loop(now) {
    if (!L.paused) { simulate(); render(); }
    fpsN++;
    if (now - fpsT > 500) { L.fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsT = now; fpsN = 0; }
    L.emit("tick");
    requestAnimationFrame(loop);
  }

  // run n frames in one go without showing them ("Skip ahead"), or one frame while paused ("Step")
  L.skip = n => { for (let i = 0; i < n; i++) simulate(); render(); };
  L.togglePause = () => { L.paused = !L.paused; L.emit("pause", L.paused); };
  L.setView = v => { L.view = v; L.fit(); render(); L.emit("view", v); };

  // the picture as it would go to the output: the floor, or the whole screen wall
  L.outputCanvas = () => {
    const pic = compose(), r = pic.width / L.W;
    if (L.view !== "screens") return pic;
    const [aw, ah] = L.artSize(), c = mk();
    c.width = Math.round(aw * r); c.height = Math.round(ah * r);
    const x = c.getContext("2d"); x.fillStyle = "#111"; x.fillRect(0, 0, c.width, c.height);
    for (const sl of L.screenSlices().slices) {
      const [sx, sy, sw, sh] = sl.src, [wx, wy, ww, wh] = sl.wall;
      x.drawImage(pic, sx * r, sy * r, sw * r, sh * r, wx * r, wy * r, ww * r, wh * r);
    }
    return c;
  };
  // save what you see as a PNG (filters included, layout lines left out)
  L.download = (canvas, name) => canvas.toBlob(b => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, "image/png");
  L.snapshot = () => L.download(L.outputCanvas(), "noc-lab-" + L.cur.id + "-" + (L.view === "screens" ? "screens-" : "") + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".png");

  // ----- start: called by the interface (App.jsx) at startup -----
  L.start = canvas => {
    view = canvas; vctx = view.getContext("2d");
    L.viewEl = view;
    view.addEventListener("pointermove", ev => {
      [L.mouse.x, L.mouse.y] = L.toWorld(ev.clientX, ev.clientY);
      L.mouse.inside = L.mouse.x >= 0 && L.mouse.x <= L.W && L.mouse.y >= 0 && L.mouse.y <= L.H;
    });
    view.addEventListener("pointerleave", () => { L.mouse.inside = false; L.mouse.x = L.mouse.y = -9999; });
    view.addEventListener("pointerdown", ev => {
      if (ev.button !== 0 || L.editLayout || L.view !== "floor" || L.spaceDown) return;
      L.mouse.down = true;
      const [x, y] = L.toWorld(ev.clientX, ev.clientY);
      if (x < 0 || y < 0 || x > L.W || y > L.H) return;
      const st = L.stoneAt(x, y);
      if (st) { L.setTouch(st.id, !st.touched); return; }       // a click on a keystone touches it (or lets go)
      if (L.cur.click) { L.cur.click(x, y, L); if (L.paused) render(); }
    });
    window.addEventListener("pointerup", () => { L.mouse.down = false; });
    window.addEventListener("resize", () => { sizeView(); L.emit("resize"); fitCamera(); render(); });

    sizeWorld(); sizeView(); fitCamera();
    const saved = +(localStorage.getItem("noc-lab-exp") || 0);
    L.choose(saved < L.exps.length ? saved : 0);
    requestAnimationFrame(loop);
  };

  return L;
})();

export { LAB, Vec, noise, rand, randSign, angleDiff, buildTree };
