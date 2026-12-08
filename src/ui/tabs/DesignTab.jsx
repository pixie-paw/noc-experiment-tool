// DesignTab.jsx: the settings of the current experiment, grouped in sections, plus the shared look.
import { For, Show } from "solid-js";
import { LAB as L } from "../../core.js";
import { cur } from "../state.js";
import { Control, Section } from "../controls.jsx";

const groupsOf = e => {
  const groups = new Map();
  for (const p of e.params) { const g = p.group || "Settings"; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
  return [...groups];
};

export function DesignTab() {
  return (
    <div class="tabpane on" id="tab-props">
      {/* keyed: switching experiments builds a fresh set of controls */}
      <Show when={cur()} keyed>{e => (
        <For each={groupsOf(e)}>{([g, ps]) => (
          <Section name={e.id + ":" + g} title={g}>
            <For each={ps}>{p => <Control scope={{ store: e.P, exp: e }} p={p} label={e.name} />}</For>
          </Section>
        )}</For>
      )}</Show>
      <Section name="trails" title="Footstep trails" count="all experiments">
        <For each={L.TRAIL_PARAMS}>{p => <Control scope={{ store: L.trails }} p={p} label="Footstep trails" />}</For>
      </Section>
      <Section name="look" title="Look" count="all experiments">
        <For each={L.LOOK_PARAMS}>{p => <Control scope={{ store: L.look }} p={p} label="Look" />}</For>
      </Section>
      <div class="legend">
        <div>Settings without a tag change <b>live</b>.</div>
        <div><span class="kind grow">NEXT</span>changes only what grows from now on.</div>
        <div><span class="kind rebuild">REBUILD</span>starts a new structure, crossfading from the old one.</div>
        <div>Drag a name to scrub, double-click it to reset. A blue dot means it differs from the default.</div>
      </div>
    </div>
  );
}
