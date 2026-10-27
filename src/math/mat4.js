/**
 * mat4 — 4×4 matrices for Parts A and C.
 *
 * CONVENTIONS (the tests check exactly these):
 *   • A matrix is a Float32Array(16) in COLUMN-MAJOR order — the layout WebGPU
 *     expects for a mat4x4f in a uniform buffer. Element (row r, column c)
 *     lives at index  c * 4 + r.  The translation of an affine matrix is
 *     therefore at indices 12, 13, 14.
 *   • Column vectors: a point p is transformed as  M · p.
 *     multiply(A, B) returns A·B, so B is applied FIRST.
 *   • Right-handed world space. Angles in RADIANS. A positive angle rotates
 *     counter-clockwise when you look down the axis towards the origin
 *     (rotateZ(π/2) takes +x to +y).
 *   • View space: the camera sits at the origin and looks down −z, +y is up.
 *   • Clip space is WebGPU's: after the divide by w, x and y are in [−1, 1]
 *     and z is in [0, 1] (near → 0, far → 1). NOT OpenGL's [−1, 1].
 *
 * No maths libraries (no gl-matrix, no Three.js). Tests: tests/mat4.test.js
 */
import { sub, cross, dot, normalize } from './vec3.js';

/* ------------------------------------------------------------- Part A ---- */

/** The 4×4 identity. */
export function identity() {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
}

/** A · B (apply B first, then A). Does not modify a or b. */
export function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) {
        s += a[k * 4 + r] * b[c * 4 + k]; // (A·B)[r][c] = Σ_k A[r][k] · B[k][c]
      }
      out[c * 4 + r] = s;
    }
  }
  return out;
}

/** Translation by (tx, ty, tz). */
export function translate(tx, ty, tz) {
  const m = identity();
  m[12] = tx; m[13] = ty; m[14] = tz;
  return m;
}

/** Rotation by `rad` about the x axis. */
export function rotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  // column 1 = (0, c, s, 0); column 2 = (0, -s, c, 0)
  const m = identity();
  m[5] = c;  m[6] = s;
  m[9] = -s; m[10] = c;
  return m;
}

/** Rotation by `rad` about the y axis. */
export function rotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  // column 0 = (c, 0, -s, 0); column 2 = (s, 0, c, 0)
  const m = identity();
  m[0] = c;  m[2] = -s;
  m[8] = s;  m[10] = c;
  return m;
}

/** Rotation by `rad` about the z axis. */
export function rotateZ(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  // column 0 = (c, s, 0, 0); column 1 = (-s, c, 0, 0)
  const m = identity();
  m[0] = c;  m[1] = s;
  m[4] = -s; m[5] = c;
  return m;
}

/** Non-uniform scale by (sx, sy, sz). */
export function scale(sx, sy, sz) {
  const m = identity();
  m[0] = sx; m[5] = sy; m[10] = sz;
  return m;
}

/** Mᵀ */
export function transpose(m) {
  const out = new Float32Array(16);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      out[c * 4 + r] = m[r * 4 + c];
    }
  }
  return out;
}

/**
 * Inverse of a RIGID transform M = T·R (rotation + translation only, no scale).
 * M = [R | t; 0 0 0 1]  →  M⁻¹ = [Rᵀ | −Rᵀ t; 0 0 0 1].
 * Not valid for matrices with scale or shear (e.g. world matrices of scaled nodes).
 */
export function invertRigid(m) {
  const tx = m[12], ty = m[13], tz = m[14];
  const out = new Float32Array(16);
  // Rᵀ: out[c*4 + r] = m[r*4 + c] for the 3×3 block
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[c * 4 + r] = m[r * 4 + c];
    }
  }
  // new translation = −Rᵀ · t
  out[12] = -(out[0] * tx + out[4] * ty + out[8]  * tz);
  out[13] = -(out[1] * tx + out[5] * ty + out[9]  * tz);
  out[14] = -(out[2] * tx + out[6] * ty + out[10] * tz);
  out[15] = 1;
  return out;
}

/** M · v for a 4-component v = [x, y, z, w]; returns a plain array [x', y', z', w']. */
export function transformVec4(m, v) {
  const x = v[0], y = v[1], z = v[2], w = v[3];
  return [
    m[0] * x + m[4] * y + m[8]  * z + m[12] * w,
    m[1] * x + m[5] * y + m[9]  * z + m[13] * w,
    m[2] * x + m[6] * y + m[10] * z + m[14] * w,
    m[3] * x + m[7] * y + m[11] * z + m[15] * w,
  ];
}

/* ------------------------------------------------------------- Part C ---- */

/**
 * View matrix for a camera at `eye` looking at `target`, with `up` as the
 * approximate up direction. The camera basis comes from two cross products:
 *   f = normalize(target − eye)      (forward)
 *   s = normalize(f × up)            (right)
 *   u = s × f                        (true up)
 * Degenerate case: if up ∥ f then f × up ≈ 0, so `up` is nudged first.
 * eye, target, up: [x, y, z]
 */
export function lookAt(eye, target, up) {
  const f = normalize(sub(target, eye));
  let s = cross(f, up);
  if (Math.hypot(s[0], s[1], s[2]) < 1e-6) {
    // up is (almost) parallel to the view direction: nudge it and retry
    const nudge = [up[0] + 1e-3, up[1], up[2] + 1e-3];
    s = cross(f, nudge);
  }
  s = normalize(s);
  const u = cross(s, f);

  // The view matrix is the INVERSE of the camera's rigid transform, so its
  // ROWS are s, u, −f and its translation is (−s·eye, −u·eye, +f·eye).
  const m = new Float32Array(16);
  m[0] = s[0];  m[4] = s[1];  m[8]  = s[2];  m[12] = -dot(s, eye);
  m[1] = u[0];  m[5] = u[1];  m[9]  = u[2];  m[13] = -dot(u, eye);
  m[2] = -f[0]; m[6] = -f[1]; m[10] = -f[2]; m[14] =  dot(f, eye);
  m[3] = 0;     m[7] = 0;     m[11] = 0;     m[15] = 1;
  return m;
}

/**
 * Perspective projection for WebGPU (depth z ∈ [0, 1]).
 * fovY: vertical field of view in radians; aspect = width / height;
 * near, far: positive distances along −z.
 */
export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const m = new Float32Array(16);
  m[0]  = f / aspect;
  m[5]  = f;
  m[10] = far / (near - far);
  m[11] = -1;
  m[14] = (near * far) / (near - far);
  // m[15] = 0 already
  return m;
}

/**
 * Orthographic projection for WebGPU (depth z ∈ [0, 1]) of the box
 * x ∈ [left, right], y ∈ [bottom, top], z ∈ [−near, −far] in view space.
 */
export function orthographic(left, right, bottom, top, near, far) {
  const m = new Float32Array(16);
  m[0]  =  2 / (right - left);
  m[5]  =  2 / (top - bottom);
  m[10] = -1 / (far - near);
  m[12] = -(right + left) / (right - left);
  m[13] = -(top + bottom) / (top - bottom);
  m[14] = -near / (far - near);
  m[15] =  1;
  return m;
}

/* ------------------------------------------------- provided (not graded) - */

/**
 * Pretty-print a column-major matrix as four rows, for showing matrices on
 * screen (Part A asks you to display T·R·S and S·R·T).
 */
export function format(m, digits = 2) {
  if (!m) return '(none)';
  const w = digits + 4;
  let s = '';
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) s += (+m[c * 4 + r]).toFixed(digits).padStart(w);
    if (r < 3) s += '\n';
  }
  return s;
}