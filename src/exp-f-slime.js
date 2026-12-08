// Experiment f: a slime mould network (Physarum) that lives in the main canvas.
//
// This is the ambient pattern of the installation: it runs on its own, and new imagery
// only forms when someone touches the keystones.
//
// How it works (Jeff Jones 2010, made popular by Sage Jenson, explained step by step in
// jasonwebb/morphogenesis-resources):
//   - The floor is a heat field (field.js): one number per cell, the strength of the trail.
//   - Thousands of tiny agents walk around. Each one has three sensors in front of it
//     (left, middle, right). It turns toward the sensor that smells the most trail.
//   - Every step it drops a bit of trail itself. The trail spreads out and fades.
//   So agents follow each other's trails, the trails get stronger where many walk,
//   and a network of veins forms by itself and keeps slowly rewiring. Nobody draws it.
//   - Two things keep it from collapsing into one fat loop after a while: an agent can't step
//     into a cell where another agent already stands (Jones' original rule, so veins can only
//     get so thick), and a few agents get dropped somewhere new every second ("Renewal").
// Book: chapter 5 (Autonomous Agents). Every agent is a very simple vehicle that only
// steers by what it senses, like Braitenberg's vehicles at the start of that chapter.
//
// The keystones:
//   0 touched  the network wanders on its own
//   1 touched  that stone becomes food: agents close by rush in, and keep steering toward it, so the
//              veins around it turn into rays. It also gives off scent (a scent map the agents smell
//              but we never draw), and agents near it drop more trail, so that part glows brighter.
//   2 touched  scent also runs between the two stones, so a vein grows between them
//              (real slime mould does this: it finds short paths between food, which is how
//              it famously copied the Tokyo rail map, Tero et al. 2010)
//   3 touched  a triangle of veins
//   4 touched  every stone also links to the middle, so it all turns into one network,
//              and the agents get bolder (they look further ahead), so the veins get thicker
//   letting go the agents around that stone scatter, and the network relaxes again
// The more stones are touched, the more energy the agents get (faster, more trail).
// Footsteps feed it too: the footstep trails (footsteps.js) drop their heat into this field.
// For TouchDesigner: agents = a GLSL compute shader (or POPs), the trail = a feedback TOP.
import { LAB, rand, noise, angleDiff } from "./core.js";
import { Field, FIELD_MODES, FIELD_MODE_HINT } from "./field.js";

const TAU = Math.PI * 2;

