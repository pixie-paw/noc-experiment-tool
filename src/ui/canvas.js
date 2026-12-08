// canvas.js: what the interface does on the canvas itself.
//
//   - draws the layout on top of the visuals: frame name, size badge, 1 m scale bar, metre grid,
//     footprints, visitors, zones and keystones (the "overlay")
//   - editing zones and keystones by dragging them while the Layout tab is open
//   - zoom and pan with the trackpad, the mouse wheel or Space + drag
import { LAB as L } from "../core.js";
import { selZone, setSelZone, selStone, setSelStone, theme, touchValues, touchLayout } from "./state.js";
import { record } from "./history.js";
import { layoutChanged, stoneIssues } from "./layout.js";
import { m2 } from "./helpers.js";

export const pan = { on: null, spacePanned: false };

// ================= DRAWING THE LAYOUT ON TOP =================
// Drawn in screen pixels so the lines stay 1 px sharp at every zoom level.
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

L.on("overlay", ctx => {
  const c = L.cam, lay = L.layout, dpr = L.dpr, themeText = theme() === "dark" ? "#b3b3b3" : "#757575";
  const X = x => c.ox + x * c.scale, Y = y => c.oy + y * c.scale, S = v => v * c.scale;
  const zSel = selZone(), sSel = selStone();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = "500 11px Inter, system-ui, sans-serif"; ctx.textBaseline = "alphabetic";
  const [aw, ah] = L.artSize();

  // the frame name above the artboard, like Figma's frame labels
  ctx.fillStyle = themeText;
  const title = L.view === "screens"
    ? "Screen wall · " + lay.screens.count + " screens · " + m2(lay.screens.count * lay.screens.w + (lay.screens.count - 1) * lay.screens.gap) + " × " + m2(lay.screens.h) + " m"
    : "Floor · top view";
  ctx.fillText(title, X(0), Y(0) - 8);
  // the size badge under the artboard (blue, like Figma's selection size)
  const size = L.view === "screens" ? m2(aw / L.ppm) + " × " + m2(ah / L.ppm) + " m" : m2(lay.width) + " × " + m2(lay.depth) + " m";
  const tw = ctx.measureText(size).width + 10, bx = X(aw / 2) - tw / 2, by = Y(ah) + 8;
  ctx.fillStyle = "#0d99ff"; roundRect(ctx, bx, by, tw, 18, 3); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.fillText(size, bx + 5, by + 13);
  // scale bar: 1 metre
  const bar = S(L.ppm);
  if (bar > 24) {
    ctx.strokeStyle = themeText; ctx.lineWidth = 1; ctx.beginPath();
    const x0 = Math.round(X(0)) + 0.5, y0 = Math.round(Y(ah) + 17) + 0.5;
    ctx.moveTo(x0, y0 - 4); ctx.lineTo(x0, y0); ctx.lineTo(x0 + bar, y0); ctx.lineTo(x0 + bar, y0 - 4); ctx.stroke();
    ctx.fillStyle = themeText; ctx.fillText("1 m", x0 + bar + 6, y0 + 3);
  }

  if (L.view === "screens") {
    const s = lay.screens;
    ctx.fillStyle = themeText;
    for (let i = 0; i < s.count; i++) ctx.fillText("Screen " + (i + 1), X(i * (s.w + s.gap) * L.ppm) + 6, Y(0) + 16 > Y(ah) ? Y(0) - 8 : Y(0) + 16);
    ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 1;
    for (let i = 0; i < s.count; i++) { const x = X(i * (s.w + s.gap) * L.ppm), w = S(s.w * L.ppm); ctx.strokeRect(Math.round(x) + 0.5, Math.round(Y(0)) + 0.5, Math.round(w) - 1, Math.round(S(ah)) - 1); }
    return;
  }

  ctx.save();
  ctx.beginPath(); ctx.rect(X(0), Y(0), S(L.W), S(L.H)); ctx.clip();
  // metre grid
  if (lay.showGrid) {
    ctx.strokeStyle = "rgba(255,255,255,0.07)"; ctx.lineWidth = 1; ctx.beginPath();
    const half = S(L.ppm) > 140;
    for (let m = 0.5; m < lay.width; m += 0.5) { if (!half && m % 1) continue; const x = Math.round(X(L.m(m))) + 0.5; ctx.moveTo(x, Y(0)); ctx.lineTo(x, Y(L.H)); }
    for (let m = 0.5; m < lay.depth; m += 0.5) { if (!half && m % 1) continue; const y = Math.round(Y(L.m(m))) + 0.5; ctx.moveTo(X(0), y); ctx.lineTo(X(L.W), y); }
    ctx.stroke();
  }
  // footprints and visitors
  if (lay.showSteps) {
    for (const f of L.footsteps) {
      const age = L.time - f.t; if (age > 8 || age < 0) continue;
      ctx.save(); ctx.translate(X(f.x), Y(f.y)); ctx.rotate(f.h);
      ctx.fillStyle = "rgba(255,170,70," + (0.55 * (1 - age / 8)) + ")";
      ctx.beginPath(); ctx.ellipse(0, 0, S(L.m(0.13)), S(L.m(0.05)), 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (const v of L.visitors) {
      ctx.fillStyle = "rgba(255,176,32,0.25)"; ctx.strokeStyle = "rgba(255,176,32,0.9)"; ctx.lineWidth = 1.2;
      ctx.save(); ctx.translate(X(v.x), Y(v.y)); ctx.rotate(v.h);
      ctx.beginPath(); ctx.ellipse(0, 0, S(L.m(0.13)), S(L.m(0.24)), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // shoulders, seen from above
      ctx.beginPath(); ctx.arc(0, 0, S(L.m(0.1)), 0, Math.PI * 2); ctx.stroke();                                         // head
      ctx.restore();
    }
  }
  ctx.restore();

  if (!lay.showLayout && !L.editLayout) return;
  // zones: an outline in their colour, a name tag and (in edit mode) corner handles
  for (const z of lay.zones) {
    const x = X(L.m(z.x)), y = Y(L.m(z.y)), w = S(L.m(z.w)), h = S(L.m(z.h)), sel = L.editLayout && z === zSel;
    if (L.editLayout) { ctx.fillStyle = z.color + (sel ? "22" : "10"); ctx.fillRect(x, y, w, h); }
    ctx.strokeStyle = z.color; ctx.lineWidth = sel ? 2 : 1; ctx.setLineDash(z.kind === "interaction" ? [5, 4] : []);
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
    ctx.setLineDash([]);
    const label = z.name + "  " + m2(z.w) + " × " + m2(z.h) + " m", lw = ctx.measureText(label).width + 10;
    if (lw < w - 4) { ctx.fillStyle = z.color; roundRect(ctx, x + 4, y + 4, lw, 17, 3); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(label, x + 9, y + 16); }
    if (sel) for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { ctx.fillStyle = "#fff"; ctx.strokeStyle = z.color; ctx.lineWidth = 1; ctx.fillRect(hx - 3.5, hy - 3.5, 7, 7); ctx.strokeRect(hx - 3.5, hy - 3.5, 7, 7); }
  }
  // keystones: the stone, its dashed ring, a number, and the gap to close neighbours
  const { bad } = stoneIssues(), r = L.m(lay.stoneSize / 2), ring = L.m(lay.stoneSize / 2 + lay.ring);
  if (L.editLayout) {
    ctx.font = "500 10px Inter, system-ui, sans-serif";
    for (let i = 0; i < lay.stones.length; i++) for (let j = i + 1; j < lay.stones.length; j++) {
      const a = lay.stones[i], b = lay.stones[j], gap = Math.hypot(a.x - b.x, a.y - b.y) - lay.stoneSize;
      if (gap > lay.minGap * 1.5) continue;
      const ok = gap >= lay.minGap, col = ok ? "rgba(20,174,92,0.9)" : "#f24822";
      const ang = Math.atan2(b.y - a.y, b.x - a.x), ca = Math.cos(ang), sa = Math.sin(ang);
      const ax = X(L.m(a.x) + ca * r), ay = Y(L.m(a.y) + sa * r), bx2 = X(L.m(b.x) - ca * r), by2 = Y(L.m(b.y) - sa * r);
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2); ctx.stroke(); ctx.setLineDash([]);
      const t = m2(Math.max(0, gap)) + " m", tw2 = ctx.measureText(t).width + 8, mx = (ax + bx2) / 2, my = (ay + by2) / 2;
      ctx.fillStyle = col; roundRect(ctx, mx - tw2 / 2, my - 8, tw2, 16, 3); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(t, mx - tw2 / 2 + 4, my + 4);
    }
    ctx.font = "500 11px Inter, system-ui, sans-serif";
  }
  lay.stones.forEach((s, i) => {
    const x = X(L.m(s.x)), y = Y(L.m(s.y)), isBad = bad.has(s), sel = L.editLayout && s === sSel;
    ctx.strokeStyle = isBad ? "rgba(242,72,34,0.8)" : "rgba(255,255,255,0.35)"; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(x, y, S(ring), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    const touched = L.touched.has(s.id);
    ctx.fillStyle = touched ? "rgba(255,176,32,0.9)" : "rgba(40,40,40,0.85)"; ctx.strokeStyle = sel ? "#0d99ff" : isBad ? "#f24822" : touched ? "#ffb020" : "rgba(255,255,255,0.8)"; ctx.lineWidth = sel ? 2 : 1.2;
    ctx.beginPath(); ctx.arc(x, y, S(r), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (touched) { ctx.strokeStyle = "rgba(255,176,32,0.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, S(r) + 4, 0, Math.PI * 2); ctx.stroke(); }   // a hand on the stone
    ctx.fillStyle = touched ? "#1e1e1e" : "#fff"; const n = String(i + 1); ctx.fillText(n, x - ctx.measureText(n).width / 2, y + 4);
  });
});

// ================= EDITING THE LAYOUT ON THE CANVAS =================
// Hit testing happens in world pixels. Dragging changes the layout live;
// letting go writes one history entry with the before and after position.
let edit = null;
const snap5 = v => Math.round(v * 20) / 20;
function hitLayout(wx, wy) {
  const lay = L.layout, tol = 7 / L.cam.scale, zSel = selZone();
  for (let i = lay.stones.length - 1; i >= 0; i--) {
    const s = lay.stones[i];
    if (Math.hypot(L.m(s.x) - wx, L.m(s.y) - wy) < L.m(lay.stoneSize / 2) + tol) return { type: "stone", obj: s };
  }
  const order = zSel ? [zSel, ...lay.zones.filter(z => z !== zSel).reverse()] : [...lay.zones].reverse();
  for (const z of order) {
    const x0 = L.m(z.x), y0 = L.m(z.y), x1 = L.m(z.x + z.w), y1 = L.m(z.y + z.h);
    for (const [cx, cy, hx, hy] of [[x0, y0, 0, 0], [x1, y0, 1, 0], [x0, y1, 0, 1], [x1, y1, 1, 1]])
      if (Math.abs(wx - cx) < tol * 1.4 && Math.abs(wy - cy) < tol * 1.4) return { type: "corner", obj: z, hx, hy };
    if (wx >= x0 && wx <= x1 && wy >= y0 && wy <= y1) return { type: "zone", obj: z };
  }
  return null;
}
function editDown(ev) {
  const [wx, wy] = L.toWorld(ev.clientX, ev.clientY), hit = hitLayout(wx, wy);
  if (!hit) { setSelZone(null); setSelStone(null); return; }
  if (hit.type === "stone") { setSelStone(hit.obj); setSelZone(null); } else { setSelZone(hit.obj); setSelStone(null); }
  edit = Object.assign(hit, { wx, wy, before: Object.assign({}, hit.obj), moved: false });
  L.viewEl.setPointerCapture(ev.pointerId);
}
function editMove(ev) {
  const [wx, wy] = L.toWorld(ev.clientX, ev.clientY), lay = L.layout;
  if (!edit) {
    const h = hitLayout(wx, wy);
    L.viewEl.style.cursor = !h ? "" : h.type === "corner" ? (h.hx === h.hy ? "nwse-resize" : "nesw-resize") : "move";
    return;
  }
  const dx = (wx - edit.wx) / L.ppm, dy = (wy - edit.wy) / L.ppm, b = edit.before, o = edit.obj;
  if (!edit.moved && Math.hypot(dx, dy) * L.ppm * L.cam.scale < 3) return;
  edit.moved = true;
  const clampX = v => Math.max(0, Math.min(lay.width, v)), clampY = v => Math.max(0, Math.min(lay.depth, v));
  if (edit.type === "stone") { o.x = snap5(clampX(b.x + dx)); o.y = snap5(clampY(b.y + dy)); }
  else if (edit.type === "zone") { o.x = snap5(Math.max(0, Math.min(lay.width - b.w, b.x + dx))); o.y = snap5(Math.max(0, Math.min(lay.depth - b.h, b.y + dy))); }
  else {     // corner: move only the two sides that meet at that corner
    let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
    if (edit.hx) x1 = snap5(clampX(x1 + dx)); else x0 = snap5(clampX(x0 + dx));
    if (edit.hy) y1 = snap5(clampY(y1 + dy)); else y0 = snap5(clampY(y0 + dy));
    o.x = Math.min(x0, x1); o.y = Math.min(y0, y1); o.w = Math.max(0.1, Math.abs(x1 - x0)); o.h = Math.max(0.1, Math.abs(y1 - y0));
  }
  touchValues(); touchLayout();          // the numbers in the Layout tab follow along
  if (L.paused) L.render();
}
function editUp() {
  if (!edit) return;
  const e = edit; edit = null;
  if (!e.moved) return;
  const o = e.obj, from = e.before, to = Object.assign({}, o);
  const go = v => { Object.assign(o, v); layoutChanged(true); };
  const name = e.type === "stone" ? "Keystone " + (L.layout.stones.indexOf(o) + 1) : o.name;
  const text = e.type === "corner" ? "Resize " + name + ": " + m2(from.w) + " × " + m2(from.h) + " → " + m2(to.w) + " × " + m2(to.h) + " m"
    : "Move " + name + " to " + m2(to.x) + ", " + m2(to.y) + " m";
  go(to); record({ text, undo: () => go(from), redo: () => go(to) });
}

// ================= ZOOM AND PAN =================
export function initCanvas(view) {
  view.addEventListener("wheel", ev => {
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey) L.zoomAt(Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.01)), ev.clientX, ev.clientY);   // pinch arrives as ctrl + wheel
    else L.pan(-ev.deltaX, -ev.deltaY);
    if (L.paused) L.render();
  }, { passive: false });
  view.addEventListener("pointerdown", ev => {
    if (ev.button === 1 || (ev.button === 0 && (L.spaceDown || L.view === "screens"))) {
      ev.preventDefault(); pan.on = { x: ev.clientX, y: ev.clientY }; view.setPointerCapture(ev.pointerId);
      document.body.classList.add("panning", "grabbing"); if (L.spaceDown) pan.spacePanned = true;
      return;
    }
    if (ev.button === 0 && L.editLayout) editDown(ev);
  });
  view.addEventListener("pointermove", ev => {
    if (pan.on) { L.pan(ev.clientX - pan.on.x, ev.clientY - pan.on.y); pan.on.x = ev.clientX; pan.on.y = ev.clientY; if (L.paused) L.render(); return; }
    if (L.editLayout) editMove(ev); else view.style.cursor = "";
  });
  view.addEventListener("pointerup", () => {
    if (pan.on) { pan.on = null; document.body.classList.remove("grabbing"); if (!L.spaceDown && L.view !== "screens") document.body.classList.remove("panning"); return; }
    editUp();
  });
}
