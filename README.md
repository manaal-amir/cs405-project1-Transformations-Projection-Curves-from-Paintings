# CS405 Project 1: Feyhaman Duran, *Kabataş Rıhtımı* (1936)

Interactive WebGPU scene by **Manaal Amir** for CS405 Fall 2026, using the starter code structure but with a full mathematics implementation and 3 bonus extensions.

## Painting

**Feyhaman Duran — *Kabataş Rıhtımı* (1936)**, Sakıp Sabancı Museum collection.

## How to run

```bash
npm install
npm run dev     # opens http://localhost:5173
npm test        # 52/52 maths tests should pass (1 skipped for B-spline)
Requires Node 20.19+, and a browser with WebGPU (Chrome/Edge, Safari 26+, Firefox 141+ on Windows).
```
### Important step to see the correct scene

When the app first loads, it opens with the default painting from the starter code (Şeker Ahmed Paşa). The curve and shoreline geometry are calibrated to my chosen painting, so on first load the trace will not match.

To see the project as intended:

1. In the **Painting** dropdown at the top of the panel, select **"Feyhaman Duran — Kabataş Rıhtımı"**.
2. **Refresh the browser** (Ctrl+Shift+R / Cmd+Shift+R).

The traced shoreline, the curve, and the bonuses will now align with the correct painting. The default control points are calibrated specifically to Kabataş Rıhtımı, so switching to any other painting without refreshing will mis-align the trace.

## Controls  

### Scene  
Drag canvas → orbit the main camera around the scene

Scroll → zoom in / out

Drag a yellow cube → reshape the shoreline Bézier curve (the joint at pt=3 or pt=0 preserves C¹ continuity; the mirror handle also updates automatically)

Reset (View folder) → restore camera, animations, and curve to initial state

### Camera panel  
projection → switch between perspective and orthographic

Radius / Yaw / Pitch sliders → orbit parameters

Inspection Camera View → see the scene from a fixed high inspection camera

Draw Frustum → draw the main camera's frustum in the inspection view

Match Painting Camera → snap the camera to match the painting's painted perspective (bonus)

### Part A — Transformations
Sliders: translate X/Y/Z, rotate Y, scale control the violet crate A.3

Use S·R·T order toggle → flip between T·R·S and S·R·T composition

On-screen readout → shows both matrices side by side

### Part B — Scene graph
debug axes → draw local X (red), Y (green), Z (blue) axes on every node

animate lantern → the lantern swings

animate boat → the boat bobs and rolls

show leaf world matrix → print the Oar's world matrix live

### Part D — Curves
show de Casteljau → overlay the recursive Bézier construction on segment 0

de Casteljau t → adjust the parameter value being visualized

Catmull-Rom curve → draw a green Catmull-Rom spline through the same anchor points

animate traveler → the red cube slides along the shoreline

traveler speed → control its speed

Export curve JSON → downloads curve.json with normalized UV control points

## Bonuses
Revolved hull → replace the boat cube with a generated surface-of-revolution hull (Bonus 1)

Swept ribbon → draw a tessellated ribbon tracing the shoreline (Bonus 2)

Camera match bonus is activated by the Match Painting Camera button in the Camera panel

## File structure

src/  
├── math/         — vec3, mat4, curves, curveExport  
├── scene/        — scene graph, camera, scene, bonus, mesh generators, curve export  
├── render/       — GPU, renderer, mesh pipeline, line pipeline, painting quad, shaders  
└── ui/           — control panel, stats, input  
tests/            — Node test files for maths (npm test)  
report/           — screenshots and curve.json for the report  

## Report
report.pdf covering: painting choice, all derivations (lookAt, perspective, Bézier basis, C¹ condition), screenshots per part, frame-time measurements on Intel UHD Graphics, what went wrong, and AI-use appendix.

### Author
Manaal Amir — CS405 Introduction to Computer Graphics, Fall 2026
