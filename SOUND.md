# War Games Audio

The first interaction starts [Web Audio](src/audio/index.ts). A muted start defers every sound request until unmute. Music, effects and wind have separate volume controls under a master gain. All five MP3s use versioned local URLs and total 5,276,905 bytes.

## Score and Effects

| Source | Length | Use |
| --- | ---: | --- |
| `sunward.mp3` | 93.3 s | Opening horn and flute call, first downstroke, free flight and victory reprise |
| `pursuit.mp3` | 79 s | Moving strings, drums and low brass during pursuit |
| `vigil.mp3` | 50.8 s | Quiet strings and a solitary reed at night and after a loss |
| `field.mp3` | 51.52 s | [29 individual cues](src/audio/clips.ts) in a mono track for stereo placement |
| `ridge.mp3` | 18.8 s | Continuous mountain wind |

The mixer requests only the current movement. A change of scene crossfades the score. At takeoff, the brass enters as the wings beat down. [Flight motion](src/audio/motion.ts) sets wingbeat timing, airspeed raises wind speed and volume, and a hard bank puts more strain on the saddle. Distant sounds lose high frequencies and level. A filtered echo follows the direct sound by 182 ms.

During a time stop the score, air and surrounding battle fall away. A glass tone and the rider's heartbeat remain. Master mute and pause silence every channel. Hiding the page suspends the audio context.

## Sources

OpenAI Sound generated the three original instrumental movements, saddle creaks, horn, fire, lightning, masonry collapse and glass resonance for War Games. The game uses edited loops, layered effects and local MP3 exports. It needs no generation service during play.

The ridge wind and parts of the rider, dragon and impact effects come from the supplied Gauntlet sound library. These include CC0 recordings from [Kenney](https://kenney.nl/assets/impact-sounds), [RPG Audio](https://kenney.nl/assets/rpg-audio) and [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/), plus public domain bison, elk, bear and thunder recordings from Yellowstone by Jennifer Jerrett, Neal Herbert, the National Park Service and the MSU Acoustic Atlas. See the [original credits](notices/Gauntlet-credits.txt) for the individual recordings.

## Verification

Run the [audio tests](tests/audio.test.ts) with Node.js 24. The second command also uses a local Chrome installation.

```sh
node --import tsx --test tests/audio.test.ts
WAR_AUDIO_BROWSER=1 node --import tsx --test tests/audio.test.ts
```

The browser test starts muted in an 844 × 390 touch viewport, interrupts the effects transfer, truncates a music response and checks recovery, sound output, time stop and pause. The mixer rejects unexpectedly short decodes and retries audible files independently.

A 16.68 s recording of the opening lesson in Chrome 159 at 1280 × 720 on an Apple M5 Pro measured -18.5 LUFS integrated and -4.4 dB true peak. The brass swell and first downstroke started together. Pause silenced playback.

An isolated 48.5 s recording on the same machine measured -17.8 LUFS integrated and -2.4 dB true peak. The mixer update took 0.1 ms at the 95th percentile over 3,197 frames. Decoded audio occupied 65.35 MiB at 32 kHz and 49.01 MiB at 24 kHz in mobile emulation, excluding browser overhead. Separate mixer checks covered Chromium 149, Firefox 151 and Playwright WebKit 26.5. These measurements cover audio only. No physical phone was tested.
