// field.js: a heat field over the floor, shared by the footstep trails and the slime mould.
//
// The floor is cut into small square cells, and every cell holds one number: how much
// "heat" (or scent, or trail) is there. Things can drop heat into it, and every frame
// the heat spreads a little to the neighbouring cells and cools down a little.
// That's the same trail map the Physarum (slime mould) simulation uses, as explained in
// jasonwebb/morphogenesis-resources: deposit, diffuse, decay.
//
// We can draw the same numbers in three ways:
//   glow      a soft heatmap, brighter where it's hotter
//   contours  lines of equal heat, like a topographic map or the contour LED wall
//             (marching squares: look at the 4 corners of every cell and draw where a level crosses)
//   dither    an ordered (Bayer) dither: a pattern of dots, more dots where it's hotter
// In TouchDesigner the field is a feedback TOP (blur + level), and each drawing mode is a GLSL TOP.

export const FIELD_MODES = [["glow", "Heatmap glow"], ["contours", "Contour lines"], ["dither", "Dither dots"]];
export const FIELD_MODE_HINT = "How the heat is drawn. Heatmap glow: soft light, brighter where it's hotter. " +
  "Contour lines: lines of equal heat, like a topographic map or the contour LED wall. Dither dots: a dot pattern, more dots where it's hotter.";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

export class Field {
  constructor(cell) { this.cell = cell; this.cols = 0; this.rows = 0; this.img = document.createElement("canvas"); }

  resize(W, H) {
    const c = this.cell;
    this.cols = Math.max(2, Math.ceil(W / c)); this.rows = Math.max(2, Math.ceil(H / c));
    this.a = new Float32Array(this.cols * this.rows); this.b = new Float32Array(this.cols * this.rows);
    this.img.width = this.cols; this.img.height = this.rows;
    this.ictx = this.img.getContext("2d"); this.data = this.ictx.createImageData(this.cols, this.rows);
    this.max = 0;
  }
  clear() { if (this.a) this.a.fill(0); this.max = 0; }

  idx(x, y) {
    const i = Math.floor(x / this.cell), j = Math.floor(y / this.cell);
    return i < 0 || j < 0 || i >= this.cols || j >= this.rows ? -1 : j * this.cols + i;
  }
  get(x, y) { const k = this.idx(x, y); return k < 0 ? 0 : this.a[k]; }
  add(x, y, v) { const k = this.idx(x, y); if (k >= 0) this.a[k] += v; }
  // a soft round blob of heat, radius r in world px
  splat(x, y, r, v) {
    const c = this.cell, n = Math.ceil(r / c), ci = Math.floor(x / c), cj = Math.floor(y / c);
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) continue;
      const d = Math.hypot((i + 0.5) * c - x, (j + 0.5) * c - y) / r;
      if (d < 1) this.a[j * this.cols + i] += v * (1 - d * d);
    }
  }
  // a thin line of heat from (x0, y0) to (x1, y1)
  line(x0, y0, x1, y1, v) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / this.cell);
    for (let s = 0; s <= n; s++) this.add(x0 + (x1 - x0) * s / n, y0 + (y1 - y0) * s / n, v);
  }

  // spread: 0 = stays put, 1 = fully averaged with the 8 neighbours. decay: the part that's lost per frame
  step(spread, decay) {
    const { a, b, cols, rows } = this, keep = 1 - decay;
    let max = 0;
    for (let j = 0; j < rows; j++) {
      const up = (j > 0 ? j - 1 : j) * cols, row = j * cols, dn = (j < rows - 1 ? j + 1 : j) * cols;
      for (let i = 0; i < cols; i++) {
        const l = i > 0 ? i - 1 : i, r = i < cols - 1 ? i + 1 : i;
        const mean = (a[up + l] + a[up + i] + a[up + r] + a[row + l] + a[row + i] + a[row + r] + a[dn + l] + a[dn + i] + a[dn + r]) / 9;
        const v = (a[row + i] + (mean - a[row + i]) * spread) * keep;
        b[row + i] = v; if (v > max) max = v;
      }
    }
    this.a = b; this.b = a; this.max = max;
  }

  // draw into ctx (world pixels). gain: how bright, levels: number of contour lines, width: their thickness.
  // light (optional): a coarser grid { arr, cols, cell } that multiplies the brightness, cell by cell
  draw(ctx, L, mode, gain = 1, levels = 6, width = 1, light = null) {
    if (this.max < 1e-3) return;
    const { cols, rows, cell } = this, tone = v => 1 - Math.exp(-v * gain);
    let a = this.a;
    if (light) {
      const lit = this.lit || (this.lit = new Float32Array(a.length)), r = cell / light.cell, la = light.arr, lc = light.cols;
      for (let j = 0, k = 0; j < rows; j++) { const row = ((j * r) | 0) * lc; for (let i = 0; i < cols; i++, k++) lit[k] = a[k] * la[row + ((i * r) | 0)]; }
      a = lit;
    }
    if (mode === "contours") {
      ctx.strokeStyle = L.white(0.85); ctx.lineWidth = width * L.look.weight; ctx.lineCap = "round";
      const p = new Path2D(), t = new Float32Array(a.length);
      for (let k = 0; k < a.length; k++) t[k] = tone(a[k]);
      for (let n = 1; n <= levels; n++) {
        const lv = n / (levels + 1);
        for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
          const k = j * cols + i, v0 = t[k], v1 = t[k + 1], v2 = t[k + cols + 1], v3 = t[k + cols];
          const s = (v0 > lv ? 8 : 0) | (v1 > lv ? 4 : 0) | (v2 > lv ? 2 : 0) | (v3 > lv ? 1 : 0);
          if (s === 0 || s === 15) continue;
          // where the level crosses each edge of the cell (top, right, bottom, left), centred on cell middles
          const x = (i + 0.5) * cell, y = (j + 0.5) * cell, f = (u, w) => (lv - u) / (w - u || 1e-6);
          const T = [x + f(v0, v1) * cell, y], R = [x + cell, y + f(v1, v2) * cell], B = [x + f(v3, v2) * cell, y + cell], Lf = [x, y + f(v0, v3) * cell];
          const seg = (P, Q) => { p.moveTo(P[0], P[1]); p.lineTo(Q[0], Q[1]); };
          switch (s) {
            case 1: case 14: seg(Lf, B); break;
            case 2: case 13: seg(B, R); break;
            case 3: case 12: seg(Lf, R); break;
            case 4: case 11: seg(T, R); break;
            case 5: seg(Lf, T); seg(B, R); break;
            case 6: case 9: seg(T, B); break;
            case 7: case 8: seg(Lf, T); break;
            case 10: seg(T, R); seg(Lf, B); break;
          }
        }
      }
      ctx.stroke(p);
      return;
    }
    // glow and dither both go through a small picture, one pixel per cell, scaled up
    const d = this.data.data, [wr, wg, wb] = L.WHITE.split(",").map(Number);
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
      let v = tone(a[k]);
      if (mode === "dither") v = v > BAYER[(j & 3) * 4 + (i & 3)] ? 1 : 0;
      const o = k * 4; d[o] = wr; d[o + 1] = wg; d[o + 2] = wb; d[o + 3] = v * 255;
    }
    this.ictx.putImageData(this.data, 0, 0);
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = mode !== "dither";        // dither dots stay crisp
    ctx.drawImage(this.img, 0, 0, cols * cell, rows * cell);
    ctx.imageSmoothingEnabled = smooth;
  }
}
