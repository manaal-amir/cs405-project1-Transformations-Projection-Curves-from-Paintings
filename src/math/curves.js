/**
 * curves — Part D.
 *
 * Points are plain arrays of any dimension: [x, y] in the plane of the
 * painting, or [x, y, z] in world space. Every function must work for both
 * (the tests use 2D and 3D). Return new arrays; never modify the inputs.
 *
 * A piecewise cubic Bézier curve is an array of segments, each segment being
 * four control points [P0, P1, P2, P3]. Consecutive segments share a joint:
 * segments[i][3] equals segments[i + 1][0].
 *
 * Tests: tests/curves.test.js
 */
import { todo } from './todo.js';

/* ---------------------------------------------------------- Bézier ------ */

/** The four cubic Bernstein basis values [B0(t), B1(t), B2(t), B3(t)]. */
export function bernstein3(t) { const u = 1 - t;
  return [
    u * u * u,           // B0,3 = (1-t)^3
    3 * u * u * t,       // B1,3 = 3(1-t)^2 t
    3 * u * t * t,       // B2,3 = 3(1-t) t^2
    t * t * t,           // B3,3 = t^3
  ]; }

/** Point on the cubic Bézier curve with control points p0..p3 at t ∈ [0, 1]. */
export function cubicBezier(p0, p1, p2, p3, t) { const [b0, b1, b2, b3] = bernstein3(t);
  const n = p0.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = b0 * p0[i] + b1 * p1[i] + b2 * p2[i] + b3 * p3[i];
  }
  return out; }

/** First derivative dB/dt of the cubic Bézier at t (not normalised). */
export function cubicBezierTangent(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = 3 * u * u;
  const b = 6 * u * t;
  const c = 3 * t * t;
  const n = p0.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = a * (p1[i] - p0[i]) + b * (p2[i] - p1[i]) + c * (p3[i] - p2[i]);
  }
  return out;
}

/**
 * de Casteljau's construction for any number of control points.
 * Returns every level, for drawing the construction:
 *   levels[0] = the input points (n points)
 *   levels[1] = n − 1 interpolated points
 *   …
 *   levels[n − 1] = [the point on the curve]
 */
export function deCasteljau(points, t) {const levels = [points.map(p => p.slice())];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1];
    const next = [];
    for (let i = 0; i < prev.length - 1; i++) {
      const n = prev[i].length;
      const out = new Array(n);
      for (let j = 0; j < n; j++) {
        out[j] = prev[i][j] * (1 - t) + prev[i + 1][j] * t;
      }
      next.push(out);
    }
    levels.push(next);
  }
  return levels;}

/* ----------------------------------------------- piecewise, C¹ joints --- */

/**
 * Given the last two control points P2, P3 of one segment, return the P1 of
 * the NEXT segment that makes the joint at P3 C¹-continuous.
 */
export function c1NextControl(p2, p3) { const n = p3.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = 2 * p3[i] - p2[i];
  }
  return out;}

/**
 * Evaluate a piecewise cubic Bézier at a global parameter u ∈ [0, 1] that
 * runs over the whole curve: with n segments, segment i covers
 * u ∈ [i/n, (i+1)/n]. u = 0 is the first P0, u = 1 the last P3.
 */
export function evalPiecewise(segments, u) { const n = segments.length;
  const t = Math.min(Math.max(u, 0), 1) * n;
  const i = Math.min(Math.floor(t), n - 1);
  const lt = t - i;
  const s = segments[i];
  const p0 = s[0] !== undefined ? s[0] : s.p0;
  const p1 = s[1] !== undefined ? s[1] : s.p1;
  const p2 = s[2] !== undefined ? s[2] : s.p2;
  const p3 = s[3] !== undefined ? s[3] : s.p3;
  return cubicBezier(p0, p1, p2, p3, lt);}

/* ---------------------------- second curve family: implement ONE -------- */
/* The tests skip whichever of the two you leave as a TODO, and fail only   */
/* if you implement neither.                                                */

/**
 * Uniform Catmull–Rom: the segment between p1 and p2 (passes through both),
 * t ∈ [0, 1], with tangents (p2 − p0)/2 at p1 and (p3 − p1)/2 at p2.
 */
export function catmullRom(p0, p1, p2, p3, t) { const t2 = t * t;
  const t3 = t2 * t;
  const b0 = -0.5 * t3 + t2 - 0.5 * t;
  const b1 =  1.5 * t3 - 2.5 * t2 + 1;
  const b2 = -1.5 * t3 + 2.0 * t2 + 0.5 * t;
  const b3 =  0.5 * t3 - 0.5 * t2;
  const n = p1.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = b0 * p0[i] + b1 * p1[i] + b2 * p2[i] + b3 * p3[i];
  }
  return out;}

/** Uniform cubic B-spline basis values [N0(t), N1(t), N2(t), N3(t)]. */
export function bsplineBasis(t) { return todo('curves.bsplineBasis'); }

/** Point on the uniform cubic B-spline segment controlled by p0..p3. */
export function bspline(p0, p1, p2, p3, t) { return todo('curves.bspline'); }
