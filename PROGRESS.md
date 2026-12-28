# War Games Release Notes

Work on `main` with Node.js 24. The project builds independently. Use `npm ci`, `npm test` and `npm run build`. Keep browser reports and recordings under `.work/` and local exports under `showcase/`. Neither directory ships.

## Playable Milestones

- The read-only reference was The Gauntlet `56a6a2d`. Completed the climb in Chrome, studied the summit, input and roster, and retained the supplied models, dragon anatomy, bonds and notices.
- Completed the summit lesson, mounted flight and landing, simultaneous flag and egg match, rescue, first lightning strike, Athebyne deployment, both endings and decision replay. See [DESIGN.md](DESIGN.md).
- Added the eleven-pair gallery, practice and drills, settings, [sound mix](SOUND.md), interrupted download recovery, projected shadows, touch layout checks and opening scene warm-up.
- Added in-flight guidance and 21 replayable lessons in `src/tutorial/`. The instructor checks live objectives and records learned skills in `war-games.v1`. Checkpoint recovery carries the lure through to a later interception.

## Graphics Release

The comparison starts from `7e24fa1`. See [GRAPHICS.md](GRAPHICS.md) for changes to the valley, mounts, pursuit, rescue, deployment, HUD and quality settings. The last scene change at `81b36bc` adds the launch flock. The contour asset can be regenerated from the supplied terrain with `node --import tsx scripts/valley-chart.mjs`. The production build uses the tracked SVG.

Use `.work/graphics/logs/` for playtest reports, `.work/graphics/router/` for the isolated baseline and `showcase/graphics/` for the local comparison and footage. These working folders stay local. The [README](README.md#gameplay-screenshots) uses three copies from the graphics review under `docs/images/`.

## Browser Checks

Run the scripts below with `node scripts/<name>.mjs` after building. Use Chrome for the desktop paths. Add `--phone` to the rescue, border, battle, practice, roster and options checks for landscape touch. The browser tests use fresh profiles. The deterministic scenarios control animation time and send input through the browser.

| Script | Coverage |
| --- | --- |
| `tutorial-check` | Follow the visible prompts through both endings. Use `--all` for all replays, `--chain` to advance directly between lessons or `--resume` to test skips, settings and a saved rescue. Combine with `--pad`, `--phone` or `--inverted` |
| `flight-check` | Summit, climb, dive, pause and surge |
| `match-check` | Exchange, interception, all three hiding places, capture and retry |
| `rescue-check` | Failed rescue, saved retry, dive, catch, charge, collapse and egg return |
| `border-check` | Night orders, wards, fliers, empty outpost, Eltuval and replay |
| `battle-check` | Loss and victory at Resson, guided strike and evacuation |
| `practice-check` | Drills, summit approach and takeoff |
| `roster-check` | Portraits, 3D inspection, every rideable pair and selection isolation |
| `options-check`, `layout-check` | Preferences, input guides, credits, small screens and tap targets |
| `gamepad-check` | Standard browser Gamepad API with a simulated controller |
| `recovery-check` | Broken transfers, retry, blocked storage and Gauntlet save isolation |
| `smoke` | Real-time reload, handoff, output audio, pause and saved match. Also supports `--webkit` and `--firefox` with installed Playwright browsers |
| `graphics-check` | Auto, High, Low, adaptive resizing, paused viewport changes and reload. Add `--phone` or `--compact` to test touch or disable floating-point color targets |
| `measure` | Unmodified frame intervals on desktop and a landscape touch viewport. Writes JSON under `.work/perf/` |

## Production

The separate game project serves `https://krishvmehta-war-games.vercel.app/war-games`. Router commit `66b0c7b` forwards the [public route](https://krishvmehta.com/war-games). Both page forms returned HTTP 200. The first release matched all 71 assets, all 48 baseline routes, the 18 extra legacy checks and both homepage captures. A replay test now follows the visible clues through all three hiding places.

## Release Order

Push to `main` in [KrishMehta/war-games](https://github.com/KrishMehta/war-games) to publish the game. The game and router have separate Vercel projects. Validate the game alias with `scripts/release-check.mjs` before deploying the router. Use `URL=https://krishvmehta.com/war-games` for live smoke and timing checks.

The router’s pre-release baseline includes 48 paths, 18 additional route checks and desktop and phone captures. Run the router post-deployment checks against that baseline. Leave the homepage, The Gauntlet and the portfolio unchanged.
