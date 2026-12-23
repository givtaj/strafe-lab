# M1 · From a key press to a frame

## Command and clock

[Input](../src/input.js) maintains held keys and one pending jump edge. Pointer lock uses relative deltas. Dragging uses changes in screen position and the arrow keys turn at a fixed rate per tick. Movement follows yaw, so looking up never slows forward travel. Blur, a hidden tab or pointer unlock clears held keys, drag state and any pending jump before pausing.

[The main loop](../src/main.js) accumulates seconds between animation frames. [The simulation](../src/simulation.js) consumes whole 1/120 s intervals, taking a fresh command on each tick. A frame contributes at most 100 ms to bound catch-up work. The remainder blends the last two player positions for the camera. Mouse orientation goes straight to the next frame.

The timer starts with movement or a jump. Only the current gate accepts the player, from either direction. On entry into its opening the next gate activates. The last entry freezes the result. Simulation ticks can continue as you explore. Time measures simulated duration, so long stalls and pauses can make a lap shorter than wall time. This is a local practice timer.

## Movement and world

Units are metres and seconds. Y points up. With yaw zero, W points down −Z and D toward +X. The body is a 0.64 × 1.80 × 0.64 m box centred horizontally on the feet. Eyes sit 1.6 m above them.

1. [Movement](../src/movement.js) handles a grounded jump before friction, preserving takeoff speed. A jump starts at 7.4 m/s under 23 m/s² of gravity. At a full run it peaks around 1.16 m and travels about 5.13 m on level ground.
2. On the floor the friction drop per tick is `max(speed, 2) × 6 / 120`. The 2 m/s minimum brings slow slides to a stop. Normalize the movement vector and rotate it by yaw.
3. Compute the current speed along that direction with a dot product. Add at most the missing amount to reach 8 m/s along it, using 68 m/s² on the ground or 12 m/s² in air. Perpendicular momentum survives. Clamp total horizontal speed to 8 m/s on ground or 9.5 m/s in air.
4. Sweep the feet along X, then Z, then Y against [boxes](../src/course.js) expanded by body extents. Clip to the first face along each axis and zero only the blocked component. A downward collision establishes support. Gravity acts even while grounded to detect a drop immediately.

The solver assumes a clear, supported spawn and scans all boxes. Axis order can affect tight corners. There are no slopes, automatic steps, moving solids or arbitrary mesh collision. Replay tests check repeatability within one JS runtime. Cross-platform floating point identity remains unproven.

## Perspective rendering

[Scene construction](../src/scene.js) turns the same boxes into static triangles, adds markings and architectural details and draws an in-memory stencil atlas with system fonts. The skyline and trim are visual only.

[The renderer](../src/render.js) uploads a single interleaved mesh, bakes a directional shadow map and a floor contact texture, then draws a depth-tested perspective view with a 72° vertical field of view. Every visible surface is geometry. Gate lights depend on the progress uniform. The DOM draws the HUD. A stationary camera with unchanged progress reuses its image. The animation loop sleeps before movement and after the player stops following a finish.

## Browser checks

1. Start `npm run dev` and open [Sunwell](http://127.0.0.1:4178/). Check both mouse axes, drag look, arrow look and H to hide and show telemetry.
2. Hold W and jump. Watch the readout change from grounded to rising to falling and back. Keep W held through 01. At the centre block, Z should stop at −6.18 with the next target set to 02.
3. Strafe along the block. Press Esc or switch tabs while holding a key, release it elsewhere, return and resume. Momentum should decay without further input. R restores the original view, gate and clock.
4. Follow the [lap instructions](../README.md#first-lap). The finish time must stay fixed as you walk away. Resize the window and check that the reticle remains centred.
