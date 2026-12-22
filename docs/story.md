# Story: talking, voices, choices, cutscenes
> `await g.say(who, 'text')`, `await g.ask(…)`, `await g.cutscene(async () => …)`. Name a voice and a real one speaks the lines.

Write scenes as async code; every wait is in game time and stops by itself when the scene ends.
```ts
g.use(elder, { label: 'Talk', run: async () => {
  await g.say(elder, 'The beacons went out, one by one.')
  if (await g.ask('Will you relight them?', ['I will', 'Not today'], { who: elder }) === 0) { g.hud.goal('Relight the three beacons'); elder.play('cheer') }
} })
await g.cutscene(async () => {
  g.music(null, { fade: 1 })
  await g.camera.shot([0, 6, 22], [6, 3, 10], boss, boss, 3)          // from, to, look at (start), look at (end), seconds
  boss.play('roar'); g.shake(0.6); await g.say(boss, 'You are late.')
})
```
- A cutscene hides the HUD, adds bars, takes the controls and is skipped by holding any button or a finger, or with Skip on phones: the scene then runs through at 14 times the speed. A line with a recorded voice goes on by itself there.
- In a conversation the camera moves in, frames both and goes back; they turn to each other. Not while something attacks, nor with `{ camera: false }` (`g.ui.talk.stage.camera = false`: never).
- Any button, tap or click anywhere reads on. `g.say('Radio', '…')` needs no character, `''` is the narrator (`narrator` in the cast). Without boxes: `g.hud.banner('Hollowmere', 'the drowned village')`.
- Waits: `await g.wait(1.5)`, `await g.until(() => door.open)`, `await g.tween(gate.pos, { y: 5 }, 2)`, `await hero.play('bow')`.
- Changing place: `g.go('cave', { from: 'village' })`; the scene reads it as its second argument. Keep progress in `g.session` or `g.save`.

## Real voices
Name a voice once and the build records everything its owner says (about a second a line, only when it changes) and packs it (8 KB per second of speech). The text appears as it is spoken, mouths move with it, music gives way.
```ts
game({
  title: 'Red Drift',
  cast: {                                                               // by the name, model or tag of whoever speaks
    Juno: { voice: 'heart', as: 'radio', pace: 1.1 }, 'Old Tom': 'george', goblin: { voice: 'puck', as: 'small' },
    Announcer: { voice: 'michael', as: 'hall', lines: ['Wave {1-9}', '{Red|Blue} wins!'] },
  },
  play(g) {
    const mira = g.character('villager_f_1', { pos: [2, 3], name: 'Mira', voice: 'nova' })   // or here; or for one line: g.say(x, '…', { voice: 'nova' })
    g.use(mira, { label: 'Talk', run: () => g.say(mira, 'Nobody has *ever* come back from there.') })   // a box, waits for a press
    g.say('Juno', 'Contact! Three of them, coming out of the sun.', { seconds: 3 })          // a subtitle in passing
    g.on('hurt', 'goblin', (e) => g.speak(e, g.pick(['Ow!', 'Not the ears!'])))              // only heard: shouts, announcers
    let wave = 0; g.every(20, () => g.speak('Announcer', `Wave ${++wave}`))
  },
})
```
| character | voices (*British*) |
|---|---|
| warm young woman | `heart` (the best of all), `bella`, `sarah` (livelier) |
| cooler, lower woman: officer, computer, scout | `nova`, `kore`, `sky` (lighter), `aoede` |
| proper lady, teacher, narrator | *`emma`*, *`isabella`* (higher) |
| whispering close to your ear | `nicole` |
| young man, hothead, rogue | `fenrir` (lively), `puck` |
| calm man: guide, captain, announcer | `michael`, `echo` (deeper), *`daniel`* (newsreader) |
| old man, storyteller | *`george`*, *`fable`* (livelier), `santa` (jolly) |
| very deep, gruff | `onyx`, *`lewis`* |

`as` changes what is heard: `radio`, `hall` (stadium, cathedral), `robot`, `giant`, `small` (goblins, fairies, children), `ghost`. `pace: 0.85` is weighty, `1.15` hurried; `pitch: 0.9` is a bigger person. So twenty voices are enough for any cast.

**What is recorded:** every text in quotes, wherever it stands: in the call, in tables, lists, other files and JSON, picked at random, handed through your own functions, with constants in it (`Bring me ${NEED} embers`). **Not** what only the running game knows (`Wave ${n}`): list in `lines` what it can become, or let something fixed be heard:
```ts
g.say(mira, `Bring me *${left}* more, ${name}.`, { spoken: 'Bring me more!' })
```
What has no recording babbles in a voice that fits, and `./geco check` tells which lines and why.

- **Write for the ear**: short sentences; a comma or full stop where you would breathe, `…` for a pause, `!` for a shout. `*stars*` and `:icons:` are not read out, `[jump]` is read as "jump". English only.
- A name it says wrongly: `spoken: 'Kay-lith has fallen.'`
- `await g.speak(…)` goes on when the line has been said. Voices without a place take turns; a character's new line cuts off their old one.
- Long scripts go into tables: `[['Juno', 'On your left.'], ['Old Tom', 'Aye.']]` or `{ who: 'Juno', text: '…' }` with names from the cast, or `{ voice: 'nova', text: '…' }`.
- Tests see what was said: `g.audio.log` has `{ name: 'voice nova', text: 'Aye.' }`. To hear all voices, build `voices` from the examples and open it.
