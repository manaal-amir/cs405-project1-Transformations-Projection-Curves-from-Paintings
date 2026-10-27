/**
 * Curve export — Part D.
 *
 * Format (control points in NORMALISED painting coordinates:
 * u, v ∈ [0, 1], origin at the TOP-LEFT corner, v downwards — the same as
 * texture coordinates):
 *
 * {
 *   "painting": "kabatas",
 *   "kind": "bezier-c1",
 *   "segments": [ [[u,v],[u,v],[u,v],[u,v]], ... ]   // 4 points per segment
 * }
 *
 * The painting quad spans x ∈ [−a, a], y ∈ [−1, 1] at z = 0 (a = image
 * width / height), so  u = (x + a) / (2a)  and  v = (1 − y) / 2.
 */

/** Build the export object. `paintingId` must match the id in config.js. */
export function curveToJSON(segments, paintingId = 'kabatas') {
  return {
    painting: paintingId,
    kind: 'bezier-c1',
    segments: segments.map((seg) => seg.map((p) => [p[0], p[1]])),
  };
}

/** Trigger a browser download of `data` as pretty-printed JSON. */
export function downloadJSON(data, filename = 'curve.json') {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}