import * as mat4 from '../math/mat4.js';
import { cube } from './geometry.js';
import { Mesh } from '../render/mesh.js';
import { SceneNode } from './node.js';
import { CurveRenderer } from './curves.js';
import { curveToJSON, downloadJSON } from './curveExport.js';
import { LineMesh } from '../render/line.js';

export function createScene({ gpu, renderer, painting, panel }) {
  const { device } = gpu;
  const cubeData = cube();

  // --- State (declared FIRST so everything below can use it)
  const state = {
    debugAxes: false,
    useSRT: false,
    a3: { tx: -0.44, ty: -0.45, tz: 0.33, ry: 0.5, s: 0.25 },
    animateLantern: true,
    animateBoat: true,
    showLeafWorld: true,
    drawFrustum: false,
  };

  // --- Part A meshes
  const crates = {
    a1: new Mesh(gpu, cubeData, [0.85, 0.45, 0.20]),
  };
  const modelA1 = mat4.multiply(
    mat4.translate(-0.6, -0.67, 0.3),
    mat4.multiply(mat4.rotateY(0.30), mat4.scale(0.25, 0.20, 0.25))
  );

  // --- Part B meshes
  const meshes = {
    quay:        new Mesh(gpu, cubeData, [0.42, 0.30, 0.22]),
    post:        new Mesh(gpu, cubeData, [0.28, 0.20, 0.14]),
    lantern:     new Mesh(gpu, cubeData, [0.95, 0.78, 0.35]),
    flame:       new Mesh(gpu, cubeData, [1.00, 0.85, 0.20]),
    rope:        new Mesh(gpu, cubeData, [0.60, 0.45, 0.28]),
    boat:        new Mesh(gpu, cubeData, [0.30, 0.42, 0.55]),
    oar:         new Mesh(gpu, cubeData, [0.55, 0.35, 0.20]),
    orangeCrate: new Mesh(gpu, cubeData, [0.85, 0.45, 0.20]),
    purpleCrate: new Mesh(gpu, cubeData, [0.55, 0.35, 0.75]),
    blueCrate:   new Mesh(gpu, cubeData, [0.20, 0.65, 0.80]),
  };

  // --- Axis + camera body meshes
  const cameraBody = new Mesh(gpu, cubeData, [1, 1, 1]);
  const root = new SceneNode('Root', mat4.identity());

  // --- Build the tree
  const crateOrange = new SceneNode('OrangeCrate',
    mat4.multiply(mat4.translate(-0.6, -0.67, 0.3),
      mat4.multiply(mat4.rotateY(0.3), mat4.scale(0.25, 0.20, 0.25))));
  root.addChild(crateOrange);

  const crateBlue = new SceneNode('BlueCrate',
    mat4.multiply(mat4.translate(-0.28, -0.67, 0.33),
      mat4.multiply(mat4.rotateY(-0.4), mat4.scale(0.25, 0.20, 0.25))));
  root.addChild(crateBlue);

  const cratePurple = new SceneNode('PurpleCrate',
    mat4.multiply(mat4.translate(0.5, 1.0, 0), mat4.scale(1, 1, 1)));
  crateOrange.addChild(cratePurple);

  const quay = new SceneNode('Quay',
    mat4.multiply(mat4.translate(-0.15, -0.85, 0.33), mat4.scale(1.2, 0.10, 0.35)));
  root.addChild(quay);

  const post = new SceneNode('MooringPost',
    mat4.multiply(mat4.translate(-0.71, -0.08, 0.09), mat4.scale(0.06, 0.40, 0.06)));
  root.addChild(post);

  const lantern = new SceneNode('Lantern',
    mat4.multiply(mat4.translate(0, 0.58, 0), mat4.scale(0.12, 0.14, 0.12)));
  post.addChild(lantern);

  const flame = new SceneNode('Flame',
    mat4.multiply(mat4.translate(0, 0.75, 0.09), mat4.scale(0.5, 0.5, 0.5)));
  lantern.addChild(flame);

  const rope = new SceneNode('Rope',
    mat4.multiply(mat4.translate(-0.45, -0.2, 0.09), mat4.scale(0.45, 0.018, 0.018)));
  root.addChild(rope);

  const boat = new SceneNode('Boat',
    mat4.multiply(mat4.translate(-0.02, -0.2, 0.09), mat4.scale(0.40, 0.10, 0.16)));
  root.addChild(boat);

  const oar = new SceneNode('Oar',
    mat4.multiply(mat4.translate(0.15, 0.9, 0),
      mat4.multiply(mat4.rotateZ(0.35), mat4.scale(0.08, 0.9, 0.08))));
  boat.addChild(oar);

  // --- Debug axis meshes (one per node — fixes the "only Oar" bug)
  const nodeAxes = {};
  root.traverse((node) => {
    if (node.name !== 'Root') {
      nodeAxes[node.name] = {
        x: new Mesh(gpu, cubeData, [1, 0, 0]),
        y: new Mesh(gpu, cubeData, [0, 1, 0]),
        z: new Mesh(gpu, cubeData, [0, 0, 1]),
      };
    }
  });

  // --- Panel: Part A
  const fa = panel.folder('Part A — Transformations');
  fa.note('Object A.3 is controlled here.');
  fa.slider('translate X', state.a3, 'tx', -3, 3, 0.01);
  fa.slider('translate Y', state.a3, 'ty', -1, 1, 0.01);
  fa.slider('translate Z', state.a3, 'tz',  0.1, 3, 0.01);
  fa.slider('rotate Y',    state.a3, 'ry', -Math.PI, Math.PI, 0.01);
  fa.slider('scale',       state.a3, 's',   0.1, 2, 0.01);
  fa.toggle('Use S·R·T order', state, 'useSRT');
  const matrixReadout = fa.text('');

  // --- Panel: Part B
  const fb = panel.folder('Part B — Scene graph');
  fb.note('"Ferryman\'s Return": Quay → Post → {Lantern → Flame, Rope → Boat → Oar}.');
  fb.toggle('debug axes', state, 'debugAxes');
  fb.toggle('animate lantern', state, 'animateLantern');
  fb.toggle('animate boat',    state, 'animateBoat');
  fb.toggle('show leaf world matrix', state, 'showLeafWorld');
  const leafReadout = fb.text('');

  // --- Part D: curve renderer + traveler
  const curveRenderer = new CurveRenderer(gpu, painting.aspect);
  const traveler = new Mesh(gpu, cubeData, [1.0, 0.2, 0.2]);
  const travelerState = { t: 0, playing: true, speed: 0.15 };

  // --- Panel: Part D
  const fd = panel.folder('Part D — Curves');
  fd.toggle('show de Casteljau', curveRenderer, 'showDeCasteljau');
  fd.slider('de Casteljau t', curveRenderer, 'tValue', 0, 1, 0.01);
  fd.toggle('animate traveler', travelerState, 'playing');
  fd.slider('traveler speed', travelerState, 'speed', 0.02, 0.5, 0.01);
  fd.button('Export curve JSON', () => {
    const json = curveToJSON(curveRenderer.segments, 'kabatas');
    downloadJSON(json, 'curve.json');
  });

  // --- Helper
  function buildA3Model(useSRT) {
    const T = mat4.translate(state.a3.tx, state.a3.ty, state.a3.tz);
    const R = mat4.rotateY(state.a3.ry);
    const S = mat4.scale(state.a3.s, state.a3.s, state.a3.s);
    return useSRT
      ? mat4.multiply(S, mat4.multiply(R, T))
      : mat4.multiply(T, mat4.multiply(R, S));
  }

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

  return {
    state,
    root,
    curveRenderer,

    update(dt, time) {
      // Part A readout
      const mActive = buildA3Model(state.useSRT);
      const mOther  = buildA3Model(!state.useSRT);
      const labelL = state.useSRT ? 'S·R·T (active)' : 'T·R·S (active)';
      const labelR = state.useSRT ? 'T·R·S' : 'S·R·T';
      matrixReadout.set(
        `${labelL.padEnd(16)}      ${labelR}\n` +
        mat4.format(mActive) + '\n\n' + mat4.format(mOther)
      );
      this._modelA3 = mActive;

      // Part B animations
      if (!this._baseLocals) {
        this._baseLocals = { lantern: lantern.local, boat: boat.local };
      }
      if (state.animateLantern) {
        const swing = mat4.rotateZ(0.35 * Math.sin(time * 2.1));
        lantern.local = mat4.multiply(this._baseLocals.lantern, swing);
      } else {
        lantern.local = this._baseLocals.lantern;
      }
      if (state.animateBoat) {
        const bobY  = 0.06 * Math.sin(time * 1.7);
        const rollX = 0.08 * Math.sin(time * 1.3 + 1.0);
        const bob = mat4.multiply(mat4.translate(0, bobY, 0), mat4.rotateX(rollX));
        boat.local = mat4.multiply(this._baseLocals.boat, bob);
      } else {
        boat.local = this._baseLocals.boat;
      }
      root.updateWorld();

      // Part D traveler
      if (travelerState.playing) {
        travelerState.t += dt * travelerState.speed;
        if (travelerState.t > 1) travelerState.t -= 1;
      }

      // Leaf readout
      if (state.showLeafWorld) {
        leafReadout.set('Leaf node: Oar\n\n' + mat4.format(oar.world));
      } else {
        leafReadout.set('(leaf readout hidden)');
      }
    },

    draw(pass, viewProj, mainCamera, mainCameraVP) {
      // Part A
      const mvpA1 = mat4.multiply(viewProj, modelA1);
      crates.a1.draw(pass, mvpA1, modelA1, renderer);

      // Part B
      root.traverse((node) => {
        const mesh = nodeMeshes[node.name];
        if (!mesh) return;
        mesh.draw(pass, mat4.multiply(viewProj, node.world), node.world, renderer);
      });

      // Debug axes
      if (state.debugAxes) {
        root.traverse((node) => {
          if (node.name === 'Root') return;
          const w = node.world;
          const lenX = Math.hypot(w[0], w[1], w[2]) || 1;
          const lenY = Math.hypot(w[4], w[5], w[6]) || 1;
          const lenZ = Math.hypot(w[8], w[9], w[10]) || 1;
          const rot = new Float32Array([
            w[0]/lenX, w[1]/lenX, w[2]/lenX, 0,
            w[4]/lenY, w[5]/lenY, w[6]/lenY, 0,
            w[8]/lenZ, w[9]/lenZ, w[10]/lenZ, 0,
            w[12], w[13], w[14], 1,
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

      // Part D — curve + traveler (ALWAYS drawn, not gated by debugAxes)
      curveRenderer.draw(pass, viewProj, renderer);

      const { pos, tan } = curveRenderer.sampleCurve(travelerState.t);
      const tanLen = Math.hypot(tan[0], tan[1], tan[2]) || 1;
      const fwd = [tan[0]/tanLen, tan[1]/tanLen, tan[2]/tanLen];
      const up = [0, 0, 1];
      const right = [
        fwd[1]*up[2] - fwd[2]*up[1],
        fwd[2]*up[0] - fwd[0]*up[2],
        fwd[0]*up[1] - fwd[1]*up[0],
      ];
      const rLen = Math.hypot(right[0], right[1], right[2]) || 1;
      right[0]/=rLen; right[1]/=rLen; right[2]/=rLen;
      const trueUp = [
        right[1]*fwd[2] - right[2]*fwd[1],
        right[2]*fwd[0] - right[0]*fwd[2],
        right[0]*fwd[1] - right[1]*fwd[0],
      ];
      const travelerRot = new Float32Array([
        right[0], right[1], right[2], 0,
        trueUp[0], trueUp[1], trueUp[2], 0,
        fwd[0], fwd[1], fwd[2], 0,
        pos[0], pos[1], pos[2], 1,
      ]);
      const travelerM = mat4.multiply(travelerRot, mat4.scale(0.05, 0.05, 0.15));
      traveler.draw(pass, mat4.multiply(viewProj, travelerM), travelerM, renderer);

      // Part C — frustum (ALWAYS gated only by drawFrustum)
      if (state.drawFrustum) {
        const eye = mainCamera.eye;
        const target = mainCamera.target;
        const camMat = mat4.translate(eye[0], eye[1], eye[2]);
        const smallCamMat = mat4.multiply(camMat, mat4.scale(0.2, 0.2, 0.2));
        cameraBody.draw(pass, mat4.multiply(viewProj, smallCamMat), smallCamMat, renderer);

        const targetDist = Math.hypot(
          target[0]-eye[0], target[1]-eye[1], target[2]-eye[2]
        );
        const dist = targetDist * 0.98;
        const h = Math.tan(mainCamera.fovY / 2) * dist;
        const w = h * 1.77;

        const dir = [target[0]-eye[0], target[1]-eye[1], target[2]-eye[2]];
        const dLen = Math.hypot(dir[0], dir[1], dir[2]) || 1;
        dir[0]/=dLen; dir[1]/=dLen; dir[2]/=dLen;
        const right = [dir[2], 0, -dir[0]];
        const rLen = Math.hypot(right[0], right[1], right[2]) || 1;
        right[0]/=rLen; right[1]/=rLen; right[2]/=rLen;
        const up = [
          right[1]*dir[2] - right[2]*dir[1],
          right[2]*dir[0] - right[0]*dir[2],
          right[0]*dir[1] - right[1]*dir[0],
        ];

        const cx = eye[0] + dir[0]*dist;
        const cy = eye[1] + dir[1]*dist;
        const cz = eye[2] + dir[2]*dist;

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
      state.useSRT = false;
      state.a3.tx = -0.44; state.a3.ty = -0.45; state.a3.tz = 0.33;
      state.a3.ry = 0.5; state.a3.s = 0.25;
      if (this._baseLocals) {
        lantern.local = this._baseLocals.lantern;
        boat.local    = this._baseLocals.boat;
      }
      root.updateWorld();
    },
  };
}