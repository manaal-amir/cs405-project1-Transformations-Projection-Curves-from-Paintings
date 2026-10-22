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
import * as mat4 from '../math/mat4.js';
import { cube } from './geometry.js';
import { Mesh } from '../render/mesh.js';
import { SceneNode } from './node.js';
import { LineMesh } from '../render/line.js';

export function createScene({ gpu, renderer, painting, panel }) {
  const { device } = gpu;
  const cubeData = cube();

  const state = {
    debugAxes: false,
    useSRT:   false,
    // Part A object A.3
    a3: { tx: -0.44, ty: -0.45, tz: 0.33, ry: 0.5, s: 0.25 },
    // Part B animation toggles
    animateLantern: true,
    animateBoat:    true,
    // B — used for the on-screen leaf readout
    showLeafWorld: true,
    drawFrustum: false,
  };

  // ===================== Part A meshes & fixed models =====================
  const crates = {
    a1: new Mesh(gpu, cubeData, [0.85, 0.45, 0.20]),
    a2: new Mesh(gpu, cubeData, [0.20, 0.65, 0.80]),
    //a3: new Mesh(gpu, cubeData, [0.55, 0.35, 0.75]),
  };
  //orange crate
  const modelA1 = mat4.multiply(
    mat4.translate(-0.6, -0.67, 0.3),
    mat4.multiply(mat4.rotateY(0.30), mat4.scale(0.25, 0.20, 0.25))
  );
  //blue crate
  const modelA2 = mat4.multiply(
    mat4.translate(-0.28, -0.67, 0.33),
    mat4.multiply(mat4.rotateY(-0.40), mat4.scale(0.25, 0.20, 0.25))
  );
  //green crate
  //const modelA3 = mat4.multiply(
    //mat4.translate(-0.15, -0.09, 0.33),
    //mat4.multiply(mat4.rotateY(0.5), mat4.scale(0.25, 0.20, 0.25))
  //);

  // ===================== Part B: the scene tree =====================
  // One mesh per node that needs to look different. Shared cube geometry.
  const meshes = {
    quay:    new Mesh(gpu, cubeData, [0.42, 0.30, 0.22]), // dark wood
    post:    new Mesh(gpu, cubeData, [0.28, 0.20, 0.14]), // darker wood
    lantern: new Mesh(gpu, cubeData, [0.95, 0.78, 0.35]), // warm brass
    flame:   new Mesh(gpu, cubeData, [1.00, 0.85, 0.20]), // emissive yellow
    rope:    new Mesh(gpu, cubeData, [0.60, 0.45, 0.28]), // rope
    boat:    new Mesh(gpu, cubeData, [0.30, 0.42, 0.55]), // hull blue-grey
    oar:     new Mesh(gpu, cubeData, [0.55, 0.35, 0.20]), // wood
    orangeCrate: new Mesh(gpu, cubeData, [0.85, 0.45, 0.20]),
    purpleCrate: new Mesh(gpu, cubeData, [0.55, 0.35, 0.75]),
    blueCrate: new Mesh(gpu, cubeData, [0.20, 0.65, 0.80]), 
  };

  // Node colour lookup for the debug axes
  const nodeColours = {
    Quay:        [0.90, 0.55, 0.30],
    MooringPost: [0.55, 0.40, 0.25],
    Lantern:     [0.95, 0.78, 0.35],
    Flame:       [1.00, 0.85, 0.20],
    Rope:        [0.60, 0.45, 0.28],
    Boat:        [0.30, 0.42, 0.55],
    Oar:         [0.55, 0.35, 0.20],
  };

  // Shared axis-line geometry: three coloured line segments per node.
  ///const axisLines = new Float32Array([
    //0, 0, 0,   1.5, 0, 0,
    //0, 0, 0,   0, 1.5, 0,
    //0, 0, 0,   0, 0, 1.5,
  //]);
  //const axisMesh = new LineMesh(gpu, axisLines, [1, 0, 1]);

  const nodeAxes = {};

  // Build the tree in its local-reference frame.
  // Root at the origin. Children are positioned in their parent's space.
    // Debug axis meshes (Red, Green, Blue cubes)
  const axisX = new Mesh(gpu, cubeData, [1, 0, 0]); // Red
  const axisY = new Mesh(gpu, cubeData, [0, 1, 0]); // Green
  const axisZ = new Mesh(gpu, cubeData, [0, 0, 1]); // Blue
  const cameraBody = new Mesh(gpu, cubeData, [1, 1, 1]); // White cube for camera
  const root = new SceneNode('Root', mat4.identity());

    // Parent: Orange Crate
  const crateOrange = new SceneNode('OrangeCrate',
    mat4.multiply(mat4.translate(-0.6, -0.67, 0.3), mat4.multiply(mat4.rotateY(0.3), mat4.scale(0.25, 0.20, 0.25)))
  );
  root.addChild(crateOrange);

    const crateBlue = new SceneNode('BlueCrate',
    mat4.multiply(mat4.translate(-0.28, -0.67, 0.33), mat4.multiply(mat4.rotateY(-0.4), mat4.scale(0.25, 0.20, 0.25)))
  );
  root.addChild(crateBlue);

  // Child: Purple Crate resting on top
  // Because it's a child of the orange crate, we just translate it UP by its own height (0.20)
  const cratePurple = new SceneNode('PurpleCrate',
    mat4.multiply(mat4.translate(0.5, 1.0, 0), mat4.scale(1, 1, 1))
  );
  crateOrange.addChild(cratePurple)

  // Quay sits below the painting. Its children are not attached to it,
  // so the quay's non-uniform scale cannot distort the other objects.
  const quay = new SceneNode('Quay',
    mat4.multiply(mat4.translate(-0.15, -0.85, 0.33), mat4.scale(1.2, 0.10, 0.35))
  );
  root.addChild(quay);

  // The post is an independent object, with a lantern and flame hierarchy.
  const post = new SceneNode('MooringPost',
    mat4.multiply(mat4.translate(-0.71, -0.08, 0.09), mat4.scale(0.06, 0.40, 0.06))
  );
  root.addChild(post);

  const lantern = new SceneNode('Lantern',
    mat4.multiply(mat4.translate(0, 0.58, 0), mat4.scale(0.12, 0.14, 0.12))
  );
  post.addChild(lantern);

  const flame = new SceneNode('Flame',
    mat4.multiply(mat4.translate(0, 0.75, 0.09), mat4.scale(0.5, 0.5, 0.5))
  );
  lantern.addChild(flame);

  // Rope is separate from the post so it is not affected by the post's scale.
  const rope = new SceneNode('Rope',
    mat4.multiply(mat4.translate(-0.45, -0.2, 0.09), mat4.scale(0.45, 0.018, 0.018))
  );
  root.addChild(rope);

  // Boat is in front of the painting and carries its oar as a child.
  const boat = new SceneNode('Boat',
    mat4.multiply(mat4.translate(-0.02, -0.2, 0.09), mat4.scale(0.40, 0.10, 0.16))
  );
  root.addChild(boat);

  const oar = new SceneNode('Oar',
    mat4.multiply(
      mat4.translate(0.15, 0.9, 0),
      mat4.multiply(mat4.rotateZ(0.35), mat4.scale(0.08, 0.9, 0.08))
    )
  );
  boat.addChild(oar);


  root.traverse((node) => {
    if (node.name !== 'Root') {
      nodeAxes[node.name] = {
        x: new Mesh(gpu, cubeData, [1, 0, 0]), // Red
        y: new Mesh(gpu, cubeData, [0, 1, 0]), // Green
        z: new Mesh(gpu, cubeData, [0, 0, 1]), // Blue
      };
    }
  });

  // ===================== Part A panel =====================
  const fa = panel.folder('Part A — Transformations');
  fa.note('Object A.3 is controlled here. All three crates sit on the painted quay.');
  fa.slider('translate X', state.a3, 'tx', -3, 3, 0.01);
  fa.slider('translate Y', state.a3, 'ty', -1, 1, 0.01);
  fa.slider('translate Z', state.a3, 'tz',  0.1, 3, 0.01);
  fa.slider('rotate Y',    state.a3, 'ry', -Math.PI, Math.PI, 0.01);
  fa.slider('scale',       state.a3, 's',   0.1, 2, 0.01);
  fa.toggle('Use S·R·T order', state, 'useSRT');
  const matrixReadout = fa.text('');

  // ===================== Part B panel =====================
  const fb = panel.folder('Part B — Scene graph');
  fb.note('"Ferryman\'s Return": Quay → Post → {Lantern → Flame, Rope → Boat → Oar}.');
  fb.toggle('debug axes', state, 'debugAxes');
  fb.toggle('animate lantern', state, 'animateLantern');
  fb.toggle('animate boat',    state, 'animateBoat');
  fb.toggle('show leaf world matrix', state, 'showLeafWorld');
  const leafReadout = fb.text('');

  // ===================== Helpers =====================
  function buildA3Model(useSRT) {
    const T = mat4.translate(state.a3.tx, state.a3.ty, state.a3.tz);
    const R = mat4.rotateY(state.a3.ry);
    const S = mat4.scale(state.a3.s, state.a3.s, state.a3.s);
    return useSRT
      ? mat4.multiply(S, mat4.multiply(R, T))
      : mat4.multiply(T, mat4.multiply(R, S));
  }

  // Which mesh goes with which node
  const nodeMeshes = {
    OrangeCrate: meshes.orangeCrate,
    BlueCrate: meshes.blueCrate,
    PurpleCrate: meshes.purpleCrate,
    Quay: meshes.quay,
    MooringPost: meshes.post,
    Lantern: meshes.lantern,
    Flame: meshes.flame,
    Rope: meshes.rope,
    Boat: meshes.boat,
    Oar: meshes.oar,
  };

  // ===================== Return API =====================
  return {
    state,
    root,

    update(dt, time) {
      // --- Part A readout
      const mActive = buildA3Model(state.useSRT);
      const mOther  = buildA3Model(!state.useSRT);
      const labelL = state.useSRT ? 'S·R·T (active)' : 'T·R·S (active)';
      const labelR = state.useSRT ? 'T·R·S' : 'S·R·T';
      matrixReadout.set(
        `${labelL.padEnd(16)}      ${labelR}\n` +
        mat4.format(mActive) + '\n\n' + mat4.format(mOther)
      );
      this._modelA3 = mActive;

      // --- Part B: animate the tree's LOCAL transforms, then update worlds.
      // Save base locals so we can rebuild them every frame.
      if (!this._baseLocals) {
        this._baseLocals = {
          lantern: lantern.local,
          boat:    boat.local,
        };
      }

      // Lantern swing: rotateZ about the post, small amplitude
      if (state.animateLantern) {
        const swing = mat4.rotateZ(0.35 * Math.sin(time * 2.1));
        lantern.local = mat4.multiply(this._baseLocals.lantern, swing);
      } else {
        lantern.local = this._baseLocals.lantern;
      }

      // Boat bob: small translateY + rotateX wobble
      if (state.animateBoat) {
        const bobY  = 0.06 * Math.sin(time * 1.7);
        const rollX = 0.08 * Math.sin(time * 1.3 + 1.0);
        const bob   = mat4.multiply(
          mat4.translate(0, bobY, 0),
          mat4.rotateX(rollX)
        );
        boat.local = mat4.multiply(this._baseLocals.boat, bob);
      } else {
        boat.local = this._baseLocals.boat;
      }

      // Update every world matrix from the root.
      root.updateWorld();

      // --- Leaf world matrix readout (Oar)
      if (state.showLeafWorld) {
        const o = oar.world;
        leafReadout.set(
          'Leaf node: Oar\nworld = parent.world · local\n\n' +
          mat4.format(o)
        );
      } else {
        leafReadout.set('(leaf readout hidden)');
      }
    },

          draw(pass, viewProj, mainCamera, mainCameraVP) {
        // --- Part A meshes
        const drawPartA = (mesh, model) => {
          const mvp = mat4.multiply(viewProj, model);
          mesh.draw(pass, mvp, model, renderer);
        };
        drawPartA(crates.a1, modelA1);

        // --- Part B tree: one draw per node that has a mesh
        root.traverse((node) => {
          const mesh = nodeMeshes[node.name];
          if (!mesh) return;
          const mvp = mat4.multiply(viewProj, node.world);
          mesh.draw(pass, mvp, node.world, renderer);
        });

        // --- Debug axes
        if (state.debugAxes) {
          root.traverse((node) => {
            if (node.name === 'Root') return;
            const w = node.world;
            const lenX = Math.hypot(w[0], w[1], w[2]) || 1;
            const lenY = Math.hypot(w[4], w[5], w[6]) || 1;
            const lenZ = Math.hypot(w[8], w[9], w[10]) || 1;

            const rot = new Float32Array([
              w[0] / lenX, w[1] / lenX, w[2] / lenX, 0,
              w[4] / lenY, w[5] / lenY, w[6] / lenY, 0,
              w[8] / lenZ, w[9] / lenZ, w[10] / lenZ, 0,
              w[12],       w[13],       w[14],       1,
            ]);

            const axes = nodeAxes[node.name];
            const drawAxis = (mesh, tx, ty, tz, sx, sy, sz) => {
              const m = mat4.multiply(rot, mat4.multiply(mat4.translate(tx, ty, tz), mat4.scale(sx, sy, sz)));
              mesh.draw(pass, mat4.multiply(viewProj, m), m, renderer);
            };
            drawAxis(axes.x, 0.15, 0, 0,  0.3, 0.03, 0.03);
            drawAxis(axes.y, 0, 0.15, 0,  0.03, 0.3, 0.03);
            drawAxis(axes.z, 0, 0, 0.15,  0.03, 0.03, 0.3);
          });
        }

                // --- Part C: Frustum visualization
        if (state.drawFrustum) {
          const eye = mainCamera.eye;
          const target = mainCamera.target;
          const camMat = mat4.translate(eye[0], eye[1], eye[2]);
          const smallCamMat = mat4.multiply(camMat, mat4.scale(0.2, 0.2, 0.2));
          cameraBody.draw(pass, mat4.multiply(viewProj, smallCamMat), smallCamMat, renderer);

        // Distance from eye to target — stop the frustum at the painting
          const targetDist = Math.hypot(
            mainCamera.target[0] - mainCamera.eye[0],
            mainCamera.target[1] - mainCamera.eye[1],
            mainCamera.target[2] - mainCamera.eye[2]
          );
          const dist = targetDist * 0.98; // slightly before the painting
          const h = Math.tan(mainCamera.fovY / 2) * dist;
          const w = h * 1.77;

          // Direction vector from eye to target
          const dir = [
            target[0] - eye[0],
            target[1] - eye[1],
            target[2] - eye[2]
          ];
          const dLen = Math.hypot(dir[0], dir[1], dir[2]) || 1;
          dir[0] /= dLen; dir[1] /= dLen; dir[2] /= dLen;

          // Right and Up vectors
          const right = [dir[2], 0, -dir[0]]; // cross(dir, up)
          const rLen = Math.hypot(right[0], right[1], right[2]) || 1;
          right[0] /= rLen; right[1] /= rLen; right[2] /= rLen;
          const up = [
            right[1] * dir[2] - right[2] * dir[1],
            right[2] * dir[0] - right[0] * dir[2],
            right[0] * dir[1] - right[1] * dir[0]
          ];

          // Far corners
          const cx = eye[0] + dir[0] * dist;
          const cy = eye[1] + dir[1] * dist;
          const cz = eye[2] + dir[2] * dist;

          const corners = [
            [cx - right[0]*w - up[0]*h, cy - right[1]*w - up[1]*h, cz - right[2]*w - up[2]*h],
            [cx + right[0]*w - up[0]*h, cy + right[1]*w - up[1]*h, cz + right[2]*w - up[2]*h],
            [cx + right[0]*w + up[0]*h, cy + right[1]*w + up[1]*h, cz + right[2]*w + up[2]*h],
            [cx - right[0]*w + up[0]*h, cy - right[1]*w + up[1]*h, cz - right[2]*w + up[2]*h],
          ];

          const frustumLines = new Float32Array([
            eye[0], eye[1], eye[2], ...corners[0],
            eye[0], eye[1], eye[2], ...corners[1],
            eye[0], eye[1], eye[2], ...corners[2],
            eye[0], eye[1], eye[2], ...corners[3],
          ]);
          
          const frustumMesh = new LineMesh(gpu, frustumLines, [0.2, 0.8, 1.0]);
          frustumMesh.draw(pass, viewProj, renderer);
        }
      },

    reset() {
      // Part A
      state.useSRT = false;
      state.a3.tx = -0.44; state.a3.ty = -0.45; state.a3.tz = 0.33;
      state.a3.ry = 0.5; state.a3.s = 0.25;
      // Part B — reset the two animated locals to their initial values
      if (this._baseLocals) {
        lantern.local = this._baseLocals.lantern;
        boat.local    = this._baseLocals.boat;
      }
      root.updateWorld();
    },
  };
}