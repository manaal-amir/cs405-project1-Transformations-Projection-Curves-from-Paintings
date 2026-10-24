/**
 * Curve export — Part D.
 *
 * Required JSON format (control points in NORMALISED painting coordinates:
 * u, v ∈ [0, 1], origin at the TOP-LEFT corner of the painting, v downwards,
 * the same as texture coordinates):
 *
 * {
 *   "painting": "kavunlu",
 *   "kind": "bezier-c1",                 // or "catmull-rom" / "bspline"
 *   "segments": [                          // for "bezier-c1": 4 points each
 *     [[0.12, 0.40], [0.18, 0.31], [0.27, 0.30], [0.33, 0.38]],
 *     ...
 *   ],
 *   "points": [[u, v], ...]                // for "catmull-rom" / "bspline"
 * }
 *
 * The painting quad spans x ∈ [−a, a], y ∈ [−1, 1] at z = 0 (a = image
 * width / height), so  u = (x + a) / (2a)  and  v = (1 − y) / 2.
 */
import { todo } from '../math/todo.js';

/** TODO (Part D): build the object above from your curve data. */
/**
 * Curve export (Part D). Control points are in normalized painting coordinates:
 * u, v ∈ [0, 1], origin top-left, v down. Returns an object you can JSON.stringify().
 */
export function curveToJSON(segments, paintingId = 'kabatas') {
  return {
    painting: paintingId,
    format: 'normalized-uv',
    segments: segments.map(seg => ({
      p0: [seg[0][0], seg[0][1]],
      p1: [seg[1][0], seg[1][1]],
      p2: [seg[2][0], seg[2][1]],
      p3: [seg[3][0], seg[3][1]],
    })),
  };
}

export function downloadJSON(data, filename = 'curve.json') {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);

}
