/**
 * YOUR SCENE — Parts A, B and D live here (and in files you add next to it).
 *
 * main.js calls, every frame:
 *     scene.update(dt, time)          dt and time in seconds
 *     scene.draw(pass, viewProj)      inside the frame's render pass
 * and scene.reset() from the panel's "reset" button.
 *
 * Suggested steps
 *   Part A  Write a small mesh pipeline (copy the structure of
 *           render/painting.js: vertex buffer → uniform buffer → bind group
 *           → pipeline → draw). Use geometry.js for cube data. Place at least
 *           three objects in front of the painting (z > 0) with YOUR mat4.
 *   Part B  Build a SceneNode tree (scene/node.js), call root.updateWorld()
 *           in update(), and draw every node with  viewProj · node.world.
 *   Part D  Draw control points and the curve over the painting
 *           (topology 'line-strip' or 'point-list' works for a start).
 *
 * WebGPU gotcha: queue.writeBuffer() calls all run BEFORE the frame's
 * commands execute. If several objects share ONE uniform buffer, they all
 * see the last value written. Give each object its own uniform buffer (or
 * its own slice of a big one, with a dynamic offset).
 *
 * Call renderer.countDraw(vertexCount) after each draw so the vertex
 * counter in the panel is correct (Part E).
 */
import { cube } from './geometry.js';
import { Mesh } from '../render/mesh.js';
import * as mat4 from '../math/mat4.js';

export function createScene({ gpu, renderer, painting, panel }) {
  const { device } = gpu;
  const cubeData = cube();

  const state = {
    debugAxes: false,
    useSRT:   false,                    // false = T·R·S (default), true = S·R·T
    // Object A.3 (UI-controlled)
    a3: {
      tx: 0, ty: -0.7, tz: 1.2,
      ry: 0.5,
      s:  0.45,
    },
  };

  // --- Three meshes, distinct colours so screenshots read clearly.
  const meshes = {
    crate1: new Mesh(gpu, cubeData, [0.85, 0.45, 0.20]),  // orange
    crate2: new Mesh(gpu, cubeData, [0.20, 0.65, 0.80]),  // teal
    crate3: new Mesh(gpu, cubeData, [0.55, 0.35, 0.75]),  // violet (UI-driven)
  };

  // --- Fixed model matrices for A.1, A.2 (these do NOT use the TRS/SRT switch).
  const modelA1 = mat4.multiply(
    mat4.translate(-1.2, -0.7, 0.6),
    mat4.multiply(mat4.rotateY(0.3), mat4.scale(0.35, 0.35, 0.35))
  );
  const modelA2 = mat4.multiply(
    mat4.translate( 1.1, -0.7, 0.8),
    mat4.multiply(mat4.rotateY(-0.4), mat4.scale(0.40, 0.40, 0.40))
  );

  // --- Panel folder for Part A.
  const f = panel.folder('Part A — Transformations');
  f.note('Object A.3 is controlled here. All three objects sit on the painted quay (z > 0).');
  //const objFolder = f.folder ? f.folder('Object A.3') : null;

  // The provided panel's folder() returns controls; there's no nested folder()
  // on controls — so use plain sliders inline.
  f.slider('translate X', state.a3, 'tx', -3, 3, 0.01);
  f.slider('translate Y', state.a3, 'ty', -1, 1, 0.01);
  f.slider('translate Z', state.a3, 'tz',  0.1, 3, 0.01);
  f.slider('rotate Y',    state.a3, 'ry', -Math.PI, Math.PI, 0.01);
  f.slider('scale',       state.a3, 's',   0.1, 2, 0.01);
  f.toggle('Use S·R·T order', state, 'useSRT');

  // On-screen matrix readout (both orders, side by side).
  const matrixReadout = f.text('');

  // --- Helpers ----------------------------------------------------------
  function buildA3Model() {
    const T = mat4.translate(state.a3.tx, state.a3.ty, state.a3.tz);
    const R = mat4.rotateY(state.a3.ry);
    const S = mat4.scale(state.a3.s, state.a3.s, state.a3.s);
    return state.useSRT
      ? mat4.multiply(S, mat4.multiply(R, T))   // S · R · T
      : mat4.multiply(T, mat4.multiply(R, S));  // T · R · S
  }

  function buildA3ModelAlt() {
    // The other order, for the on-screen side-by-side display.
    const T = mat4.translate(state.a3.tx, state.a3.ty, state.a3.tz);
    const R = mat4.rotateY(state.a3.ry);
    const S = mat4.scale(state.a3.s, state.a3.s, state.a3.s);
    return state.useSRT
      ? mat4.multiply(T, mat4.multiply(R, S))
      : mat4.multiply(S, mat4.multiply(R, T));
  }

  return {
    state,

    update(dt, time) {
      // Part A has no animation yet — that's Part B.
      const m3  = buildA3Model();
      const m3b = buildA3ModelAlt();
      const labelL = state.useSRT ? 'S·R·T (active)' : 'T·R·S (active)';
      const labelR = state.useSRT ? 'T·R·S' : 'S·R·T';
      matrixReadout.set(
        `${labelL.padEnd(16)}      ${labelR}\n` +
        mat4.format(m3) + '\n\n' + mat4.format(m3b)
      );
      this._modelA3 = m3;
    },

    draw(pass, viewProj) {
      const drawMesh = (mesh, model) => {
        const mvp = mat4.multiply(viewProj, model);
        mesh.draw(pass, mvp, model, renderer);
      };
      drawMesh(meshes.crate1, modelA1);
      drawMesh(meshes.crate2, modelA2);
      drawMesh(meshes.crate3, this._modelA3 || buildA3Model());
    },

    reset() {
      state.useSRT = false;
      state.a3.tx = 0; state.a3.ty = -0.7; state.a3.tz = 1.2;
      state.a3.ry = 0.5; state.a3.s = 0.45;
    },
  };
}