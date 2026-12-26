# War Games

Work in this repository on `main` with Node.js 24. Use `npm ci`, `npm test` and `npm run build`. Keep screenshots, local test reports and rough cuts in `.work/`.

- The empty directory is now an independent repository. The supplied models, art loader, course and valley come from The Gauntlet `56a6a2d`. The reference remains read-only.
- Chrome playback completed the climb with Violet. Reference captures are in `.work/views/`. The domain baseline covered 48 routes in the router’s `.work/baseline/` plus legacy and appearance checks.
- Build order is mounted flight, flag and egg, rescue, final orders, practice and polish. Verify the private remote and separate game deployment before merging routes into production.

## Mounted Flight

The supplied summit now leads into the mount and a free bank over the original course. The chase camera, 120 Hz controls, altitude, terrain and storage tests work offline. The title and lesson use a dedicated sound mix. Check the built flight with `node scripts/flight-check.mjs`.

## Flag and Egg

The two squads now fly independently. The red pennants, relay calls and interception controls work from the opening formation through the return of the egg. Run `node scripts/match-check.mjs` after building to play a win, a loss and two retries in Chrome. The story rescue comes next.

The original score and flight effects are documented in [SOUND.md](SOUND.md). The mixer starts on a user gesture and defers the sound files until needed.

## Rescue

Story mode saves the attacking formation. Resume it from Continue story, call Andarna, dive under Liam, catch him and align a separate lightning strike. The courier must still reach the moving flag. The standalone alternate match retains the original clear-the-watch rule.

The keyboard and landscape touch runs in `node scripts/rescue-check.mjs` and `node scripts/rescue-check.mjs --phone` cover a missed rescue, retry, refresh, successful dive, strike and return. The next story checkpoint is the night alarm.

## Final Deployment

The night departure, lake meeting and empty Athebyne garrison lead to a saved decision. Run `node scripts/border-check.mjs` and `node scripts/border-check.mjs --phone` to reload the decision, reach Eltuval and return to Athebyne. The defense route uses the same frontier and the street leading to the silver mine.

The Resson defense now plays through to the mine and returns to the saved decision. `node scripts/battle-check.mjs` and its `--phone` run play both the loss and the successful defense. Verify the rendered road in `.work/battle/crossing.jpg` and the guided bolt in `.work/battle/aim.jpg`. Flight practice, roster, settings and release follow.

## Flight Field

Run `node scripts/practice-check.mjs` with and without `--phone` to verify the handoffs, power dive, summit circuit and rescue drill. The landing key is `L` on keyboards and L3 on gamepads. Hold the brake inside 140 m. The roster and settings are next.

`node scripts/roster-check.mjs` and its `--phone` run inspect every supplied portrait, rider and mount, visit each free flight and alternate match, and check that the saved selection stays separate from story mode. `node scripts/measure.mjs` records frame intervals for the opening contest and Resson on both displays in `.work/perf/`.

## Controls and Recovery

`node scripts/options-check.mjs` covers pause and all saved settings. The gamepad script drives the browser Gamepad API through a complete story match. `node scripts/recovery-check.mjs` deliberately breaks downloads in new Chrome profiles, verifies retries and checks that the two Gauntlet keys are preserved.

GitHub confirmed `KrishMehta/war-games` is private. Verify the separate production build with `node scripts/release-check.mjs <game-url>` before changing the router.
