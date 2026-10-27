import * as mat4 from '../math/mat4.js';
import { Mesh } from '../render/mesh.js';
import { cubicBezier, cubicBezierTangent } from '../math/curves.js';
import { segmentPointsToWorld } from './curves.js';

const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const unit = (v, fb) => { const l = Math.hypot(...v); return l > 1e-8 ? v.map(x => x/l) : fb; };

// grid[r][c] -> triangles with real per-vertex normals; both faces emitted.
// `outward(p)` (optional) says which side the normal should point to.
function gridToMesh(gpu, grid, color, outward) {
  const R = grid.length, C = grid[0].length, out = [];
  const N = grid.map((row, r) => row.map((p, c) => {
    const r0 = Math.max(r-1, 0), r1 = Math.min(r+1, R-1);
    const c0 = Math.max(c-1, 0), c1 = Math.min(c+1, C-1);
    const o = outward ? outward(p) : null;
    let n = unit(cross(sub(grid[r1][c], grid[r0][c]), sub(grid[r][c1], grid[r][c0])),
                 o ? unit(o, [0,0,1]) : [0,0,1]);
    if (o && dot(n, o) < 0) n = n.map(x => -x);
    return n;
  }));
  const v = (p, n, s) => out.push(p[0], p[1], p[2], n[0]*s, n[1]*s, n[2]*s);
  for (let r = 0; r < R-1; r++) for (let c = 0; c < C-1; c++) {
    const a = [r, c], b = [r+1, c], d = [r, c+1], e = [r+1, c+1];
    const P = (i) => grid[i[0]][i[1]], Nn = (i) => N[i[0]][i[1]];
    for (const tri of [[a, b, d], [b, e, d]]) {
      tri.forEach(i => v(P(i), Nn(i), 1));                    // front
      [...tri].reverse().forEach(i => v(P(i), Nn(i), -1));    // back, flipped normal
    }
  }
  return new Mesh(gpu, new Float32Array(out), color);
}

const bez1 = (a, b, c, d, t) => { const u = 1-t; return u*u*u*a + 3*u*u*t*b + 3*u*t*t*c + t*t*t*d; };

/** Hull: revolve a Bézier radius profile r(s) around the LONG (x) axis, lower half only. */
export function createHullMesh(gpu) {
  const LEN = 24, RING = 16, grid = [];
  for (let i = 0; i <= LEN; i++) {
    const s = i / LEN;
    const w = bez1(0, 1.2, 1.2, 0, s);              // 0 at bow & stern, ~0.9 amidships
    const sheer = 0.4 + 0.3 * (2*s - 1) ** 2;       // gunwale rises at the ends
    const row = [];
    for (let j = 0; j <= RING; j++) {
      const th = Math.PI + Math.PI * j / RING;      // π..2π = lower half
      row.push([2*s - 1, sheer + (sheer + 1) * w * Math.sin(th), w * Math.cos(th)]);
    }
    grid.push(row);
  }
  return gridToMesh(gpu, grid, [0.8, 0.3, 0.3], (p) => [0, p[1] - 0.4, p[2]]);
}

/** Ribbon: ONE global sample list, offset along the curve normal, in world coords. */
export function createRibbonMesh(gpu, curve, halfWidth = 0.03, steps = 24) {
  const left = [], right = [];
  curve.segments.forEach((seg, si) => {
    const [p0, p1, p2, p3] = segmentPointsToWorld(seg, curve.aspect);
    for (let i = si === 0 ? 0 : 1; i <= steps; i++) {
      const t = i / steps;                           // last sample is exactly t = 1
      const p = cubicBezier(p0, p1, p2, p3, t);
      const d = cubicBezierTangent(p0, p1, p2, p3, t);
      const l = Math.hypot(d[0], d[1]) || 1;
      const nx = -d[1] / l, ny = d[0] / l;
      left.push([p[0] + nx*halfWidth, p[1] + ny*halfWidth, 0]);
      right.push([p[0] - nx*halfWidth, p[1] - ny*halfWidth, 0]);
    }
  });
  const mesh = gridToMesh(gpu, [left, right], [0.4, 0.8, 0.9]);
  mesh.world = mat4.translate(0, 0, 0.03);          // under the magenta line at z = 0.05
  return mesh;
}