// footsteps.js: what happens under people's feet, in every experiment.
//
// This is how the interaction zone works in the real installation. Every footstep warms up
// the floor and lets out a swarm of particles. The particles split up over the 4 keystones
// (a quarter heads for each one) and drift there through a flow field, so they fan out
// toward all the stones at once. Each particle gets its own range, so most of them give up
// halfway and now and then one makes it all the way to its stone.
//
// We don't draw the particles themselves. They leave heat behind in a heat field (field.js),
// and the field spreads and cools, so what you see is warm paths that blur out and fade:
// a heatmap of where people walked, drawn as a glow, as contour lines or as dither dots.
//
// When the current experiment has a field of its own (the slime mould does), the particles
// also drop their heat in there, so the footsteps literally feed that experiment.
//
// Where it comes from:
//   flow field following, Nature of Code ch 5 (example 5.4, also in Hohnik/noc-examples-pygame):
//     every spot on the floor has a direction, and particles steer along it. Our field is curl
//     noise (it swirls but never bunches up) mixed with the pull toward the particle's stone.
//   seek, ch 5 (5.1, 5.2): the pull toward the stone starts weak and gets stronger the further
//     the particle got, so the paths curve instead of going straight at the stone.
//   the heat field: the trail map from Physarum (jasonwebb/morphogenesis-resources).
// For TouchDesigner: particles = a POP system that samples a noise TOP, heat = a feedback TOP.
import { LAB as L, rand, noise, angleDiff } from "./core.js";
import { Field, FIELD_MODES, FIELD_MODE_HINT } from "./field.js";

const G = "Footstep trails";
export const TRAIL_PARAMS = [
  { id: "on", label: "Trails from footsteps", type: "toggle", value: true, group: G, hint: "Every footstep in the interaction zone warms up the floor and sends heat toward all 4 keystones. Works in every experiment." },
  { id: "own", label: "Experiment's own step reaction", type: "toggle", value: true, group: G, hint: "Each experiment also has its own way of reacting to a step (planting a tree, scaring the flock...). Turn this off to only see the trails." },
  { id: "count", label: "Particles per step", min: 4, max: 200, step: 2, value: 60, group: G, hint: "How many particles one footstep lets out. They split up evenly over the keystones." },
  { id: "reach", label: "Reach", min: 0.1, max: 1.5, step: 0.05, value: 0.6, group: G, hint: "How far the particles get, as a part of the way to their stone. Every particle picks its own range below this." },
  { id: "lucky", label: "Trails that make it", min: 0, max: 1, step: 0.01, value: 0.08, group: G, hint: "The chance that a particle keeps going until it reaches its stone." },
  { id: "speed", label: "Speed", min: 0.1, max: 3, step: 0.05, value: 0.8, unit: " m/s", group: G, hint: "How fast the particles travel, in metres per second." },
  { id: "curve", label: "Wander", min: 0, max: 2, step: 0.05, value: 1, group: G, hint: "How much the particles swirl along the flow field before they find their stone. 0 goes straight at it." },
  { id: "heat", label: "Heat", min: 0.05, max: 3, step: 0.05, value: 0.5, group: G, hint: "How much heat a particle leaves behind every step it takes." },
  { id: "spread", label: "Spread", min: 0, max: 1, step: 0.05, value: 0.3, group: G, hint: "How fast the heat spreads out to the cells around it. 0 keeps thin sharp paths, 1 blurs them into clouds." },
  { id: "life", label: "Fade time", min: 1, max: 30, step: 0.5, value: 6, unit: " s", group: G, hint: "How long the heat takes to cool down, in seconds." },
  { id: "mode", label: "Drawn as", type: "select", options: FIELD_MODES, value: "glow", group: G, hint: FIELD_MODE_HINT },
  { id: "gain", label: "Brightness", min: 0.1, max: 6, step: 0.1, value: 1.5, group: G, hint: "How bright the heat is drawn. Higher makes weak heat show up too." },
  { id: "levels", label: "Contour lines", min: 2, max: 16, step: 1, value: 6, group: G, hint: "How many lines of equal heat you get when it's drawn as contour lines." },
  { id: "dots", label: "Show the particles", type: "toggle", value: false, group: G, hint: "Also draw the particles themselves as tiny dots." },
  { id: "ripple", label: "Foot ripple", min: 0, max: 1.5, step: 0.05, value: 0.5, group: G, hint: "A thin ring that runs outward from the foot when it lands. 0 turns it off." }
];
L.TRAIL_PARAMS = TRAIL_PARAMS;
L.trails = {};
for (const p of TRAIL_PARAMS) L.trails[p.id] = p.value;

