# Strafe Lab

A browser lab for first-person movement and engine experiments. **Sunwell** is an original 3D test yard with three timing gates, two hurdles and space to practise air strafes. Native WebGL 2 draws the world. The simulation runs at 120 Hz in plain JavaScript.

![Sunwell from the start line with gate 01 and the movement telemetry visible](docs/sunwell.jpg)

## Run locally

Use Node.js 20+ and a desktop browser with WebGL 2. There are no packages to install or assets to download.

```sh
npm test
npm run dev
```

Open [127.0.0.1:4178](http://127.0.0.1:4178/). Use `PORT=4180 npm run dev` if needed. Stop the loopback server with Ctrl+C. Opening the HTML file directly can block ES module loading.

| Control | Action |
| --- | --- |
| Click, then move the mouse | Capture the pointer and look around |
| Drag or hold the arrow keys | Look without pointer lock |
| W A S D | Move relative to yaw |
| Space | Jump once per press on the ground |
| Esc | Release the pointer and pause. Click or move to resume |
| R | Reset the run and camera |
| H | Toggle the developer readout |

## First lap

Face gate 01. The first movement or jump starts the clock. Go straight through the lit gate, strafe left, then jump about two metres before the striped barrier. Pass gate 02, cut right around the block and jump the second hurdle. Aim for gate 03. The compass points to the next required gate, even if you miss one. After the finish the time stays on screen and you can keep moving.

A scripted [keyboard route](test/route.test.js) at the initial heading takes **666 ticks, or 5.550 s**. That's a reference lap. Try beating it using the mouse to turn into a strafe.

## First experiment

Accelerate with W until the speed reads 8 m/s. Jump, release W and hold D. Watch the X velocity increase while Z keeps its momentum. Repeat with W held throughout. How much speed do you gain in each case? Find the projection onto the input direction in [movement.js](src/movement.js), then run `node --test --test-name-pattern="air strafing"` to check your explanation.

Read the [engine walkthrough](docs/architecture.md) and [learning roadmap](docs/roadmap.md) for the next experiments. This is a private, independently written study project. The upstream links are reading material only. No distribution license has been selected.
