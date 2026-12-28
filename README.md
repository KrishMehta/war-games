# War Games

[Play War Games](https://krishvmehta.com/war-games) · [Controls](#controls) · [Local installation](#local-installation) · [Technical architecture](#technical-architecture)

## Overview

War Games is a single-player dragon flight game. Learn to bank and dive above Basgiath, defend Fourth Wing’s flag while searching for the egg and take your squad to the border. The story begins at the summit of the Gauntlet. The game uses TypeScript, Three.js and WebGL 2.

This is an unofficial fan game inspired by Rebecca Yarros’s *Fourth Wing*. It has no affiliation with or endorsement from the author or publisher.

## Gameplay Screenshots

[![Tairn and Andarna fly above the academy during the first banking lesson](docs/images/flight.jpg)](https://krishvmehta.com/war-games)

| Defending the flag | Summit landing |
| --- | --- |
| [![Tairn carries Fourth Wing’s black and gold flag between the watchtowers](docs/images/flag.jpg)](docs/images/flag.jpg) | [![Tairn rests inside a ring of fires on the summit](docs/images/landing.jpg)](docs/images/landing.jpg) |

Alpine terrain adapted from swissALTI3D, ©swisstopo.

## Play Online

Open [krishvmehta.com/war-games](https://krishvmehta.com/war-games) in a browser with WebGL 2 and hardware acceleration. Choose **Begin** for the summit lesson. Follow the prompts to bank, dive and climb. Play in landscape on a phone. No account or previous save is required.

The game stores settings, selection and story checkpoints in `war-games.v1`. If browser storage is unavailable, progress lasts until the tab reloads. The game never reads or writes The Gauntlet’s saves.

### Controls

| Action | Keyboard or mouse | Standard gamepad | Touch in landscape |
| --- | --- | --- | --- |
| Bank left or right | A or D | Left stick left or right | Steer left or right |
| Dive or climb | W or S | Left stick forward or back | Push forward or pull back |
| Surge or brake | Shift or B (also Ctrl to brake) | RT or LT | Surge or Brake |
| Look around and recentre | Right drag, C | Right stick, R3 | Drag the sky, then release |
| Cycle focus, follow | F, hold G | LB, hold D-pad down | Focus, hold Follow |
| Take, pass, catch or draw pursuit | E | X | Pass, Catch or Draw |
| Relay, hail or call an alloy strike | Q | Y | Signal, Blade or Call |
| Intercept, release lightning or breathe fire | Space | A | Intercept, Strike or Fire |
| Use bond, stop time or call lightning | T | RB | Power, Stop or Bolt |
| Land or take off in free flight | L | L3 | Land |
| Pause, retry | Esc or P, R | Start, Select | Pause, then Retry checkpoint |
| Skip one tip | H | D-pad right | Skip tip |
| Skip the summit lesson | Enter | A | Skip lesson |

The arrow keys and left mouse drag also steer. On touchscreens, hold **Follow** while tapping **Focus** or a flight action with another finger. The action buttons change during a rescue and at Resson.

## Features

### Game Modes

- **Begin** starts the story. Each new action waits for the input shown for your device.
- **First exercise** starts the flag match. Keep the flag in the air while your strike squad searches the watchtowers for the egg.
- **Final deployment** takes you straight to the border.
- **Practice & riders** lets you inspect the eleven rider pairings, take a free flight, try drills or enter an alternate match.

### Flight Tips

Match the flag carrier’s altitude and heading before asking for a pass. Feint towards a watchtower and look for the guards breaking formation. Signal your squad when you think you know which watch holds the egg.

In free flight, follow the landing approach and hold the brake inside 140 m. The [flight guide](DESIGN.md) explains the two objectives, story choices and rules added for play. It contains spoilers through chapter 37.

### Tutorials

Hold or press the highlighted control to continue. On touch, use the highlighted stick or button. Release a held control to read the prompt again.

Choose **Tutorials** to practise ten scenarios or open **Rider powers** for a lesson with each rider. A check mark records completed lessons. **Next** goes straight to the next unlearned skill. Replays leave the story checkpoint, route, rider selection and best time intact.

Use **Skip tip** for one instruction. Pause to hide the guide or bring it back for the current flight. **Settings** → **In-flight tutorials** changes the default. You can still start lessons from **Tutorials** when that setting is off.

### Settings

Use **Settings** → **Graphics** to choose **Auto**, **High** or **Low**. Auto adjusts resolution during flight. High adds finer shadows and edges on supported displays. Low uses a lighter mist and reflection effect. Turn on **Reduced Motion** for a steadier launch, softer effects and no wingtip trails.

The [graphics review](GRAPHICS.md) covers the lighting, mounts, story scenes, controls, accessibility and performance checks.

Use **Settings** to adjust sensitivity, invert the Y axis and set separate master, music, effects and wind levels.

## Technical Architecture

| Source | Responsibility |
| --- | --- |
| [Game loop](src/game.ts) and [controls](src/controls.ts) | Menus, flight input, checkpoints and scene changes |
| [Flight](src/sim/flight.ts) and [landing](src/sim/landing.ts) | Banking, speed, altitude, approach and touchdown |
| [Exercise](src/sim/match.ts) and [rescue](src/sim/rescue.ts) | Flag exchanges, guards, pursuit, the dive and the catch |
| [Border](src/sim/border.ts) and [battle](src/sim/battle.ts) | Deployment routes, squad commands and combat at Resson |
| [Lessons](src/tutorial/courses.ts) and [coach](src/tutorial/coach.ts) | Repeatable scenarios, input prompts and completion checks |
| [Scene](src/scene/stage.ts) and [flight audio](src/audio/motion.ts) | Landscape, lighting, wingbeats and airspeed cues |
| [Progress](src/progress.ts) | Rider selection, settings, story saves, tutorial records and best times |

## Physics and Rendering

The [flight simulation](src/sim/flight.ts) advances in steps of 1/120 s. The [match](src/sim/match.ts) checks distance, height difference, heading and line of sight before a handoff. The instructor reads the same flight state as the instruments, so a lesson can wait for a successful pass before moving on.

The [chase camera](src/scene/chase.ts) follows the mount. [Flight audio](src/audio/motion.ts) times the downstrokes, and the mixer raises wind speed and volume with airspeed. See [Graphics](GRAPHICS.md) for the lighting and motion settings and [Sound](SOUND.md) for the mix.

## Local Installation

Install Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [the local game](http://127.0.0.1:5173/) or use the address Vite prints if the port is busy. The original artwork and audio are included. No sibling checkout is required.

## Testing

Run the tests, then build and preview the game.

```sh
npm test
npm run build
npm run preview
```

Open [the production preview](http://127.0.0.1:4173/war-games).

Use a local Chrome installation for a real-time start, handoff, audio, pause and checkpoint check. The other scripts exercise held controls at repeatable simulation times, test interrupted downloads and measure frame intervals. See [PROGRESS.md](PROGRESS.md) for the full list.

```sh
node scripts/smoke.mjs
node scripts/tutorial-check.mjs
node scripts/tutorial-check.mjs --phone --chain
node scripts/rescue-check.mjs --phone
node scripts/graphics-check.mjs
node scripts/measure.mjs
```

### Production Build

`npm run build` checks TypeScript and writes `dist/war-games.html` and versioned files under `dist/assets/war-games/build/`. Vercel deploys `main` independently of the portfolio. The domain routes both forms of the game URL and the asset prefix to the project. The HTML and assets retain `X-Robots-Tag: noindex, nofollow, noarchive`. Only hashed filenames receive immutable caching.

Check the game origin before publishing a routing change, then repeat the checks on the public route. The release check requires a current production build in `dist/`.

```sh
node scripts/release-check.mjs https://krishvmehta-war-games.vercel.app/war-games
node scripts/release-check.mjs https://krishvmehta.com/war-games
URL=https://krishvmehta.com/war-games node scripts/smoke.mjs
```

## Asset Credits

The rider models and dragons use eleven AI-generated portraits and twelve AI-generated dragon illustrations as references. The portraits, rigs, dragons and summit come from [The Gauntlet at `56a6a2d`](https://github.com/KrishMehta/the-gauntlet/tree/56a6a2d1f04f04a3cc2d10eb3274d1b84fd06998). See [Sound](SOUND.md) for the original music and effects and the [distributed credits](notices/Gauntlet-credits.txt) for the models, fonts and software licences. Keep the terrain credit with published images and footage of the landscape.

## Licence

The [MIT licence](LICENSE) covers my original code. It excludes the characters, dialogue, artwork, models, music and other game assets. See [Third-Party Notices](THIRD_PARTY_NOTICES.md) for the scope and the terms for individual materials.

## Fourth Wing Games

[Play the collection](https://krishvmehta.com/#games) or browse the five repositories in story order. Each game runs independently and keeps its own saves.

[The Parapet](https://github.com/KrishMehta/the-parapet) · [The Challenges](https://github.com/KrishMehta/the-challenges) · [The Gauntlet](https://github.com/KrishMehta/the-gauntlet) · [Squad Battle](https://github.com/KrishMehta/squad-battle) · **War Games**
