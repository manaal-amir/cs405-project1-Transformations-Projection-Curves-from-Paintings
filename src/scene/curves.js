import * as curveMath from '../math/curves.js';
import { cubicBezier, cubicBezierTangent, deCasteljau } from '../math/curves.js';
import * as mat4 from '../math/mat4.js';
import { LineMesh, stripToList } from '../render/line.js';
import { Mesh } from '../render/mesh.js';
import { cube } from './geometry.js';

export const DEFAULT_SHORELINE_SEGMENTS = [
  [
    [0.03128306127770453, 0.5020351358984426],
    [0.1554158567562175,  0.4659184639244054],
    [0.24878704395775858, 0.4109482624858918],
    [0.3577200956928897,  0.3468163608076258],
  ],
  [
    [0.3577200956928897,  0.3468163608076258],
    [0.46665314742802083, 0.2826844591293598],
    [0.5819341162194124,  0.2726705985343206],
    [0.6778498803838878,  0.27535509893755805],
  ],
  [
    [0.6778498803838878,  0.27535509893755805],
    [0.7737656445483633,  0.27803959934079553],
    [0.8779309958157616,  0.25153467831420206],
    [0.9690790595125038,  0.26802573874575625],
  ],
];

export function uvToWorld(u, v, aspect) {
  return [ (u * 2 - 1) * aspect, (1 - v * 2), 0 ];
}

export function segmentPointsToWorld(seg, aspect) {
  return seg.map(([u, v]) => uvToWorld(u, v, aspect));
}

/**
 * Move a control point while keeping the piecewise Bézier C¹ at every joint.
 *   joint (pt 3 / pt 0): weld the neighbour and drag both handles with it
 *   handle (pt 2 / pt 1): mirror the opposite handle through the joint
 * C¹ condition: P3 - P2 of segment k  ==  P1' - P0' of segment k+1.
 */
export function moveControlPoint(segs, seg, pt, u, v) {
  const [ou, ov] = segs[seg][pt];
  const du = u - ou, dv = v - ov;
  const shift = (s, i) => { segs[s][i] = [segs[s][i][0] + du, segs[s][i][1] + dv]; };
  segs[seg][pt] = [u, v];
  if (pt === 3 && seg < segs.length - 1) {
    segs[seg + 1][0] = [u, v]; shift(seg, 2); shift(seg + 1, 1);
  } else if (pt === 0 && seg > 0) {
    segs[seg - 1][3] = [u, v]; shift(seg, 1); shift(seg - 1, 2);
  } else if (pt === 2 && seg < segs.length - 1) {
    const j = segs[seg][3]; segs[seg + 1][1] = [2 * j[0] - u, 2 * j[1] - v];
  } else if (pt === 1 && seg > 0) {
    const j = segs[seg][0]; segs[seg - 1][2] = [2 * j[0] - u, 2 * j[1] - v];
  }
}

export class CurveRenderer {
  constructor(gpu, aspect) {
    this.gpu = gpu;
    this.aspect = aspect;
    this.segments = DEFAULT_SHORELINE_SEGMENTS.map(s => s.map(p => [p[0], p[1]]));
    this.version = 0;            // bump when control points change (ribbon rebuilds)

    const cubeData = cube();

    // One persistent mesh per control point (3 segments x 4 points)
    this.pointMeshes = [];
    for (let i = 0; i < 12; i++) this.pointMeshes.push(new Mesh(gpu, cubeData, [1.0, 1.0, 0.0]));

    // de Casteljau: levels 1..3 hold 3 + 2 + 1 = 6 points. One mesh EACH
    // (a shared uniform buffer would draw them all at the last position).
    this.dcTiny = [];
    for (let i = 0; i < 6; i++) this.dcTiny.push(new Mesh(gpu, cubeData, [0.4, 0.9, 1.0]));

    // Persistent line objects
    this.curveLine = new LineMesh(gpu, new Float32Array(0), [1.0, 0.2, 1.0]);
    this.catmullLine = new LineMesh(gpu, new Float32Array(0), [0.2, 1.0, 0.4]);
    this.dcLine = new LineMesh(gpu, new Float32Array(0), [0.4, 0.9, 1.0]);

    this.showDeCasteljau = false;
    this.showCatmull = false;
    this.tValue = 0.5;
  }

