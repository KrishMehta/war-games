# War Games

Fly above Basgiath in a single-player browser game built with TypeScript, Three.js, WebGL 2 and Vite. The story starts at the summit of The Gauntlet. No account or previous save is required.

## Run

Install Node.js 24 and run the following commands in this directory.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite. Use **Begin** for the summit lesson, **First exercise** for the flag match or **Final deployment** to fly directly to the border. Use **Practice & riders** to inspect the eleven pairs, take a free flight, try drills or enter an alternate match.

The [flight guide](DESIGN.md) explains the two objectives, story choices and invented rules. It contains spoilers through chapter 37.

## Tutorials

Choose **Begin** to learn in the story. The game pauses at each new action and shows the control for your current device. Hold or press it to continue. On touch, use the highlighted stick or button. If you need to read a prompt again, release the held control.

Choose **Tutorials** to practice ten scenarios or open **Rider powers** for a lesson with each rider. A check mark records completed lessons. **Next** goes straight to the next unlearned skill. Replays leave the story checkpoint, route, rider selection and best time intact.

Use **Skip tip** for one instruction. Pause to hide the guide or bring it back for the current flight. **Settings** → **In-flight tutorials** changes the default. You can still start lessons from **Tutorials** when that setting is off.

## Graphics

Use **Settings** → **Graphics** to choose **Auto**, **High** or **Low**. Auto adjusts resolution during flight. High adds finer shadows and edges on supported displays. Low uses a lighter mist and reflection effect. Turn on **Reduced Motion** for a steadier launch, softer effects and no wingtip trails.

The [graphics review](GRAPHICS.md) covers the lighting, mounts, story scenes, controls, accessibility and performance checks.

## Controls

| Action | Keyboard and mouse | Standard controller |
| --- | --- | --- |
| Bank | `A` / `D` | Left stick left / right |
| Dive / climb | `W` / `S` | Left stick forward / back |
| Surge / brake | `Shift` / `B` or `Ctrl` | RT / LT |
| Look / recenter | Right drag / `C` | Right stick / R3 |
| Cycle focus / follow | `F` / hold `G` | LB / hold D-pad down |
| Take, pass, catch or draw pursuit | `E` | X |
| Relay, hail or call an alloy strike | `Q` | Y |
| Intercept, release lightning or breathe fire | `Space` | A |
| Use bond, stop time or call lightning | `T` | RB |
| Land or take off in free flight | `L` | L3 |
| Pause / retry | `Esc` or `P` / `R` | Start / Select |
| Skip one tip | `H` | D-pad right |
| Confirm or skip the summit lesson | `Enter` | A |

The arrow keys and left mouse drag also steer. To land, follow the approach and hold the brake inside 140 m. Use **Settings** for sensitivity, invert Y, reduced motion, graphics quality and separate master, music, effects and wind levels.

On a landscape touchscreen, steer with the left stick, drag the sky to look around and release to recenter. Hold **Follow** while tapping **Focus** or a flight action with another finger. The action buttons change during a rescue and at Resson.

The game stores settings, selection and story checkpoints in `war-games.v1`. If browser storage is unavailable, progress lasts until the tab reloads. The game never reads or writes The Gauntlet’s saves.

## Build and Test

```bash
npm test
npm run build
npm run preview
```

The preview prints the URL of `/war-games`. The production build writes `dist/war-games.html` and versioned files under `dist/assets/war-games/build/`. It includes the original art and [audio](SOUND.md) needed for play. No sibling checkout is required.

Use a local Chrome installation for a real-time start, handoff, audio, pause and checkpoint check. The other scripts exercise held controls at repeatable simulation times, test interrupted downloads and measure frame intervals. See [PROGRESS.md](PROGRESS.md) for the full list.

```bash
node scripts/smoke.mjs
node scripts/tutorial-check.mjs
node scripts/tutorial-check.mjs --phone --chain
node scripts/rescue-check.mjs --phone
node scripts/graphics-check.mjs
node scripts/measure.mjs
```

## Release

The private repository deploys from `main` to the independent Vercel project `krishvmehta-war-games`. The domain router forwards the two page forms and the asset prefix. Keep the game unlisted. The HTML and assets carry `X-Robots-Tag: noindex, nofollow, noarchive`. Only hashed filenames receive immutable caching.

Check the game origin before publishing a routing change, then repeat the checks on the public route. The release check requires a current production build in `dist/`.

```bash
node scripts/release-check.mjs https://krishvmehta-war-games.vercel.app/war-games
node scripts/release-check.mjs https://krishvmehta.com/war-games
URL=https://krishvmehta.com/war-games node scripts/smoke.mjs
```

## Credits

War Games is an unofficial fan game inspired by Rebecca Yarros’s *Fourth Wing*. It has no affiliation with the author or publisher. The supplied portraits, rigs, dragons and summit come from The Gauntlet `56a6a2d`. Its [MIT licence](notices/Gauntlet-MIT.txt) applies to its original code. Characters, portraits, models and other artwork have separate terms. The [asset and dependency credits](notices/Gauntlet-credits.txt) include the font and software licences. The [original notices](notices/Gauntlet-notices.md) retain paths relative to the source game.

Alpine terrain adapted from swissALTI3D, ©swisstopo. Keep this credit with published images and footage of the terrain.
