# Strafe Lab experiments

[Play Sunwell](https://givtaj.github.io/strafe-lab/) or [choose an experiment](https://givtaj.github.io/strafe-lab/guide.html) in your browser. The links below open the hosted lab. For the [local Node version](../README.md#run-locally), use **Jump to** in the running lab.

[Comparisons](#start-with-a-peek) · [Sunwell](#play-sunwell) · [Switchback](#walk-through-switchback) · [Triggers](#walk-through-a-trigger) · [Prediction](#feel-the-lag) · [Two runners](#race-in-two-tabs) · [Updraft](#climb-updraft) · [Online](#play-a-friend)

## Start with a peek

In [Sightlines](https://givtaj.github.io/strafe-lab/learn.html#doorways), press D or drag to **1.60 m**. The first arch hides the diamond’s centre while the second still shows it. Enable **Match widths**. Both openings now hide the centre at **1.80 m**. Switch the two menus to Half-Life and Counter-Strike and repeat. Which changes come from the shape of the opening? Which ones come from the art?

| Lesson | Try it |
| --- | --- |
| [Air steering](https://givtaj.github.io/strafe-lab/learn.html#steering) | Compare a 60° input with a 90° strafe. Check the landing speed and path. |
| [Latency](https://givtaj.github.io/strafe-lab/learn.html#latency) | Set a 200 ms round trip. Compare what you see to the server position and last confirmation. |
| [Match rules](https://givtaj.github.io/strafe-lab/learn.html#rounds) | Scrub forward from elimination. When can you move in a team round and in a free-for-all? |
| [Bots and NPCs](https://givtaj.github.io/strafe-lab/learn.html#agents) | Lower the ammo count. Does a competitor seek ammo before a campaign character reloads? |

Each lesson connects a visible change to a playing decision and a primary source. The speeds, geometry, event timings and decision thresholds belong to the examples. See the [historical comparisons](roadmap.md#the-four-games) for what the sources establish.

## Play Sunwell

![Sunwell from the start line with gate 01 and the movement telemetry visible](sunwell.jpg)

| Control | Action |
| --- | --- |
| Click, then move the mouse | Capture the pointer and look around |
| Drag or hold the arrow keys | Look without pointer lock |
| W A S D | Move relative to yaw |
| Space | Jump once per press on the ground |
| Esc | Release the pointer and pause. Click or move to resume |
| R | Reset the run and camera |
| H | Toggle the developer readout |
| B | Toggle the collision map, including while paused |

### First lap

Face gate 01. The first movement or jump starts the clock. Go straight through the lit gate, strafe left, then jump about two metres before the striped barrier. Pass gate 02, cut right around the block and jump the second hurdle. Aim for gate 03. The compass points to the next required gate, even if you miss one. After the finish the time stays on screen and you can keep moving.

A scripted [keyboard route](../test/route.test.js) at the initial heading takes **666 ticks, or 5.550 s**. That's a reference lap. Try beating it using the mouse to turn into a strafe.

### Try the movement model

Accelerate with W until the speed reads 8 m/s. Jump, release W and hold D. Watch the X velocity increase while Z keeps its momentum. Repeat with W held throughout. How much speed do you gain in each case? Find the projection onto the input direction in [movement.js](../src/movement.js), then run `node --test --test-name-pattern="air strafing"` to check your explanation.

Press **B** before the start. At spawn, the solver considers 5 of 24 boxes. Hold W into the centre block. Watch the map highlight both sides of the split and report 10 candidates. Run `npm run bench` to check two command traces against the full scan and time each method. See [how the comparison works](architecture.md#which-boxes-can-the-runner-hit).

## Walk through Switchback

A **portal** here is an opening between two spaces. Walk from **A** through passage **1** to **B**, turn right, then take passage **2** to **C**. Use **WASD** to walk, **Shift** to run and **Space** to jump. Click to capture the mouse, drag to look or use the arrow keys. Press **Esc** to pause at any angle and **R** to return to A.

1. **Look through a wall.** Press **V** at the start and turn about 45° right. C’s outline is coral. The bend blocks C from everywhere in A, so the potentially visible set (PVS) leaves it out. Turn back toward the lit passage and walk to B. Watch C enter the PVS as you cross the first threshold.
2. **Turn without moving.** Stop at the bend in B, facing the painted arrows. At 16:9 the view test keeps just B, or **1,632 triangles**. Turn right toward the gold rings. Passage 2 and C join the draw list, taking it to **4,602**. The PVS stays fixed.
3. **Check the picture.** Press **Esc**, then **C**. Drawing the whole map sends **6,794 triangles**. Press **X** for a fresh pixel comparison at the frozen camera. Expect **0 pixels changed** in the 3D scene. The map and outlines sit on top and are excluded from the check. Press C again to restore culling.

Press **M** to enlarge the live plan and see your coordinates and heading. Its green fan shows sightlines at eye height. **P** toggles the first-person outlines of the first portal in each direction (cyan) and the openings beyond it (gold). **H** hides the instruments. Read [how the renderer chooses cells](architecture.md#which-rooms-can-the-camera-see) for the limits of each measurement.

## Walk through a trigger

Open [Gate triggers](https://givtaj.github.io/strafe-lab/?triggers). **WASD** walks and **Shift** runs. Follow the dashes left after 01, then right after 02. This version of Sunwell leaves out both hurdles so you can walk the entire route. The solid posts stop you. The **amber grid** is a sensor you can walk through. **T** hides the grids while the sensors keep working.

1. **Catch the entry.** From a fresh start press **F** to pause on entry and **L** to hold light messages. Hold **W** straight ahead, then release it when the game pauses. At **tick 291** the centre of your feet enters gate 01. One `gate.enter` message advances the HUD to 02. The lights still point to 01.
2. **Stay inside.** Press **N** a few times. Each press advances one tick. Watch the time inside climb while the entry count stays at one. The paused readout keeps the position and tick of the original message.
3. **Deliver it.** Press **L** again. The frame of 02 lights up on your left, even though you haven't moved again. Compare the send and delivery ticks. Press **F** to turn off automatic pauses and move to continue. Try backing through 01, then clear 02 and 03. Expect three entries in total.

**Esc** pauses anywhere. **R** resets the run, messages and light queue. It keeps your grid and pause settings. Try **K** at the start of [Team round](https://givtaj.github.io/strafe-lab/?triggers=round) and [Pickup race](https://givtaj.github.io/strafe-lab/?triggers=race), then hold **W**. Compare the first `move.enabled` tick. These are local, single-player examples of match rules. See [the trigger experiment](architecture.md#how-does-a-gate-send-a-message) for the timing, code and tests.

## Feel the lag

Open [Client prediction](https://givtaj.github.io/strafe-lab/prediction.html). The client and server run locally in one tab. The panel simulates **200 ms round trip** at first. The server sends a snapshot of your movement and confirmed gates every 50 ms.

1. **Strafe.** Hold A or D. The **Confirmed** camera waits for snapshots. Press **P** while moving to feel **Predicted** movement respond immediately. **V** shows both views with the same inputs. Keys **1–5** select 0, 100, 200, 400 or 600 ms round trip. Use **[** and **]** or the slider for 50 ms steps. Looking around stays local.
2. **Rewind.** At the default settings press **R**, then **F**. Hold **Shift + W** until the game freezes 400 ms later. Release both keys. Snapshot 6 acknowledges input 24. Click **#24** under **Inspect replay**, then slide to **#48**. Watch one camera rebuild the last 24 commands while the server stays still. At the end the cameras are **1.60 m apart** and the correction is **0.00 m**.
3. **Surprise the client.** Move to resume. Try **X** in the open yard. The server pushes you sideways. Watch the coral graph spike once the client learns about it. Enable **J** for jitter and **L** to drop every fifth snapshot. Stop moving and watch the three positions converge.

**Esc** pauses anywhere. **N** advances one neutral input while paused. **R** resets the route and history while keeping the camera choice and network settings. **H** hides the instruments. The course uses the same WASD, Shift, Space and look controls as Gate triggers. The [snapshot walkthrough](architecture.md#how-does-client-prediction-hide-lag) explains the numbers and the limits of this local model.

## Race in two tabs

1. Open [Two runners](https://givtaj.github.io/strafe-lab/match.html) and click **Open tab 2**. The roster should show P1, P2 and the bot. Use the same browser profile in both tabs. Choose lag separately in each tab.
2. With one keyboard, press **T** in the second tab, then return to the first. The server loops the second runner’s **cyan** strafe while you move. The **orange** bot keeps picking up items. Press **T** again in the second tab to leave the drill and race manually. **WASD** walks, **Shift** runs and **Space** jumps. Click or drag to look. Follow the dashes past three gates. **R** resets your own run.
3. Press **V**. Compare the latest received positions with your predicted movement and the interpolated runners. Strafe with A and D. Try **1**, **3** and **5** for 0, 200 and 600 ms of added round trip. **P** switches your camera between predicted and confirmed positions. **I** switches the partner and bot between smooth playback and raw snapshots. The orange line steps on arrival. The cyan line plots the position drawn. Click **Bot X** to track the other player instead.
4. Press **F** and drag **Replay**. Inspect the pair of snapshot ticks, blend and X position. **X** switches between the two remote runners. Movement or F returns to live play. The other tab and server clock keep going. Try **J** for jitter and **L** for 20% snapshot loss. **C** cycles the buffer. Compare the increase in holds over equal runs at 50 and 150 ms.
5. Press **G** for the violet recorded ghost and **B** to close the bot’s shortcut in both tabs. The ghost repeats the open lane. The bot chooses a pickup through the arch. Compare full outer-to-outer trips after the change. The red marking changes the bot’s route only.

On GitHub Pages a shared worker runs the room in your browser. **Solo worker** means your browser can run only one runner and the bot per tab. The [local lab](../README.md#run-locally) uses HTTP on loopback for two tabs. Both versions keep the race on your computer. The delay, jitter and loss controls simulate network conditions. The [M6 walkthrough](architecture.md#how-do-two-tabs-share-a-race) explains the server clock, measured acknowledgement time, reconnection and Chrome checks.

## Climb Updraft

[Updraft](https://givtaj.github.io/strafe-lab/match.html?map=updraft) is an original three-level movement race. Land on the three beacons in order. You can play alone with the orange bot or choose **Open tab 2** for a second runner. Each map has its own two seats.

1. **01 · Span** — Face straight ahead after **R**. Hold **W** to reach the cyan pad. Let go as it launches you. The first landing is 3.60 m above the floor.
2. **02 · East** — Walk right with **D**. Release on takeoff again. Wait for the second beacon on the 7.20 m balcony.
3. **03 · West** — Hold **Shift + A**. Press **Space** at the white stripes when **Jump now** appears. Keep running left to the last ring. If you fall, the cyan pads behind the bridge take you back up. You keep your beacons.

Try **5** for 600 ms of added round trip and **V** for two views. Compare the two **Y** readings at takeoff. Watch **Awaiting server** appear when you land and disappear as the server confirms the beacon. Press **F** during the bot’s flight and drag **Replay** to see how its height is calculated. [How the pads work](architecture.md#how-does-a-jump-pad-predict-a-landing)

## Beyond the browser lab

The [OpenArena experiment](roadmap.md#play-one-match-in-two-tabs) uses a separate Mac installation. The local Node server only hosts the Strafe Lab activities listed above.

## Play a friend

Choose [Frag match](https://givtaj.github.io/strafe-lab/play.html), create an invite and send the copied link to one friend. Both press **Ready**. Click to aim. Hold the left mouse button or **F** to fire. **Space** jumps, **M** toggles sound, **Esc** releases the mouse and **H** shows the controls.

Try holding the crosshair on a tower as a bot steps behind it. The flashes continue but the hit markers stop. Step sideways to open the angle. The [server tests the closest impact](architecture.md#how-do-two-computers-share-a-match), including the wall. Watch the damage arc to decide where to look next.

For a race, choose **Sunwell race** or **Updraft race** before creating the invite. Press **N** and compare the ping with the time to acknowledge a movement command. Both players get the same list of finish times. Try beating Flux on the second run. **Rematch** keeps everyone in the same room.
