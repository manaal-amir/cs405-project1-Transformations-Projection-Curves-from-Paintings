# CS405 Project 1: *The Ferryman's Return*

Interactive WebGPU application by **Manaal Amir** 33550, CS405 Introduction to Computer Graphics, Fall 2026.

## Painting

**Feyhaman Duran, *Kabataş Rıhtımı* (1936)**, Sakıp Sabancı Museum collection. The painting hangs in the scene as a textured quad; the objects, camera and curves are built around it.

## How to run

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # [52 passing, 1 skipped (B-spline: Catmull-Rom used instead)]
```

Requires Node 20.19+ and a WebGPU-capable browser (Chrome/Edge, Safari 26+, Firefox 141+ on Windows).

### Important: first-time setup

The app opens on the starter painting (Şeker Ahmed Paşa, *Kavunlu Natürmort*). To see my scene:

1. In the **painting** dropdown at the top of the panel, choose **"Feyhaman Duran — Kabataş Rıhtımı (1936)"**.
2. **Refresh the browser** (Ctrl+Shift+R / Cmd+Shift+R) so the curved line is rescaled to the painting's width.
3. The curve starts as a generic curvy line. **Drag its yellow control points** so it follows the shoreline in the painting.

Switching paintings without refreshing will leave the curve misaligned.

## Controls

The panel top shows `frame` time (ms / fps), `cpu` time, `draws` and `vertices` per frame. The bottom line shows the sRGB canvas setting.

### Camera
- **Drag canvas**: orbit; **scroll**: zoom
- **projection**: perspective / orthographic
- **Radius**, **Yaw (θ)**, **Pitch (φ)**: orbit parameters
- **Inspection Camera View**: dropdown for the fixed inspection camera (e.g. Frontal view)
- **Draw Frustum**: draws the main camera's frustum in the inspection view. Can move it around using the sliders under camera in UI panel  
- **Match Painting Camera**: snaps to the painting's own perspective (Bonus 3)
- Readouts: `camera: P · V`, and eye, target, fovY, near, far

### Part A: Transformations
- **translate X/Y/Z**, **rotate Y**, **scale**: control object A.3 (violet)
- **Use S·R·T order**: toggles T·R·S / S·R·T; both 4×4 matrices are shown side by side, with the active one labelled

### Part B: Scene graph
- Tree shown on screen: Root → {Quay, MooringPost → Lantern → Flame, Rope, Boat → Oar, OrangeCrate, BlueCrate}
- **debug axes**: local X (red), Y (green), Z (blue) on every node
- **animate lantern**, **animate boat**: toggle the animated nodes
- **show leaf world matrix**: live world matrix of the Oar

### Part D: Curves
- **Drag a yellow cube** to reshape the shoreline Bézier; C¹ continuity is kept at the joints between segments (the mirrored handle updates automatically)
- **show de Casteljau**, **de Casteljau t**: construction on segment 0 at the chosen t
- **Catmull–Rom curve**: green spline through the anchor points
- **animate traveler**, **traveler speed**: red cube moving along the curve, oriented by the tangent
- **C¹ error** readout: numerical continuity check at the joints
- **Export curve JSON**: downloads `curve.json` (normalised UV control points)

### Bonuses (tickboxes)
1. **Revolved hull (replaces boat cube)**: surface-of-revolution boat hull
2. **Swept ribbon (shoreline)**: cyan tessellated ribbon on top of the curve
3. **Match Painting Camera** (Camera panel): camera-match bonus

### View
- **reset**: restores camera, animations and curve to their initial state

## Project structure

```text
src/
├── math/     vec3, mat4, curves
├── scene/    scene graph, camera, scene setup, bonus and mesh generators, curve export
├── render/   GPU setup, renderer, mesh/line pipelines, painting quad, shaders
└── ui/       control panel, stats, input
tests/        maths tests (npm test)
report/       screenshots, curve.json
report.pdf    final report
```

## Report
`report.pdf`: painting choice, derivations (lookAt, perspective, Bézier basis, C¹ condition), screenshots per part, frame times on [exact GPU model, e.g. Intel UHD Graphics 620], what went wrong, AI-use appendix.
