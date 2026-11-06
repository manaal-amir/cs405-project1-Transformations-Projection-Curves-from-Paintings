# CS405 Project 1: *Transformations, Projection & Curves from Paintings*  

Interactive WebGPU application by Syeda Manaal Amir (33550), CS405 Introduction to Computer Graphics, Fall 2026.

## Painting

Feyhaman Duran, *Kabataş Rıhtımı* (1936), Sakıp Sabancı Museum collection. The painting hangs in the scene as a textured quad; the objects, camera and curves are built around it.


## How to run

```
npm install
npm run dev     # http://localhost:5173
npm test        # 52 passing, 1 skipped (B-spline: Catmull-Rom is used instead)
```

Requires Node 20.19+ and a WebGPU-capable browser (Chrome/Edge, Safari 26+, Firefox 141+ on Windows).  

## Demo Video  

https://drive.google.com/file/d/12uuzfx1VZUZNs9TS96K1IfAlPQvB5iIX/view?usp=sharing   

## Controls

The panel at the top shows `frame` time (ms / fps), `cpu` time, `draws` and `vertices` per frame. The bottom line shows the sRGB canvas setting.

### Part C: Camera and projection

- **Drag canvas**: orbit; **scroll**: zoom. Dragging on a yellow cube moves that point instead of orbiting. <!-- verify -->
- **projection**: switch perspective / orthographic at run time.
- **Radius, Yaw (θ), Pitch (φ)**: the orbit parameters of the main camera.
- **Frontal View**: snaps the main camera to a straight-on view of the painting.
- **Inspection Camera View**: dropdown for the fixed inspection camera (fixed at (4, 2, 8), looking at the origin, fovY 60°). <!-- verify -->
- **Draw Frustum**: draws the main camera's frustum as seen from the inspection camera. Move the main camera (drag or the sliders) to see the frustum follow.
- **Readouts**: `camera: P · V`, eye, target, fovY, near, far.

### Part A: Transformations

- **translate X/Y/Z, rotate Y, scale**: control object A.3 (violet crate).
- **Use S·R·T order**: toggles between T·R·S and S·R·T. Both 4×4 matrices are shown side by side, with the active one labelled. The rest of the project uses T·R·S.

### Part B: Scene graph

- Tree shown on screen: Root → {Quay, MooringPost → Lantern → Flame, Rope, Boat → Oar, OrangeCrate, BlueCrate}
- **debug axes**: local X (red), Y (green), Z (blue) on every node.
- **animate lantern, animate boat**: toggle the animated nodes.
- **show leaf world matrix**: live world matrix of the Oar.

### Part D: Curves

- Drag a yellow cube to reshape the shoreline Bézier. C¹ continuity is kept at the joints (the mirrored handle updates automatically).
- Joints lie on the curve; the inner points are handles that pull the curve without lying on it.
- **show de Casteljau**, **de Casteljau t**: construction on segment 0 at the chosen t.
- **Catmull–Rom curve**: green spline through the four anchor (joint) points.
- **animate traveler**, **traveler speed**: red cube moving along the curve, oriented by the tangent. Uniform in the curve parameter, not constant world speed.
- **C¹ error readout**: numerical continuity check at the joints.
- **Export curve JSON**: downloads `curve.json` (normalised UV control points).

### Bonuses (tickboxes)

1. **Revolved hull** (replaces the boat cube): surface-of-revolution boat hull.
2. **Swept ribbon (shoreline)**: cyan tessellated ribbon on top of the curve.

### View

- **reset**: restores camera, animations and the curve to the startup shoreline.  

## Project structure

```
src/
├── math/     vec3, mat4, curves
├── scene/    scene graph, camera, scene setup, bonus and mesh generators, curve export
├── render/   GPU setup, renderer, mesh/line pipelines, painting quad, shaders
└── ui/       control panel, stats, input
tests/        maths tests (npm test)
report/       screenshots, curve.json
Project1_syedaManaal_report.pdf    final report
```

## Report

`report.pdf`: painting choice, derivations (lookAt, perspective, Bézier basis, C¹ condition), screenshots per part, frame times measured on Intel(R) UHD Graphics (integrated), what went wrong, AI-use appendix.