LAB.add({
  id: "slime",
  liveLayout: true,
  name: "Slime mould network",
  chapter: "Ch 5 · Agents + Physarum",
  about: "Thousands of tiny agents follow each other's trails and build a network of veins that keeps rewiring itself. Click a keystone to touch it: it becomes food. Touch 2, 3 or 4 stones and veins grow between them. Footsteps feed the network too.",
  persist: false,
  params: [
    { id: "count", label: "Agents", min: 2000, max: 80000, step: 1000, value: 30000, group: "Agents", kind: "rebuild", hint: "How many agents walk around. More agents give fuller, brighter veins (and cost more)." },
    { id: "detail", label: "Cell size", min: 0.8, max: 3, step: 0.1, value: 1, unit: " cm", group: "Agents", kind: "rebuild", hint: "The size of one cell of the trail field. Smaller gives finer veins but costs more." },
    { id: "speed", label: "Speed", min: 0.2, max: 3, step: 0.05, value: 0.6, unit: " m/s", group: "Agents", hint: "How fast an agent walks." },
    { id: "sensorAngle", label: "Sensor angle", min: 5, max: 90, step: 1, value: 45, unit: "°", group: "Agents", hint: "How far left and right the side sensors point. Small angles give long straight veins, big angles give a tight mesh." },
    { id: "turnAngle", label: "Turn angle", min: 5, max: 90, step: 1, value: 45, unit: "°", group: "Agents", hint: "How sharply an agent turns toward the strongest smell." },
    { id: "sensorDist", label: "Sensor distance", min: 2, max: 40, step: 0.5, value: 9, unit: " cm", group: "Agents", hint: "How far ahead an agent smells. Far gives big loose cells, close gives a fine lace." },
    { id: "jitter", label: "Jitter", min: 0, max: 0.5, step: 0.01, value: 0.05, group: "Agents", hint: "A little randomness in every turn, so the network never freezes." },
    { id: "crowd", label: "One agent per cell", type: "toggle", value: true, group: "Agents", hint: "An agent can't step into a cell where another one stands (it turns somewhere else instead). That keeps the veins thin and the network from collapsing into one big loop." },
    { id: "renew", label: "Renewal", min: 0, max: 5, step: 0.1, value: 1, unit: " %/s", group: "Agents", hint: "Every second this part of the agents gets dropped at a random spot, so new veins keep forming and the pattern stays alive." },
    { id: "deposit", label: "Trail per step", min: 0.5, max: 20, step: 0.5, value: 5, group: "Trail", hint: "How much trail an agent drops every step." },
    { id: "decay", label: "Fade", min: 0.01, max: 0.3, step: 0.005, value: 0.1, group: "Trail", hint: "How much of the trail fades every frame. Low keeps old veins around longer." },
    { id: "spread", label: "Spread", min: 0, max: 1, step: 0.05, value: 1, group: "Trail", hint: "How much the trail spreads to the cells around it every frame." },
    { id: "mode", label: "Drawn as", type: "select", options: FIELD_MODES, value: "glow", group: "Look", hint: FIELD_MODE_HINT },
    { id: "gain", label: "Brightness", min: 0.002, max: 0.2, step: 0.002, value: 0.03, group: "Look", hint: "How bright the trail is drawn. Higher makes thin veins show up too." },
    { id: "levels", label: "Contour lines", min: 2, max: 16, step: 1, value: 6, group: "Look", hint: "How many lines of equal trail you get when it's drawn as contour lines." },
    { id: "food", label: "Food on a touched stone", min: 0, max: 150, step: 1, value: 60, group: "Touching the stones", hint: "How strong the scent is around a stone while someone touches it." },
    { id: "pull", label: "Pull toward a touched stone", min: 0, max: 0.6, step: 0.01, value: 0.15, group: "Touching the stones", hint: "Agents close to a touched stone steer toward it. They bump into it and go out again, so the veins around it turn into rays." },
    { id: "pullReach", label: "Pull reach", min: 0.2, max: 3, step: 0.05, value: 1.1, unit: " m", group: "Touching the stones", hint: "From how far away (in metres) a touched stone pulls." },
    { id: "halo", label: "Halo", min: 0, max: 4, step: 0.1, value: 1.5, group: "Touching the stones", hint: "How much brighter the network gets right around a touched stone." },
    { id: "waves", label: "Pulse rings", min: 0, max: 4, step: 0.1, value: 2, group: "Touching the stones", hint: "Rings of light that keep running outward from a touched stone through the veins, like a signal. With all 4 stones touched they pulse together." },
    { id: "linkGlow", label: "Path glow", min: 0, max: 4, step: 0.1, value: 1.5, group: "Touching the stones", hint: "How much the veins between touched stones light up." },
    { id: "veins", label: "Scent between stones", min: 0, max: 1, step: 0.05, value: 0.35, group: "Touching the stones", hint: "How much scent runs between the touched stones, so veins grow between them. 0 leaves it all to the agents." },
    { id: "rush", label: "Rush in", min: 0, max: 1, step: 0.05, value: 0.6, group: "Touching the stones", hint: "When you touch a stone, this part of the agents around it turns toward it at once (and scatters when you let go)." },
    { id: "energy", label: "Energy per stone", min: 0, max: 1, step: 0.05, value: 0.35, group: "Touching the stones", hint: "Every touched stone makes all agents a bit faster and their trails a bit stronger." },
    { id: "feed", label: "Footsteps feed", min: 0, max: 60, step: 0.5, value: 25, group: "Footsteps", hint: "How strongly the footstep trails feed the network (they drop their heat into its trail field)." }
  ],

  stats() { return this.n + " agents" + (LAB.touched.size ? " · " + LAB.touched.size + " stone" + (LAB.touched.size > 1 ? "s" : "") + " touched" : ""); },

  setup(L) {
    const P = this.P;
    this.field = new Field(L.m(P.detail / 100));
    this.field.resize(L.W, L.H);
    this.fieldGain = P.feed;
    this.makeMask(L);
    this.n = P.count;
    this.x = new Float32Array(this.n); this.y = new Float32Array(this.n); this.h = new Float32Array(this.n);
    this.cool = new Uint8Array(this.n);                                 // frames an agent ignores the pull (after touching a stone)
    this.occ = new Uint16Array(this.field.cols * this.field.rows);     // how many agents stand in each cell
    this.scell = L.m(0.04); this.scols = Math.ceil(L.W / this.scell); this.srows = Math.ceil(L.H / this.scell);
    this.scent = new Float32Array(this.scols * this.srows); this.scentFor = -1;
    this.ridge = new Float32Array(this.scent.length); this.light = new Float32Array(this.scent.length);
    this.touchT = {}; this.syncT = 0;
    for (let k = 0; k < this.n; k++) { this.place(k, L); this.occ[this.cellOf(k)]++; }
  },

  // where agents may walk: the main canvas zones, but not on the stones themselves
  makeMask(L) {
    const F = this.field, c = F.cell, zs = L.zonesOf("canvas").length ? L.zonesOf("canvas") : [{ x: 0, y: 0, w: L.u(L.W), h: L.u(L.H) }];
    const m = this.mask = new Uint8Array(F.cols * F.rows), stones = L.stonesPx();
    for (let j = 0; j < F.rows; j++) for (let i = 0; i < F.cols; i++) {
      const x = (i + 0.5) * c, y = (j + 0.5) * c;
      if (!zs.some(z => x >= L.m(z.x) && x <= L.m(z.x + z.w) && y >= L.m(z.y) && y <= L.m(z.y + z.h))) continue;
      if (stones.some(s => Math.hypot(s.x - x, s.y - y) < s.r)) continue;
      m[j * F.cols + i] = 1;
    }
  },
  cellOf(k) { const F = this.field; return ((this.y[k] / F.cell) | 0) * F.cols + ((this.x[k] / F.cell) | 0); },
  place(k, L) {
    const F = this.field;
    for (let tries = 0; tries < 50; tries++) {
      const x = rand(L.W), y = rand(L.H), i = (x / F.cell) | 0, j = (y / F.cell) | 0;
      if (this.mask[j * F.cols + i]) { this.x[k] = x; this.y[k] = y; this.h[k] = rand(TAU); return; }
    }
    this.x[k] = L.W * 0.66; this.y[k] = L.H * 0.5; this.h[k] = rand(TAU);
  },

  // The scent map: what the agents smell on top of the trail, but never drawn, so you only see
  // how the network reacts to it. It's a coarse grid (4 cm cells) worked out from scratch:
  //   around every touched stone: a wide soft hill of scent, so the network leans toward it
  //   between touched stones: a narrow ridge along a slowly meandering line, so a vein grows there
  makeScent(L, touched) {
    const P = this.P, sc = this.scent, cell = this.scell, nT = touched.length;
    this.scentFor = nT;
    sc.fill(0); this.ridge.fill(0);
    if (!nT) return;
    const links = [];
    if (nT >= 2 && P.veins > 0) {
      for (let i = 0; i < nT; i++) for (let j = i + 1; j < nT; j++) links.push([touched[i], touched[j]]);
      if (nT === 4) {                                     // all four: every stone also links to the middle
        const mid = { x: touched.reduce((s, k) => s + k.x, 0) / 4, y: touched.reduce((s, k) => s + k.y, 0) / 4 };
        for (const k of touched) links.push([k, mid]);
      }
    }
    // each link becomes a polyline of 12 pieces that bends with slow noise
    const lines = links.map(([p, q], li) => {
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = -(q.y - p.y) / len, ny = (q.x - p.x) / len, pts = [];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12, bend = (noise(t * 2.5, li * 3.1, L.time * 0.08) - 0.5) * L.m(0.8) * Math.sin(Math.PI * t);
        pts.push([p.x + (q.x - p.x) * t + nx * bend, p.y + (q.y - p.y) * t + ny * bend]);
      }
      return pts;
    });
    const hill = L.m(0.7), ridge = L.m(0.07), vein = P.food * P.veins * 2;
    for (let j = 0; j < this.srows; j++) for (let i = 0; i < this.scols; i++) {
      const x = (i + 0.5) * cell, y = (j + 0.5) * cell;
      let v = 0, ridgeSum = 0;
      for (const s of touched) v += P.food * Math.exp(-Math.hypot(s.x - x, s.y - y) / hill);
      for (const pts of lines) {
        let best = Infinity;
        for (let k = 1; k < pts.length; k++) {           // distance to the closest piece of the line
          const [ax, ay] = pts[k - 1], [bx, by] = pts[k], dx = bx - ax, dy = by - ay;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
          best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
        }
        v += vein * Math.exp(-best / ridge); ridgeSum += Math.exp(-best / ridge);
      }
      sc[j * this.scols + i] = v;
      this.ridge[j * this.scols + i] = Math.min(1, ridgeSum);
    }
  },

  // The light map: it doesn't change where the veins are, only how bright they're drawn, so a touch
  // shows up right away (the network itself needs a few seconds to rewire):
  //   a soft halo around every touched stone, plus rings of light that keep running outward from it,
  //   like a signal travelling through the mycelium. With 4 stones the rings all pulse together.
  //   the paths between touched stones light up too.
  makeLight(L, touched) {
    const P = this.P, lt = this.light, cell = this.scell, nT = touched.length;
    if (!nT) return;
    const speed = L.m(1.2), period = 1.6, w = L.m(0.12), sync = nT === 4;
    const rings = touched.map(s => ((L.time - (sync ? this.syncT : this.touchT[s.id] || 0)) % period) * speed);
    for (let j = 0, k = 0; j < this.srows; j++) for (let i = 0; i < this.scols; i++, k++) {
      const x = (i + 0.5) * cell, y = (j + 0.5) * cell;
      let v = 1 + this.ridge[k] * P.linkGlow;
      for (let q = 0; q < nT; q++) {
        const d = Math.hypot(touched[q].x - x, touched[q].y - y), dr = (d - rings[q]) / w;
        v += P.halo * Math.exp(-d / L.m(0.45)) + P.waves * (sync ? 1.5 : 1) * Math.exp(-dr * dr) * Math.exp(-d / L.m(1.6));
      }
      lt[k] = v;
    }
  },

  onParam(id) { if (id === "feed") this.fieldGain = this.P.feed; },

  // touching: the agents around the stone rush in, letting go: they scatter
  onTouch(s, on, L) {
    this.touchT[s.id] = L.time;
    if (L.touched.size === 4) this.syncT = L.time;          // all four: start the pulses together
    const R = L.m(1.5), share = this.P.rush;
    for (let k = 0; k < this.n; k++) {
      const dx = s.x - this.x[k], dy = s.y - this.y[k], d = Math.hypot(dx, dy);
      if (d > R || Math.random() > share * (1 - d / R * 0.5)) continue;
      this.h[k] = Math.atan2(dy, dx) + (on ? 0 : Math.PI) + rand(-0.25, 0.25);
    }
  },

  frame(ctx, L) {
    const P = this.P, F = this.field, a = F.a, cols = F.cols, rows = F.rows, c = F.cell, m = this.mask;
    if (L.frame % 30 === 0) this.makeMask(L);             // the zones or stones may have moved
    const touched = L.touchedPx(), nT = touched.length;
    const e = 1 + P.energy * nT;                          // more stones touched, more energy
    const SA = P.sensorAngle * Math.PI / 180, RA = P.turnAngle * Math.PI / 180;
    const SO = L.m(P.sensorDist / 100) * (nT === 4 ? 1.5 : 1), SS = L.m(P.speed) / 60 * Math.sqrt(e), dep = P.deposit * e;
    // what an agent smells at (x, y): outside its area counts as "nothing", so it turns back
    const smell = (x, y) => {
      const i = (x / c) | 0, j = (y / c) | 0;
      if (i < 0 || j < 0 || i >= cols || j >= rows) return -1;
      const k = j * cols + i;
      if (!m[k]) return -1;
      return sw ? a[k] + sc[Math.min(srows - 1, (y / scell) | 0) * scols + Math.min(scols - 1, (x / scell) | 0)] : a[k];
    };

    // ---- the scent of the touched stones (worked out every few frames, see makeScent) ----
    if (L.frame % 24 === 0 || this.scentFor !== nT) this.makeScent(L, touched);   // the meander is slow, so every 24 frames is plenty
    const sc = this.scent, scell = this.scell, scols = this.scols, srows = this.srows, sw = nT ? 1 : 0, boost = 1.5 / (P.food || 1);

    // ---- the agents: sense, turn, move, drop trail ----
    const X = this.x, Y = this.y, H = this.h, cool = this.cool, occ = this.occ, crowd = P.crowd, pullR2 = L.m(P.pullReach) ** 2;
    // renewal: a few agents start over somewhere else
    const nNew = Math.floor(this.n * P.renew / 100 / 60 + Math.random());
    for (let q = 0; q < nNew; q++) { const k = Math.floor(rand(this.n)); occ[this.cellOf(k)]--; this.place(k, L); occ[this.cellOf(k)]++; }
    for (let k = 0; k < this.n; k++) {
      let x = X[k], y = Y[k], h = H[k];
      const f = smell(x + Math.cos(h) * SO, y + Math.sin(h) * SO);
      const l = smell(x + Math.cos(h - SA) * SO, y + Math.sin(h - SA) * SO);
      const r = smell(x + Math.cos(h + SA) * SO, y + Math.sin(h + SA) * SO);
      if (f > l && f > r) { /* straight on */ }
      else if (f < l && f < r) h += Math.random() < 0.5 ? -RA : RA;
      else if (l < r) h += RA;
      else if (r < l) h -= RA;
      h += (Math.random() - 0.5) * P.jitter * 2;
      // close to a touched stone an agent also steers toward it (seek, ch 5). They bump into the stone,
      // turn around and go out again, so the veins around it line up like rays.
      // An agent that just touched the stone ("cool" > 0) runs straight out for a while before it can be pulled again.
      if (cool[k]) cool[k]--;
      else for (let q = 0; q < nT; q++) {
        const s = touched[q], dx = s.x - x, dy = s.y - y, d2 = dx * dx + dy * dy;
        if (d2 < pullR2) h += angleDiff(Math.atan2(dy, dx), h) * P.pull * (1 - Math.sqrt(d2 / pullR2));
      }
      const nx = x + Math.cos(h) * SS, ny = y + Math.sin(h) * SS;
      const i = (nx / c) | 0, j = (ny / c) | 0;
      if (i < 0 || j < 0 || i >= cols || j >= rows || !m[j * cols + i]) {
        // bump. Into a touched stone: bounce straight out, like a ray. Into anything else: turn around.
        let out = null;
        for (let q = 0; q < nT; q++) { const s = touched[q]; if ((s.x - nx) ** 2 + (s.y - ny) ** 2 < s.ring * s.ring) out = s; }
        if (out) { H[k] = Math.atan2(y - out.y, x - out.x) + rand(-0.3, 0.3); cool[k] = 45; }
        else H[k] = h + Math.PI + rand(-0.5, 0.5);
        continue;
      }
      const from = ((y / c) | 0) * cols + ((x / c) | 0), to = j * cols + i;
      if (crowd && to !== from && occ[to]) { H[k] = rand(TAU); continue; }   // somebody's there: pick a new direction (Jones)
      occ[from]--; occ[to]++;
      X[k] = nx; Y[k] = ny; H[k] = h;
      // near a touched stone (and along the scent between stones) agents drop more trail, so the veins there glow brighter
      a[to] += sw ? dep * (1 + sc[Math.min(srows - 1, (ny / scell) | 0) * scols + Math.min(scols - 1, (nx / scell) | 0)] * boost) : dep;
    }

    F.step(P.spread, P.decay);
    this.makeLight(L, touched);
    F.draw(ctx, L, P.mode, P.gain, P.levels, 1, nT ? { arr: this.light, cols: this.scols, cell: this.scell } : null);
  }
});
