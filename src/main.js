/**
 * Entry point: wires GPU, painting, camera, scene and UI together and runs
 * the render loop. You will edit this file a little (camera controls, views);
 * most of your work goes into src/math/ and src/scene/.
 *
 *   p_clip = P · V · M · p_object
 */
import './ui/style.css';
import { initWebGPU, showFatal } from './render/gpu.js';
import { Renderer } from './render/renderer.js';
import { Painting } from './render/painting.js';
import { createCamera, viewProjection } from './scene/camera.js';
import { createScene } from './scene/scene.js';
import { createPanel } from './ui/panel.js';
import { Stats } from './ui/stats.js';
import { attachPointer } from './ui/input.js';
import { PAINTINGS, DEFAULT_PAINTING, paintingURL } from './config.js';
import * as mat4 from './math/mat4.js';
import * as vec3 from './math/vec3.js';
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

  const camera = createCamera();

  // --- Part C: Inspection Camera
  const inspectionCamera = createCamera();
  inspectionCamera.eye = [4.0, 2.0, 8.0];
  inspectionCamera.target = [0, 0, 0];
  inspectionCamera.fovY = Math.PI / 3;
  const camState = { inspection: false };

  // --- Part C: Orbit parameters ---
  camera.radius = 3.5;
  camera.theta = 0.0;
  camera.phi = Math.PI / 2;

  function updateOrbit() {
    // Spherical to Cartesian: eye = target + radius * (sin(phi)sin(theta), cos(phi), sin(phi)cos(theta))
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
  cf.button('Match Painting Camera', () => {
    camera.radius = 3.5;
    camera.theta = 0.0;
    camera.phi = Math.PI / 2 - 0.05;
    updateOrbit();
  });

  const camReadout = cf.text('');
  
  // Create scene FIRST
  const scene = createScene({ gpu, renderer, painting, panel });
  
  // THEN add the frustum toggle
  cf.toggle('Draw Frustum', scene.state, 'drawFrustum');
  const vf = panel.folder('View');
  vf.button('reset', () => {
    Object.assign(camera, createCamera());
    camera.radius = 5.5;
    camera.theta = 0.0;
    camera.phi = Math.PI / 2;
    updateOrbit();
    scene.reset();
  });
  vf.note(gpu.encodeSRGB ? 'sRGB: encoded in shader (fallback)' : 'sRGB: canvas -srgb view');

  /* -------------- input --------------- */
  // --- Custom Mouse Controls
    // --- Custom Mouse Controls (uses proper 3D ray-plane intersection)
  let isDraggingCam = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  // Convert a canvas click to world-space (x, y, 0) on the painting plane
  function screenToPlane(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    // NDC coords
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

    // Inverse of view-projection to get a ray from the camera
    const aspect = canvas.width / canvas.height;
    const vp = viewProjection(camera, aspect, painting.aspect);
    // We need the inverse — but we don't have a full 4x4 inverse.
    // Instead, use the "unproject near and far" trick via our mat4.

    // The camera position is known. The ray direction can be computed
    // by transforming (ndcX, ndcY, -1) forward through P·V, then subtracting eye.

    // Compute forward ray in view space:
    //   view-space ray = (ndcX * aspect * tan(fovY/2), ndcY * tan(fovY/2), -1)
    const fovY = camera.fovY;
    const tanHalf = Math.tan(fovY / 2);
    const viewRay = [ ndcX * aspect * tanHalf, ndcY * tanHalf, -1.0 ];

    // Rotate into world space using the camera basis.
    // eye → target gives forward f; up = (0,1,0); right = cross(f, up); trueUp = cross(right, f)
    const f = [
      camera.target[0] - camera.eye[0],
      camera.target[1] - camera.eye[1],
      camera.target[2] - camera.eye[2],
    ];
    const flen = Math.hypot(f[0], f[1], f[2]) || 1;
    f[0] /= flen; f[1] /= flen; f[2] /= flen;

    const up = [0, 1, 0];
    const right = [
      f[1]*up[2] - f[2]*up[1],
      f[2]*up[0] - f[0]*up[2],
      f[0]*up[1] - f[1]*up[0],
    ];
    const rlen = Math.hypot(right[0], right[1], right[2]) || 1;
    right[0] /= rlen; right[1] /= rlen; right[2] /= rlen;

    const trueUp = [
      right[1]*f[2] - right[2]*f[1],
      right[2]*f[0] - right[0]*f[2],
      right[0]*f[1] - right[1]*f[0],
    ];

    // World ray direction = right * viewRay.x + trueUp * viewRay.y - f * viewRay.z... wait,
    // viewRay.z is -1 meaning "forward", so the world direction is:
    //   dir = right * viewRay.x + trueUp * viewRay.y + f * (-viewRay.z)
    //       = right * vx + trueUp * vy + f * 1
    const vx = viewRay[0];
    const vy = viewRay[1];
    const dir = [
      right[0]*vx + trueUp[0]*vy + f[0],
      right[1]*vx + trueUp[1]*vy + f[1],
      right[2]*vx + trueUp[2]*vy + f[2],
    ];

    // Ray: origin = eye, direction = dir.
    // Plane: z = 0 (painting plane), normal = (0, 0, 1)
    // Solve: eye.z + t * dir.z = 0  →  t = -eye.z / dir.z
    if (Math.abs(dir[2]) < 1e-6) return null;
    const t = -camera.eye[2] / dir[2];
    if (t < 0) return null; // behind camera
    return [
      camera.eye[0] + dir[0]*t,
      camera.eye[1] + dir[1]*t,
      0,
    ];
  }

  canvas.addEventListener('mousedown', (e) => {
    if (camState.inspection) return;

    const world = screenToPlane(e.clientX, e.clientY);
    if (!world) {
      isDraggingCam = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      return;
    }

    // Find nearest control point in WORLD space
    const aspect = painting.aspect;
    let bestSeg = -1, bestPt = -1, bestDist = 0.15; // world units

    for (let seg = 0; seg < scene.curveRenderer.segments.length; seg++) {
      for (let pt = 0; pt < scene.curveRenderer.segments[seg].length; pt++) {
        const [u, v] = scene.curveRenderer.segments[seg][pt];
        const cx = (u * 2 - 1) * aspect;
        const cy = (1 - v * 2);
        const d = Math.hypot(cx - world[0], cy - world[1]);
        if (d < bestDist) {
          bestDist = d;
          bestSeg = seg;
          bestPt = pt;
        }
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

    // --- Case 1: dragging a control point
    if (scene.dragPoint) {
      const world = screenToPlane(e.clientX, e.clientY);
      if (!world) return;

      const aspect = painting.aspect;
      let u = (world[0] / aspect + 1) * 0.5;
      let v = (1 - world[1]) * 0.5;
      u = Math.max(0, Math.min(1, u));
      v = Math.max(0, Math.min(1, v));

      const { seg, pt } = scene.dragPoint;
      scene.curveRenderer.segments[seg][pt] = [u, v];

      // Weld the joint to keep the piecewise curve C⁰ continuous
      if (pt === 3 && seg < scene.curveRenderer.segments.length - 1) {
        scene.curveRenderer.segments[seg + 1][0] = [u, v];
      } else if (pt === 0 && seg > 0) {
        scene.curveRenderer.segments[seg - 1][3] = [u, v];
      }

      scene.curveRenderer.update();
      return;
    }

    // --- Case 2: dragging the camera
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
  // --- Scroll to zoom
  canvas.addEventListener('wheel', (e) => {
    if (camState.inspection) return;
    e.preventDefault();
    const delta = e.deltaY || 0;
    const newRadius = camera.radius + delta * 0.005;
    // Clamp to [2, 20] and guard against NaN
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
    
    // We also need the main camera's view matrix to draw the frustum
    const mainVp = viewProjection(camera, aspect, painting.aspect);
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
      scene.draw(pass, vp.matrix, camera, aspect); // <-- Pass the camera and its VP matrix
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