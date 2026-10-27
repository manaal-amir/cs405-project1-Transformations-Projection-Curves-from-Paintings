/**
 * Entry point: wires GPU, painting, camera, scene and UI together and runs
 * the render loop.
 *
 *   p_clip = P · V · M · p_object
 */
import './ui/style.css';
import { initWebGPU, showFatal } from './render/gpu.js';
import { Renderer } from './render/renderer.js';
import { Painting } from './render/painting.js';
import { createCamera, viewProjection, screenToPlane } from './scene/camera.js';
import { createScene } from './scene/scene.js';
import { createPanel } from './ui/panel.js';
import { Stats } from './ui/stats.js';
import { PAINTINGS, DEFAULT_PAINTING, paintingURL } from './config.js';
import * as mat4 from './math/mat4.js';
import { moveControlPoint } from './scene/curves.js';

async function main() {
  const canvas = document.getElementById('gfx');
  const gpu = await initWebGPU(canvas);
  const renderer = new Renderer(gpu);
  const painting = new Painting(gpu);

  const params = new URLSearchParams(location.search);
  let current = PAINTINGS.find((p) => p.id === params.get('painting'))
    ?? PAINTINGS.find((p) => p.id === DEFAULT_PAINTING);
  await painting.load(paintingURL(current));

  /* ---------------- UI ---------------- */
  const panelRoot = document.getElementById('panel');
  const panel = createPanel(panelRoot);
  const title = document.createElement('h1');
  title.textContent = 'CS405 · Project 1';
  panelRoot.appendChild(title);
  const stats = new Stats(panelRoot);

  const pf = panel.folder('Painting');
  pf.select('painting', PAINTINGS.map((p) => ({ value: p.id, label: `${p.artist} — ${p.title}` })), current.id,
    async (id) => {
      current = PAINTINGS.find((p) => p.id === id);
      await painting.load(paintingURL(current));
      history.replaceState(null, '', `?painting=${id}`);
    });

  /* ---------------- cameras ---------------- */
  const DEFAULT_RADIUS = 3.5;
  const camera = createCamera();

  // Part C: fixed inspection camera (also used to look at the main camera's frustum)
  const inspectionCamera = createCamera();
  inspectionCamera.eye = [4.0, 2.0, 8.0];
  inspectionCamera.target = [0, 0, 0];
  inspectionCamera.fovY = Math.PI / 3;
  const camState = { inspection: false };

  // Part C: orbit parameters
  camera.radius = DEFAULT_RADIUS;
  camera.theta = 0.0;
  camera.phi = Math.PI / 2;

  function updateOrbit() {
    // Spherical → Cartesian: eye = target + r · (sinφ sinθ, cosφ, sinφ cosθ)
    camera.eye = [
      camera.target[0] + camera.radius * Math.sin(camera.phi) * Math.sin(camera.theta),
      camera.target[1] + camera.radius * Math.cos(camera.phi),
      camera.target[2] + camera.radius * Math.sin(camera.phi) * Math.cos(camera.theta),
    ];
  }
  updateOrbit();

  const cf = panel.folder('Camera');
  const camStatus = cf.text('');

  cf.select('projection', ['perspective', 'orthographic'], camera.projection, (v) => (camera.projection = v));
  cf.slider('Radius', camera, 'radius', 2, 20, 0.1, updateOrbit);
  cf.slider('Yaw (θ)', camera, 'theta', -Math.PI, Math.PI, 0.01, updateOrbit);
  cf.slider('Pitch (φ)', camera, 'phi', 0.1, Math.PI - 0.1, 0.01, updateOrbit);

  cf.toggle('Inspection Camera View', camState, 'inspection');
  // Straight-on view of the painting. (This is NOT a measured match to the painted
  // perspective — it just resets yaw and pitch to a frontal pose.)
  cf.button('Frontal view', () => {
    camera.radius = DEFAULT_RADIUS;
    camera.theta = 0.0;
    camera.phi = Math.PI / 2;
    updateOrbit();
  });

  const camReadout = cf.text('');

  // Scene is created before the frustum toggle because the toggle lives in scene.state
  const scene = createScene({ gpu, renderer, painting, panel });
  cf.toggle('Draw Frustum', scene.state, 'drawFrustum');

  const vf = panel.folder('View');
  vf.button('reset', () => {
    const keepProjection = camera.projection;        // keep the dropdown and camera in sync
    Object.assign(camera, createCamera());
    camera.projection = keepProjection;
    camera.radius = DEFAULT_RADIUS;
    camera.theta = 0.0;
    camera.phi = Math.PI / 2;
    updateOrbit();
    scene.reset();
  });
  vf.note(gpu.encodeSRGB ? 'sRGB: encoded in shader (fallback)' : 'sRGB: canvas -srgb view');

  /* -------------- input --------------- */
  let isDraggingCam = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  // Canvas pixel → point on the painting plane z = 0 (see scene/camera.js)
  function pickPlane(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    return screenToPlane(camera, ndcX, ndcY, canvas.width / canvas.height, 0);
  }

  canvas.addEventListener('mousedown', (e) => {
    if (camState.inspection) return;

    const world = pickPlane(e.clientX, e.clientY);
    if (!world) {
      isDraggingCam = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      return;
    }

    // Nearest control point in world space (within 0.15 units)
    const aspect = painting.aspect;
    const segs = scene.curveRenderer.segments;
    let bestSeg = -1, bestPt = -1, bestDist = 0.15;
    for (let seg = 0; seg < segs.length; seg++) {
      for (let pt = 0; pt < segs[seg].length; pt++) {
        const [u, v] = segs[seg][pt];
        const d = Math.hypot((u * 2 - 1) * aspect - world[0], (1 - v * 2) - world[1]);
        if (d < bestDist) { bestDist = d; bestSeg = seg; bestPt = pt; }
      }
    }

    if (bestSeg !== -1) {
      scene.dragPoint = { seg: bestSeg, pt: bestPt };
    } else {
      isDraggingCam = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  });

  window.addEventListener('mouseup', () => {
    isDraggingCam = false;
    scene.dragPoint = null;
  });

  window.addEventListener('mousemove', (e) => {
    if (camState.inspection) return;

    // Case 1: dragging a control point (moveControlPoint keeps every joint C¹)
    if (scene.dragPoint) {
      const world = pickPlane(e.clientX, e.clientY);
      if (!world) return;

      const aspect = painting.aspect;
      const u = Math.max(0, Math.min(1, (world[0] / aspect + 1) * 0.5));
      const v = Math.max(0, Math.min(1, (1 - world[1]) * 0.5));

      const { seg, pt } = scene.dragPoint;
      moveControlPoint(scene.curveRenderer.segments, seg, pt, u, v);
      scene.curveRenderer.update();
      return;
    }

    // Case 2: orbiting the camera
    if (!isDraggingCam) return;

    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    camera.theta -= dx * 0.01;
    camera.phi -= dy * 0.01;
    camera.phi = Math.max(0.1, Math.min(Math.PI - 0.1, camera.phi));
    updateOrbit();
  });

  // Scroll to zoom
  canvas.addEventListener('wheel', (e) => {
    if (camState.inspection) return;
    e.preventDefault();
    const newRadius = camera.radius + (e.deltaY || 0) * 0.005;
    camera.radius = Math.max(2, Math.min(20, isFinite(newRadius) ? newRadius : camera.radius));
    updateOrbit();
  }, { passive: false });

  /* ------------ render loop ----------- */
  let last = performance.now();
  function frame(now) {
    stats.begin(now);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    scene.update(dt, now / 1000);

    const aspect = canvas.width / canvas.height;
    const activeCamera = camState.inspection ? inspectionCamera : camera;
    const vp = viewProjection(activeCamera, aspect, painting.aspect);

    camStatus.set(vp.fallback
      ? `PLACEHOLDER view (no camera yet)\n${vp.missing}`
      : `camera: P · V (${camera.projection})`);
    camStatus.el.classList.toggle('warn', vp.fallback);
    camReadout.set(
      `eye    ${camera.eye.map((x) => x.toFixed(2)).join(', ')}\n` +
      `target ${camera.target.map((x) => x.toFixed(2)).join(', ')}\n` +
      `fovY ${(camera.fovY * 180 / Math.PI).toFixed(1)}°  near ${camera.near}  far ${camera.far}`
    );

    const paintingMVP = vp.fallback ? vp.matrix : mat4.multiply(vp.matrix, painting.model);
    renderer.render((pass) => {
      painting.draw(pass, paintingMVP, renderer);
      // The frustum drawn in scene.draw is always the MAIN camera's
      scene.draw(pass, vp.matrix, camera, aspect);
    });

    stats.end(renderer.stats);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main().catch((e) => {
  console.error(e);
  showFatal(e.message ?? String(e));
});