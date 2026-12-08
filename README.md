# NoC Lab

A small studio app where we try out techniques from **The Nature of Code** (Daniel Shiffman, [natureofcode.com](https://natureofcode.com)) on the generative branches of our bachelor project.

**Try it online:** [pixie-paw.github.io/noc-experiment-tool](https://pixie-paw.github.io/noc-experiment-tool/)

![NoC Lab](docs/screenshot.png)

## Who we are and what we're making

We're Irina and Halim, Digital Design and Development students at Howest Devine (Team 18). For our bachelor project we're designing an interactive installation for a design fair. A big part of it is a pattern of glowing white branches, a bit like mycelium, that grows across the floor and reacts to the people walking through it.

We already had a branch pattern we liked, which we call the "whiplash" look. It came out of an earlier style lab and it's basically one algorithm with a lot of hand-tuned numbers. So we wanted to step back and test a few simulation techniques to see which ones make the branches feel more alive. Each question became its own experiment:

- Can branches **grow** step by step, so you see them appear over time?
- Can they **steer** toward something, like a stone a visitor walks up to?
- Can they **bundle** into thicker cords, the way real mycelium does?
- Can they **sway** and react physically when someone moves past?
- Can we show something **flowing** through them, like nutrients or signals?

The plan is to pick the two or three that work best, combine them with the whiplash look, and then rebuild the result in TouchDesigner, because that's what will run in the real installation (it has to hold 60 fps there). This lab is the step before that, so nothing in here is final yet.

## How we use The Nature of Code

The book explains how to simulate natural systems in code: vectors, forces, particles, flocking, physics and fractals. Its examples are written in p5.js. We rewrote the parts we needed in plain JavaScript and kept the same names (`Vec` works like `p5.Vector`, and `noise()` like p5's Perlin noise), so you can read one of our files next to the chapter it comes from.

| Experiment | Chapter | What we're testing |
|---|---|---|
| 1. Growing tree | [Ch 8, Fractals](https://natureofcode.com/fractals/) (exercise 8.8) | `Branch` objects grow a step every frame and split when they're done. Perlin noise bends them, so they curve like our threads. |
| 2. Steering tips | [Ch 5, Autonomous agents](https://natureofcode.com/autonomous-agents/) | Every branch tip is a "vehicle" that seeks the closest stone, wanders a bit and keeps its distance from the other tips. |
| 3. Flocking cords | [Ch 5, Flocking](https://natureofcode.com/autonomous-agents/#flocking) | Separation, alignment and cohesion, plus a noise flow field. The trails bundle into cords. |
| 4. Springy branches | [Ch 6, Physics libraries](https://natureofcode.com/physics-libraries/) | A grown tree turns into Verlet points joined by springs. It sways in a noise wind and gets pushed when you move through it. |
| 5. Particles along branches | [Ch 4, Particles](https://natureofcode.com/particles/) and ch 5 path following | Particles start at the roots, follow the branches and flash when they reach a tip. |
| 6. Slime mould network | [Ch 5, Autonomous agents](https://natureofcode.com/autonomous-agents/) plus Physarum (Jeff Jones, 2010) | Thousands of tiny agents follow each other's trails and build a network of veins by themselves. This is our ambient pattern for the main canvas: it keeps running on its own, and only touching the stones makes new imagery form. |

In all of them, the branches start at the keystones or steer toward them, and they react to the footsteps of visitors.

**Touching the keystones.** In the installation people touch the stones. In the tool you click a stone to touch it and click it again to let go, so you can test 1, 2, 3 or all 4 at once. Touched stones turn orange on the canvas. For now the slime mould is the experiment that reacts to it:

- **1 stone:** that stone becomes food. Agents close by rush in and keep steering toward it, the network around it glows, and rings of light keep running outward from it, like a signal through the mycelium.
- **2 stones:** scent also runs between the two, so a vein grows from one to the other and lights up. Real slime mould does this too: it finds short paths between food sources.
- **3 stones:** a triangle of veins.
- **4 stones:** every stone also links to the middle, the agents look further ahead so the veins get bolder, and the rings pulse together. The whole canvas turns into one network.
- **Letting go:** the agents around that stone scatter and the network relaxes again.

The footstep trails feed the slime mould too, so you can see people's walking reach into the network.

## The tool

The first version was one page with sliders, and every time you moved a slider the whole animation started over. That made it really hard to see what a setting actually did. So we rebuilt it as a small tool that looks and works a lot like Figma, where you can change things while the animation keeps running and look back at what you did.

**Built around the real installation.** Everything is measured in metres. The floor starts at the 7 × 3 m we agreed on, seen from above, and you can make it bigger later (there's a 7 × 23 m preset, and "Fit zones" stretches the layout to the new size). In the Layout tab you place the zones (the interaction zone where the branches react to footsteps, and the main canvas with the keystones) and the 4 keystones. You can type exact positions or just drag the zones and stones on the floor. The tool checks our rules for the stones: each one has to lie fully inside the main canvas and there has to be at least 1.8 m between two stones. When a pair is too close, the gap shows up in red with its distance.

**Footsteps and visitors.** If you move your mouse through the interaction zone you leave footsteps, one every 70 cm, and every experiment reacts to them in its own way. A footstep plants a small tree, sends out new steering tips, scares the flock, pushes the springy branches away or sends a burst of particles. You can also add simulated visitors that walk across the floor, slow down and sometimes stop at a keystone, so you can see what happens with a few people in the room without having to move the mouse yourself.

**Footstep trails.** This is how the interaction zone works in the real installation, so it runs on top of every experiment. Every footstep warms up the floor and lets out a swarm of particles. A quarter of them heads for each keystone, so they fan out toward all 4 stones at once. They drift there through a flow field (curl noise, like the flow field following in chapter 5), and the pull toward their stone starts weak and gets stronger the further they got, so the paths curve instead of shooting at the stones. Every particle gets its own range, so most of them give up halfway and now and then one makes it all the way. We don't draw the particles themselves. They leave heat in a heat field that spreads and cools down, so what you see is a heatmap of where people walked. You can draw it as a soft glow, as contour lines (like a topographic map) or as dither dots. A thin ripple runs out from every foot when it lands. You find all the settings in the Design tab under "Footstep trails", and you can switch off the experiment's own reaction to a step if you only want to see the trails.

**Floor view and screen wall.** Besides the floor there's a second space with a row of 3 or 4 screens next to each other. The Screens view takes the main canvas, crops it to the shape of that wall and splits it over the screens. You set the number of screens, their size and the gap between them, and you choose if the gaps hide part of the picture (like looking through window frames) or if the picture is cut into equal parts.

**Floating panels.** The panels float on top of the canvas like in Figma, and you can drag them wherever you want. The floor is always fitted in the space the panels leave free, so the visuals never end up under a panel. You can zoom (pinch, or ⌘ and scroll) and pan (scroll, or hold Space and drag). There's a light and a dark interface, and Tab hides all the panels for presenting.

**Changing settings while it runs.** Most settings update right away. Some are marked *NEXT*: those only change what grows from that moment on, so the old shape and the new shape end up next to each other and you can compare them on the same canvas. A few settings need a completely new structure (like the number of trunks per keystone). Those are marked *REBUILD*, and when you change one the old picture fades out while the new one starts growing.

**Controls.** You can drag the name of a setting left or right to scrub its value, type an exact number, or double-click the name to go back to the default. A small blue dot shows which settings you changed. If you hover over anything (a button, a tab, a setting, a filter) you get a short explanation of what it does.

**History with previews.** Every change gets written down, for example "Split angle: 29° → 54°", and a moment later the tool saves a small picture of what the floor looked like. You can undo and redo with ⌘Z and ⇧⌘Z, or click a line to jump back to that moment. The previews stay in the browser after a reload, so older sessions show up too and you can restore their settings. You can star the iterations you like and export them as one PNG sheet with captions, which is what we use to show our design iterations.

**Filters.** On top of the animation you can stack effects the same way you'd stack adjustment layers in Photoshop, and hide, reorder or remove them again. Some are classic creative coding effects (dither, ASCII, halftone, pixelate, posterize, feedback trails, gradient maps). Others come from other media, so we could see how the branches feel in a completely different material:

- Film: halation, light leaks, vignette, gate weave and flicker, colour fringe with grain
- Print: risograph, CMYK halftone, cyanotype
- Video: VHS, CRT screen, pixel sorting, slit-scan, scan lines
- Music: a pulse that reacts to a song you load, equalizer bars
- Science: thermal camera, microscope, edge detection (the Sobel filter)
- Textile: cross-stitch, woven fabric, embroidery
- Stage: an LED matrix with a real pitch in millimetres, and a laser show

**Presets.** You can save the settings you like under a name and load them again later, or export everything (all experiments, the look, the filters and the layout) as one JSON file. We'll use that file to copy the exact numbers into TouchDesigner.

## Run it

The easiest way is the online version: [pixie-paw.github.io/noc-experiment-tool](https://pixie-paw.github.io/noc-experiment-tool/). It updates by itself every time something is merged into `main`.

To run it on your own laptop you need [Node.js](https://nodejs.org) (version 20 or newer). Then, in the folder:

```bash
npm install
npm run dev
```

The tool opens in your browser and reloads every time you save a file. `npm run build` makes the finished version in `dist/`, which is exactly what goes online. Double-clicking `index.html` doesn't work anymore, because the code is split into modules now and browsers only load those from a server.

We use [Vite](https://vite.dev) for this. It's the dev server and the bundler, and it's what lets every file `import` what it needs instead of everything living in one global scope. A GitHub Action (`.github/workflows/deploy.yml`) builds the tool and puts it on GitHub Pages.

### Why the panels are built with Solid

The tool has two very different halves. The engine draws thousands of lines 60 times a second, so it stays plain JavaScript on a canvas, where nothing gets in its way. The panels around it are the opposite: lots of small pieces (a setting, a filter card, a history row, a zone) that show up many times and need to stay in sync with each other. That's exactly what a component framework is for, so we rebuilt the panels in [Solid](https://www.solidjs.com).

We picked Solid over React because of how it updates. React re-runs a whole component when something changes and then compares the result. Solid runs a component once and only updates the exact bit of the page that depends on a value (a "signal"). When you scrub a slider, the floor redraws every frame, so we didn't want the interface to add any extra work on top of that. The JSX looks almost the same as in React, so it's easy to read if you know React.

The link between the two halves is small. The engine fires events (`L.on("param")`, `L.on("exp")`...), and `src/ui/state.js` turns them into signals. A component that reads a signal updates by itself.

### Shortcuts

| Key | What it does |
|---|---|
| 1 to 5 | switch experiment |
| Space | pause or play (hold it and drag to pan) |
| → | one frame forward while paused |
| R | restart (with a crossfade) |
| J | skip 5 seconds ahead |
| S | switch between the floor and the screen wall |
| L | open the Layout tab |
| + / − and ⇧1 | zoom in, zoom out, fit |
| ⌘Z / ⇧⌘Z | undo / redo |
| P | save a PNG |
| Tab | presentation mode |
| F | full screen |

## The files

| File | What it does |
|---|---|
| `index.html` | The page: the canvas, and an empty `#app` where the panels go. |
| `src/main.js` | The starting point. It loads the engine, the filters, the experiments and the interface in the right order. |
| `src/styles.css` | How the tool looks (light and dark). |
| `src/core.js` | Shared tools (`Vec`, Perlin `noise()`, `buildTree()`) and the engine: the floor in metres, the zones and keystones, footsteps and visitors, the camera, the glow, the frame loop, the crossfade and the screen wall. |
| `src/lines.js` | The line shapes (how a line bends while it grows) and the line drawing styles (plain, taper, beads, double wall, septa, hairline) that every experiment can use. |
| `src/field.js` | The heat field: a grid of numbers that things drop heat into, which spreads and cools every frame. It can draw itself as a glow, as contour lines (marching squares) or as dither dots. |
| `src/footsteps.js` | The footstep trails: the particles that leave every step toward the keystones and the heat they leave behind, plus the ripple under the foot. It draws into its own layer, which the engine puts on top of every experiment. |
| `src/filters.js` | The classic filters. Each one is a small object with its settings and an `apply()` function. |
| `src/filters-more.js` | The filters from other media (film, print, video, music, science, textile, stage). |
| `src/exp-a-tree.js` to `src/exp-f-slime.js` | One file per experiment. Each one starts with a comment that explains the idea from the book. |
| `src/ui/App.jsx` | The interface (Solid). It connects the engine's events to the signals and puts the panels on the page. |
| `src/ui/LeftPanel.jsx`, `RightPanel.jsx`, `Toolbar.jsx` | The two floating panels and the toolbar. |
| `src/ui/tabs/` | One component per tab: Design, Layout, Filters, History and Presets. |
| `src/ui/controls.jsx` | The building blocks: `<Control>` (one setting you can scrub, type or reset), `<Section>`, `<Btn>` and `<Mini>`. |
| `src/ui/state.js` | The signals: which experiment and tab are open, the theme, the selection, and the "ticks" that tell components a setting changed. |
| `src/ui/history.js`, `persist.js` | Undo and redo with preview pictures (stored in IndexedDB), and saving, presets and the JSON export. |
| `src/ui/layout.js`, `canvas.js` | Changing zones and keystones, and everything on the canvas: the layout drawn on top, dragging things on the floor, zoom and pan. |
| `src/ui/panels.js`, `actions.js`, `keys.js`, `tooltip.jsx`, `helpers.js` | Dragging and folding panels, the toolbar actions, the shortcuts, the tooltips, and small helpers (icons, number formats, the toast). |
| `vite.config.js`, `package.json` | The Vite setup. The `base` path is the name of the repo, so the links work on GitHub Pages. |
| `.github/workflows/deploy.yml` | Builds the tool and publishes it on GitHub Pages after every merge into `main`. |

If you want to add an experiment, copy one of the `src/exp-*.js` files, change it, and add an `import` line for it in `src/main.js` (the order of those lines is the order of the experiments). Each setting needs an `id`, `label`, `min`, `max`, `step` and `value`, plus a `hint` for the hover text. You can also give it a `group` (the section it shows up in) and a `kind` (`"grow"` or `"rebuild"`, or leave it out if it should change right away). An experiment can use `LAB.stonesPx()` for the keystones, `LAB.randomIn("canvas")` for a random spot in a zone, and an `onStep(x, y)` function to react to footsteps.

## How we work on it

Every important change gets its own branch off `main`, with a prefix that says what kind of change it is:

| Prefix | For |
|---|---|
| `feature/` | something new, like an experiment or a tool |
| `fix/` | a bug |
| `design/` | changes to how it looks |
| `docs/` | the README and other text |
| `chore/` | cleanup that doesn't change what the tool does |

Each branch becomes a pull request that explains why we made the change and what changed, and it's merged into `main` once it works. We keep the branches after merging, so the list of branches shows step by step how the tool was built.

## Credits

- Daniel Shiffman, *The Nature of Code* (2024 edition), [natureofcode.com](https://natureofcode.com), with its examples at [github.com/nature-of-code/noc-book-2](https://github.com/nature-of-code/noc-book-2).
- The pygame versions of the book's examples by Hohnik, [github.com/Hohnik/noc-examples-pygame](https://github.com/Hohnik/noc-examples-pygame), which we used to check how the steering and particle examples work.
- Jason Webb's list of growth algorithms, [github.com/jasonwebb/morphogenesis-resources](https://github.com/jasonwebb/morphogenesis-resources), for the heat field (the Physarum trail map) and the slime mould and space colonization experiments.
- The steering and flocking behaviours come from Craig Reynolds' work on autonomous characters, which chapter 5 explains.
- We used Claude (Anthropic) as a coding partner while building this.
