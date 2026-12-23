# Learning roadmap

[M1 · Sunwell](architecture.md) is playable. The following experiments are proposed. Each should leave a small reproducible test and a way to see what the engine is doing.

## M2 · Binary space partitioning

Start with [the reference run](../test/route.test.js). Record each tick's command and resulting position, velocity and support state. Add a second trace that jumps into a corner, slides and lands.

Split the course on one plane, for example X = 0. Keep solids that straddle the split in the parent. Query both children whenever the player's swept box touches the plane. Repeat to make a small binary space partition (BSP) tree. Draw each leaf's bounds and expose the candidate count. Compare against the full scan on both traces. Require the same state every tick and measure how many box checks the tree saves. On this small map, also check whether the extra traversal time costs more than it saves.

Study point-to-leaf lookup in [WinQuake/model.c](https://github.com/id-Software/Quake/blob/master/WinQuake/model.c) and collision tracing in [WinQuake/world.c](https://github.com/id-Software/Quake/blob/master/WinQuake/world.c).

## M3 · Portals and visibility

Build three original rooms around a bend. Represent openings between leaves as portals and precompute a conservative potentially visible set (PVS) for each room. Split the static mesh into drawable regions. Toggle culling at doorways and compare images and triangle counts. Keep collision independent of what the camera sees.

Compare Quake III's build-time [portal generation](https://github.com/id-Software/Quake-III-Arena/blob/master/q3map/portals.c) and [visibility pass](https://github.com/id-Software/Quake-III-Arena/blob/master/q3map/vis.c) with [runtime surface selection](https://github.com/id-Software/Quake-III-Arena/blob/master/code/renderer/tr_world.c).

## M4 · Entities and messages

Give each gate an entity ID and separate trigger volumes from their lights. Emit one tick-stamped entry event on a valid crossing. Have the HUD and lighting consume that event. A headless replay should produce exactly three events, including when a runner stops inside a gate.

Read the Half-Life SDK's [trigger entities](https://github.com/ValveSoftware/halflife/blob/master/dlls/triggers.cpp) and [client HUD message handlers](https://github.com/ValveSoftware/halflife/blob/master/cl_dll/hud.cpp) to trace which side owns a decision and which side presents it.

## M5 · Client and server snapshots

Simulate an authoritative server locally at 120 Hz. Number each input command and send 20 snapshots per second including the last processed command. Start with a client that displays only confirmed state. Add 100 ms of delay and plot the age of the latest snapshot. Study [ioquake3 snapshot construction](https://github.com/ioquake/ioq3/blob/main/code/server/sv_snapshot.c).

Next, predict the local runner with the same movement step. On an update, restore the authoritative state and replay unacknowledged commands. Add jitter and occasional packet loss. Graph correction distance and check convergence after input stops. Ensure reconciliation cannot count a finish twice. Study [client prediction](https://github.com/ioquake/ioq3/blob/main/code/cgame/cg_predict.c).

## M6 · Two runners

Connect two tabs to a local server. Validate commands on the server and keep timing there. Interpolate the remote runner between snapshots while predicting the local one. Test simultaneous finishes, reconnects and late joins with delayed messages.

## M7 · Rust and WebAssembly

Port only the movement step to Rust. Replay M2's commands in JS, native Rust and WASM using the same boxes and numeric precision. Log the first differing tick, maximum drift and time per tick including JS/WASM calls. Keep the rendering and input code in the browser. Compare how [Quake III](https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/bg_pmove.c) and the [Half-Life SDK](https://github.com/ValveSoftware/halflife/blob/master/pm_shared/pm_shared.c) organize movement shared between client and server.

## Study boundaries

[Quake](https://github.com/id-Software/Quake), [Quake III Arena](https://github.com/id-Software/Quake-III-Arena) and [ioquake3](https://github.com/ioquake/ioq3) publish GPL engine code. The source releases do not grant redistribution rights to the commercial game data.

Valve's [Half-Life repository](https://github.com/ValveSoftware/halflife) provides a limited SDK. Its [license](https://github.com/ValveSoftware/halflife/blob/master/LICENSE) covers modified Valve games on the Half-Life engine, restricts distribution and directs commercial inquiries to Valve. It provides no general permission to build an unrelated game with that SDK.

Use the links to study design decisions. Implement each experiment independently. Keep upstream source, binaries, assets, maps, sounds and branding out of this project. No upstream license is adopted here.
