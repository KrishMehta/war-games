# War Games Graphics Review

The comparison starts from the playable tutorial release at `7e24fa1`. The main problems were motion, distance and visual feedback. A screenshot could show a beautiful mountain and still leave a player guessing where to turn. I replayed the same flights from fresh profiles, compared the same moments and stepped through transitions where a still could hide a problem.

## What Changed

| Area | What needed attention | What to look for |
| --- | --- | --- |
| Opening and menus | The loading screen gave little sense of place. Bright sky could wash out text. | Contours follow the playable valley. The compass returns in the garrison. Gold trim, a darker backing and the supplied typefaces keep the title, controls and retry action legible. |
| Summit | Boots, feet and the field seemed disconnected. The cliff lost scale in the bank. | Moving shadows meet the flagstones. A bronze wind rose, grass, caged braziers and banners surround the saddle. Two small flocks scatter over the course in the launch sequence. |
| Rider and mount | Wing membranes looked uniformly thick. At steep angles the rider could drift towards the edge of the frame. | Watch the finger bones carry the wing, the thin tissue light up against the sky and the tail balance the turn. The camera follows the pitch of the saddle and shortens its path near stone. |
| Roster | The defects most visible up close were flat eyes, horns, skin and clothing. | Inspect each bond from both sides. The supplied portraits, 11 riders, 12 dragons, rigs and [pairings](src/drake/bonds.ts) remain intact. The eye surface, gaze, skin, hair, tack, scales and horn highlights change with the light. |
| Open flight | Ridges merged together in flat haze. There were few cues for speed and recovery. | Fog gathers between ridges. Forests shade the ground. Broken rock, moving water, reflections and the mountain skyline give height cues. Short trails at the wingtips follow high loads and dissipate after the pullout. |
| The exercise | A missing visual response could make a successful command look like a missed input. | A pass moves the actual standard. Red pennants turn with the guards. A relay travels towards the tower the player chose. Each of the 11 powers, an interception and a lure give distinct feedback. No effect marks the correct watch in advance. |
| Rescue | The passenger could disappear through the neck. The frozen scene and the aim were hard to distinguish. | A cool light spreads through the valley and particles hang in place. Liam sweeps around the shoulder. Violet reaches across while keeping her other hand on the grip. The guided fork, discharge, masonry and dust follow different timings. |
| Return and loss | The flag could leave the report frame. The egg appeared to spin loose beside the courier. | The lens takes in the forked cloth when the flag falls. A leather sling holds the faceted crystal behind the courier’s knee when the squad returns. |
| The frontier | The boundary read as a flat wall, and the two forts looked alike. | Light parts around the mount and reflects on the scales. Athebyne has a cut flag and empty courtyard. Eltuval has lit watchfires and windows. The approach, choice and both endings remain playable. |
| Resson | It was hard to relate a rooftop strike to the danger on the road. | Follow the luminous connections from each venin to its wyverns. Watch them fail together. Gryphons have feathered silhouettes. Lamplight, the mine sign, tracks and 30 moving figures make the three civilian columns visible. |
| Lessons and HUD | Controls competed with bright clouds. A vertical aim correction conflicted with the lesson. | Look for an accurate turn cue, a highlighted input, a steadily visible target and seconds remaining on touch actions. The tutorial and simulation agree on steering. The flight path stays visible above the prompt. |

## Rules and Continuity

The [first exercise breakdown](https://www.supersummary.com/fourth-wing/chapters-25-32-summary/) informs the defense, aerial clue, rescue and first strike. The [chapter guide](https://readingseconds.com/fourth-wing-chapter-summary/) informs the border assignment, deserted post, order to leave and mine evacuation. The game keeps the earlier Squad Battle separate. The [flight guide](DESIGN.md) identifies the invented pursuit rules, tower layout, compressed travel, alternate ending and rooftop combat. The visible tethers explain the link between enemies. They are a player aid.

The 120 Hz flight simulation still determines range, sightlines, handoffs and hits. Time stop, the catch, lightning and egg return remain separate actions. The [original score and positional mix](SOUND.md) use the existing sound assets. No audio, model, portrait or save migration is required. The 21 lessons, preferences, checkpoints and memory fallback use `war-games.v1`.

## Quality and Motion

Start with **Settings** → **Graphics** → **Auto**. On desktop the renderer can trace fog to the first visible surface and preserve highlights before it maps colors to the screen. **High** raises resolution, shadow detail and edge sampling on supported devices. **Low** uses simpler atmospheric layers. Touch starts with the lighter path on Auto. With no floating-point color target, the game uses a compact reflection map and simpler time-stop treatment.

Two fixes required frame-by-frame tests. Changing resolution after drawing a frame could erase the entire valley for one refresh. The renderer now waits until the next draw, including while paused. With **Reduced Motion**, the launch camera stays behind the dragon throughout the bank, avoids the large orbit and eases into the playable view. The setting also suppresses the flock and wingtip trails and softens flashes.

## Verification

Follow [the test list](PROGRESS.md). For matched shots use the same input sequence, viewport and moment in each build. The browser scripts control time for these comparisons. Frame measurements use the browser’s normal animation clock with audio, without captures or simulated time.

```bash
npm test
npm run build
node scripts/graphics-check.mjs
node scripts/graphics-check.mjs --phone
node scripts/graphics-check.mjs --compact
node scripts/measure.mjs
```

The two 14-second local desktop samples on an Apple M5 Pro (24 GiB, macOS 27.3, Chrome 159 with Metal, 1440 × 900) averaged 59.93 fps in the exercise and 60.00 fps at Resson. The 95th percentile intervals were 16.7 and 16.8 ms. Landscape touch emulation (844 × 390, device scale 2) averaged 60.00 fps in both, with 16.7 and 16.8 ms at the 95th percentile. These are samples of the opening battles on one Mac. They do not measure a physical phone or guarantee speed throughout the game.

## Limits

The mountain shadow field, the water reflections and crystal refraction are approximations. The passenger recovery, civilian routes and the final collapse use authored motion. Flight collision follows the mount’s central path. A wingtip can brush scenery. Touch and standard Gamepad API coverage use browser emulation. Check thermal behavior, battery use and control feel on real devices separately.

War Games is an unofficial fan game. Alpine terrain adapted from swissALTI3D, ©swisstopo. See the [credits](README.md#asset-credits).
