// LeftPanel.jsx: the experiments (like Figma's layers), what the book says, and the status bar.
import { For, Show, onMount } from "solid-js";
import { LAB as L } from "../core.js";
import { cur, status, folds } from "./state.js";
import { ICON } from "./helpers.js";
import { floating, fold } from "./panels.js";

// what the book teaches for each experiment
const BOOK = {
  tree: { url: "https://natureofcode.com/fractals/", text: "A fractal tree is recursion: a branch draws itself, then two smaller copies of itself. Exercise 8.8 turns that into objects that grow over time, so you can watch the recursion happen.", try: "Lower the split angle while it grows: the new branches come out narrower next to the old ones." },
  steer: { url: "https://natureofcode.com/autonomous-agents/", text: "Craig Reynolds' steering: a vehicle wants to go somewhere (desired velocity), and steers by the difference with where it is going now, capped by a max force.", try: "Move a keystone in the Layout tab and watch the tips change their aim." },
  flock: { url: "https://natureofcode.com/autonomous-agents/#flocking", text: "Flocking is three simple rules per boid: separation, alignment, cohesion. Nobody leads, the group shape just emerges.", try: "Set personal space very low and alignment high to get thin tight cords." },
  verlet: { url: "https://natureofcode.com/physics-libraries/", text: "Chapter 6 uses toxiclibs' Verlet physics. Verlet stores where a point was last frame instead of its speed, and springs keep pairs of points at their rest length.", try: "Add a few visitors in the Layout tab and watch the branches move out of their way." },
  flow: { url: "https://natureofcode.com/particles/", text: "A particle system is an emitter that keeps making particles, which live, move and die. Here they move along the branches like path following in chapter 5.", try: "Push the tail length and lower the branch brightness: only the moving light is left." },
  slime: { url: "https://natureofcode.com/autonomous-agents/", text: "Every agent is a tiny vehicle that only steers by what it senses: three sensors in front, and it turns toward the strongest trail. Jeff Jones (2010) showed that this simple rule, with thousands of agents, builds the transport networks of a real slime mould.", try: "Touch two stones far apart and wait: a vein grows between them. Then switch the drawing to contour lines." }
};

export function LeftPanel() {
  let panel, head;
  const [folded] = folds.left;
  onMount(() => floating(panel, head, folds.left));
  const book = () => BOOK[cur().id];
  return (
    <section ref={panel} class="panel" id="pLeft" data-name="left" classList={{ folded: folded() }}>
      <header ref={head} class="panel-h" data-tip="Drag to move this panel. Double-click to put it back.">
        <span class="logo" aria-hidden="true" />
        <div class="panel-title"><b>NoC Lab</b><span>Nature of Code experiments</span></div>
        <button class="ico" innerHTML={folded() ? ICON.unfold : ICON.fold} data-tip={folded() ? "Unfold this panel" : "Fold this panel away"} onClick={() => fold(panel, folds.left)} />
      </header>
      <div class="panel-b">
        <div class="sec-title">Experiments</div>
        <ol class="layers">
          <For each={L.exps}>{(e, i) => (
            <li classList={{ on: cur() === e }} data-tip={e.about} data-key={String(i() + 1)} onClick={() => { if (L.cur !== e) L.choose(i()); }}>
              <span class="n">{i() + 1}</span><span class="t">{e.name}</span><span class="c">{e.chapter || ""}</span>
            </li>
          )}</For>
        </ol>
        <div class="sec-title">From the book</div>
        <div class="book">
          <p class="chap">{cur().chapter || ""}</p>
          <Show when={book()}>{b => (<>
            <p>{b().text}</p>
            <p class="try">Try this: {b().try}</p>
            <p><a href={b().url} target="_blank" rel="noopener">Read the chapter on natureofcode.com ↗</a></p>
          </>)}</Show>
        </div>
      </div>
      <footer class="panel-f" id="status">
        <span data-tip="Frames per second. The installation has to hold 60 in TouchDesigner, so keep an eye on it here too.">{status().fps}</span>
        <span data-tip="What the current experiment is simulating right now.">{status().stats}</span>
        <span data-tip="Where your cursor is on the floor, in metres from the top left corner.">{status().mouse}</span>
      </footer>
    </section>
  );
}
