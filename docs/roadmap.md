# Learning roadmap

Strafe Lab teaches classic FPS techniques through playable experiments. The aim is to recognise how a game looks, feel what changes under the controls, and explain which engine or design decision caused it. **The final test is a real Quake III Arena match with a friend and bots**, preferably in a browser. Sunwell is a place to try ideas between lessons.

## Where to start

The [first alpha](https://github.com/givtaj/strafe-lab/releases/tag/v0.1.0-alpha.1) packages the five interactive lessons and M1–M6. Follow the [playable experiments](experiments.md) or inspect the [browser checks](architecture.md#browser-checks). M7 is a proposal. M8 compares a browser-hosted match with a Mac dedicated server and tracks the remaining retail session. Engine builds and game data stay outside the lab bundle.

Open the [Lab guide](https://givtaj.github.io/strafe-lab/guide.html). At 1.60 m the illustrated arches give different sightlines. Use **Compare the games** to carry the same camera offset into the full lesson. Match the widths and move to 1.80 m. Now both arches hide the marker’s centre. The experiment isolates geometry from appearance.

| How far you can go | What it establishes |
| --- | --- |
| [M1–M4](#phase-1--compare-and-practise-locally) · movement, collision, visibility and events | Walk the original levels and inspect each decision. The models illustrate a technique without claiming historical engine parity. |
| [M5](#m5--client-and-server-snapshots) · one tab | Replay the inputs missing from a simulated server snapshot. |
| [M6](#m6--two-runners-and-a-bot) · two tabs | Race in a shared browser worker or on a local Node server. Compare prediction and interpolation at chosen delays on Sunwell and Updraft. |
| [Online play](#play-a-friend-online) · two computers | Compare the local prediction, actual server acknowledgements and delayed opponents in an original free-for-all or race. |
| [M7](#m7--rust-and-webassembly-optional) · optional study | The proposed Rust movement port is still open. The ioquake3 browser client has its own WebAssembly build. |
| [M8](#host-ioquake3-in-a-browser) · ioquake3 | Play OpenArena with a friend online or compare it with a [local dedicated server](#play-one-match-in-two-tabs). The [retail session](#remaining-retail-session) still needs each player’s own game data and an approved private connection. |

## The four games

| Study | What to notice | What to inspect |
| --- | --- | --- |
| [Quake, 1996](https://store.steampowered.com/app/2310/Quake/) | The mix of industrial and gothic spaces. Read a corner while carrying speed. Separate the original client from QuakeWorld and later remasters. | The original software renderer traverses [BSP surfaces](https://github.com/id-Software/Quake/blob/master/WinQuake/r_bsp.c). Compare [server movement](https://github.com/id-Software/Quake/blob/master/WinQuake/sv_user.c) with [QuakeWorld prediction](https://github.com/id-Software/Quake/blob/master/QW/client/cl_pred.c). |
| [Half-Life, 1998](https://www.half-life.com/en/halflife/25th) | Industrial cues guide a player through a changing space. Watch for doors, scripted events and characters reacting to conditions. | GoldSrc's [BSP format](https://github.com/ValveSoftware/halflife/blob/master/utils/common/bspfile.h) includes lighting, visibility, collision and entities. The SDK shows [shared movement](https://github.com/ValveSoftware/halflife/blob/master/pm_shared/pm_shared.c) and [NPC tasks](https://github.com/ValveSoftware/halflife/blob/master/dlls/schedule.cpp). |
| [Counter-Strike, retail 2000](https://store.steampowered.com/app/10/CounterStrike/) · study 1.6 | The same [GoldSrc family](https://help.steampowered.com/en/faqs/view/2B50-8743-E760-1955) supports a different game. A narrow approach, an objective and one life per round change when to peek. | Compare [buy and round settings](https://help.steampowered.com/en/faqs/view/081A-106F-B906-1A7A) and Valve engineer Yahn Bernier’s [prediction and lag compensation paper](https://perso.univ-lyon1.fr/jean-claude.iehl/Public/educ/GAMA/2008/latency_compensating_methods.pdf). Classic CS uses [third-party bots](https://help.steampowered.com/en/faqs/view/6D65-DA3B-3B87-EE40). Do not infer CS 1.6 constants from Half-Life SDK examples. |
| [Quake III Arena, 1999](https://store.steampowered.com/app/2200/Quake_III_Arena/) | Bright materials and curved silhouettes can make an arena easy to read at speed. In free-for-all, rejoin the contest for resources after a death. | Compare [curved patches](https://github.com/id-Software/Quake-III-Arena/blob/master/code/renderer/tr_curve.c), [material stages](https://github.com/id-Software/Quake-III-Arena/blob/master/code/renderer/tr_shader.c), [mode-specific scoring](https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/g_main.c) and [bot goal selection](https://github.com/id-Software/Quake-III-Arena/blob/master/code/botlib/be_ai_goal.c). |

## Phase 1 · Compare and practise locally

The [five browser lessons](https://givtaj.github.io/strafe-lab/learn.html) open directly. You can also [run the lab locally](../README.md#run-locally). Each has a visual comparison, a playing decision, an engine explanation and a control. The diagrams isolate one effect. They use illustrative numbers and original art. None runs the named game.

1. **Sightlines.** Compare all four studies. Move the eye sideways until the marker disappears. The opening is 4 m away and the marker 12 m away. The sightline meets the wall two thirds of the camera offset from centre. Match the openings to 2.4 m and predict the shared 1.80 m cutoff.
2. **Air steering.** Compare one fixed heading over 0.60 s. At 60° the low directional target leaves the original forward velocity unchanged. At 90° both example jumps gain speed. The lab separates a directional cap from the rate of acceleration.
3. **Latency.** At 200 ms round trip, 400 ms into a steady 8 m/s run, compare 1.60 m confirmed, 2.40 m on the server and 3.20 m predicted. The diagram omits interpolation, packet loss and corrections.
4. **Match rules.** After elimination, compare the modeled respawn input at 2 s with a new team round at 12 s and permission to move at 16 s. These times are examples.
5. **Bots and NPCs.** Reduce ammo. The example match bot changes its pickup goal at seven rounds left. The campaign character changes tasks at zero. These thresholds and scores are teaching choices.

### M1 · Sunwell

[Play the course](https://givtaj.github.io/strafe-lab/) and try the [air-strafe experiment](experiments.md#try-the-movement-model). The [input-only route](../test/route.test.js) clears three gates in 666 ticks. The [walkthrough](architecture.md) explains the fixed step, camera and collision.

### M2 · Binary space partitioning

Implemented locally. Press B and cross the first gate. The solver searches both sides of a split when any part of the swept body touches it. Compare the [eight-leaf tree](../src/bsp.js) with a full scan using `npm run bench`. All 705 lap ticks and 260 corner ticks matched, with 66.0% and 75.9% fewer box checks. See [measurements and limitations](architecture.md#replay-and-cost).

Compare point-to-leaf lookup in [WinQuake/model.c](https://github.com/id-Software/Quake/blob/master/WinQuake/model.c) and collision tracing in [WinQuake/world.c](https://github.com/id-Software/Quake/blob/master/WinQuake/world.c). Our vertical splits select candidate boxes only.

## Phase 2 · Turn the diagrams into playable comparisons

Make each comparison repeatable with the same input. Show the difference in the view while playing, then explain the measurement.

### M3 · Portals and visibility

Implemented locally in [Switchback](https://givtaj.github.io/strafe-lab/portals.html). Walk through three rooms and two short passages. Use **V** to see the bounds of hidden cells, **M** to expand the plan and **P** to isolate the portal guides. Strafe at the first doorway. B can drop out of the camera test while remaining in A’s potentially visible set (PVS).

At the bend in B, face the arrows and turn right. At 16:9 this changes the submitted triangle count from 1,632 to 4,602. **C** sends all 6,794. **X** compares both renders at the same camera. See the [experiment, expected results and limits](architecture.md#which-rooms-can-the-camera-see).

Compare Quake III’s build-time [portal generation](https://github.com/id-Software/Quake-III-Arena/blob/master/q3map/portals.c) and [visibility pass](https://github.com/id-Software/Quake-III-Arena/blob/master/q3map/vis.c) with its [runtime cluster lookup and world traversal](https://github.com/id-Software/Quake-III-Arena/blob/master/code/renderer/tr_world.c#L529-L630). Switchback uses five hand-authored visibility cells, a simplified plan-view PVS and live polygon clipping to make the decisions easy to see. These are teaching choices. The M2 collision tree remains independent.

### M4 · Entities and messages

Implemented locally in [Gate triggers](https://givtaj.github.io/strafe-lab/?triggers). Walk the dashed route through three numbered sensors on a hurdle-free Sunwell. Toggle their translucent boxes with **T**. The map shows where your feet are. The trace distinguishes contact on each tick from the single `gate.enter` that advances the run.

Press **F** and **L**, then hold W until the first entry pauses the simulation. The HUD moves to gate 02 at tick 291 while the light receiver still shows 01. Step with **N**, then release the lights with **L**. The [frozen-camera experiment](architecture.md#how-does-a-gate-send-a-message) checks the picture and the send and delivery ticks. A [replay](../test/gates.test.js) stops inside gate 01, backs out and completes the course with exactly three messages.

In Valve’s Half-Life SDK follow a [trigger activating its targets](https://github.com/ValveSoftware/halflife/blob/master/dlls/triggers.cpp#L1060-L1120). Separately, compare a [player health update](https://github.com/ValveSoftware/halflife/blob/master/dlls/player.cpp#L3900-L3912) with its [HUD receiver](https://github.com/ValveSoftware/halflife/blob/master/cl_dll/health.cpp#L94-L106). The lab brings those two ideas together in an original local experiment. Its gate events have no network transport.

Try **K** immediately in [Team round](https://givtaj.github.io/strafe-lab/?triggers=round) and [Pickup race](https://givtaj.github.io/strafe-lab/?triggers=race). Hold W and compare `player.out` with `move.enabled`. The waits are 1,920 and 240 ticks. Try a later elimination to find out which wait changes. These single-player models reuse the [match rules lesson](https://givtaj.github.io/strafe-lab/learn.html#rounds) timings and the same controls and geometry. No other players or bots participate.

## Phase 3 · Work through a networked match

### M5 · Client and server snapshots

Implemented locally in [Client prediction](https://givtaj.github.io/strafe-lab/prediction.html). Follow the [latency diagram](https://givtaj.github.io/strafe-lab/learn.html#latency) with an actual strafe through Sunwell. The confirmed camera moves when a snapshot arrives. Press **P** for immediate local movement and **V** to see both. Change round-trip delay from 0 to 600 ms while moving. The plot shows snapshot age and the size of each correction.

Press **F** and hold Shift + W at the default 200 ms round trip. Inspect snapshot 6 at tick 48 and scrub through inputs 25–48. Replay brings the predicted runner 1.60 m ahead of the snapshot with zero correction. Try **X** for an unexpected server push, **J** for return jitter and **L** for snapshot loss. [The walkthrough and repeatable checks](architecture.md#how-does-client-prediction-hide-lag) cover convergence after input stops, stale packets and recovery of a lost finish.

Compare [QuakeWorld’s local command prediction](https://github.com/id-Software/Quake/blob/master/QW/client/cl_pred.c#L150-L171), [ioquake3 snapshot construction](https://github.com/ioquake/ioq3/blob/main/code/server/sv_snapshot.c#L413-L463) and [player state restoration and command replay](https://github.com/ioquake/ioq3/blob/main/code/cgame/cg_predict.c#L443-L549). The lab’s 120 Hz steps, 20 Hz snapshots and reliable input queue are teaching choices. Both endpoints run inside one browser tab. Real transport and remote players belong to M6.

### M6 · Two runners and a bot

[Open Two runners](https://givtaj.github.io/strafe-lab/match.html) in two tabs using **Open tab 2**. A shared worker runs the race in one browser profile. With [the local lab](../README.md#run-locally), a Node process runs the same simulation over HTTP. Try 0 ms of added lag in one tab and 600 ms in the other. Move, stop and see how far prediction gets ahead of confirmation. **T** loops one runner’s strafe for a one-keyboard comparison. **V** shows the newest snapshot beside the playable view. **P** predicts your movement and **I** interpolates the partner and bot. **F** lets you scrub through two real updates while the server keeps running.

Press **G**, then **B**. Watch the orange bot replan through the arch while the violet recording repeats the shortcut. Compare travel times and replan counts. The [walkthrough](architecture.md#how-do-two-tabs-share-a-race) includes a repeatable [two-tab check](../experiments/check-match.js), simultaneous finishes, late joins and reconnection.

Read Quake III’s [snapshot transitions](https://github.com/id-Software/Quake-III-Arena/blob/master/code/cgame/cg_snapshot.c#L288-L369), [entity interpolation](https://github.com/id-Software/Quake-III-Arena/blob/master/code/cgame/cg_ents.c#L657-L682) and [area routing](https://github.com/id-Software/Quake-III-Arena/blob/master/code/botlib/be_aas_route.c#L1719-L1727). Strafe Lab uses a short playback buffer and a three-pickup route. The real game session remains a separate goal.

#### M6 experiment · Updraft

[Climb Updraft](https://givtaj.github.io/strafe-lab/match.html?map=updraft) for a vertical movement race on an original map. Look for cyan launch pads, a bridge over a walkable underpass and a break between two balconies. Release movement as you launch, then take a running jump across the gap. A missed jump opens a recovery route on the floor below.

**Experiment** — Set 600 ms of added delay and press **V**. Which camera leaves the pad first? Compare your immediate Y reading with the server’s beacon count. Try steering during the 1.10 s flight. Then pause the view with **F** while the orange bot is airborne. Scrub between two updates and calculate its displayed height. [Walkthrough and check](architecture.md#how-does-a-jump-pad-predict-a-landing)

Compare Quake III’s [push trigger](https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/g_trigger.c#L180-L191) with [prediction of trigger contact](https://github.com/id-Software/Quake-III-Arena/blob/master/code/cgame/cg_predict.c#L345-L360). Here both browser and Node test the feet against a disk and compute an arc for the lab’s fixed tick rate. The geometry, timing and bot route are independent teaching choices. Playing the actual Tourney 4 map belongs to the separate game session in M8.

### Play a friend online

Use [an invite](https://givtaj.github.io/strafe-lab/play.html) to put the M5 and M6 ideas into a real match. In Relay, watch for the colored markers above opponents and the shield ring on a fresh spawn. Strafe between the towers, ride the lifts and use the cross lane to take a shot. The server tests a ray against walls and recent player positions. In the two races, only the server awards checkpoints. Both bots now compete for a result.

Press **N** on each computer. Compare **ACK** with the ping during a strafe and the displayed replay correction after braking. In [Two runners](https://givtaj.github.io/strafe-lab/match.html), try to reproduce that delay with the slider. The [experiment notes](architecture.md#how-do-two-computers-share-a-match) explain which parts of each measurement are comparable.

This branch of the lab uses original Strafe Lab gameplay. The separate ioquake3 and retail sessions below have their own engine and data requirements.

### M7 · Rust and WebAssembly (optional)

Port only the movement step to Rust. Replay M2's commands in JS, native Rust and WASM using the same boxes and numeric precision. Log the first differing tick, maximum drift and time per tick including JS/WASM calls. Keep the rendering and input code in the browser. Compare how [Quake III](https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/bg_pmove.c) and the [Half-Life SDK](https://github.com/ValveSoftware/halflife/blob/master/pm_shared/pm_shared.c) organize movement shared between client and server.

## Phase 4 · M8 · Play Quake III Arena

**Start with OpenArena.** Play online in two browsers or use the separate Mac setup. Two Chrome tabs joined one dedicated ioquake3 server with two bots. The separate [signed macOS client](https://ioquake3.org/get-it/) and [WebAssembly client](https://github.com/ioquake/ioq3/tree/2d3151f65e23f5959020ba030d68db546b6729f5) also run offline. These clients use a one-map set of [OpenArena data](https://packages.debian.org/trixie/openarena) and its [game modules](https://github.com/OpenArena/gamecode). A human playtest on two computers and a retail Quake III session with Tourney 4 remain open.

### Host ioquake3 in a browser

[Open Trial by Error](https://strafe-ioquake3.givtaj.workers.dev/) on a desktop computer. Choose **Create invite** and **Copy invite**, then send the whole link privately to your friend. When both of you choose **Ready**, the host loads the map, adds Gargoyle and Penguin, then admits the guest. Keep the host tab in the foreground. [Controls and room limits](../README.md#play-ioquake3-online)

The host runs a **listen server**. The first player and the server share one browser. The guest runs a second WebAssembly client. A Cloudflare relay forwards game packets between the two browsers over secure WebSockets. The host decides movement, damage, bot behavior and scores. The host has a latency advantage. The relay has no game simulation or public UDP port. The [launcher, relay and corresponding source](https://strafe-ioquake3.givtaj.workers.dev/sources.html) are separate from the Pages bundle.

**Experiment** — Meet in a room and press **F2** on both computers. Compare the snapshot numbers and the two game clocks. Have your friend take a jump pad and cross to a different part of the map. Watch **Other player** change from **In snapshot** to **Absent**, then hold **Tab**. Does your friend still have a score? The [server selects entities](https://github.com/ioquake/ioq3/blob/2d3151f65e23f5959020ba030d68db546b6729f5/code/server/sv_snapshot.c) using potentially visible regions. A player behind a wall can still be in the snapshot. Repeat the walk with [Switchback’s visibility controls](experiments.md#walk-through-switchback).

**Measure the trip** — Compare **Relay ping** to the in-game ping on **Tab**. The first measures a round trip from that browser to the relay, including scheduling time. The guest’s game packets also travel between the relay and the host. A nearby relay alone cannot tell you the delay to the other player. Compare this with the dedicated server below.

A short interruption can reconnect to the same host. Refreshing the guest can reclaim that seat for up to 30 seconds. Refreshing the host destroys the game. A relay restart or a shared limit can also end a match. At most two rooms run at once. Across both rooms, the relay allows up to 300 socket openings, 180,000 incoming messages and three active hours per UTC day. At 100 incoming packets per second, the message allowance lasts roughly 30 minutes for one active match. Use **Practice with bots** if the rooms are busy.

**What was checked** — Two isolated Chrome sessions on one Mac joined through the public relay. Both players moved, both saw the four names on **Tab**, and a third browser was refused. The guest reloaded into the running match. In one sample the guest saw **35 ms** to the relay and about **90 ms** on the scoreboard. These measurements were taken at different instants. They can change with the route, load and host frame rate.

### Play one match in two tabs

Open `~/Applications/Strafe Lab M8/Shared Arena.app` on the configured Mac. Choose **Play in two tabs** or open the [lobby](http://127.0.0.1:41790/) while the launcher is running. Keep both tabs in the same Chrome profile for split screen. If a browser blocks the second tab, choose **Join this tab** and open the lobby again. The vacant seat stays available.

You’re competing with each other, Gargoyle and Penguin on *Trial by Error*. First to 20 frags wins. Click the left view to aim. **Esc** releases the mouse and reveals the toolbar. **Single view** gives the current player the whole screen. **Split screen** shows the current player on the left and the other tab on the right. The names below the views show which seat you control.

| Action | Left or single view | Right view |
| --- | --- | --- |
| Move | WASD | IJKL |
| Aim | Mouse | Arrow keys |
| Fire or respawn | Left click or F | M |
| Jump | Space | N |
| Switch weapon | Wheel | U or O |
| Centre vertical aim | C | P |

Hold **Tab** to compare in-game scores. **F2** or **Network** shows the room, server time, packet counts and your decoded snapshot. **Sound** toggles effects for this view. Close one tab or choose **Leave** to free its seat. The match continues for the remaining player. Six seconds after the last seat empties, the launcher retires the dedicated process. **Stop server** also closes the lobby.

The new tab normally shows both players. If it opens in the background, the first visible tab can take that role. The left view always belongs to the controlling tab. Check the names above the views before sharing the keyboard. Pressing Command clears the forwarded keys, so press the movement key again after a shortcut. On the configured Mac, `node "$HOME/Library/Application Support/Strafe Lab M8/Shared/Checks/startup.mjs"` tests both tabs starting together without opening a game. The adjacent `check-keys.js` and `two-tabs.js` browser checks require an empty lobby and a focused Chrome window.

**Experiment** — Join both seats and bring up **Network**. Move the other player from the same room around a corner, then return. Watch the snapshot number advance. The other player can drop out of the snapshot while remaining on the scoreboard. A wall alone need not cause this. The [server selects entities](https://github.com/ioquake/ioq3/blob/2d3151f65e23f5959020ba030d68db546b6729f5/code/server/sv_snapshot.c) using potentially visible regions. An entity in a snapshot can still be outside your view. Compare with the portal lesson in M3.

**How it works** — The two WebAssembly clients and native `ioq3ded` use the same source revision, `2d3151f6`. A local adapter carries each client's game packets over a [WebSocket](https://emscripten.org/docs/porting/networking.html) to its own UDP socket. The dedicated process simulates both bots and adjudicates play at 40 Hz. The lobby, bridge and game listen only on `127.0.0.1` at TCP 41790, TCP 41791 and UDP 27968 respectively. The optional split view shares a rendered image and a fixed set of key presses between tabs. Each tab still sends and receives its own game traffic. The five-per-second scoreboard samples are separate from the decoded game snapshots. Their timestamp difference does not measure network latency.

**What was checked** — Both players moved, jumped and fired. At five matching server times each tab received the other player's changing position within one game unit per axis. A third tab could take a seat only after it emptied. Both scoreboards showed a 20–15 bot finish, then all four players started the next round at zero. These were local Chrome tests with automated inputs. They do not measure performance over a remote connection or the feel of two people playing together. The separate installation, build notes and checks are in `~/Library/Application Support/Strafe Lab M8/Shared/`.

### Try the two clients

Open `~/Applications/Strafe Lab M8/Strafe Lab M8.app` on the configured Mac. Choose **Play on Mac** for the native window or **Play in Chrome** for the [loopback game](http://127.0.0.1:41789/). In Chrome, select **Play with 2 bots**. Keep the launcher open while using the browser. The two `.command` files in the same folder can also launch the clients directly. The engine bundle on its own expects a different data directory.

Play *Trial by Error* (`oa_rpg3dm2`) against Gargoyle and Penguin. First to 20 frags wins. Use **WASD** to move, **Space** to jump, the mouse to aim and fire, and **Tab** to see scores. In Chrome, **Esc** releases the pointer and clicking the arena recaptures it. Prefer Chrome for continuous turns. The in-app browser registered mouse movement but did not lock the pointer in the test. Arrow keys also turn and **F** fires.

**Experiment** — Find a flat floor. Tap **F3** (or **fn-F3**) before jumping, in midair and after landing. The third coordinate is height in this engine. A Chrome trial gave **242 → 267 → 242**. These are three sampled positions. The middle sample need not be the apex. Repeat on the Mac and compare the angle reported after turning. Unlike the lab’s Y-up model, this engine uses Z for height. Different spawn points, frame rates and the timing of the key presses affect the readings.

**What was checked.** The native Apple Silicon client (`96db7a06`) rendered the map, moved, turned and showed three scoreboard entries. A separate launch logged combat between both bots and the player. The browser build (`2d3151f6`, Emscripten 6.0.12) rendered through WebGL 2, accepted movement, jumping, firing and turning, and showed the scoreboard. Audio initialized in both. Native mouse capture and speaker output still need a hands-on check. This compact set omits music and some optional media. These tests establish offline play, without measuring input latency or proving identical movement across builds.

Each offline client runs its own match. The browser server listens on `127.0.0.1:41789` and serves only the fixed launcher, engine and free arena files. The game network is disabled here. **Stop browser server** stops new requests to that server. Close the tab to end a match already loaded in memory. The independent M6 server uses port 4178.

The Mac launcher and game files live outside the checkout. The local `~/Library/Application Support/Strafe Lab M8/` folder holds source references, licenses, checksums and test evidence. Use the game’s normal quit action. A forced process stop caused a graphics shutdown fault in one Mac test. The next launch and in-game quit completed cleanly.

### Remaining retail session

Use [ioquake3](https://github.com/ioquake/ioq3/blob/main/README.md#compilation-and-installation) with the original retail base game, outside Strafe Lab. The GPL engine release and the commercial maps, models, sounds and other data have separate terms. Each player needs their own lawfully obtained game data and matching updates. Keep the host’s files local too. Never upload game files, keys or credentials to this repository or make them available from the lab server.

1. **Establish a baseline.** Confirm the two players’ platforms and local copies before setup. Use matching native ioquake3 versions, first offline with two [built-in bots](https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/g_bot.c). Verify mouse capture, turn response, sound, map loading and the scoreboard.
2. **Try the preferred browser path.** The [upstream Emscripten build](https://github.com/ioquake/ioq3/blob/main/README.md#compilation-and-installation) loads local PK3s listed in its client configuration. Test each client on its own loopback origin with its own data. Compare input feel against the native baseline. A browser build alone does not establish multiplayer. [Browser transports](https://emscripten.org/docs/porting/networking.html#webrtc-and-udp) cannot speak raw UDP directly to the [native server](https://github.com/ioquake/ioq3/blob/main/code/qcommon/net_ip.c).
3. **Check compatibility before choosing clients.** The two OpenArena experiments use one pinned browser engine and a fixed free pack. Only the local bridge talks to the Mac dedicated server. A retail session still needs per-player local data, compatible versions and a separate approved private connection. Keep the loopback services private. Use two native ioquake3 clients if the browser path falls short on data isolation, compatibility or game feel.
4. **Finish a private match.** With explicit approval for the connection, use a trusted LAN or an agreed private network. Keep the server off public listings and restrict access to the participants. [LAN announcement mode](https://github.com/ioquake/ioq3/blob/main/code/server/sv_main.c) alone cannot control access. No public hosting, port forwarding or asset service. Start one base-game free-for-all with at least four slots, two humans and two bots. Both players must see the same participants, play to a frag limit and agree on the final score. Record the client versions, transport and result without personal information.

## Study boundaries

[Quake](https://github.com/id-Software/Quake), [Quake III Arena](https://github.com/id-Software/Quake-III-Arena) and [ioquake3](https://github.com/ioquake/ioq3) publish GPL engine code. The source releases do not grant redistribution rights to the commercial game data.

Valve's [Half-Life repository](https://github.com/ValveSoftware/halflife) provides a limited SDK. Its [license](https://github.com/ValveSoftware/halflife/blob/master/LICENSE) covers modified Valve games on the Half-Life engine, restricts distribution and directs commercial inquiries to Valve. It provides no general permission to build an unrelated game with that SDK.

Use the links to study design decisions. Implement each experiment independently. Keep upstream source, binaries, assets, maps, sounds and branding out of this project. No upstream license is adopted here.
