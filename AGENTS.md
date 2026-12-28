# Working on Strafe Lab

Keep the lab runnable from a clean checkout with Node 20+, `npm test` and `npm run dev`. Keep the loopback server limited to browser inputs. Use plain ES modules and platform APIs where practical.

- Read [the walkthrough](docs/architecture.md) before touching the tick loop. The player origin is at the feet, Y is up and commands are sampled once per 120 Hz tick. Keep simulation and movement free of DOM, rendering and wall-clock calls.
- Use [course.js](src/course.js) for playable solids and gates. Decorative geometry in [scene.js](src/scene.js) must not suggest a solid surface the player can walk through. Keep the route test finishable by input alone.
- Add a repeatable case for changed movement, collision, timer or input behavior. Run `npm test`. For visual or input changes, launch [the local game](http://127.0.0.1:4178/) and use the browser checks in the walkthrough. Report untested behavior.
- Keep one [learning roadmap](docs/roadmap.md). Explain new engine concepts through a small experiment with a measurable outcome.
- Use original code, levels, art, names and sounds. Keep linked engines and SDKs outside the tree. Never import game data or copy upstream implementation or branding.
- This repository is public and [MIT-licensed](LICENSE). Keep credentials, personal data and transient captures out of commits. The curated README media lives in `docs/`. Obtain explicit direction before publishing a release, deploying, changing visibility or changing the license.
