import { cubicBezier, cubicBezierTangent, deCasteljau } from '../math/curves.js';
import * as mat4 from '../math/mat4.js';
import { LineMesh } from '../render/line.js';
import { Mesh } from '../render/mesh.js';
import { cube } from './geometry.js';

export const DEFAULT_SHORELINE_SEGMENTS = [
  [ [0.00, 0.32], [0.20, 0.28], [0.30, 0.28], [0.40, 0.30] ],
  [ [0.40, 0.30], [0.50, 0.32], [0.60, 0.30], [0.75, 0.30] ],
  [ [0.75, 0.30], [0.85, 0.28], [0.92, 0.28], [1.00, 0.32] ],
];

export function uvToWorld(u, v, aspect) {
  return [ (u * 2 - 1) * aspect, (1 - v * 2), 0 ];
}

export function segmentPointsToWorld(seg, aspect) {
  return seg.map(([u, v]) => uvToWorld(u, v, aspect));
}
export class CurveRenderer {
  constructor(gpu, aspect) {
    this.gpu = gpu;
    this.aspect = aspect;
    this.segments = DEFAULT_SHORELINE_SEGMENTS.map(s => s.map(p => [p[0], p[1]]));

    const cubeData = cube();
    this._cubeData = cubeData;

    // One persistent mesh per control point (12 total: 3 segments × 4 points)
    this.pointMeshes = [];
    for (let i = 0; i < 12; i++) {
      this.pointMeshes.push(new Mesh(gpu, cubeData, [1.0, 1.0, 0.0]));
    }

    // Curve drawn as one line-strip
    this.dcTinyMesh = new Mesh(gpu, cubeData, [0.4, 0.9, 1.0]);
    this.showDeCasteljau = false;
    this.tValue = 0.5;
  }

  update() {
    // No cached polyline — we draw each frame by sampling
  }

  draw(pass, viewProj, renderer) {
    // --- Build the whole curve as ONE line-strip polyline
    const samples = [];
    const SAMPLES_PER_SEG = 40;
    for (const seg of this.segments) {
      const [p0, p1, p2, p3] = segmentPointsToWorld(seg, this.aspect);
      const startI = samples.length === 0 ? 0 : 1;
      for (let i = startI; i <= SAMPLES_PER_SEG; i++) {
        const t = i / SAMPLES_PER_SEG;
        const p = cubicBezier(p0, p1, p2, p3, t);
        samples.push([p[0], p[1], p[2] + 0.05]);
      }
    }

    const arr = new Float32Array(samples.length * 3);
    for (let i = 0; i < samples.length; i++) {
      arr[i*3]     = samples[i][0];
      arr[i*3 + 1] = samples[i][1];
      arr[i*3 + 2] = samples[i][2];
    }
    const curveLine = new LineMesh(this.gpu, arr, [1.0, 0.2, 1.0]);
    curveLine.draw(pass, viewProj, renderer);

    // --- Control points: ONE persistent mesh per point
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

    // --- de Casteljau
    if (this.showDeCasteljau) {
      const seg = this.segments[0];
      const [p0, p1, p2, p3] = segmentPointsToWorld(seg, this.aspect);
      const levels = deCasteljau([p0, p1, p2, p3], this.tValue);

      const lines = [];
      for (let lvl = 1; lvl < levels.length; lvl++) {
        const lv = levels[lvl];
        if (lv.length < 2) continue;
        for (let i = 0; i < lv.length - 1; i++) {
          lines.push(lv[i], lv[i + 1]);
        }
      }
      if (lines.length > 0) {
        const dcArr = new Float32Array(lines.length * 3);
        for (let i = 0; i < lines.length; i++) {
          dcArr[i*3]     = lines[i][0];
          dcArr[i*3 + 1] = lines[i][1];
          dcArr[i*3 + 2] = lines[i][2] + 0.1;
        }
        const dcLine = new LineMesh(this.gpu, dcArr, [0.4, 0.9, 1.0]);
        dcLine.draw(pass, viewProj, renderer);
      }

      for (let lvl = 1; lvl < levels.length; lvl++) {
        for (const p of levels[lvl]) {
          const m = mat4.multiply(
            mat4.translate(p[0], p[1], p[2] + 0.1),
            mat4.scale(0.03, 0.03, 0.03)
          );
          this.dcTinyMesh.draw(pass, mat4.multiply(viewProj, m), m, renderer);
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
    const pos = cubicBezier(p0, p1, p2, p3, localT);
    const tan = cubicBezierTangent(p0, p1, p2, p3, localT);
    return { pos, tan };
  }
}