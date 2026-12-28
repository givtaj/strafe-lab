# Strafe Lab

[**▶ Play Strafe Lab**](https://givtaj.github.io/strafe-lab/) · [**Play a friend online**](https://givtaj.github.io/strafe-lab/play.html) · [**Play ioquake3**](https://strafe-ioquake3.givtaj.workers.dev/) · [Lab guide](https://givtaj.github.io/strafe-lab/guide.html) · [Compare the games](https://givtaj.github.io/strafe-lab/learn.html)

Open the course in a desktop browser with WebGL 2. No installation or sign-in required. Click to aim, move with **WASD** and jump with **Space**.

Strafe Lab is a playable guide to the techniques behind **Quake, Half-Life, Counter-Strike 1.6 and Quake III Arena**. Race a bot through three gates, turn up the lag, then watch a single jump from both sides of the network.

<a href="https://givtaj.github.io/strafe-lab/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/sunwell.jpg">
    <img src="docs/air-time.webp" width="100%" alt="Play Strafe Lab. Chase the cyan runner through Sunwell and clear the gap in Updraft.">
  </picture>
</a>

[**Download Air Time**](https://github.com/givtaj/strafe-lab/releases/download/v0.1.0-alpha.1/Strafe-Lab-Air-Time-720p.mp4) · 38 seconds · 720p60 · 23 MB

Recorded in Chrome with scripted controls. The edit adds timing graphics, sound effects and a half-speed replay.

## Play a friend online

1. Open [**Play a friend**](https://givtaj.github.io/strafe-lab/play.html) on your computer. Choose **Frag match**, **Sunwell race** or **Updraft race**.
2. Select **Create invite** and **Copy invite**. Send the whole link to one friend. Keep the room open while they join on their computer.
3. Both choose **Ready**. After the countdown, compete with each other and two bots, Flux and Nova. Choose **Rematch** to use the same room again.

**Relay** is an original free-for-all. Click to capture the mouse and hold the left button to fire, or drag to look and press **F**. Four hits score a frag. First to eight wins, with a three-minute limit. **Sunwell** uses the three-gate racing course without hurdles. In **Updraft**, let go of movement keys on launch, take the right pad on the span and jump left across the upper gap.

Press **N** for network stats, **M** for sound and **Esc** to release the mouse. **Practice with bots** runs locally in the browser. The [invite experiment](docs/architecture.md#how-do-two-computers-share-a-match) explains the server, room limits and what the numbers mean.

Invite links grant access to an open seat. Share privately. Idle lobbies expire after ten minutes, empty rooms close after a short reconnect window and rooms last up to 30 minutes. Use a desktop browser with WebGL 2 and a connection that allows secure WebSockets.

## Play ioquake3 online

[**Open Trial by Error**](https://strafe-ioquake3.givtaj.workers.dev/) in desktop Chrome. This separate site runs the real ioquake3 engine with free OpenArena game data. Each browser downloads about 63 MB on first play. No account or installation needed.

1. Click **Create invite**, then **Copy invite**. Send the entire link privately to one friend.
2. Both click **Ready**. Keep the host tab open and in the foreground. It runs the match and the two bots, Gargoyle and Penguin.
3. Click to aim. **WASD** moves, **Space** jumps, the wheel switches weapons and **left click** or **F** fires or respawns. Hold **Tab** for scores. **Esc** releases the mouse.

First to 20 frags wins, with a 15-minute round timer. Press **F2** to watch the snapshots and relay ping. [Try the visibility experiment](docs/roadmap.md#host-ioquake3-in-a-browser) or check the [source and licenses](https://strafe-ioquake3.givtaj.workers.dev/sources.html).

Invites wait up to ten minutes. Rooms allow up to 20 minutes of play, subject to shared daily limits. Closing or refreshing the host ends the game. **Practice with bots** works without a room.

## First lap

Can you beat **5.550 seconds**? That's the [keyboard reference lap](test/route.test.js) at 120 ticks per second. The scripted run in *Air Time* finishes in **4.467 seconds**.

1. Click to aim. Hold **W** through gate 01, strafe left with **A** and tap **Space** about two metres before the striped barrier.
2. Pass gate 02, cut right around the block and jump the second hurdle. The clock stops at gate 03.
3. Press **R** to reset. Try turning into the strafe as you jump. Watch your speed and see how much momentum you carry through the corner.

**Esc** releases the mouse. You can also drag or use the arrow keys to look around. [See the controls and route](docs/experiments.md#play-sunwell).

## Six experiments

Each link opens a playable experiment. For a two-tab race, open both tabs in the same browser profile.

| Play | Try this | Follow the experiment |
| --- | --- | --- |
| [Sunwell](https://givtaj.github.io/strafe-lab/) | Press **B**. At the start, only 5 of 24 boxes need a collision check. Move toward the wall and watch the count change. | [Movement and BSP](docs/experiments.md#try-the-movement-model) |
| [Switchback](https://givtaj.github.io/strafe-lab/portals.html) | Walk around a corner, pause and press **X**. Can you draw fewer triangles without changing a pixel? | [Portals and visibility](docs/experiments.md#walk-through-switchback) |
| [Gate triggers](https://givtaj.github.io/strafe-lab/?triggers) | Press **F**, then **L**, and walk through 01. The gate counter advances while the lights wait for a message. | [Events, tick by tick](docs/experiments.md#walk-through-a-trigger) |
| [Client prediction](https://givtaj.github.io/strafe-lab/prediction.html) | Press **V** and strafe. Compare your immediate response with the latest server snapshot at 200 ms round trip. | [Replaying inputs](docs/experiments.md#feel-the-lag) |
| [Two runners](https://givtaj.github.io/strafe-lab/match.html) | Open tab 2 and press **T** there. Return to tab 1 and toggle **I** to see how interpolation smooths the other runner. | [Two clients and a bot](docs/experiments.md#race-in-two-tabs) |
| [Updraft](https://givtaj.github.io/strafe-lab/match.html?map=updraft) | Press **5**, then **V**. Ride the jump pad and compare both height readings at 600 ms of simulated round-trip delay. | [Predicting a landing](docs/experiments.md#climb-updraft) |

## Compare the games

Why does a doorway feel safer to peek in one game than another? Open [Sightlines](https://givtaj.github.io/strafe-lab/learn.html#doorways) and strafe to **1.60 m**. One opening hides the marker. Turn on **Match widths** and both hide it at **1.80 m**.

Compare [air steering](https://givtaj.github.io/strafe-lab/learn.html#steering), [latency](https://givtaj.github.io/strafe-lab/learn.html#latency), [match rules](https://givtaj.github.io/strafe-lab/learn.html#rounds) and [bot decisions](https://givtaj.github.io/strafe-lab/learn.html#agents) the same way. The lab uses original levels and simplified models. The [learning roadmap](docs/roadmap.md#the-four-games) links each comparison to primary sources and explains what the examples measure.

## What's included

- **Play a friend** · Two computers, two bots and a shared game server. Relay, Sunwell and Updraft use original Strafe Lab maps, graphics, bots and sounds.
- **Browser lab** · Five comparisons and six activities. A shared browser worker runs the two-tab races and the bot. If shared workers are unavailable, you can still play both courses solo with the bot. Delay, jitter and packet loss are simulated.
- **ioquake3** · The [browser-hosted match](#play-ioquake3-online) and [Mac dedicated server](docs/roadmap.md#play-one-match-in-two-tabs) use OpenArena. The engine, game files and launchers stay outside this repository. Retail Quake III Arena and Tourney 4 require separate licensed data.
- **Alpha limits** · Tested with automated input in desktop Chrome. The two-tab lessons stay on one computer. Use the invite page for internet play. Touch controls and a two-person playtest remain unverified.

## Run locally

For a separate HTTP server on your computer, use **Node.js 20+** with npm. The local lab runs from source with no dependencies to install.

```sh
git clone https://github.com/givtaj/strafe-lab.git
cd strafe-lab
npm run dev
```

Open [Sunwell](http://127.0.0.1:4178/) to play or the [Lab guide](http://127.0.0.1:4178/guide.html) to pick an experiment. If port 4178 is busy, use `PORT=0 npm run dev` on macOS or Linux and follow the printed address. Stop the server with Ctrl+C.

The local lab stays on loopback. To test invites locally, run the [separate room emulator and site build](docs/architecture.md#test-invites-on-loopback).

<details>
<summary>Run the first alpha from a verified ZIP</summary>

Download `strafe-lab-0.1.0-alpha.1-browser.zip`, `VERIFICATION.md` and `SHA256SUMS` from the [alpha release](https://github.com/givtaj/strafe-lab/releases/tag/v0.1.0-alpha.1) into a fresh folder. On macOS, run these commands there.

```sh
shasum -a 256 -c SHA256SUMS &&
  unzip strafe-lab-0.1.0-alpha.1-browser.zip &&
  cd strafe-lab-0.1.0-alpha.1 &&
  npm test &&
  npm run dev
```

The checksum file covers the browser ZIP and verification report. The original archive predates the Pages build, online rooms, public README and license file. GitHub generates the source archives separately.

</details>

## Explore the code

Run `npm test` for the regression suite. Run `npm run bench` to replay the same inputs through the BSP tree and a full collision scan. Compare the number of box checks and the measured time separately.

[Architecture and browser checks](docs/architecture.md) · [Experiment guide](docs/experiments.md) · [Roadmap](docs/roadmap.md) · [Project instructions](AGENTS.md)

## License

Strafe Lab is available under the [MIT License](LICENSE). The linked games, engines and SDKs have their own [licenses and asset restrictions](docs/roadmap.md#study-boundaries).
