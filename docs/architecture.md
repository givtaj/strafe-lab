# From a key press to a frame

The [Lab guide](../guide.html) and [lesson viewer](../src/learn.js) draw the same [doorway models](../src/doorways.js). The guide passes only the camera offset into the first comparison. Visiting the guide opens no player seat and makes no request to a game launcher.

[Sunwell](../src/main.js), [Switchback](../src/portals.js) and [Client prediction](../src/network.js) share a browser clock, input, movement, collision and WebGL helpers. [Two runners](../src/match.js) adds a separate clock in a browser worker on GitHub Pages or in Node on loopback. [Play a friend](../src/play.js) connects to a dedicated room server over the internet when you create or join an invite. Each lesson owns its own instruments. The [OpenArena setup](roadmap.md#play-one-match-in-two-tabs) runs separately from this code.

## Command and clock

[Input](../src/input.js) maintains held keys and one pending edge per action (jump and, in the two rule examples, elimination). Pointer lock uses relative deltas. Dragging uses changes in screen position and the arrow keys turn at a fixed rate per tick. Movement follows yaw, so looking up never slows forward travel. Blur, a hidden tab or pointer unlock clears held keys, drag state and pending actions before pausing.

Pressing Command (Meta) also clears held controls. A shortcut can consume the movement key’s release event. Let go and press the movement key again to continue. Try holding D from spawn and tapping Command. The runner should coast to a stop before the wall.

A lost WebGL context releases the mouse and suspends the local view. The [graphics recovery handler](../src/loop.js) rebuilds the scene before accepting fresh controls. A solo run stays paused. The race continues to simulate both seats while the affected browser stops sampling. Already accepted commands and momentum can still move a runner. Reconnecting also clears held input.

[The shared loop](../src/loop.js) accumulates seconds between animation frames. [The simulation](../src/simulation.js) consumes whole 1/120 s intervals, taking a fresh command on each tick. A frame contributes at most 100 ms to bound catch-up work. The remainder blends the last two player positions for the camera. Mouse orientation goes straight to the next frame. A paused redraw uses the last rendered position, even on a doorway threshold.

Sunwell’s timer starts with movement or a jump. Only the current gate accepts the player, from either direction. On entry into its opening the next gate activates. The last entry freezes the result. Simulation ticks can continue as you explore. Time measures simulated duration, so long stalls and pauses can make a lap shorter than wall time. This is a local practice timer. Switchback is untimed. Walking in Switchback and Gate triggers halves the directional target to 4 m/s, including diagonals. Shift restores the 8 m/s target.

## Movement and world

Units are metres and seconds. Y points up. With yaw zero, W points down −Z and D toward +X. The body is a 0.64 × 1.80 × 0.64 m box centred horizontally on the feet. Eyes sit 1.6 m above them.

1. [Movement](../src/movement.js) handles a grounded jump before friction, preserving takeoff speed. A jump starts at 7.4 m/s under 23 m/s² of gravity. At a full run it peaks around 1.16 m and travels about 5.13 m on level ground.
2. On the floor the friction drop per tick is `max(speed, 2) × 6 / 120`. The 2 m/s minimum brings slow slides to a stop. Normalize the movement vector and rotate it by yaw.
3. Compute the current speed along that direction with a dot product. Add at most the missing amount to reach 8 m/s along it, using 68 m/s² on the ground or 12 m/s² in air. Perpendicular momentum survives. Clamp total horizontal speed to 8 m/s on ground or 9.5 m/s in air.
4. Select candidate [boxes](../src/course.js) and expand them by body extents. Sweep the feet along X, then Z, then Y. Clip to the first face along each axis and zero only the blocked component. A downward collision establishes support. Gravity acts even while grounded to detect a drop immediately.

The solver assumes a clear, supported spawn. Axis order can affect tight corners. There are no slopes, automatic steps, moving solids or arbitrary mesh collision. Replay tests check repeatability within one JS runtime. Cross-platform floating point identity remains unproven.

## Which boxes can the runner hit?

[M2’s binary space partition](../src/bsp.js) splits the longer horizontal dimension of a region at its midpoint. Each box belongs to one node. Boxes crossing a plane stay in the parent. Subdivision stops at three or fewer boxes or when the split would leave a child empty. Sunwell’s first split is Z = −11.5 m. Its 24 boxes produce eight leaves.

After acceleration and speed limiting, query once for the tick. The player’s horizontal footprint spans the current and intended positions plus 0.32 m on each side. Clipping either axis can only shorten that interval. A plane touching this footprint visits both children, including when only the player’s shoulder crosses it. Since the partitions extend vertically, the same candidates cover the Y sweep and landings. Visibility never changes collision.

Press B for the [plan view](../src/map.js). Forward at spawn points right. Lime shows visited leaves and the arrow shows the latest player position and heading. Cyan marks candidate boxes, including parent boxes outside the visited leaves. Faint bars are overhead. The deck counts as a candidate and forms the background. At rest before the first tick the display previews a stationary query.

### Replay and cost

`npm run bench` runs the [lap and corner](../experiments/routes.js) from spawn through both solvers. [The recorder](../experiments/compare.js) keeps the command, position, velocity, grounded flag, gate count, timer and emitted messages after each tick in memory. An exact mismatch stops the comparison at that tick. The lap includes 39 commands after the 666-tick finish. The corner run jumps on tick 176, slides at 194, stops horizontally at 229 and lands at 252.

One check means visiting one box in one nonzero axis sweep. A candidate can be checked three times in a tick. Tree traversal is included in elapsed time and excluded from box counts.

| Input trace | Matching ticks | Full checks | BSP checks | Checks saved | Full → BSP, ns/tick |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lap | 705 | 46,920 | 15,930 | 66.0% | 1,042 → 600 |
| Corner | 260 | 18,720 | 4,509 | 75.9% | 1,077 → 514 |

These are sample local Node 22.20.0 results. The benchmark alternates solver order, discards two warm-up pairs and takes the median of nine batches of at least 24,000 ticks each. Timings include run creation and simulation. Tree construction, trace recording, assertions, browser input, the HUD and rendering are outside the timed interval. Both samples saved less than one microsecond per tick. The result tells us little about frame rate or other levels. Only state equivalence and reduced checks are tested, with no speed threshold.

## Perspective rendering

[Scene construction](../src/scene.js) turns the same boxes into static triangles, adds markings and architectural details and draws an in-memory stencil atlas with system fonts. The skyline and trim are visual only.

[The Sunwell renderer](../src/render.js) uploads a single interleaved mesh, bakes a directional shadow map and a floor contact texture, then draws a depth-tested perspective view with a 72° vertical field of view. Gate lights depend on the progress uniform. The DOM draws the HUD. A stationary camera with unchanged scene state reuses its image. The animation loop sleeps before movement and after the player stops following a finish.

## Which rooms can the camera see?

[Switchback](http://127.0.0.1:4178/portals.html) turns the [sightline lesson](http://127.0.0.1:4178/learn.html#doorways) into a walk. Its [layout](../src/course.js) is a chain of five convex cells, A → 1 → B → 2 → C. Each passage is 4 m long, with a 3.2 × 3.6 m portal at each end. The same wall spans generate the collision boxes, the visible wall panels and the plan. M2’s tree queries the solid boxes independently. The five visibility cells are authored spaces, separate from the collision tree’s leaves.

### Three rows in the inspector

1. **Possible (PVS)** uses a table built once at module load. For each pair of cells, [the visibility code](../src/visibility.js) looks for a straight line through all intervening openings in plan view. A line crossing a set of disjoint segments can slide and rotate until it touches two endpoints. Test the lines through endpoint pairs against all the segments. Ignoring height and crossing order admits extra candidates. No line can intersect all four openings around this bend. A excludes C and C excludes A.
2. **View test** starts from the interpolated eye’s cell. In each direction, project the next portal with the renderer’s yaw, pitch, 72° vertical field of view and canvas aspect. Clip its four corners to the camera frustum before dividing by depth. Intersect the resulting polygon with the preceding window, keeping the sloping edges you see when looking across a doorway. An empty result ends that branch. Within 1 mm of an opening, keep both neighbours to avoid dividing by zero. Cyan edges show first openings and gold edges show the clipped openings beyond them.
3. **Drawn** records which ranges of the [static mesh](../src/switchback.js) reach [WebGL](../src/portal-render.js). Each retained cell costs one draw. C bypasses the mask and sends all five. Each range contains the whole cell, including parts behind the camera. The depth buffer resolves overlapping surfaces. Room lighting stays fixed across both modes.

The [plan](../src/portals.js) uses separate rays towards the sides of each wall corner at eye height. Its green fan vanishes if you look far enough up or down for the horizon to leave the screen. A vertical slice of a doorway can still be in the 3D view. V draws wireframes through walls for cells rejected by the view test. Coral means skipped, blue means submitted with culling disabled. **Outside PVS** means the source cell already excludes the room. **Portal missed** means the camera test ruled it out at this angle.

### Check a peek

Press M to read your X and Z in metres and your heading in degrees. Zero points up the plan, toward −Z. Walk to about Z = 5 m, strafe toward X = 2.4 m, then turn left toward passage 1 (about 315°). At (2.4, 5) the line past the near right jamb (1.6, 4) just grazes the far left jamb (−1.6, 0). A small strafe right hides B while part of the passage remains visible. [The tests](../test/visibility.test.js) check both sides of that cutoff, projection at thresholds, mesh bounds, independent rays against the solids and a round trip with full-scan collision parity.

| Camera at 16:9 | Cells sent | Draws | Triangles |
| --- | --- | ---: | ---: |
| Spawn in A, initial heading | A 1 B | 3 | 3,824 |
| Centre of B, facing the arrows at −Z | B | 1 | 1,632 |
| Same spot, facing +X | B 2 C | 3 | 4,602 |
| Centre of C, facing the gold rings | C | 1 | 2,750 |
| Culling disabled anywhere | A 1 B 2 C | 5 | 6,794 |

Press X to draw both modes at one camera and compare every RGBA pixel in the WebGL buffer. The selected mode renders last. The result is a snapshot, retained until the next check or reset. Only X incurs the two synchronous readbacks. HUD, wireframes and portal guides are separate overlays. Zero changed pixels confirms equality for that pose and resolution. A lower triangle count measures submitted work. It does not establish a frame-rate gain or rule out an error at another camera.

### Repeat the WebGL comparison

With the server running and the optional Playwright CLI available, run this from the repository root in a separate session. The [camera sweep](../experiments/compare-views.js) creates its own canvas and leaves the player in place. Normal play and `npm test` need no browser automation packages.

```sh
playwright-cli --session strafe-views open http://127.0.0.1:4178/portals.html --browser chrome
playwright-cli --session strafe-views run-code --filename experiments/compare-views.js
playwright-cli --session strafe-views close
```

In Chrome the sweep matched **1,094 views** across **15 distinct visibility masks**. It checks 252 threshold views, 480 seeded views at three aspect ratios, 360 near the jamb cutoffs and two from the pitched peek. It alternates which mode is drawn last and reports the first camera with a WebGL error, inconsistent draw selection or differing pixels. These repeated readbacks make this a correctness check, unsuitable for timing a frame.

## How does a gate send a message?

In [Gate triggers](http://127.0.0.1:4178/?triggers), press F and L before walking straight forward with W. On the first pause, compare the amber box around 02 with its still-dim frame. **The simulation has armed 02. The HUD has heard about it. The lights are waiting.** Release W. Press N to step time, then L to deliver the message. Watch the frame and floor chevrons turn lime.

1. **Find the entity.** Each [gate](../src/course.js) has a stable ID and a 4.8 × 3.7 × 0.86 m trigger occupying the opening. The frame participates in collision. The box is absent from both collision and the shadow bake. The walkable variant omits the two hurdles, keeping the positions of all gates, posts and walls. Its dashes and the plan use the same path. Forward at spawn points right on the plan.
2. **Detect entry.** After moving, [sampleGates](../src/gates.js) checks the centre of the feet on that tick. Z includes both boundary planes. The deck counts as inside, and the post and lintel faces are excluded. At the maximum horizontal speed the player travels under 0.08 m per tick. The detector samples positions and could miss a fast teleport or a grazing corner. It records the current contact and consecutive ticks inside, even for an unarmed gate. A new contact with the required gate advances progress once. A spent or out-of-order gate shows an amber explanation without adding anything to the outbox.
3. **Send a snapshot.** The simulation appends an immutable `gate.enter` to the current tick’s outbox. The message holds the tick, gate ID, position, progress, score and next ID. The last lap entry has `next: null`. [The browser](../src/main.js) consumes the outbox after every tick, including each catch-up tick within a slow frame. The next tick clears it. [The live trace](../src/trace.js) keeps the last three messages, newest first. Pausing shows the newest payload even if the player has since moved.
4. **Update the receivers.** The HUD advances its target and progress bars immediately. The light receiver drives the shader’s `progress` uniform. L queues just that receiver’s updates and releases them in order at the current simulation tick. The receiver shows the last applied change. The grid uses the simulation’s `armed` index independently, and T toggles only the translucent pass. The lap timer stops on the last valid entry even with lights held.
5. **Inspect one tick.** F stops the frame immediately after an accepted entry, discards unprocessed frame time, clears controls and releases pointer lock. The camera snaps to the sampled position. N while paused advances one neutral command. Friction or gravity can still move the player. Movement resumes the clock. R starts with an empty trace and light queue.

| From a fresh gate run | Tick | Ticks in 01 | HUD | Lights |
| --- | ---: | ---: | --- | --- |
| F, L, then W to the pause | 291 | 1 | 02 | 01, one queued |
| Release W and step 59 times with N | 350 | 60 | 02 | 01, one queued |
| Release the queue with L | 350 | 60 | 02 | 02, sent at 291 and delivered at 350 |

These are local function calls. The 59-tick gap is a deliberately held update. It measures neither network latency nor rendering time. [The headless tests](../test/gates.test.js) also park a runner inside 01 for 226 ticks, back out and replay the course. Only three entries arrive. On the original Sunwell reference lap they arrive at ticks 153, 385 and 666.

### Change only the rule

Choose a rule above the plan to start fresh. Press K before moving and hold W. The exercise reuses one player, camera, collision map and command path. `player.out` records the release deadline. `move.enabled` marks the first tick that can use movement input. Standing still is allowed. The trace shows both messages. Only gate entries and round resets change the HUD and light targets.

| Example | What changes | With K on tick 1 |
| --- | --- | --- |
| [Team round](http://127.0.0.1:4178/?triggers=round) | Clear all three gates in 12 s. At timeout the player returns to spawn and `round.freeze` resets progress for a 4 s freeze. An eliminated player waits through the remaining round and freeze. | Freeze at 1441. Movement at 1921, after 16 s. |
| [Pickup race](http://127.0.0.1:4178/?triggers=race) | Gate 03 arms 01 again. Elimination returns you to spawn after 2 s with score and target intact. | Movement at 241, after 2 s. |

Try K after gate 01. The team wait shrinks because the round deadline stays fixed. The race wait remains 240 ticks. These are illustrative single-player rules linked to the [match rules diagram](http://127.0.0.1:4178/learn.html#rounds).

### Repeat the frozen-camera check

Use the optional Playwright CLI from the repository root with the local server running. [The check](../experiments/check-gates.js) drives the public controls, compares the WebGL buffers with and without the trigger grid, then releases the lights at the same pose. Restoring the grid setting should restore every pixel. Releasing the lights should change some pixels with the HUD still showing one entry. Exact counts vary by resolution and renderer.

```sh
playwright-cli --session strafe-gates open 'http://127.0.0.1:4178/?triggers' --browser chrome
playwright-cli --session strafe-gates run-code --filename experiments/check-gates.js
playwright-cli --session strafe-gates close
```

## How does client prediction hide lag?

Open [Client prediction](http://127.0.0.1:4178/prediction.html) and alternate A and D. Try the **Confirmed** camera first. It holds the position from the newest snapshot that actually arrived. Press P and reverse direction again. **Predicted** moves on the next local simulation tick. V draws both from a single set of inputs. Both cameras turn immediately. Only their positions differ.

Try **1**, **3** and **5** mid-strafe to compare 0, 200 and 600 ms round trip. **2** and **4** select 100 and 400 ms. The bracket keys change the delay in 50 ms steps, even with the mouse captured. On a narrow screen, the movement hint gives way to live positions as you start. Scroll the inspector for the remaining controls.

The [local simulation](../src/prediction.js) runs both endpoints and their queues in this tab. The cyan marker exposes the server's live position for teaching. The predictor only gets server state through delivered snapshots. All three positions use Sunwell’s walkable gate course, the same movement step and the same BSP. The map tracks sampled feet with −Z up. Its arrow is the predicted position, the cyan circle is the server and the amber square is the last received position. The Y column lets you compare jumps.

### Catch a snapshot

Start fresh with 200 ms round trip, jitter and loss off. Press V and F, then hold Shift + W. Release at the 400 ms pause. Each tick lasts 1/120 s. Each direction takes 12 ticks. A snapshot goes out every six ticks.

| What the inspector shows | At tick 48 | Why |
| --- | ---: | --- |
| Client input | #48 | One numbered command per tick since the sprint began |
| Server applied | #36 | Inputs 37–48 are still travelling to the server |
| Latest snapshot sent | #8 | The server generated it on this tick |
| Latest snapshot accepted | #6 | Generated at tick 36 and delivered at 48 |
| Ack | #24 | The server had applied input 24 when it made snapshot 6 |
| Snapshot age | 100 ms | 48 − 36 = 12 ticks since generation |
| Replayed | 24 | Restore the snapshot, then run inputs 25–48 |

Click **#24** under **Inspect replay**. The second camera returns to the snapshot. Drag the slider right or use the arrow keys with the slider focused. Each stop shows an actual intermediate player state recorded during that replay. The camera keeps your current look direction. The server, game clock, gates and command queues stay fixed. Move to resume or use N to leave the replay and step one tick with no movement input. The replay always belongs to the most recently accepted snapshot. Newer local commands can accumulate between arrivals.

| Input shown in the replay | Feet Z | Distance from spawn | Distance from snapshot |
| --- | ---: | ---: | ---: |
| #24 · restored snapshot | 9.02 m | 0.98 m | 0.00 m |
| #36 · matches the server now | 8.22 m | 1.78 m | 0.80 m |
| #48 · rebuilt prediction | 7.42 m | 2.58 m | 1.60 m |

The [latency diagram](http://127.0.0.1:4178/learn.html#latency) starts at 8 m/s and assumes continuous updates. Here the player accelerates from rest. The first movement reaches the server at tick 13. The first snapshot containing movement goes out at tick 18 and arrives at tick 30. Even with zero lag the confirmed view still waits for the 20 Hz sampling interval. Those frequencies describe the simulation. The browser has its own frame rate.

### Read the graphs

- **Snapshot age** is the current tick minus the source tick of the latest accepted snapshot. At 200 ms on a clean link, after startup it cycles from 100 to about 142 ms. The amber line falls when a newer packet arrives.
- **Prediction gap** is the 3D distance between the current prediction and the confirmed position. A moving player can have a large gap with perfect prediction.
- **Latest correction** compares the prediction immediately before and after restoring the snapshot and replaying the remaining inputs on the same tick. The coral graph records impulses over four simulated seconds. Peak retains the largest correction in that window. Later packets often show zero again.

Try **X** with room on your right. The server adds a sideways velocity impulse of 8 m/s on its next processed command. Friction, speed limits and collision still apply. The client learns from a later snapshot, so this produces a measurable correction. A wall can absorb the push. In [one deterministic test](../test/prediction.test.js), sprint for 48 ticks, coast to tick 180 and request the push. Tick 198 corrects the prediction by about 0.995 m. Stop and watch all three positions agree.

### What moves across the link?

1. Movement or a jump starts the shared clock. Every tick the client samples one input, saves it with a sequence number and moves locally. The upper lane shows commands travelling right. Every sixth command is highlighted. Both camera modes keep the predictor running, so switching views never changes the run.
2. The server polls an ordered, reliable queue at 120 Hz. Each input advances its run by one 1/120 s movement step. Lag changes affect new traffic only. Increasing delay can temporarily hold the server pose. Reducing it can make several commands ready in the same tick. Process them in order at the original step size.
3. Every sixth tick the server emits a full snapshot of position, velocity, ground contact, last processed command, push count and gate receipts. The lower lane shows snapshots travelling left. J varies only the return trip by up to six ticks (50 ms), clamped at zero. L drops every fifth snapshot. A red cross marks the loss. Delivery can reorder packets. The client takes the newest ready snapshot and discards superseded ones as stale.
4. The client discards acknowledged commands, restores the server’s player state and runs each remaining command once using [move](../src/movement.js). **Replayed** is the number at the last arrival. **Pending** also includes commands generated since then. Prediction never calls the gate handlers. Confirmed gate lights and score advance only from server receipts. Each snapshot carries the cumulative list so losing the first packet reporting the finish cannot lose or duplicate it.

The comparison uses a shared simulation clock, fixed intervals, a reliable input path and full snapshots. It omits uplink loss, network transport, bandwidth constraints, remote interpolation and correction smoothing. The server view is available only as an instrument. The predicted camera normally interpolates consecutive local positions for rendering. Freezing with F uses the exact sampled pose.

### Repeat the prediction comparison

Run `npm test` for the [headless cases](../test/prediction.test.js), including a lost finish, changes in lag during a corner and convergence across the 13 round-trip settings. With the optional Playwright CLI and the local server running, [the Chrome check](../experiments/check-prediction.js) drives the public controls and reads back the two viewports.

```sh
playwright-cli --session strafe-prediction open http://127.0.0.1:4178/prediction.html --browser chrome
playwright-cli --session strafe-prediction run-code --filename experiments/check-prediction.js
playwright-cli --session strafe-prediction close
```

In one Chrome run at a 934 × 720 drawing buffer, replaying 24 inputs changed 267,473 pixels on the predicted side and zero on the confirmed side. Restoring the first pose matched every pixel. Counts vary with geometry, resolution and renderer. This checks camera isolation at that pose. It establishes no network or frame-rate performance result. The check also resizes the field across the 9:10 boundary and compares the orientation of the camera labels with the second WebGL viewport.

## How do two tabs share a race?

Open [Two runners on Pages](https://givtaj.github.io/strafe-lab/match.html) or the [local Node version](http://127.0.0.1:4178/match.html), then **Open tab 2**. Set **1** in the first tab and **5** in the second. Both see the same course, gates, pickups and runners. The lag setting belongs to the tab. Try a short sprint in the second tab. The predicted camera moves immediately while **Latest** waits for input to reach the arena and a snapshot to come back. Stop moving and compare your final X and Z with the other tab’s reading for you.

On one keyboard, press **T** in one tab and play in the other. The server moves that runner side to side until the owner presses T or R. The roster labels this **Strafe drill** and excludes it from race results. For a human input experiment, leave the drill off. The two players and bot collide with the [walkable course](../src/course.js) and pass through one another.

### What runs on GitHub Pages?

Pages serves static files. Only [Play a friend](https://givtaj.github.io/strafe-lab/play.html) can open a secure WebSocket to the room service. The other pages keep `connect-src 'none'`. In [Two runners](https://givtaj.github.io/strafe-lab/match.html) and [Updraft](https://givtaj.github.io/strafe-lab/match.html?map=updraft), the server role moves to a [shared browser worker](../pages/worker.js). Tabs in the same browser profile can join the same map. A [message port](../pages/ports.js) carries each tab’s commands and snapshots. The [room](../server/room.js), 120 Hz movement, 20 Hz snapshots and bot are the same as in Node. The browser sends no race inputs to GitHub or localhost.

Try **5** in one tab and **1** in the other. Sprint and brake. The first tab's predicted position leads its last snapshot, then the gap closes. Both tabs should agree on the final position. **Ack in** includes worker scheduling and simulated delay. It cannot tell you the ping to another player over the internet.

Keep a second tab connected to try a reload within the eight-second seat reservation. Closing all tabs can discard the worker and its race. Browsers can throttle background work. If shared workers are unavailable, **Solo worker** runs a dedicated room with the bot in each tab. Use [the local server](../README.md#run-locally) to study HTTP and a stalled request.

#### Reproduce the site

Run `npm run build:pages` from a clean checkout with Node 20+. The [builder](../pages/build.js) writes only the browser files, worker modules, MIT license and a `.nojekyll` marker to `output/pages/strafe-lab/`. Use `npm run build:pages -- <empty-directory>` to choose another destination. Serve the parent folder with a static HTTP server on loopback and open `/strafe-lab/`. Check that **Jump to** stays under that path, that both race tabs show **Shared worker** and that no requests go to `/race/` or the Mac launcher.

To repeat the hosted smoke test, open [the published guide](https://givtaj.github.io/strafe-lab/guide.html) in a fresh Playwright CLI session. Run [check-guide.js](../experiments/check-guide.js) as in the [browser checks](#browser-checks). It exercises all five comparisons and six activities, verifies the race host and checks for requests outside the project path.

The root of `gh-pages` holds the reviewed site. The build command only writes local files. Changes on `main` reach the live site when a fresh build is published to `gh-pages` with explicit approval.

### Follow one input on loopback

1. The [browser](../src/match.js) samples input at 120 Hz, numbers it and predicts one movement step. The [connection](../src/connection.js) normally batches four commands per HTTP POST with one request in flight. A batch carries up to 12. A single slow frame can leave up to three more for the next POST. If 16 or more accumulate behind a stalled request, the tab sends the newest four and declares how many older commands it retired. The tab sends controls, never positions, lap times or gate results.
2. The [server](../server/app.js) listens on loopback. A same-origin POST to `/race/join` opens a streaming response with an initial state, then one JSON object per line. Separate POSTs to `/race/input` carry the controls. An HTTP success accepts a batch into a queue. Only a snapshot reports the command sequence the server has reached.
3. The [arena](../server/arena.js) checks the sequence, [control bounds](../src/race.js) and a budget of one command per elapsed tick with up to 24 saved. It adds half the selected round trip on the way in, with two ticks of initial scheduling margin. Each server tick consumes at most one command per seat. An empty queue gives neutral input, so friction and gravity still work. Ordinary batches that arrive together keep their order, including a one-tick jump. Lowering the delay or explicitly retiring input after a stall can supersede a delayed tail. **Inputs skipped** includes both retired unsent commands and these superseded commands. The next acknowledgement can jump. There are no extra movement steps to catch up.
4. The first movement or jump starts that runner’s clock. The arena scores the three ordered gates and fixes the finish tick. The clock keeps running through focus loss and inspection. The [fixed-step accumulator](../src/simulation.js) accepts at most 100 ms of elapsed time per update, so a long process stall can lose simulated time. R resets one seat. R, T and B are lab controls applied when their batch arrives, outside the artificial movement delay.
5. Every six ticks (20 Hz), the arena captures both runners and the bot. Each receiver gets its own return queue with the other half of the chosen delay. **J** varies this leg by up to 50 ms, clamped at zero. **L** omits every fifth snapshot. A newer snapshot can arrive first. The client counts and rejects stale ones. The HTTP stream itself remains ordered. The simulation changes which snapshots enter it and when.
6. [Prediction](../src/playback.js) replaces local state with the last acknowledged pose and replays the remaining inputs. **P** switches the camera without interrupting prediction. **Gap** is the distance between predicted and acknowledged feet. **Correction** measures how far the newest replay moved the prediction. A large gap with zero correction is possible. Look direction stays local.

**Ack in** measures from sampling the last acknowledged command to receiving its snapshot on the same browser clock. It includes batching, HTTP, scheduling and both artificial delays. In one Chrome sprint with 600 ms added, the readout showed 644 ms and a 2.25 m gap. After braking the gap reached 0.00 m and both tabs showed Z = 6.65 m. These are sample observations. Even the 0 ms preset has real transport and scheduling time. This loopback test measures neither internet latency nor UDP behaviour.

### Interpolate the other runners

Press **V**. The first viewport draws the last snapshot. The second draws your chosen camera with the remote runner and orange bot. **I** switches their motion between raw updates and interpolation. Hollow circles on the map mark last received positions. Click **Bot X** to switch the two-second graph to the other player. Orange steps on receipt. Cyan follows the pose actually drawn.

The [playback clock](../src/playback.js) runs behind the stream by a selectable 50–200 ms, initially 100 ms. It adjusts its rate gradually for small timing errors and catches up after a long gap. The line of dots spans 300 ms of server ticks. Missing dots show gaps between accepted snapshots. The lime needle marks the render time. If playback runs out of data it holds the newest pose and counts one hold per interruption. Compare the increase in holds over equal intervals at 50 and 150 ms with J and L enabled. More buffer trades extra visual delay for room to absorb uneven arrivals.

Use **C** to cycle buffer sizes while moving and **X** to switch the graph between bot and partner. **ms back** under the dots measures how far the view is behind the newest received tick. It fluctuates as snapshots arrive. It excludes the trip to the browser. At 200 ms added round trip with J and L on, one Chrome check counted 31 new holds over eight seconds at 50 ms, then zero over eight seconds at 150 ms. The precise counts depend on the browser and the arrival pattern.

**F** copies the recent history for inspection. Drag **Replay** across a gap. For example, with ticks 18 and 30 available, rendering tick 24 uses `(24 − 18) / (30 − 18) = 0.5`. The X reading should be halfway between the two positions. Angles follow the shorter arc. A join, a reset or a recording wrap starts a new pose without blending across the jump. Only the remote poses move when scrubbing. The live connection continues underneath. F or movement returns to the live view.

### Bot or recording?

**G** shows a violet recording of an open out-and-back run. The [orange bot](../server/bot.js) chooses its next pickup and uses the same acceleration, braking and collision as a runner. **B** closes the direct route for the bot in both tabs. Watch the red line on the map, the new destination and the replan count. You can still cross that line. In a [controlled run](../test/arena.test.js) one direct leg took 141 ticks (1.175 s). Closing the route at the pickup made the next leg via the arch take 308 ticks (2.567 s). Changing the route partway through a leg changes that first result. The ghost never replans.

### What the loopback server accepts

The [entry point](../server.js) binds to IPv4 loopback. `PORT=0` lets the OS choose an unused port. [The HTTP server](../server/app.js) accepts the matching `127.0.0.1` or `localhost` host and port. Its [file list](../server/assets.js) covers only the HTML, CSS and browser modules. When you add a module, update that list and run the [transport tests](../test/transport.test.js). The tests follow links and imports from every entry point.

The lab allows top-level navigation and restricts subresource requests using [Fetch Metadata](https://www.w3.org/TR/fetch-metadata/). Its [content security policy](https://www.w3.org/TR/CSP3/) keeps scripts, styles and connections on the lab origin and disables framing. Both race POST routes require a matching Origin, a known map and a JSON object of at most 8 KiB. These checks cover browser use on a trusted computer. They do not authenticate local processes or make the service suitable for LAN or internet hosting.

The [stream reader](../src/stream.js) accepts at most 16 KiB per newline-delimited UTF-8 frame. A partial final frame, a bad pose or an impossible acknowledgement ends that connection before it can corrupt the replay buffer. A join or input request waiting five seconds leads to a fresh connection. Only the initial welcome has that deadline on the long-lived response. A separate watchdog checks for missing snapshots in the foreground. The limits bound this example protocol and have no bearing on ioquake3.

### Reconnect and repeat

Each [map](../src/race.js) has its own two seats, bot and simulation clock. The join and input URLs select the same room with `?map=sunwell` (the default) or `?map=updraft`. The client checks the map ID in snapshots before replaying movement. Closing a stream drops pending traffic and reserves the place for eight simulated seconds. A racing runner coasts and its timer keeps going. A disconnected drill holds its phase until the player returns.

On departure, the tab saves a map-specific resume ticket if session storage is available. Reload or switch back within the grace period to reclaim your seat. The tab removes the saved ticket when it opens that map. The **Live ↻** button reconnects in place. The room rotates the private keys and the client starts a fresh input history. A third tab waits and retries. After both seats expire, or after a server restart, that room starts fresh.

Run `npm test` for the [deterministic arena](../test/arena.test.js), [loopback transport](../test/transport.test.js) and [Pages build and port](../test/pages.test.js) checks. The same 666-tick input trace finishes both runners on the same server tick at each of 13 equal lag settings, including jitter and loss. Browsers running on separate clocks can produce different lap times.

For the optional [Chrome check](../experiments/check-match.js), start with an unused room. Close other match tabs and let their seats expire, or start a separate `PORT=4180 npm run dev` and change the address below. This check uses both seats.

```sh
playwright-cli --session strafe-match open http://127.0.0.1:4178/match.html --browser chrome
playwright-cli --session strafe-match run-code --filename experiments/check-match.js
playwright-cli --session strafe-match close
```

## How does a jump pad predict a landing?

Open [Updraft](http://127.0.0.1:4178/match.html?map=updraft) and press **5**, then **V**. Walk forward onto the first disk and release **W** on launch. Watch the two **Y** readings. Your predicted camera goes up while the last snapshot still shows the approach. **Awaiting server** marks a predicted landing inside the next beacon. Only the arena can advance the count. At rest on the span, check **Y 3.60 m** in both views, **Gap 0.00 m** and **1/3 beacons**. Try again with **P** off to feel the wait.

The [level](../src/course.js) defines five cyan disks, three landing zones and solid decks. The [movement step](../src/movement.js) checks the grounded foot point after collision. Standing on a disk sets velocity once. Both prediction and the server apply the same rule, including during replay. The beacon also requires ground contact at its own height. Flying over it or running directly underneath it cannot score. The bot uses the same collision and launch code.

With one tick `dt = 1/120 s`, each flight targets a rise of 3.60 m in `T = 132 dt = 1.10 s`. Horizontal launch velocity is displacement to the target divided by T. Gravity acts **before** each vertical displacement. Summing those steps gives `rise = vy × T − g × T × (T + dt) / 2` for starting vertical speed `vy` and gravity `g = 23 m/s²`. Aim 1 mm into the destination so the last sweep reliably touches the plane. With no steering the feet peak about 5.51 m above takeoff. Steering still changes horizontal velocity. A pad gives an impulse, so a held key can carry you past the landing.

On the span, walk right with **D** to the east pad and coast to 7.20 m. Run toward the west balcony with **Shift + A** while facing north. Press **Space** at the white stripes. The cue uses the camera heading, foot position and westward speed. It never jumps for you. A fall keeps the first two beacons. Follow the lower aisle to either small pad and take the west lift from the span. For another way up from the start, climb the three side steps and jump onto the bridge.

Here **Bot Y** plots height. Press **F** during a launch. Scrub between snapshots and check the blend. In one two-tab Chrome run an 88% blend from 3.96 to 4.69 m displayed 4.60 m. Calculate it as `3.96 + 0.88 × (4.69 − 3.96)`, allowing for rounding. **G** shows a recording of the 261-tick ground shortcut (2.175 s). The orange bot starts on the lift route, which takes 497 ticks (4.142 s) for a steady leg. **B** opens the shortcut for the bot in both tabs. Neither route blocks a player.

[Deterministic tests](../test/updraft.test.js) compare both starts and the falling route with a full collision scan. They sample 4,950 neutral launches across the five disks, including the centres and near the rims. They also compare a fixed input trace with prediction under jitter and snapshot loss at 13 delay settings from 0 to 600 ms. These are finite samples. They do not measure display latency or guarantee a landing under other steering inputs.

For the [two-tab Chrome check](../experiments/check-updraft.js), start with both maps unoccupied. One tab runs at 600 ms with jitter and loss. The other loops a strafe at zero added delay. In one run the first launch showed **Y 0.00 m** in the latest snapshot and **Y 0.77 m** in prediction. Both tabs recorded **8.817 s**, and the same result survived a reload and a quick switch to Sunwell and back. Lap times vary with key timing.

```sh
playwright-cli --session strafe-up open 'http://127.0.0.1:4178/match.html?map=updraft' --browser chrome
playwright-cli --session strafe-up run-code --filename experiments/check-updraft.js
playwright-cli --session strafe-up close
```

## Browser checks

Start the lab and use a fresh Chrome session without other players on that server. These optional Playwright CLI checks use real pages and controls. The Sunwell check takes a lap using keyboard input and reads positions from the HUD. The recovery test asks Chrome to lose and restore WebGL on five pages, reconnects the race while a strafe key is held, then stalls one input request to verify the timeout and seat recovery. Use a separate port if another session is in progress.

```sh
playwright-cli --session strafe-guide open http://127.0.0.1:4178/guide.html --browser chrome --headed
playwright-cli --session strafe-guide run-code --filename experiments/check-guide.js
playwright-cli --session strafe-guide goto http://127.0.0.1:4178/
playwright-cli --session strafe-guide run-code --filename experiments/check-sunwell.js
playwright-cli --session strafe-guide run-code --filename experiments/check-recovery.js
playwright-cli --session strafe-guide close
```

In Sunwell, use **Jump to** for the direct links below. The **Lab guide** link opens the same experiments with a short instruction. If the browser declines [immediate pointer recapture](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestPointerLock#security), focus the play area and click again after the release. You can also drag to look.

1. Start `npm run dev` and open [Sunwell](http://127.0.0.1:4178/). Check both mouse axes, drag look, arrow look and H to hide and show telemetry.
2. Hold W and jump. Watch the readout change from grounded to rising to falling and back. Keep W held through 01. At the centre block, Z should stop at −6.18 with the next target set to 02.
3. Strafe along the block. Press Esc or switch tabs while holding a key, release it elsewhere, return and resume. Momentum should decay without further input. R restores the original view, gate and clock.
4. Follow the [lap instructions](../README.md#first-lap). The finish time must stay fixed as you walk away. Resize the window and check that the reticle remains centred.
5. Press B. R should show 1 of 8 leaves and 5 of 24 boxes. Hold W and watch the count briefly jump to three leaves near Z = 2.25 m. At the centre block expect two leaves and ten boxes. Strafe left. The count should drop to one leaf and eight boxes. Esc then B must leave the clock paused.
6. Release pointer lock and open **Engine lessons**. Use A and D, both game selectors, matched widths and Reset. At 1.60 m the default models differ. Matched openings hide both centres at 1.80 m. Exercise each lesson slider at both ends, follow the source labels and return through **Play Sunwell**.
7. Open **Walk the rooms** from Sunwell and from the lessons. Walk A → 1 → B → 2 → C and back. Check the table above. Run with Shift and jump through a doorway. With V on, look right from spawn for C outside the PVS, then strafe near the first opening until B fails the view test. M should enlarge the plan while walking.
8. Pause at a threshold. Toggle P, V and C, use X in both modes and resize. The camera must stay fixed, the portal outlines must follow the resized view and X should report zero changed pixels. H should hide the instruments. R should restore A and clear the last check.
9. Open **Gate triggers** from Sunwell, the rooms and the lessons. Run the F, L, W, N experiment. Try pointer capture before entry. The pause should release the mouse. Toggle T and release L while paused. Watch the second frame light up with the tick unchanged.
10. Clear the gate run using only WASD. Back through a spent gate and check the count. At the finish expect three entries and a fixed time. Try R with a pending message and check that it clears. Compare the two K waits above, including the first accepted movement.
11. Open **Client prediction** from Sunwell, Gate triggers and the lessons. Run the V, F, Shift + W experiment. Scrub to the start, middle and end. N should advance to tick 49 with 25 pending commands. The last replay should still show 24.
12. Strafe with pointer lock and switch P, V and the bracket keys in motion. Toggle J and L, jump and use X. Check that the peak correction rises and all three positions agree after coming to rest. Pause and resize, then reset. Finish the route at 400 ms with jitter and loss. Expect three confirmed gates and one finish.
13. Open **Two runners** from Sunwell, Client prediction and the lessons. Connect two tabs. At 0 and 600 ms, move one runner, brake and check both tabs agree on its final position. Reload that tab. Check its slot and position survive. Press R while holding W and verify the restarted clock stays at zero.
14. Start T in one tab. In the other, switch V, P and I while strafing. Inspect with F, scrub and restore the first pose. Check the latest view stays fixed. Try J and L and change the buffer. Toggle B in the partner tab. Return to live play and compare the bot’s route with G.
15. Leave the drill and run the three gates at 400 ms with jitter and loss. Compare the finish time in both tabs. Reconnect and check it stays fixed. A third tab should report a full room and join after a seat expires.
16. From Sunwell or Two runners choose **Updraft**. Follow the [vertical route](#how-does-a-jump-pad-predict-a-landing) to finish. Restart and deliberately jump too soon. Check that landing on the floor preserves two beacons. Return to the span via a small pad and finish via the west lift. Check that **Open tab 2** keeps the map and that the two maps have independent seats.

## How do two computers share a match?

Relay, Sunwell and Updraft use the game server described here. **Play ioquake3** opens a [separate browser-hosted match](roadmap.md#host-ioquake3-in-a-browser) with its own code, content, transport and room limits. Opening the picker sends no packets to that service.

Open [Play a friend](https://givtaj.github.io/strafe-lab/play.html), choose a match and click **Create invite**. Click **Copy invite** and send the link to one friend. When both players choose **Ready**, the server starts a three-second countdown. **Practice with bots** runs the [same game](../online/game.js) on your own browser clock with the P2 seat empty. It opens no connection.

### What the link carries

The [invite client](../src/invite.js) connects to a fixed WebSocket endpoint. A server-generated random room ID goes after `#` in the link. It stays out of the web request for the page and the WebSocket URL. The client sends it in the first socket message. Anyone with the link can take an open seat. Share it as you would a private meeting link.

The [room hub](../online/hub.js) issues a different ticket for reclaiming each seat. Only its owner receives it. Reloading uses per-tab session storage, and a successful reconnect rotates the ticket. An unexpected disconnect pauses a live match for up to 30 seconds. Once the seat expires, the remaining player returns to the lobby and can invite someone else. **Leave** gives up the seat immediately. A restart of the service can end all matches. Lobbies expire after ten idle minutes, rooms after 30 minutes total.

### Try a network measurement

1. Race Sunwell. Press **N** in both browsers. Strafe for two seconds and brake. Compare **ACK** and the ping in the top corner. The ping times a WebSocket echo from your browser to the server. ACK measures the interval from sampling a control to receiving a snapshot that acknowledges it. It also includes batching, waiting for simulation ticks and snapshot scheduling.
2. Watch **PENDING** and **REPLAY Δ**. Each browser samples at 120 Hz, normally sending six controls in a batch. The [server](../online/protocol.js) consumes at most one per seat per tick. It substitutes neutral input on gaps and retires a backlog above 24 commands. [Prediction](../src/versus-client.js) restores the acknowledged pose from each 20 Hz snapshot, then replays remaining controls. The delta measures how far this moves the predicted pose. Pending commands can include stationary input.
3. Watch the other runner. The [playback clock](../src/playback.js) aims for an 80 ms buffer behind arriving snapshots to smooth movement. This adds visual delay. It holds the latest pose if it runs out of samples. A respawn starts a new track. Neither browser receives a direct connection to the other computer.
4. In Relay, fire across the center lane. The [server ray](../online/combat.js) must reach a player before a solid. For a moving target, it uses the displayed server tick, clamped to 24 stored ticks (200 ms), without crossing a respawn. The shooter can see a muzzle flash immediately. A hit marker and damage require the server response.

The racers use the same movement and ordered triggers as the lab. Bodies pass through each other. [Flux and Nova](../online/bots.js) steer toward gates or ride the lifts. Relay gives each bot a patrol loop, a line-of-sight test, reaction time and aim error. A pulse deals 25 damage. The weapon can fire every 22 ticks. Respawn takes two seconds, with a one-second shield that drops when you shoot. Eight frags or three minutes ends Relay. Fewer deaths break a score tie, then the result is a draw. Races end after all four finish or at one minute. Results use the shared start tick, including time spent standing still.

### Hosting and limits

GitHub Pages hosts the [browser bundle](../pages/build.js). The separate [Cloudflare Worker](../online/worker.js) accepts only a WebSocket upgrade at `/v1/play` with the configured site origin. An origin check limits browser use and does not authenticate arbitrary clients. The [configuration](../wrangler.jsonc) binds one SQLite-backed Durable Object. A single hub runs up to six rooms with two human seats each. The server validates message sizes, types, sequences and input ranges. Clients cannot submit a position, score or victim.

Active connections use standard WebSockets, so the object can incur duration usage while waiting in a lobby. [Daily reservations](../online/limits.js) limit admitted connections to 3,000 and incoming game messages to 360,000 per UTC day. The only persisted application record contains the day and two aggregate counters. An interrupted reservation can reduce the remaining allowance. The app keeps no player accounts or match archive. The hosting providers process requests under their own policies.

Cloudflare applies its [WebSocket accounting](https://developers.cloudflare.com/durable-objects/platform/pricing/) to inbound messages. A three-minute match at 20 messages per second from each player sends about 7,200 control messages, equivalent to about 360 Durable Object requests before heartbeats and connection overhead. Actual use varies. These application limits cannot cap the account bill. In particular, incoming upgrades and rejected traffic can still consume resources. [Worker usage](https://developers.cloudflare.com/workers/platform/pricing/) and Durable Object allowances are shared with other applications. A [spending limit](https://developers.cloudflare.com/workers/platform/spend-management/) affects the whole account.

### Test invites on loopback

The normal `npm run dev` server remains independent. For the invite path use Node 22+ for the Wrangler tool and two terminals at the repository root. Start the local Worker first, with remote bindings disabled.

```sh
npx wrangler@4.173.1 dev --local --ip 127.0.0.1 --port 8787 --var SITE_ORIGIN:http://127.0.0.1:4189
```

In the other terminal, run `npm run preview:invites`. This serves an in-memory copy of the Pages site with the local WebSocket address. It writes no files into the publication directory. Restart it after editing browser files. Open [the local picker](http://127.0.0.1:4189/strafe-lab/play.html) and paste a new invite into a different browser profile. These loopback links work only on this computer.

The optional [Chrome match check](../experiments/check-invites.js) opens two isolated contexts, creates its own invite and drives both players. Change `check=relay` to `check=sunwell` or `check=updraft` to test both finish times, both bots and a rematch. The [recovery check](../experiments/check-invite-recovery.js) requires the local preview. It disconnects its own guest socket during play and forces WebGL context loss on the host.

```sh
playwright-cli --session invites open 'http://127.0.0.1:4189/strafe-lab/play.html?check=relay' --browser chrome
playwright-cli --session invites run-code --filename experiments/check-invites.js
playwright-cli --session invites goto http://127.0.0.1:4189/strafe-lab/play.html
playwright-cli --session invites run-code --filename experiments/check-invite-recovery.js
playwright-cli --session invites close
```

Stop the preview and emulator with Ctrl+C. A regular `npm run build:pages` always targets the hosted Worker. Publishing the site and deploying the Worker are separate operations requiring explicit approval.
