// persist.js: the whole state as one object, so it can be saved, exported and loaded again.
// It holds every experiment's settings, the look, the footstep trails, the filter stack and the layout.
import { LAB as L } from "../core.js";
import { touchValues, touchFilters, touchLayout, touchPresets, setSelZone, setSelStone } from "./state.js";

const clone = o => JSON.parse(JSON.stringify(o));

let uid = 1;
export function newFilter(type, P, on = true) {
  const def = L.FILTERS[type], f = { uid: uid++, type, on, P: {} };
  for (const p of def.params) f.P[p.id] = P && p.id in P ? P[p.id] : p.value;
  return f;
}

export function fullState() {
  const experiments = {};
  for (const e of L.exps) experiments[e.id] = Object.assign({}, e.P);
  return { app: "noc-lab", version: 3, current: L.cur ? L.cur.id : null, experiments, look: Object.assign({}, L.look), trails: Object.assign({}, L.trails),
           filters: L.filters.map(f => ({ type: f.type, on: f.on, P: Object.assign({}, f.P) })), layout: clone(L.layout) };
}

// copy only settings we know, so an old file with renamed settings can't break anything
export function applyState(st, rebuild = true) {
  for (const e of L.exps) { const src = st.experiments && st.experiments[e.id]; if (src) for (const p of e.params) if (p.id in src) e.P[p.id] = src[p.id]; }
  if (st.look) for (const p of L.LOOK_PARAMS) if (p.id in st.look) L.look[p.id] = st.look[p.id];
  if (st.trails) for (const p of L.TRAIL_PARAMS) if (p.id in st.trails) L.trails[p.id] = st.trails[p.id];
  if (Array.isArray(st.filters)) L.filters = st.filters.filter(f => L.FILTERS[f.type]).map(f => newFilter(f.type, f.P, f.on !== false));
  let resized = false;
  if (st.layout && st.layout.zones) {
    const lay = L.layout, s = clone(st.layout);
    resized = s.width !== lay.width || s.depth !== lay.depth;
    for (const k of Object.keys(lay)) if (k in s && k !== "screens") lay[k] = s[k];
    if (s.screens) Object.assign(lay.screens, s.screens);
    setSelZone(null); setSelStone(null);
  }
  touchValues(); touchFilters(); touchLayout(); touchPresets();
  if (!rebuild) return;
  if (resized) L.resizeWorld();
  const i = L.exps.findIndex(e => e.id === st.current);
  if (i >= 0 && L.exps[i] !== L.cur) L.choose(i); else L.rebuild(true);
}

export function save() {
  clearTimeout(save.t);
  save.t = setTimeout(() => localStorage.setItem("noc-lab-state", JSON.stringify(fullState())), 300);
}

// presets: { expId: [{ name, P, look }] }
export const presets = JSON.parse(localStorage.getItem("noc-lab-presets") || "{}");
export const savePresets = () => { localStorage.setItem("noc-lab-presets", JSON.stringify(presets)); touchPresets(); };