const layer = document.createElement("canvas"), ctx = layer.getContext("2d");
const field = new Field(4);                               // 4 world px = 2 cm per cell
let parts = [], rings = [];

// the experiment's own field if it has one (the slime mould), which gets fed too
const other = () => (L.cur && L.cur.field) ? [L.cur.field, L.cur.fieldGain || 1] : [null, 0];

// ---------- a footstep ----------
L.on("step", s => {
  const T = L.trails;
  if (!T.on) return;
  rings.push({ x: s.x, y: s.y, t: L.time });
  const [O, g] = other();
  field.splat(s.x, s.y, L.m(0.12), T.heat * 4);            // the foot itself warms up
  if (O) O.splat(s.x, s.y, L.m(0.12), T.heat * 4 * g);
  if (parts.length > 6000) return;                        // a crowded floor: skip the particles, keep the warm spot
  const stones = L.stonesPx(), n = Math.round(T.count);
  for (let i = 0; i < n; i++) {
    const k = stones.length ? stones[i % stones.length] : null;
    const to = k ? Math.atan2(k.y - s.y, k.x - s.x) : rand(Math.PI * 2);
    const dist = k ? Math.hypot(k.x - s.x, k.y - s.y) : L.m(1);
    const lucky = k && Math.random() < T.lucky;
    parts.push({
      x: s.x + rand(-1, 1) * L.m(0.06), y: s.y + rand(-1, 1) * L.m(0.06),
      h: to + rand(-1, 1) * 1.3 * T.curve, stone: k,
      limit: lucky ? dist * 2.5 : dist * rand(0.1, 0.8) * T.reach,   // a lucky one has enough range to arrive
      go: 0, v: rand(0.7, 1.2), z: rand(100)
    });
  }
});

// ---------- every frame ----------
function sim() {
  const T = L.trails, [O, g] = other(), step = L.m(T.speed) / 60, k = 0.004, z = L.time * 0.04;
  for (const p of parts) {
    const t = Math.min(1, p.go / p.limit);
    // the flow field: curl noise, the sideways slope of a noise hill, so it swirls without bunching up
    const x = p.x * k, y = p.y * k, e = 0.5;
    const dy = noise(x, y + e * k, z) - noise(x, y - e * k, z), dx = noise(x + e * k, y, z) - noise(x - e * k, y, z);
    p.h += angleDiff(Math.atan2(-dx, dy), p.h) * 0.05 * T.curve;
    if (p.stone) {
      const sx = p.stone.x - p.x, sy = p.stone.y - p.y;
      if (Math.hypot(sx, sy) < p.stone.ring) { p.dead = true; continue; }
      p.h += angleDiff(Math.atan2(sy, sx), p.h) * Math.min(1, (0.01 + 0.12 * t * t) * 3);   // seek, weak at first
    }
    const s = step * p.v;
    p.x += Math.cos(p.h) * s; p.y += Math.sin(p.h) * s; p.go += s;
    const v = T.heat * (1 - 0.6 * t);
    field.add(p.x, p.y, v);
    if (O) O.add(p.x, p.y, v * g);
    if (p.go >= p.limit || p.x < 0 || p.y < 0 || p.x > L.W || p.y > L.H) p.dead = true;
  }
  parts = parts.filter(p => !p.dead);
  rings = rings.filter(r => L.time - r.t < 1.6);

  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, layer.width, layer.height);
  ctx.setTransform(L.q, 0, 0, L.q, 0, 0);
  if (field.max > 1e-3 || parts.length) {
    field.step(T.spread, 1 - Math.pow(0.03, 1 / (60 * T.life)));   // down to 3% after "Fade time"
    field.draw(ctx, L, T.mode, T.gain, T.levels);
  }
  if (T.dots && parts.length) {
    ctx.fillStyle = L.white(0.7);
    const r = 0.8 * L.look.weight;
    for (const p of parts) ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }
}

// the ripple is drawn fresh every frame, straight into the picture
function live(c) {
  const a0 = L.trails.ripple;
  if (a0 <= 0 || !rings.length) return;
  c.lineWidth = 1.2 * L.look.weight;
  for (const r of rings) {
    const t = (L.time - r.t) / 1.6, e = 1 - Math.pow(1 - t, 3);
    c.strokeStyle = L.white(0.4 * a0 * (1 - t));
    c.beginPath(); c.arc(r.x, r.y, L.m(0.06 + 0.4 * e), 0, Math.PI * 2); c.stroke();
  }
}

function reset() { parts = []; rings = []; field.clear(); }

L.addLayer({ canvas: layer, sim, live, reset, resize: () => field.resize(L.W, L.H), stats: () => parts.length ? parts.length + " trail particles" : "" });
