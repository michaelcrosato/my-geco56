# Sound and music

```ts
game({ title: 'Emberfall', music: { title: { style: 'calm' }, play: { style: 'orchestral' } }, … })
g.sfx('sword_hit', { at: enemy });  g.ambience('forest');  g.music.mood(fighting ? 1 : 0.2)
```

**You get for free:** interface sounds that match the look, footsteps by ground, jump, land, hit, hurt, death and objects knocking together (only when your code played nothing there itself), echo that follows the walls, muffling behind walls, volume settings, silence while paused.

## g.sfx(name, options)
`{ at, volume, pitch, vary, loop, range, delay, fade }` → keep the result to `stop(fade?)` or `set({ volume, pitch, at })`. With `at: entity` a sound follows it, and a loop ends when the entity is gone. Without `at` it plays the same everywhere.

- **Any name works first time** for common things: `coin gem pickup powerup levelup heal jump land dash whoosh swing hit hit_heavy hit_metal parry block hurt die explosion explosion_small explosion_big shot shot_rifle shot_shotgun reload empty laser laser_big plasma rocket charge magic fireball ice lightning teleport shield curse door_open door_close door_tech chest unlock switch bell gong horn alarm sonar tick heartbeat splash bubbles drip break_glass break_wood break_stone impact_wood impact_metal impact_stone boost skid bounce pop growl roar moan chirp cheer applause countdown go lap checkpoint win lose`, plus everyday words for them (`gunshot`, `victory`, `punch`, `zap` …).
- **1,600 recordings:** `./geco find wolf`. A family name picks a random take: `g.sfx('footstep_snow')` plays one of `footstep_snow_1…5`. Names in quotes in your code are packed (3–15 KB each); for names you build while running, add `assets: ['footstep_*']` to game().
- **Your own**, from words and numbers, at no size: `g.sfx({ like: 'laser', freq: 300, seconds: 0.6 })` changes a built-in one; `g.sfx({ wave: 'saw', freq: 900, to: 80, seconds: 0.3, drive: 0.3, room: 0.2 })` starts fresh. Hits and knocks need a `body` (`'wood' 'metal' 'glass' 'stone' 'skin' 'bell'`), voices a `vowel`. Stack `layers`. `'synth:coin'` always means the synthesised one.
- Name or replace sounds once: `game({ sounds: { zap: { like: 'laser', freq: 500 }, jump: 'cartoon_boing', land: null } })`.

## Music
`g.music({ style, seed, intensity, mood, key, tempo })` composes a piece that never quite repeats, played by recorded instruments (0–1 MB). `g.music('track')` plays a library track (`./geco find music`). `g.music(null)` fades out. Changes wait for the bar line.

| style | for | style | for |
|---|---|---|---|
| orchestral | adventure, fantasy | battle | fights, war, bosses |
| dungeon | caves, mystery | horror | dread |
| folk | villages, farms | pirate | sea, taverns |
| western | deserts, frontier | eastern | ninja, temples |
| tribal | jungle, stone age | winter | snow, holidays |
| chiptune | arcade, platformers | synthwave | neon, night driving |
| techno | racing, action | heavymetal | boss fights |
| funk | parties, sport | lofi | cosy, builders |
| puzzle | casual, cute | calm | menus, sad scenes |
| jazz | detectives, cards | ambient | space, underwater |

`g.music.mood(0…1)` is the lever that makes a game feel alive: layers come and go with danger, speed or height. Call it as often as you like. `seed: 2, 3 …` gives other pieces in the style, `mood: 'dark' | 'bright'` turns the harmony. `g.music.stinger('discovery' | 'danger' | 'win' | 'lose')` plays a flourish in key. For things that move or play to the beat: `g.music.beat`, `g.music.bpm`, `g.music.notes(from, to, 'melody')`.

## Places, motors, voices
- `g.ambience('forest')` or `['cave', 'rain']`: meadow forest jungle swamp desert beach ocean river waterfall mountain tundra blizzard wind rain storm night birds cave dungeon crypt lava campfire fireplace village market tavern crowd city city_night factory lab facility spaceship underwater horror war … (`./geco find ambience`). About 200 KB each; `synth` versions stand in when a name is not packed.
- `const m = g.audio.engine('kart', { at: car })`, then each step `m.set(speed / topSpeed, throttle)`. Kinds: kart car sport truck bike boat tank prop heli jet hover electric spaceship.
- `const v = g.audio.voice('Halt! Who goes there?', { kind: 'elder', pitch: 0.9, at: npc })`, `v.seconds` long. Kinds: man woman child elder giant robot ghost critter alien blip.
- `g.audio.reverb('cave')` fixes the echo, `g.audio.muffle(1)` is under water (0 clears it), `g.audio.duck(2)` makes room for speech.

## Examples
```ts
// A torch you can find by ear, and music that knows how close the monster is
g.sfx('campfire', { at: torch, loop: true, range: 14 })
g.update(() => g.music.mood(1 - Math.min(1, hero.dist(monster) / 25)))

// Pitch climbs with a combo
let combo = 0
g.on('touch', 'player', 'coin', (_, coin) => { g.sfx('coin', { pitch: 1 + combo++ * 0.06 }); coin.remove() })
```
```ts
// Lights that pulse on the beat (looks only, so in frame)
g.music({ style: 'techno', seed: 3 })
g.frame(() => { lamp.power = 2 + 3 * (1 - (g.music.beat % 1)) ** 2 })
```

## Good to know
- Start a loop once, not on every step; a sound called every step is dropped with a warning.
- Give each level its own `seed` or style, and vary `g.music.mood`: constant music goes unheard.
- Tests and tools: `g.audio.log` lists every sound asked for as `{ name, time, volume, lost }`; `lost` says why nothing was heard (`far`, `busy`, `off`).
- Browsers stay silent until the first touch or key; the engine handles it.
- Wire in your own Web Audio nodes with `g.audio.ctx` and `g.audio.mixer.graph.bus.sfx`.
