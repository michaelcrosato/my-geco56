# Sound and music

```ts
game({ title: 'Emberfall', music: { title: 'heroic_adventure', play: { style: 'orchestral' } }, play(g) { … } })
g.sfx('sword_hit', { at: enemy });  g.ambience('forest');  g.music.mood(fighting ? 1 : 0.2)
```

**Free, without asking:** interface sounds that match the look, rain and wind with the weather (dull under a roof), footsteps by ground, jump, land, hit, hurt, death, things knocking together (only where your code played nothing itself), echo from the walls around, muffling behind walls, volume settings, silence while paused.

## g.sfx(name, options)
`{ at, volume, pitch, vary, loop, range, delay, fade }`. Keep the result to `stop(fade?)` or `set({ volume, pitch, at })`. With `at: entity` the sound follows it, and a loop ends when the entity is gone. Without `at` it is heard the same everywhere. Every sound already has the right loudness: leave `volume` out unless this one should be special.

- **These always work:** `coin gem pickup powerup levelup heal jump land dash whoosh swing hit hit_heavy hit_metal parry block hurt die explosion explosion_small explosion_big shot shot_rifle shot_shotgun bow reload empty laser laser_big plasma rocket flame charge magic fireball ice lightning teleport shield curse door_open door_close door_tech chest unlock switch bell gong horn alarm sonar tick heartbeat splash bubbles drip break_glass break_wood break_stone impact_wood impact_metal impact_stone boost skid bounce pop growl roar moan chirp cheer applause countdown go lap checkpoint win lose`, and everyday words for them (`gunshot`, `victory`, `punch`, `zap` …).
- **1,600 recordings:** `./geco find wolf`. A family name picks one of its takes: `g.sfx('footstep_snow')` plays `footstep_snow_1…5`. Names in quotes in your code are packed, 3–15 KB each; for names put together while running add `assets: ['footstep_*']` to game().
- **Your own**, at no size: `g.sfx({ like: 'laser', freq: 300, seconds: 0.6 })` changes a built-in one, `g.sfx({ wave: 'saw', freq: 900, to: 80, seconds: 0.3, drive: 0.3, room: 0.2 })` starts fresh. Knocks need a `body` (`'wood' 'metal' 'glass' 'stone' 'skin' 'bell'`), creatures a `vowel`; stack `layers`.
- Name or replace sounds once: `game({ sounds: { zap: { like: 'laser', freq: 500 }, jump: 'cartoon_boing', land: null } })`.

## Music
`g.music('track')` plays a recording (92 of them, about 1.1 MB each, `./geco find music sad`). `g.music({ style, seed, mood, key, tempo })` composes a piece that never quite repeats, on recorded instruments (0–1.1 MB per style). Changes wait for the bar line; `g.music(null)` fades out.

| for | style | recordings |
|---|---|---|
| adventure, fantasy | orchestral | heroic_adventure grasslands epic_rising_title |
| fights, bosses | battle, heavymetal | battle_strike dark_army_battle witches_boss_battle rock_fight |
| caves, stealth | dungeon | catacombs stealth_tactics sneaky_mischief |
| dread | horror | horror_drone whispers_from_beyond |
| villages, farms | folk | home_town tavern_feast lake_boat_guitar |
| sea, frontier | pirate, western | pirate_guitar western_range bluegrass_pickin |
| jungle, desert, Asia | tribal, eastern | sunken_city desert_fox japanese_garden |
| arcade, platformers | chiptune | chip_level_1 chip_stage_2 chip_boss_fight |
| racing, neon | synthwave, techno | dark_synth_drive expressway_run synth_roller_disco |
| party, sport | funk | clean_funk funshine driving_energy |
| cute, puzzles | puzzle | fancy_family magic_garden pickled_ukulele |
| cosy, builders | lofi | sunny_hiphop lofi_sax_beat cosy_mandolin |
| detectives, cards | jazz | noir_sax smooth_lounge |
| menus, sad scenes | calm | hopeful_piano_strings sad_strings |
| space, underwater | ambient | space_wonder mysterious_lights |
| snow, holidays | winter | ice_and_snow carol_of_the_bells |

`g.music.mood(0…1)` makes a game feel alive: layers come and go with danger, speed or height, and recordings open up and gain drums. Call it as often as you like. `seed: 2, 3 …` gives other pieces in a style. `g.music.stinger('discovery' | 'danger' | 'win' | 'lose')` plays a flourish in key. To move things to the beat: `g.music.beat`, `g.music.bpm`, `g.music.notes(from, to, 'melody')`.

## Places, motors, voices
- `g.ambience('forest')` or `['cave', 'rain']`: meadow forest jungle swamp desert beach ocean river waterfall mountain tundra blizzard wind rain storm night cave dungeon crypt lava campfire fireplace village market tavern crowd city factory lab spaceship underwater horror war … (`./geco find ambience`), about 200 KB each.
- `const m = g.audio.engine('kart', { at: car })`, then every step `m.set(speed / topSpeed, throttle)`. Kinds: kart car sport truck bike boat tank prop heli jet hover electric spaceship.
- `g.audio.voice('Halt!', { kind: 'elder', at: npc })` babbles for its `.seconds`. Kinds: man woman child elder giant robot ghost critter alien blip.
- `g.audio.reverb('cave')` fixes the echo, `g.audio.muffle(1)` is under water, `g.audio.duck(2)` makes room for speech.

## Examples
```ts
// A torch you can find by ear, and music that knows how close the monster is
g.sfx('campfire', { at: torch, loop: true, range: 14 })
g.update(() => g.music.mood(1 - Math.min(1, hero.dist(monster) / 25)))
```
```ts
// Pitch climbs with a combo; lights pulse on the beat (looks only, so in frame)
let combo = 0
g.on('touch', 'player', 'coin', (_, coin) => { g.sfx('coin', { pitch: 1 + combo++ * 0.06 }); coin.remove() })
g.frame(() => { lamp.power = 2 + 3 * (1 - (g.music.beat % 1)) ** 2 })
```

## Good to know
- `'fire'` is flames; a gun is `'shot'`.
- Start a loop once, not on every step.
- Vary mood, seed or style between levels: music that never changes goes unheard.
- A style's instruments are packed when `style: 'jazz'` stands in your code; for a style chosen while running add `assets: ['jazz']`.
- `g.audio.log` lists every sound asked for: `{ name, time, volume, lost }`; `lost` says why nothing was heard (`far`, `busy`, `off`).
- Browsers stay silent until the first touch or key; the engine handles it.
- Your own Web Audio nodes: `g.audio.ctx`, `g.audio.mixer.graph.bus.sfx`.
