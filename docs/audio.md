# Sound and music
> `g.sfx('coin')`, `g.music({ style: 'folk' })`, `g.ambience('forest')`: one line each.

```ts
game({ title: 'Hollowmere', music: { title: 'heroic_adventure', play: { style: 'orchestral' } }, play(g) { … } })
g.sfx('sword_hit', { at: enemy });  g.ambience('forest');  g.music.mood(fighting ? 1 : 0.2)
```

**Free:** interface sounds that match the look, rain and wind with the weather, footsteps by ground, jump, land, hit, hurt, death, things knocking together, echo from walls, muffling behind them, volume settings, silence while paused.

## g.sfx(name, options)
`{ at, volume, pitch, vary, loop, range, delay, fade }`. It gives `stop(fade?)`, `set({ volume, pitch, at })`. With `at: entity` the sound follows it; a loop ends with it, and rests out of earshot. Without `at` it is heard everywhere. Give the real place: the ear is near what the camera looks at. Loudness is right already: leave `volume` out. A gun heard at 900 m needs `range: 3000`. `g.sfx(false)` plays nothing.

- **These always work:** `coin gem pickup powerup levelup heal jump flip leap soar dive skim tumble whirl land dash whoosh swing hit hit_heavy hit_metal parry block hurt die explosion explosion_small explosion_big shot shot_rifle shot_shotgun bow reload empty laser laser_big plasma rocket flame charge magic fireball ice lightning teleport shield curse door_open door_close door_tech chest unlock switch bell gong horn alarm sonar tick heartbeat splash bubbles drip break_glass break_wood break_stone impact_wood impact_metal impact_stone boost skid bounce pop growl roar moan chirp cheer applause countdown go lap checkpoint win lose`, and everyday words (`gunshot`, `victory`, `punch` …).
- **1,600 recordings:** `./geco find wolf`. A family name picks one of its takes: `g.sfx('footstep_snow')` plays `footstep_snow_1…5`. Names in quotes in your code are packed; for names put together while running add `assets: ['footstep_*']` to game().
- **Your own**, at no size: `g.sfx({ like: 'laser', freq: 300, seconds: 0.6 })` changes a built-in one, `g.sfx({ wave: 'saw', freq: 900, to: 80, seconds: 0.3, drive: 0.3, room: 0.2 })` starts fresh. Knocks need a `body` (`'wood' 'metal' 'glass' 'stone' 'skin' 'bell'`), creatures a `vowel`; stack `layers`.
- Replace sounds once: `game({ sounds: { zap: { like: 'laser', freq: 500 }, jump: 'cartoon_boing', land: null } })`.

## Music
`g.music('track')` plays a recording (92 of them, `./geco find music sad`). `g.music({ style, seed, mood, key, tempo })` composes a piece that never quite repeats. Changes wait for the bar line; `g.music(null)` fades out.

| for | style | recordings |
|---|---|---|
| adventure, fantasy | orchestral | heroic_adventure grasslands epic_rising_title |
| fights, bosses | battle, heavymetal | battle_strike dark_army_battle witches_boss_battle |
| caves, stealth | dungeon | catacombs stealth_tactics |
| dread | horror | horror_drone whispers_from_beyond |
| villages, farms | folk | home_town tavern_feast lake_boat_guitar |
| sea, frontier | pirate, western | pirate_guitar western_range |
| jungle, desert, Asia | tribal, eastern | sunken_city desert_fox japanese_garden |
| arcade, platformers | chiptune | chip_level_1 chip_stage_2 chip_boss_fight |
| racing, neon | synthwave, techno | dark_synth_drive expressway_run synth_roller_disco |
| party, sport | funk | clean_funk funshine |
| cute, puzzles | puzzle | fancy_family magic_garden pickled_ukulele |
| cosy, builders | lofi | sunny_hiphop lofi_sax_beat |
| detectives, cards | jazz | noir_sax smooth_lounge |
| menus, sad scenes | calm | hopeful_piano_strings sad_strings |
| space, underwater | ambient | space_wonder mysterious_lights |
| snow, holidays | winter | ice_and_snow carol_of_the_bells |

**Arrangements of your own**, with other instruments, start from one of these (docs MusicStyleOptions MusicPartOptions):
```ts
game({ title: 'Lane', styles: { lane: { like: 'folk', bpm: 96, without: ['banjo'], chords: { A: 'I|V/3|vi|IV' }, parts: [{ inst: 'celesta', role: 'melody', on: 'A' }] } }, play(g) { g.music({ style: 'lane' }) } })
```
**One note**: `g.music.note('harp', 'E4', { seconds, volume, delay })`: a piano, bells, a tune of your own. Who can play: docs MusicPartOptions, `inst`. Ask once with `volume: 0` while the scene is built.

`g.music.mood(0…1)` makes a game feel alive: layers come and go with danger or speed, recordings gain drums. `seed: 2, 3 …` gives other pieces in a style. `g.music.stinger('discovery' | 'danger' | 'win' | 'lose')` plays a flourish in key. To the beat: `g.on('beat', fn)`, `g.beat`, `g.onBeat()`, `g.dance(who)`; whole rhythm games: page `rhythm`.

## Places, motors, voices
- `g.ambience('forest')` or `['cave', 'rain']`: meadow forest jungle swamp desert beach ocean river waterfall mountain tundra blizzard wind rain storm night cave dungeon crypt lava campfire fireplace village tavern crowd city spaceship underwater horror war … (`./geco find ambience`).
- `const m = g.audio.engine('kart', { at: car })`, then every step `m.set(speed / topSpeed, throttle)`. Kinds: kart car sport truck bike boat tank prop heli jet hover electric spaceship.
- Voices: `./geco docs story`, or `g.audio.voice('Halt!', { kind: 'george', at: npc })`. Babble: man woman child elder giant robot ghost critter alien blip.
- `g.audio.reverb('cave')` fixes the echo, `g.audio.muffle(1)` is under water, `g.audio.duck(2)` for speech.

## Examples
```ts
// A torch found by ear
g.sfx('campfire', { at: torch, loop: true, range: 14 })
```
```ts
// Pitch climbs with a combo; lights pulse on the beat
let combo = 0
g.on('touch', 'player', 'coin', (_, coin) => { g.sfx('coin', { pitch: 1 + combo++ * 0.06 }); coin.remove() })
g.frame(() => { lamp.power = 2 + 3 * (1 - (g.music.beat % 1)) ** 2 })
```

## Good to know
- `'fire'` is flames; a gun is `'shot'`.
- A style's instruments are packed when `style: 'jazz'` stands in your code; for a style chosen while running add `assets: ['jazz']`.
- `g.audio.log` lists every sound asked for: `{ name, time, volume, lost }`; `lost` says why nothing was heard (`far`, `busy`, `off`).
- Your own Web Audio nodes: `g.audio.ctx`, `g.audio.mixer.graph.bus.sfx`.
