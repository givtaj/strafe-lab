# Strafe Lab

Strafe Lab is a private, playable guide to classic first-person shooters. Compare **Quake, Half-Life, Counter-Strike 1.6 and Quake III Arena**, then take one question into an original level. You can trace a gate message, count the rooms a renderer skips or watch a prediction catch up with the server.

## Run locally

**v0.1.0-alpha.1 · Private preview.** Use Node.js 20+ with npm, a keyboard and a desktop browser with WebGL 2. Start in the directory containing `package.json`. The browser loads the source directly from the local server. No package installation, compilation or game data is needed.

```sh
npm test
npm run dev
```

Open the [Lab guide](http://127.0.0.1:4178/guide.html) to try a sightline comparison or [play Sunwell](http://127.0.0.1:4178/) immediately. **Jump to** opens the other labs. Use the printed address if you choose `PORT=0 npm run dev` for a spare port. Stop the server with Ctrl+C.

### From the private release

Download the three named assets together from the **v0.1.0-alpha.1** release. These commands check the browser ZIP and `VERIFICATION.md` against `SHA256SUMS`, then run the lab from a fresh directory on macOS. The automatic GitHub source downloads have different packaging.

```sh
shasum -a 256 -c SHA256SUMS &&
  unzip strafe-lab-0.1.0-alpha.1-browser.zip &&
  cd strafe-lab-0.1.0-alpha.1 &&
  npm test &&
  npm run dev
```

### Preview limits

- The five comparisons and six activities use original models. Use the measured results to study a technique. Historical engines can behave differently.
- The race supports two tabs and one bot per map on this computer. Added lag and loss are simulated. Closing the server clears the rooms. Keep it on loopback.
- Shared Arena is an optional, separately installed Mac experiment. The ZIP excludes its launcher, ioquake3, OpenArena and all commercial game data. The six activities work without it.
- The browser checks target desktop Chrome. Touch controls, remote play and a two-person playtest are outside this preview.

## Choose a session

| Try | What runs | What to check |
| --- | --- | --- |
| [Five comparisons](#start-with-a-peek) | Original illustrations in one tab | Match doorway widths, then check whether the sightlines close together. |
| [Sunwell](#play-sunwell), [Switchback](#walk-through-switchback) and [Gate triggers](#walk-through-a-trigger) | A 120 Hz movement model in the browser | Measure candidate boxes, changed pixels or the tick a message reaches the lights. |
| [Client prediction](#feel-the-lag) | Client and simulated server in one tab | At 200 ms, inspect 24 pending inputs and replay them. |
| [Two runners](#race-in-two-tabs) and [Updraft](#climb-updraft) | Two browser seats and a bot on a real Node server on this computer | Compare predicted and confirmed positions, then change the simulated lag. |
| [Shared Arena](#play-an-openarena-match) | Separate ioquake3 installation on the configured Mac | Play a free-for-all with two humans and two bots using OpenArena content. |

The [learning roadmap](docs/roadmap.md) distinguishes teaching models from the actual engines. The final goal is a private **Quake III Arena** match with a friend and bots. That requires compatible, locally owned game data and an agreed private connection. Retail maps, including Tourney 4, are outside this checkout.

## Start with a peek

In [Sightlines](http://127.0.0.1:4178/learn.html#doorways), press D or drag to **1.60 m**. The first arch hides the diamond’s centre while the second still shows it. Enable **Match widths**. Both openings now hide the centre at **1.80 m**. Switch the two menus to Half-Life and Counter-Strike and repeat. Which changes come from the shape of the opening? Which ones come from the art?

| Lesson | Try it |
| --- | --- |
| [Air steering](http://127.0.0.1:4178/learn.html#steering) | Compare a 60° input with a 90° strafe. Check the landing speed and path. |
| [Latency](http://127.0.0.1:4178/learn.html#latency) | Set a 200 ms round trip. Compare what you see to the server position and last confirmation. |
| [Match rules](http://127.0.0.1:4178/learn.html#rounds) | Scrub forward from elimination. When can you move in a team round and in a free-for-all? |
| [Bots and NPCs](http://127.0.0.1:4178/learn.html#agents) | Lower the ammo count. Does a competitor seek ammo before a campaign character reloads? |

Each lesson connects a visible change to a playing decision and a primary source. The speeds, geometry, event timings and decision thresholds belong to the examples. See the [historical comparisons](docs/roadmap.md#the-four-games) for what the sources establish.

## Play Sunwell

![Sunwell from the start line with gate 01 and the movement telemetry visible](docs/sunwell.jpg)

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

## First lap

Face gate 01. The first movement or jump starts the clock. Go straight through the lit gate, strafe left, then jump about two metres before the striped barrier. Pass gate 02, cut right around the block and jump the second hurdle. Aim for gate 03. The compass points to the next required gate, even if you miss one. After the finish the time stays on screen and you can keep moving.

A scripted [keyboard route](test/route.test.js) at the initial heading takes **666 ticks, or 5.550 s**. That's a reference lap. Try beating it using the mouse to turn into a strafe.

## Try the movement model

Accelerate with W until the speed reads 8 m/s. Jump, release W and hold D. Watch the X velocity increase while Z keeps its momentum. Repeat with W held throughout. How much speed do you gain in each case? Find the projection onto the input direction in [movement.js](src/movement.js), then run `node --test --test-name-pattern="air strafing"` to check your explanation.

Press **B** before the start. At spawn, the solver considers 5 of 24 boxes. Hold W into the centre block. Watch the map highlight both sides of the split and report 10 candidates. Run `npm run bench` to check two command traces against the full scan and time each method. See [how the comparison works](docs/architecture.md#which-boxes-can-the-runner-hit).

## Walk through Switchback

A **portal** here is an opening between two spaces. Walk from **A** through passage **1** to **B**, turn right, then take passage **2** to **C**. Use **WASD** to walk, **Shift** to run and **Space** to jump. Click to capture the mouse, drag to look or use the arrow keys. Press **Esc** to pause at any angle and **R** to return to A.

1. **Look through a wall.** Press **V** at the start and turn about 45° right. C’s outline is coral. The bend blocks C from everywhere in A, so the potentially visible set (PVS) leaves it out. Turn back toward the lit passage and walk to B. Watch C enter the PVS as you cross the first threshold.
2. **Turn without moving.** Stop at the bend in B, facing the painted arrows. At 16:9 the view test keeps just B, or **1,632 triangles**. Turn right toward the gold rings. Passage 2 and C join the draw list, taking it to **4,602**. The PVS stays fixed.
3. **Check the picture.** Press **Esc**, then **C**. Drawing the whole map sends **6,794 triangles**. Press **X** for a fresh pixel comparison at the frozen camera. Expect **0 pixels changed** in the 3D scene. The map and outlines sit on top and are excluded from the check. Press C again to restore culling.

Press **M** to enlarge the live plan and see your coordinates and heading. Its green fan shows sightlines at eye height. **P** toggles the first-person outlines of the first portal in each direction (cyan) and the openings beyond it (gold). **H** hides the instruments. Read [how the renderer chooses cells](docs/architecture.md#which-rooms-can-the-camera-see) for the limits of each measurement.

## Walk through a trigger

Open [Gate triggers](http://127.0.0.1:4178/?triggers). **WASD** walks and **Shift** runs. Follow the dashes left after 01, then right after 02. This version of Sunwell leaves out both hurdles so you can walk the entire route. The solid posts stop you. The **amber grid** is a sensor you can walk through. **T** hides the grids while the sensors keep working.

1. **Catch the entry.** From a fresh start press **F** to pause on entry and **L** to hold light messages. Hold **W** straight ahead, then release it when the game pauses. At **tick 291** the centre of your feet enters gate 01. One `gate.enter` message advances the HUD to 02. The lights still point to 01.
2. **Stay inside.** Press **N** a few times. Each press advances one tick. Watch the time inside climb while the entry count stays at one. The paused readout keeps the position and tick of the original message.
3. **Deliver it.** Press **L** again. The frame of 02 lights up on your left, even though you haven't moved again. Compare the send and delivery ticks. Press **F** to turn off automatic pauses and move to continue. Try backing through 01, then clear 02 and 03. Expect three entries in total.

**Esc** pauses anywhere. **R** resets the run, messages and light queue. It keeps your grid and pause settings. Try **K** at the start of [Team round](http://127.0.0.1:4178/?triggers=round) and [Pickup race](http://127.0.0.1:4178/?triggers=race), then hold **W**. Compare the first `move.enabled` tick. These are local, single-player examples of match rules. See [the trigger experiment](docs/architecture.md#how-does-a-gate-send-a-message) for the timing, code and tests.

## Feel the lag

Open [Client prediction](http://127.0.0.1:4178/prediction.html). The client and server run locally in one tab. The panel simulates **200 ms round trip** at first. The server sends a snapshot of your movement and confirmed gates every 50 ms.

1. **Strafe.** Hold A or D. The **Confirmed** camera waits for snapshots. Press **P** while moving to feel **Predicted** movement respond immediately. **V** shows both views with the same inputs. Keys **1–5** select 0, 100, 200, 400 or 600 ms round trip. Use **[** and **]** or the slider for 50 ms steps. Looking around stays local.
2. **Rewind.** At the default settings press **R**, then **F**. Hold **Shift + W** until the game freezes 400 ms later. Release both keys. Snapshot 6 acknowledges input 24. Click **#24** under **Inspect replay**, then slide to **#48**. Watch one camera rebuild the last 24 commands while the server stays still. At the end the cameras are **1.60 m apart** and the correction is **0.00 m**.
3. **Surprise the client.** Move to resume. Try **X** in the open yard. The server pushes you sideways. Watch the coral graph spike once the client learns about it. Enable **J** for jitter and **L** to drop every fifth snapshot. Stop moving and watch the three positions converge.

**Esc** pauses anywhere. **N** advances one neutral input while paused. **R** resets the route and history while keeping the camera choice and network settings. **H** hides the instruments. The course uses the same WASD, Shift, Space and look controls as Gate triggers. The [snapshot walkthrough](docs/architecture.md#how-does-client-prediction-hide-lag) explains the numbers and the limits of this local model.

## Race in two tabs

1. Open [Two runners](http://127.0.0.1:4178/match.html) and click **Open tab 2**. The roster should show P1, P2 and the bot. Both tabs use the same local Node process. Choose lag separately in each tab.
2. With one keyboard, press **T** in the second tab, then return to the first. The server loops the second runner’s **cyan** strafe while you move. The **orange** bot keeps picking up items. Press **T** again in the second tab to leave the drill and race manually. **WASD** walks, **Shift** runs and **Space** jumps. Click or drag to look. Follow the dashes past three gates. **R** resets your own run.
3. Press **V**. Compare the latest received positions with your predicted movement and the interpolated runners. Strafe with A and D. Try **1**, **3** and **5** for 0, 200 and 600 ms of added round trip. **P** switches your camera between predicted and confirmed positions. **I** switches the partner and bot between smooth playback and raw snapshots. The orange line steps on arrival. The cyan line plots the position drawn. Click **Bot X** to track the other player instead.
4. Press **F** and drag **Replay**. Inspect the pair of snapshot ticks, blend and X position. **X** switches between the two remote runners. Movement or F returns to live play. The other tab and server clock keep going. Try **J** for jitter and **L** for 20% snapshot loss. **C** cycles the buffer. Compare the increase in holds over equal runs at 50 and 150 ms.
5. Press **G** for the violet recorded ghost and **B** to close the bot’s shortcut in both tabs. The ghost repeats the open lane. The bot chooses a pickup through the arch. Compare full outer-to-outer trips after the change. The red marking changes the bot’s route only.

The room is private to this computer. The transport is real HTTP on loopback. The delay, jitter and loss controls simulate network conditions. The [M6 walkthrough](docs/architecture.md#how-do-two-tabs-share-a-race) explains the server clock, measured acknowledgement time, reconnection and Chrome checks.

## Climb Updraft

[Updraft](http://127.0.0.1:4178/match.html?map=updraft) is an original three-level movement race. Land on the three beacons in order. You can play alone with the orange bot or choose **Open tab 2** for a second runner. Each map has its own two seats.

1. **01 · Span** — Face straight ahead after **R**. Hold **W** to reach the cyan pad. Let go as it launches you. The first landing is 3.60 m above the floor.
2. **02 · East** — Walk right with **D**. Release on takeoff again. Wait for the second beacon on the 7.20 m balcony.
3. **03 · West** — Hold **Shift + A**. Press **Space** at the white stripes when **Jump now** appears. Keep running left to the last ring. If you fall, the cyan pads behind the bridge take you back up. You keep your beacons.

Try **5** for 600 ms of added round trip and **V** for two views. Compare the two **Y** readings at takeoff. Watch **Awaiting server** appear when you land and disappear as the server confirms the beacon. Press **F** during the bot’s flight and drag **Replay** to see how its height is calculated. [How the pads work](docs/architecture.md#how-does-a-jump-pad-predict-a-landing)

## Play an OpenArena match

On the configured Mac, open `~/Applications/Strafe Lab M8/Shared Arena.app`, then choose **Play in two tabs** in the [local lobby](http://127.0.0.1:41790/). Keep the launcher and both tabs open. Two Chrome clients join a dedicated ioquake3 server on OpenArena’s *Trial by Error* with Gargoyle and Penguin. First to 20 frags wins.

Use **Split screen** for two people sharing a keyboard. Click the left view to aim. **Esc** releases the mouse, **Tab** shows scores and **F2** shows snapshots. [See the controls and try a visibility experiment](docs/roadmap.md#play-one-match-in-two-tabs).

For offline play, `Strafe Lab M8.app` in the same folder opens the native game or the [single-player browser match](http://127.0.0.1:41789/). [Compare the two clients](docs/roadmap.md#try-the-two-clients). Both launchers, their free game data and the engine builds live outside the lab and start independently of Node.

## Working on the lab

See the [architecture and browser checks](docs/architecture.md) and [project instructions](AGENTS.md). Keep this study private. All included experiments, art and levels are original. No distribution license has been selected.