  update() { this.version++; }

  draw(pass, viewProj, renderer) {
    // --- Bézier curve: all segments -> one polyline -> line-list pairs
    const poly = [];
    const SAMPLES_PER_SEG = 40;
    for (const seg of this.segments) {
      const [p0, p1, p2, p3] = segmentPointsToWorld(seg, this.aspect);
      const startI = poly.length === 0 ? 0 : 1;           // don't duplicate the joint
      for (let i = startI; i <= SAMPLES_PER_SEG; i++) {
        const p = cubicBezier(p0, p1, p2, p3, i / SAMPLES_PER_SEG);
        poly.push(p[0], p[1], p[2] + 0.05);
      }
    }
    this.curveLine.set(stripToList(new Float32Array(poly)));
    this.curveLine.draw(pass, viewProj, renderer);

    // --- Catmull–Rom through the 4 anchor points (the Bézier joints)
    if (this.showCatmull && typeof curveMath.catmullRom === 'function') {
      const s = this.segments;
      const A = [s[0][0], s[0][3], s[1][3], s[2][3]].map(([u, v]) => uvToWorld(u, v, this.aspect));
      const P = [A[0], ...A, A[A.length - 1]];           // duplicate the end points
      const cr = [];
      for (let i = 0; i < P.length - 3; i++) {
        for (let k = (i === 0 ? 0 : 1); k <= 30; k++) {
          const q = curveMath.catmullRom(P[i], P[i + 1], P[i + 2], P[i + 3], k / 30);
          cr.push(q[0], q[1], q[2] + 0.07);
        }
      }
      this.catmullLine.set(stripToList(new Float32Array(cr)));
      this.catmullLine.draw(pass, viewProj, renderer);
    }

    // --- Control points
    let idx = 0;
    for (let si = 0; si < this.segments.length; si++) {
      for (let pi = 0; pi < this.segments[si].length; pi++) {
        const [u, v] = this.segments[si][pi];
        const [x, y, z] = uvToWorld(u, v, this.aspect);
        const m = mat4.multiply(mat4.translate(x, y, z + 0.15), mat4.scale(0.06, 0.06, 0.06));
        this.pointMeshes[idx].draw(pass, mat4.multiply(viewProj, m), m, renderer);
        idx++;
      }
    }

    // --- de Casteljau construction on segment 0
    if (this.showDeCasteljau) {
      const [p0, p1, p2, p3] = segmentPointsToWorld(this.segments[0], this.aspect);
      const levels = deCasteljau([p0, p1, p2, p3], this.tValue);

      const lines = [];
      for (let lvl = 1; lvl < levels.length; lvl++) {
        const lv = levels[lvl];
        for (let i = 0; i < lv.length - 1; i++) lines.push(lv[i], lv[i + 1]);   // already pairs
      }
      const dcArr = new Float32Array(lines.length * 3);
      lines.forEach((p, i) => { dcArr[i*3] = p[0]; dcArr[i*3+1] = p[1]; dcArr[i*3+2] = p[2] + 0.1; });
      this.dcLine.set(dcArr);
      this.dcLine.draw(pass, viewProj, renderer);

      let k = 0;
      for (let lvl = 1; lvl < levels.length; lvl++) {
        for (const p of levels[lvl]) {
          if (k >= this.dcTiny.length) break;
          const m = mat4.multiply(mat4.translate(p[0], p[1], p[2] + 0.1), mat4.scale(0.03, 0.03, 0.03));
          this.dcTiny[k++].draw(pass, mat4.multiply(viewProj, m), m, renderer);
        }
      }
    }
  }

  sampleCurve(s) {
    const n = this.segments.length;
    const clamped = Math.max(0, Math.min(1, s));
    const segIndex = Math.min(Math.floor(clamped * n), n - 1);
    const localT = clamped * n - segIndex;
    const [p0, p1, p2, p3] = segmentPointsToWorld(this.segments[segIndex], this.aspect);
    return {
      pos: cubicBezier(p0, p1, p2, p3, localT),
      tan: cubicBezierTangent(p0, p1, p2, p3, localT),
    };
  }
}