// App.jsx: the tool around the canvas, built with Solid components and made to feel like Figma.
//
//   LeftPanel    the experiments, what the book says, and the status bar
//   RightPanel   the tabs: Design, Layout, Filters, History, Presets
//   Toolbar      play, undo, floor or screens, zoom, PNG, presentation mode, theme
//   Tooltip      hover anything for a short explanation
//
// The engine (core.js) stays plain JavaScript. It tells the interface what happens through
// events (L.on), and the interface turns those into Solid signals (state.js).
import { render } from "solid-js/web";
import { createEffect, onMount } from "solid-js";
import { LAB as L } from "../core.js";
import { setCur, setPaused, setZoomLabel, setStatus, setView, touchValues, tab, view, present, folds, selZone, selStone, theme } from "./state.js";
import { toast, toastText, toastTop, toastOn, m2 } from "./helpers.js";
import { SESSION, capture, loadEarlier, record, H, iters, toggleStar, exportSheet } from "./history.js";
import { applyState, fullState, save } from "./persist.js";
import { updateFree } from "./panels.js";
import { initCanvas } from "./canvas.js";
import { switchView, openTab, applyTheme } from "./actions.js";
import { Tooltip } from "./tooltip.jsx";
import { LeftPanel } from "./LeftPanel.jsx";
import { RightPanel } from "./RightPanel.jsx";
import { Toolbar } from "./Toolbar.jsx";
import "./keys.js";

const CLICK_HINT = {
  tree: "Click to plant a tree. Move the mouse through the blue zone to leave footsteps.",
  steer: "Footsteps in the blue zone send out tips. Click to add an extra stone.",
  flock: "Footsteps scare the flock. Hold the mouse down to pull it.",
  verlet: "Move the mouse through the branches to push them",
  flow: "Footsteps and clicks send a burst of particles",
  slime: "Click a keystone to touch it, click again to let go. Touch 2, 3 or 4 to grow veins between them."
};

// ---------- engine events become signals ----------
L.on("exp", e => { setCur(e); toast(CLICK_HINT[e.id] || e.name); save(); });
L.on("pause", p => setPaused(p));
L.on("touch", t => toast(t.count ? "Touching " + t.count + (t.count === 1 ? " stone" : " stones") + (t.on ? "" : " (let go of one)") : "Let go of all the stones"));
L.on("param", () => touchValues());
L.on("view", v => setView(v));
L.on("camera", () => { const z = L.cam.zoom; setZoomLabel(Math.abs(z - 1) < 0.01 && !L.cam.panX && !L.cam.panY ? "Fit" : Math.round(z * 100) + "%"); });
let lastStatus = 0;
L.on("tick", () => {
  const now = performance.now(); if (now - lastStatus < 250) return; lastStatus = now;
  setStatus({
    fps: L.paused ? "Paused" : L.fps + " fps",
    stats: [L.cur.stats && L.cur.stats(), ...L.layers.map(ly => ly.stats && ly.stats())].filter(Boolean).join(" · "),
    mouse: L.mouse.inside ? "x " + (L.mouse.x / L.ppm).toFixed(2) + " m   y " + (L.mouse.y / L.ppm).toFixed(2) + " m"
      : "Floor " + m2(L.layout.width) + " × " + m2(L.layout.depth) + " m" + (L.layout.visitors ? " · " + L.layout.visitors + " visitors" : "")
  });
});

function App() {
  // edit mode: on while the Layout tab is visible and we look at the floor
  createEffect(() => {
    L.editLayout = tab() === "layout" && view() === "floor" && !folds.right[0]() && !present();
    document.body.classList.toggle("panning", view() === "screens");
    if (!L.editLayout) L.viewEl.style.cursor = "";
    if (L.paused) L.render();
  });
  // redraw a paused picture when the selection or the theme changes (the overlay shows both)
  createEffect(() => { selZone(); selStone(); theme(); if (L.paused) L.render(); });
  // once the panels have placed themselves (their onMount runs after this one), fit the floor
  // into the space they leave free
  onMount(() => requestAnimationFrame(() => { updateFree(); L.fit(); }));
  return (<>
    <LeftPanel />
    <RightPanel />
    <Toolbar />
    <div class="toast" classList={{ gone: !toastOn() }} style={{ top: toastTop() + "px" }}>{toastText()}</div>
    <Tooltip />
  </>);
}

// ---------- start ----------
applyTheme(theme());
try { const st = JSON.parse(localStorage.getItem("noc-lab-state") || "null"); if (st) applyState(st, false); } catch (e) { /* a broken save just means defaults */ }
const canvas = document.getElementById("view");
initCanvas(canvas);
L.start(canvas);                                   // picks the experiment, so cur() is set before the panels exist
render(() => <App />, document.getElementById("app"));

// the starting point gets a preview too, so the iteration sheet can show where you began
capture({ id: SESSION + "-0", t: +parseInt(SESSION, 36), text: "Start of session", get exp() { return L.cur.name; } }, 2500);
loadEarlier();
// optional link settings, e.g. ?exp=3&skip=600&tab=layout&view=screens
const q = new URLSearchParams(location.search);
if (q.has("exp")) { const i = +q.get("exp") - 1; if (L.exps[i]) L.choose(i); }
if (q.has("tab")) openTab(q.get("tab"));
if (q.has("view")) switchView(q.get("view"));
if (q.has("visitors")) { L.layout.visitors = +q.get("visitors"); touchValues(); }
if (q.has("skip")) setTimeout(() => L.skip(+q.get("skip")), 400);   // after the first layout has settled
window.NOC_UI = { LAB: L, record, H, iters, fullState, applyState, switchView, openTab, exportSheet, toggleStar };   // handy in the console
