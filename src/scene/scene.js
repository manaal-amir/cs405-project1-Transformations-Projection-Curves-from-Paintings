import * as mat4 from '../math/mat4.js';
import { cube } from './geometry.js';
import { Mesh } from '../render/mesh.js';
import { SceneNode } from './node.js';
import { CurveRenderer, DEFAULT_SHORELINE_SEGMENTS } from './curves.js';
import { curveToJSON, downloadJSON } from './curveExport.js';
import { LineMesh } from '../render/line.js';
import { createHullMesh, createRibbonMesh } from './bonus.js';

/** Largest mismatch between incoming and outgoing handle vectors over all joints (0 ⇒ exactly C¹). */
function c1Error(segs) {
  let m = 0;
  for (let k = 0; k < segs.length - 1; k++) {
    const a = segs[k], b = segs[k + 1];
    m = Math.max(m, Math.hypot(
      (a[3][0] - a[2][0]) - (b[1][0] - b[0][0]),
      (a[3][1] - a[2][1]) - (b[1][1] - b[0][1])));
  }
  return m;
}

export function createScene({ gpu, renderer, painting, panel }) {
  const cubeData = cube();

  const state = {
    debugAxes: false,
    useSRT: false,
    a3: { tx: -0.28, ty: -0.45, tz: 0.33, ry: 0.5, s: 0.25 },
    animateLantern: true,
    animateBoat: true,
    showLeafWorld: true,
    drawFrustum: false,
    showCatmull: false,
    showRevolve: false,
    showExtrude: false,
  };

  // --- Part A: the slider-controlled violet crate (A.3). The other two Part A
  // objects are the OrangeCrate and BlueCrate nodes in the tree below.
  const crates = {
    a3: new Mesh(gpu, cubeData, [0.60, 0.40, 0.90]),
  };

  // --- Part B meshes (one Mesh per node: a shared uniform buffer would make
  // every draw see the last matrix written)
  const meshes = {
    quay:        new Mesh(gpu, cubeData, [0.42, 0.30, 0.22]),
    post:        new Mesh(gpu, cubeData, [0.28, 0.20, 0.14]),
    lantern:     new Mesh(gpu, cubeData, [0.95, 0.78, 0.35]),
    flame:       new Mesh(gpu, cubeData, [1.00, 0.85, 0.20]),
    rope:        new Mesh(gpu, cubeData, [0.60, 0.45, 0.28]),
    boat:        new Mesh(gpu, cubeData, [0.30, 0.42, 0.55]),
    oar:         new Mesh(gpu, cubeData, [0.55, 0.35, 0.20]),
    orangeCrate: new Mesh(gpu, cubeData, [0.85, 0.45, 0.20]),
    blueCrate:   new Mesh(gpu, cubeData, [0.20, 0.65, 0.80]),
  };
  const cameraBody = new Mesh(gpu, cubeData, [1, 1, 1]);
  const frustumLines = new LineMesh(gpu, new Float32Array(0), [0.2, 0.8, 1.0]);

  // --- Tree (9 nodes + Root):
  // Root → {Quay, MooringPost → Lantern → Flame, Rope, Boat → Oar, OrangeCrate, BlueCrate}
  const root = new SceneNode('Root', mat4.identity());

  const crateOrange = new SceneNode('OrangeCrate',
    mat4.multiply(mat4.translate(-0.6, -0.67, 0.3),
      mat4.multiply(mat4.rotateY(0.3), mat4.scale(0.25, 0.20, 0.25))));
  root.addChild(crateOrange);

  const crateBlue = new SceneNode('BlueCrate',
    mat4.multiply(mat4.translate(-0.28, -0.67, 0.33),
      mat4.multiply(mat4.rotateY(-0.4), mat4.scale(0.25, 0.20, 0.25))));
  root.addChild(crateBlue);

  const quay = new SceneNode('Quay',
    mat4.multiply(mat4.translate(-0.15, -0.85, 0.33), mat4.scale(1.2, 0.10, 0.35)));
  root.addChild(quay);

  const post = new SceneNode('MooringPost',
    mat4.multiply(mat4.translate(-0.71, -0.08, 0.09), mat4.scale(0.06, 0.40, 0.06)));
  root.addChild(post);

  // Translation and scale kept separate so animation can go BETWEEN them: T · anim · S
  const lanT = mat4.translate(0, 0.58, 0);
  const lanS = mat4.scale(0.12, 0.14, 0.12);
  const lantern = new SceneNode('Lantern', mat4.multiply(lanT, lanS));
  post.addChild(lantern);

  const flame = new SceneNode('Flame',
    mat4.multiply(mat4.translate(0, 0.75, 0.09), mat4.scale(0.5, 0.5, 0.5)));
  lantern.addChild(flame);

  const rope = new SceneNode('Rope',
    mat4.multiply(mat4.translate(-0.45, -0.2, 0.09), mat4.scale(0.45, 0.018, 0.018)));
  root.addChild(rope);

  const boatT = mat4.translate(-0.02, -0.2, 0.09);
  const boatS = mat4.scale(0.40, 0.10, 0.16);
  const boat = new SceneNode('Boat', mat4.multiply(boatT, boatS));
  root.addChild(boat);

  const oar = new SceneNode('Oar',
    mat4.multiply(mat4.translate(0.15, 0.9, 0),
      mat4.multiply(mat4.rotateZ(0.35), mat4.scale(0.08, 0.9, 0.08))));
  boat.addChild(oar);

  // --- Debug axis meshes (one set of three per node)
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
  fa.note('Object A.3 (violet) is controlled here.');
  fa.slider('translate X', state.a3, 'tx', -3, 3, 0.01);
  fa.slider('translate Y', state.a3, 'ty', -1, 1, 0.01);
  fa.slider('translate Z', state.a3, 'tz',  0.1, 3, 0.01);
  fa.slider('rotate Y',    state.a3, 'ry', -Math.PI, Math.PI, 0.01);
  fa.slider('scale',       state.a3, 's',   0.1, 2, 0.01);
  fa.toggle('Use S·R·T order', state, 'useSRT');
  const matrixReadout = fa.text('');

  // --- Panel: Part B
  const fb = panel.folder('Part B — Scene graph');
  fb.note('Tree: Root → {Quay, MooringPost → Lantern → Flame, Rope, Boat → Oar, OrangeCrate, BlueCrate}');
  fb.toggle('debug axes', state, 'debugAxes');
  fb.toggle('animate lantern', state, 'animateLantern');
  fb.toggle('animate boat',    state, 'animateBoat');
  fb.toggle('show leaf world matrix', state, 'showLeafWorld');
  const leafReadout = fb.text('');

  // --- Part D
  const curveRenderer = new CurveRenderer(gpu, painting.aspect);
  const traveler = new Mesh(gpu, cubeData, [1.0, 0.2, 0.2]);
  // t is the GLOBAL curve parameter in [0,1] over all segments; speed is in
  // "fractions of the whole curve per second" (not constant world speed).
  const travelerState = { t: 0, playing: true, speed: 0.15 };

  // --- Bonus meshes
  const hull = createHullMesh(gpu);
  let ribbon = createRibbonMesh(gpu, curveRenderer);
  let ribbonVersion = curveRenderer.version;

  const fd = panel.folder('Part D — Curves');
  fd.toggle('show de Casteljau', curveRenderer, 'showDeCasteljau');
  fd.slider('de Casteljau t', curveRenderer, 'tValue', 0, 1, 0.01);
  fd.toggle('Catmull–Rom curve', state, 'showCatmull');
  fd.toggle('animate traveler', travelerState, 'playing');
  fd.slider('traveler speed', travelerState, 'speed', 0.02, 0.5, 0.01);
  const c1Readout = fd.text('');
  fd.button('Export curve JSON', () => {
    downloadJSON(curveToJSON(curveRenderer.segments, 'kabatas'), 'curve.json');
  });

  const fbonus = panel.folder('Bonuses');
  fbonus.toggle('Revolved hull (replaces boat cube)', state, 'showRevolve');
  fbonus.toggle('Swept ribbon (shoreline)', state, 'showExtrude');

  function buildA3Model(useSRT) {
    const T = mat4.translate(state.a3.tx, state.a3.ty, state.a3.tz);
    const R = mat4.rotateY(state.a3.ry);
    const S = mat4.scale(state.a3.s, state.a3.s, state.a3.s);
    return useSRT
      ? mat4.multiply(S, mat4.multiply(R, T))
      : mat4.multiply(T, mat4.multiply(R, S));
  }

  const nodeMeshes = {
    OrangeCrate: meshes.orangeCrate, BlueCrate: meshes.blueCrate,
    Quay: meshes.quay, MooringPost: meshes.post, Lantern: meshes.lantern, Flame: meshes.flame,
    Rope: meshes.rope, Boat: meshes.boat, Oar: meshes.oar,
  };

  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0]/l, v[1]/l, v[2]/l]; };

  /** Wireframe of the main camera's frustum (near rectangle, far rectangle clamped to 6, side edges, eye lines). */
  function updateFrustum(cam, aspect) {
    const e = cam.eye;
    const d = norm(sub(cam.target, e));
    let r = cross(d, [0, 1, 0]);
    if (Math.hypot(r[0], r[1], r[2]) < 1e-6) r = [1, 0, 0];   // looking straight up/down
    r = norm(r);
    const u = cross(r, d);
    const th = Math.tan(cam.fovY / 2);
    const rect = (dist) => {
      const h = th * dist, w = h * aspect;
      const c = [e[0]+d[0]*dist, e[1]+d[1]*dist, e[2]+d[2]*dist];
      return [[-w,-h],[w,-h],[w,h],[-w,h]].map(([x, y]) => [
        c[0] + r[0]*x + u[0]*y, c[1] + r[1]*x + u[1]*y, c[2] + r[2]*x + u[2]*y]);
    };
    const near = rect(cam.near);
    const far = rect(Math.min(cam.far, 6));                  // clamp so it stays visible
    const L = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      L.push(near[i], near[j]);   // near rectangle
      L.push(far[i], far[j]);     // far rectangle
      L.push(near[i], far[i]);    // side edges
      L.push(e, near[i]);         // eye -> near corners
    }
    const arr = new Float32Array(L.length * 3);
    L.forEach((p, i) => { arr[i*3] = p[0]; arr[i*3+1] = p[1]; arr[i*3+2] = p[2]; });
    frustumLines.set(arr);
  }

  return {
    state, root, curveRenderer,

    update(dt, time) {
      // Part A readout
      const mActive = buildA3Model(state.useSRT);
      const mOther  = buildA3Model(!state.useSRT);
      const labelL = state.useSRT ? 'S·R·T (active)' : 'T·R·S (active)';
      const labelR = state.useSRT ? 'T·R·S' : 'S·R·T';
      matrixReadout.set(
        `${labelL.padEnd(16)}      ${labelR}\n` + mat4.format(mActive) + '\n\n' + mat4.format(mOther));
      this._modelA3 = mActive;

      curveRenderer.showCatmull = state.showCatmull;

      // Part B animation: T · animation · S
      lantern.local = state.animateLantern
        ? mat4.multiply(lanT, mat4.multiply(mat4.rotateZ(0.35 * Math.sin(time * 2.1)), lanS))
        : mat4.multiply(lanT, lanS);

      const bob = mat4.multiply(
        mat4.translate(0, 0.06 * Math.sin(time * 1.7), 0),
        mat4.rotateX(0.08 * Math.sin(time * 1.3 + 1.0)));
      boat.local = state.animateBoat
        ? mat4.multiply(boatT, mat4.multiply(bob, boatS))
        : mat4.multiply(boatT, boatS);

      root.updateWorld();

      // Rebuild the ribbon only when the curve changed
      if (curveRenderer.version !== ribbonVersion) {
        ribbon.destroy();
        ribbon = createRibbonMesh(gpu, curveRenderer);
        ribbonVersion = curveRenderer.version;
      }

      // Part D traveler
      if (travelerState.playing) {
        travelerState.t += dt * travelerState.speed;
        if (travelerState.t > 1) travelerState.t -= 1;
      }

      c1Readout.set('C¹ error: ' + c1Error(curveRenderer.segments).toExponential(2));

      leafReadout.set(state.showLeafWorld
        ? 'Leaf node: Oar\n\n' + mat4.format(oar.world)
        : '(leaf readout hidden)');
    },

    draw(pass, viewProj, mainCamera, aspect) {
      // Part A — the violet crate A.3 (UI-controlled)
      crates.a3.draw(pass, mat4.multiply(viewProj, this._modelA3), this._modelA3, renderer);

      // Part B (hull replaces the boat cube when the bonus toggle is on)
      root.traverse((node) => {
        const mesh = (node.name === 'Boat' && state.showRevolve) ? hull : nodeMeshes[node.name];
        if (!mesh) return;
        mesh.draw(pass, mat4.multiply(viewProj, node.world), node.world, renderer);
      });

      // Debug axes: rotation + translation of the world matrix with scale removed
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

      // Part D
      curveRenderer.draw(pass, viewProj, renderer);

      // Traveler: right-handed frame with columns (right, up, forward).
      // right = k × fwd, up = fwd × right  ⇒  right × up = fwd (det +1, no mirroring).
      const { pos, tan } = curveRenderer.sampleCurve(travelerState.t);
      const fwd = norm(tan);
      const right = norm(cross([0, 0, 1], fwd));
      const trueUp = cross(fwd, right);
      const travelerRot = new Float32Array([
        right[0], right[1], right[2], 0,
        trueUp[0], trueUp[1], trueUp[2], 0,
        fwd[0], fwd[1], fwd[2], 0,
        pos[0], pos[1], pos[2] + 0.1, 1,
      ]);
      const travelerM = mat4.multiply(travelerRot, mat4.scale(0.05, 0.05, 0.15));
      traveler.draw(pass, mat4.multiply(viewProj, travelerM), travelerM, renderer);

      // Bonus ribbon
      if (state.showExtrude) {
        const w = ribbon.world;
        ribbon.draw(pass, mat4.multiply(viewProj, w), w, renderer);
      }

      // Part C: main camera's frustum (seen from whichever camera is active)
      if (state.drawFrustum) {
        const camM = mat4.multiply(
          mat4.translate(mainCamera.eye[0], mainCamera.eye[1], mainCamera.eye[2]),
          mat4.scale(0.1, 0.1, 0.1));
        cameraBody.draw(pass, mat4.multiply(viewProj, camM), camM, renderer);
        updateFrustum(mainCamera, aspect);
        frustumLines.draw(pass, viewProj, renderer);
      }
    },

    reset() {
      state.useSRT = false;
      state.a3.tx = -0.28; state.a3.ty = -0.45; state.a3.tz = 0.33;
      state.a3.ry = 0.5; state.a3.s = 0.25;
      // Back to the default (C¹) shoreline curve
      curveRenderer.segments = DEFAULT_SHORELINE_SEGMENTS.map((s) => s.map((p) => [p[0], p[1]]));
      curveRenderer.update();
      travelerState.t = 0;
      root.updateWorld();
    },
  };
}