# Flight Guide

This guide contains spoilers for *Fourth Wing* through chapter 37. The summit lesson connects the end of The Gauntlet to the first exercise. The earlier Squad Battle is a separate event and is absent here. All flight calls, briefings and debriefs are original to the game.

## Learning in Flight

The instructor reads the same flight state as the HUD. A new action holds the simulation until you use the shown control. The camera and controls remain live. Releasing a required hold pauses the clock again. A message about an event you can watch, such as a landing flare, lets the scene continue.

The instructor waits for a valid handoff, sightline or attack. During a feint it gives the two guards time to bank before asking you to signal. Time for reading is separate from Andarna’s time stop. You still have to dive, catch, charge and strike. You can skip a hint, pause to disable guidance or request it again.

Replays use a fixed setup. The tower lesson starts with a decoy. Rhiannon starts beyond ordinary handoff range. The full rescue lesson continues through the first lightning strike, while the short rescue drill ends at the catch. Only the story connects that event to the approach and return to the flag. Completing a tutorial records the skill without advancing your story.

## Fourth Wing vs First Wing

The two objectives, discovery from the air, attack on Liam, rescue and first lightning strike follow chapters 28 and 29. See the [first exercise summary](https://www.supersummary.com/fourth-wing/chapters-25-32-summary/) and the [chapter guide](https://readingseconds.com/fourth-wing-chapter-summary/).

1. Follow the black and gold cloth. Match the carrier’s heading and altitude, then take the flag or pass it back. Intercept at close range. Farther out, the same call can draw pursuers onto you.
2. Cycle focus between the escort and the three watches. Feint toward a tower and watch the red pennants. A pair of guards will break for the watch they need to defend. Signal the watch you suspect and look for the strike squad turning. A wrong signal commits both riders until they finish searching.
3. Reach Liam when Jack closes on Deigh. Call Andarna during the fall. Start a dive, get below Liam and catch him while he is still in reach. A premature catch misses.
4. Face the signal spire and hold the line until the charge settles. Release lightning separately. The tower comes down with Jack on it. The flag remains vulnerable while the strike squad collects the egg and returns.
5. Keep Fourth Wing’s flag until the courier rejoins you. A full red bar, a crash, a missed rescue or the horn ends the attempt. The flight report records what decided the exercise.

### Rules Added for Play

- The field has three candidate watches and a separate signal spire. The first arrangement is repeatable. Each new exercise changes the hiding place and draws another pursuit plan. Retry keeps the same assignment.
- The clock runs for 180 seconds of simulated time. An exchange needs a clear path within 59 m, under 20 m of height difference and similar headings. A pass briefly confuses the pursuit. Exposed carriers build pressure faster. Escorts may exchange the flag on their own.
- A feint takes roughly 0.6 seconds on a visible approach inside 347 m. A relay needs a clear view inside 395 m. You can risk guessing. Focus and **Follow** help with steering and leave the tactical decisions to you.
- The attack follows a correct relay. The approaching fight, fall and impact use slower world time. Andarna holds the field for up to six seconds. The catch needs a downward approach under Liam. The collapsing spire leaves a lower obstacle behind.
- The strike squad must get close enough to search. The courier must clear the watch, then return within 110 m of the moving flag with a clear sightline. The alternate match ends once the courier clears the watch and omits the story rescue.
- The rescue checkpoint stores both formations, the flag and elapsed time. If the bar is already at 65% or the clock has fewer than 45 seconds left, retry starts from the exercise opening. **Restart match** is also available during a saved rescue.

## Athebyne and Resson

The alarm, southeastern assignment, border crossing, gryphon rendezvous, deserted garrison and choice follow [chapters 33 to 37](https://readingseconds.com/fourth-wing-chapter-summary/). The route compresses travel time and geography into one valley. Calls fade across the wards. Hail the fliers at the lake and then the outpost to discover the reassignment.

- **Eltuval** is a playable alternate ending. Fly through the pass to the new headquarters. The invented 67-second reporting window keeps the exercise scored. The fliers must return to Resson without you.
- **Resson** abandons the score. Draw the wyverns away from the road and use a hard bank, surge or fire to shake them. Hit a venin with lightning or signal an alloy blade. Dragonfire can scatter a pursuit but cannot kill its source. Watch the linked wyverns fall. There is a cost even if the road holds.

The defense uses four rooftop targets, seven linked wyverns and three civilian columns. Losing two columns, crashing or being overwhelmed ends the defense. The gryphon fliers cover the crossing. The final sequence requires the player to guide the fork during a time stop, then signal Xaden when the last opening appears. The game ends at the evacuation and the losses of the battle. Both routes let you replay the decision at Athebyne.

## Practice and Bonds

All eleven riders use their supplied [bonds](src/drake/bonds.ts). Tairn carries Violet and Andarna flies independently. The lesson, rescue drill and story use that pairing. **Choose rider** affects free flight, the formation and dive drills, and alternate matches. The gallery includes a portrait, a turnable rider, a dragon inspection and Andarna’s own view.

The numbers, cooldowns and team assignments are game rules. The following actions translate powers or squad roles into flight tactics. The screen and rally calls are formation orders invented for this exercise. They make no claim about later books.

| Rider | Dragon | Alternate match action |
| --- | --- | --- |
| Violet | Tairn and Andarna | Scatter nearby hunters with Tairn’s call |
| Rhiannon | Feirge | Retrieve the flag across a clear gap up to 90 m |
| Ridoc | Aotrom | Slow the pursuit with ice |
| Sawyer | Sliseag | Loosen enemy harnesses to break a grapple |
| Jack | Baide | Repel a close pursuer |
| Dain | Cath | Read a close attack and evade |
| Imogen | Glane | Disrupt the hunters’ memory of the exchange |
| Bodhi | Cuir | Call an escort screen |
| Xaden | Sgaeyl | Hide the carrier in shadow |
| Garrick | Chradh | Rally escorts to the flag |
| Liam | Deigh | Spot a defensive turn from farther away |

## Flight Model

The flight model advances at 120 Hz. Bank sets the turn rate, airspeed reduces available pitch rate and climbing costs speed. The handling coefficients use each dragon’s proportions and cadence. The chase camera tests the line back from the saddle against terrain and roofs. A gentle turn at the edge keeps the playable area bounded.

The controls assist the summit approach, rescue dive and formation flight. Collision checks cover the mount’s central flight path and clearance. Wingtips can brush through scenery. Civilian routes and the rider attack are choreographed. Pursuit, search, interception, flight and the evacuation outcome depend on the live state.
