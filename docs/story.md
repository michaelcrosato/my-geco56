# Story: talking, choices, cutscenes
> `await g.say(who, 'text')`, `await g.ask(…)` and `await g.cutscene(async () => …)`.

Write scenes as async code; every wait is in game time and stops by itself when the scene ends.
```ts
g.use(elder, { label: 'Talk', run: async () => {
  await g.say(elder, 'The beacons went out, one by one.')
  if (await g.ask('Will you relight them?', ['I will', 'Not today']) === 0) { g.hud.goal('Relight the three beacons'); elder.play('cheer') }
} })
await g.cutscene(async () => {
  g.music(null, { fade: 1 })
  await g.camera.shot([0, 6, 22], [6, 3, 10], boss, boss, 3)          // from, to, look at (start), look at (end), seconds
  boss.play('roar'); g.shake(0.6); await g.say(boss, 'You are late.')
})
```
- A cutscene hides the HUD, adds bars, takes the controls and can be skipped by holding any button. Keep it under 15 seconds.
- `g.say` types with a voice; `g.say('Radio', '…')` needs no character. Without boxes: `g.hud.banner('Hollowmere', 'the drowned village')`.
- Waits: `await g.wait(1.5)`, `await g.until(() => door.open)`, `await g.tween(gate.pos, { y: 5 }, 2)`, `await hero.play('bow')`.
- Changing place: `g.go('cave', { from: 'village' })`; the scene reads it as its second argument. Keep progress in `g.session` (this visit) or `g.save` (for good).
