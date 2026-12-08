// main.js: the starting point Vite loads. The order matters: first the engine, then
// the filters and the experiments plug themselves into it, and the interface comes last.
// The interface (src/ui/) is built with Solid components, the engine stays plain JavaScript.
import "./styles.css";
import "./core.js";
import "./footsteps.js";
import "./filters.js";
import "./filters-more.js";
import "./exp-a-tree.js";
import "./exp-b-steering.js";
import "./exp-c-flocking.js";
import "./exp-d-verlet.js";
import "./exp-e-flow.js";
import "./exp-f-slime.js";
import "./ui/App.jsx";
