// The hours. It is afternoon when one arrives. The great bell strikes the evening: the sun goes down over the lake, lanterns and windows light up
// one after the other, fireflies come out; struck again it brings the morning. And at the sundial on the green anybody may turn them.
import { somebody, type Yard } from './builder'

interface Hour { time: number; motes: 'pollen' | 'fireflies'; amount: number; sound: string }
const HOURS: readonly Hour[] = [{ time: 15, motes: 'pollen', amount: 0.4, sound: 'meadow' }, { time: 17.8, motes: 'pollen', amount: 0.6, sound: 'meadow' }, { time: 19.3, motes: 'fireflies', amount: 0.7, sound: 'crickets' }, { time: 22.4, motes: 'fireflies', amount: 0.9, sound: 'night' }, { time: 7.6, motes: 'pollen', amount: 0.4, sound: 'birds_dawn' }]
const EVENING = 2, MORNING = 4

/** The sundial stands in the middle of y. */
export function evening(y: Yard) {
  const { g } = y; let now = 0, till = 0
  const to = (i: number, seconds: number) => { const was = HOURS[now].sound, { time, motes, amount, sound } = HOURS[now = i]; g.sky.set({ time, motes, moteAmount: amount }, seconds); if (sound !== was) g.ambience(sound, { fade: seconds / 2 }) }
  g.on('great', () => { if (g.time < till) return /* it has just been struck */; till = g.time + 18; to(now < EVENING || now === MORNING ? EVENING : MORNING, 14) })
  // The plate turns under the hand, and the shadow on it goes with the sun.
  y.drum('stone', [0, -0.1, 0], 0.62, 0.24, { sides: 8 }).drum('stone', [0, 0.14, 0], 0.27, 0.84, { top: 0.2, sides: 8 }).drum('trim', [0, 0.98, 0], 0.46, 0.09, { sides: 24 })
  const dial = y.model([0, 1.07, 0], (m) => {
    m.part('wheel', [0, 0, 0], () => { m.paint('#c79a4b', 'metal'); m.cylinder(0.41, 0.03, { sides: 32 }).at(0, 0.015, 0); m.paint('#5b4326', 'metal'); for (let i = 0; i < 12; i++) m.group(() => m.box(i % 3 ? 0.014 : 0.026, 0.008, i % 3 ? 0.05 : 0.085, 0).at(0, 0.033, 0.33)).turn(0, i * Math.PI / 6, 0) })
    m.paint('#e2b659', 'metal'); m.plate([[-0.3, 0], [0.24, 0], [0.24, 0.3]], 0.018, 0.004).turn(0, Math.PI / 2).at(0, 0.03, 0)
  }, { name: 'sundial', body: 'none', far: 46 }), plate = dial.part('wheel'); let turn = 0, aim = 0
  g.use(dial, { label: 'Turn the hour', how: 'valve', r: 2.1, run: () => { to((now + 1) % HOURS.length, 5); aim += Math.PI * 2 / HOURS.length; g.sfx('ratchet_light', { at: dial, volume: 0.6 }) } })
  g.frame((dt) => { plate.visible = somebody(g, dial.pos, 46); if (aim - turn < 1e-3) return; turn += (aim - turn) * (1 - Math.exp(-3 * dt)); plate.rotation.y = turn })
}
