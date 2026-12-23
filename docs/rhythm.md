# Rhythm games, and anything in time with the music
> `game({ rhythm: true, play(g) { const r = g.rhythm() } })` is a whole rhythm game: songs, notes, points, results, records, two players. You add the stage and who dances on it.

```ts
import { game } from 'geco'
game({
  title: 'Moon Disco', look: 'neon', players: { max: 2 },
  rhythm: { songs: ['Hot Gravy', 'Neon Harbour', { style: 'jazz', seed: 4, name: 'Blue Door', place: 'Under the bridge' }], lanes: 4, look: 'road' },
  play(g) {
    const r = g.rhythm()                                                       // the song and level chosen in the menu
    r.dance(['fox', 'panda', 'cat', 'pig'].map((k, i) => g.creature(k as 'fox', { pos: r.spots[i], size: 1.6, rot: Math.PI })))
    g.on('section', (s: { name: string }) => { if (s.name === 'chorus') g.fx('confetti', [0, 3, 9]) })
  },
})
```
**Comes by itself:** the list of songs with a taste of each, four levels, keys D F J K and arrows (changeable), controllers, lanes across the whole width of a phone, hits judged by the time of the press and not of the frame, pause with a count-in, the tune that falls silent when notes are missed, the *Timing* test in the settings, records in `g.save.songs`, online play.

## game({ rhythm: { … } })
| | |
|---|---|
| `songs` | names from the list below, or what `g.song` takes. Default: all twelve (3 MB of instruments) |
| `lanes` | 3, 4, 5 or `'arrows'` |
| `look` | `'road'`, `'fall'` (down a wall), `'ring'` (out of the middle; made for arrows) |
| `power` | what golden notes save up for: `'double'` `'shield'` `'auto'` `'steal'` `false` |
| `health` | true: the song can be lost. Default: on hard and expert |
| `levels` | `['easy', 'normal']` offers only these |

With `players: { max: 2 }` the lobby asks whether they play against each other or together, one the tune and one the drums.

## Songs
Tin Parade (puzzle) · Barley Moon (folk) · Neon Harbour (synthwave) · Rooftop Rain (lofi) · Cartridge Kid (chiptune) · Alley Cat Strut (jazz) · Salt and Thunder (pirate) · Paper Lanterns (eastern) · Hot Gravy (funk) · First Snow (winter) · Night Express (techno) · The Iron Wyrm (heavymetal). Each has a `place`, a band (`by`) and three `colors` to build the stage from.

- **Written for you:** `{ style, seed, name, place, colors, key, tempo, seconds }`, in any style of the page `audio`.
- **Recordings:** `{ track: 'chip_stage_2' }` from the library, or `{ track: 'my_song' }` for `assets/music/my_song.mp3`. The build finds tempo, beats and notes.
- `g.song('Hot Gravy')` has `sections` (`name` intro verse chorus break ending, `at`, `beats`, `level`), `beats`, `bpm`, `notes(from, to, 'melody' | 'bass' | 'drum')`, `time(beat)`.

## A round
`g.rhythm({ song, level, chart, together, rate: 0.75, part: 'chorus', ahead, stage, camera: false, at, done })`

- For practice: `rate` is slower at the same pitch, `part` one part again and again.
- **The stage** of lights is only built if nothing stands there when `g.rhythm()` is called. Build your own before it, facing the camera: the road runs from `[0, 1, 0]` along +Z, `r.spots` are good places beside it.
- `r.tracks[0]`: `score streak best multiplier accuracy stars counts charge power health`. `r.beat`, `r.full` (how full the song is, 0..1), `r.song`, `r.level`.

| event on `g` | gives |
|---|---|
| `beat` `bar` | number (`beat` also its place in the bar) |
| `section` | the part of the song that begins |
| `hit` `miss` | `{ player, lane, how, off, gold, streak, at }`, `how`: perfect great good miss |
| `streak` | `{ player, n }`, `n` is 0 when it breaks |
| `power` | `{ player, on }` |
| `songover` | the round |

## Your own notes
```ts
g.rhythm({ chart: [{ t: 4, lane: 0 }, { t: 5, lane: 1, d: 2 }, { t: 8, lane: 1, to: 2, d: 0.5 }, { t: 10, lane: 3, avoid: true }] })
g.rhythm({ chart: (notes, song) => notes.filter((n) => !n.avoid && song.section(n.t).name !== 'intro') })
```
`t` is the beat, `d` how long it is held, `to` the lane a slide ends on, `gold` fills the power, `avoid` must not be touched. `g.rhythm.chart('Hot Gravy', 'hard')` gives the engine's.

## The beat in other games
With any `g.music`, in rules too:
```ts
g.music({ style: 'techno', tempo: 128 })
g.on('beat', (n) => { if (n % 4 === 0) for (const p of g.all('lift')) g.tween(p.pos, { y: n % 8 ? 0 : 3 }, 0.3) })
g.update(() => { if (g.input.pressed('fire')) shoot(g.onBeat(0.1) ? 3 : 1) })   // three times the damage in time
g.dance(g.all('villager'))                                                       // people use their own dances, the rest bounces
```
`g.beat` counts beats with the fraction, `g.onBeat(0.1, 2)` asks for every other one. `g.dance(who, { move: 'hop' | 'sway' | 'bounce' | 'spin' | 'nod' | 'dance_hips', size, late })`.

## Testing
`g.rhythm.now.play(1)` hits every note, `play(0.7)` plays like a person, `skip(64)` jumps to a beat.
```ts
import { test } from 'geco/test'
test('a song can be won', async (t, g) => { await t.start('play', { level: 'hot_gravy', difficulty: 'hard' }); g.rhythm.now?.play(1); await t.until(() => g.over, 150); t.expect(g.won) })
```

## Mind
- Song ids are the names in small letters: `hot_gravy`. They are the levels of the menu.
- No `g.music` in a round: the song is the music.
