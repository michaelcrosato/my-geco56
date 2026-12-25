// A game of sneaking in a few lines: a garden at night, three guards, four lamps one can put out, one golden pear. The page about it: ./geco docs stealth
import { game, type Game, type GuardOptions } from 'geco'

/** Middle, width and depth of the hedges; nobody who stands behind one is seen. */
const HEDGES = [[-7.4, 7.2, 1, 6.6], [7.4, 7.2, 1, 6.6], [-5.2, 11, 5.4, 1], [5.2, 11, 5.4, 1], [-5, -0.6, 5.8, 1], [5, -0.6, 5.8, 1], [-11.6, -8.4, 5.4, 1], [11.6, -8.4, 5.4, 1], [-5.4, -8.4, 1, 4.4], [5.4, -8.4, 1, 4.4], [-11.8, 4.4, 1, 6.4], [11.8, 4.4, 1, 6.4]] as const
/** Gravel is loud, grass is quiet. */
const PATHS = [[0, -6.9, 2.6, 12.6], [0, -4, 29, 2.2]] as const
const LAMPS: [number, number][] = [[2.2, -5.8], [-4.6, 1.6], [4.6, 8.6], [-13.4, 8.4]]
/** The first looks after the pear, then goes round behind the hedges: that is the moment. The second minds the west and the gate, the third the east. */
const GUARDS: { pos: [number, number]; patrol: GuardOptions['patrol'] }[] = [
  { pos: [2.9, 6.2], patrol: [{ at: [2.9, 6.2], look: [0, 4.8], wait: 4 }, { at: [0, 12.3], wait: 0 }, [9.6, 12.3], [9.6, 2], [3.4, 2]] },
  { pos: [-9.4, -4], patrol: [[-9.4, -4], [-9.6, 11], [-14, 11], [-14, -4], [0, -4], [0, -8]] },
  { pos: [9.4, -4], patrol: [[9.4, -4], [14, -4], [14, 10.6], [9.4, 10.6]] },
]

/** An iron post with a lantern. One puts it out, a guard who sees that lights it again. */
function lamp(g: Game, [x, z]: [number, number]) {
  const post = g.model((m) => { m.paint('#23272b', 'metal'); m.lathe([[0.2, 0], [0.16, 0.12], [0.06, 0.3], [0.05, 2.5], [0.12, 2.56]]); m.around(4, 0.15, () => m.box(0.025, 0.42, 0.025).at(0, 2.78)); m.lathe([[0.24, 2.98], [0.2, 3.06], [0.03, 3.24]]) }).put({ pos: [x, z], tag: 'lamp', body: 'static' })
  const glass = g.ball({ pos: [x, 2.78, z], r: 0.13, body: 'none', mat: { color: '#ffd9a0', glow: '#ffb45a', power: 5 } }), light = g.light({ pos: [x, 2.9, z], color: '#ffc27a', power: 1.35, range: 11 })
  g.use(post, { label: 'Put it out', when: () => light.enabled, run: () => { light.enabled = false; g.sfx('switch_lever_1', { at: post }) } }); g.frame(() => { glass.visible = light.enabled }); post.data.light = light
}

game({
  title: 'The Golden Pear', tagline: 'It ripens once in a hundred years. Tonight.', look: 'storybook', music: 'sneaking_around',
  controls: ['interact', 'crouch', 'sprint', 'throw'],
  menu: { howto: 'Keep to the grass and out of the light. From behind, [interact] takes a guard down. The gate is shut while they look for you.' },
  play(g) {
    g.sky({ time: 'night', weather: 'clear' }); g.plane({ size: [90, 0, 90], mat: 'grass_lawn' }).data.surface = 'grass'
    for (const [x, z, w, d] of PATHS) g.box({ pos: [x, 0.01, z], size: [w, 0.06, d], mat: 'gravel' }).data.surface = 'gravel'
    g.cylinder({ pos: [0, 0.02, 4.8], r: 4.2, h: 0.08, mat: 'gravel' }).data.surface = 'gravel'
    for (const [x, z, w, d] of HEDGES) g.box({ pos: [x, 0.9, z], size: [w, 1.8, d], mat: 'hedge', round: 0.18 })
    for (const [x, z, w, d] of [[-9.2, -13.6, 15.2, 0.7], [9.2, -13.6, 15.2, 0.7], [0, 13.6, 33.6, 0.7], [-16.5, 0, 0.7, 27], [16.5, 0, 0.7, 27]]) { g.box({ pos: [x, 1.4, z], size: [w, 2.8, d], mat: 'stone_wall' }); g.box({ pos: [x, 2.88, z], size: [w + 0.24, 0.2, d + 0.24], mat: 'stone_blocks' }) }
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, r = g.range(1.16, 1.5); g.prop(g.pick(['tree_beech_1', 'tree_beech_2', 'tree_beech_4']), { pos: [Math.sin(a) * 19 * r, Math.cos(a) * 16.5 * r], rot: a * 5, scale: g.range(0.8, 1.15) }) }
    for (const [x, z] of [[-15, 1.6], [15, 12], [-7.4, 12], [7.4, 12], [-3, -11.8], [3.2, -11.8], [15, -7], [-15, -9.6]]) g.prop('bush_flowers', { pos: [x, z], rot: g.range(0, 6), body: 'static' })
    for (const at of LAMPS) lamp(g, at)

    const hero = g.character('assassin_f', { pos: [0, -12], control: true, hp: 60 }); g.camera.follow(hero, { mode: 'top', tall: 15, pitch: 1.08, bounds: [-12, -8.4, 12, 9] })
    for (const { pos, patrol } of GUARDS) g.guard(g.character('guard_m_1', { pos, hp: 60, tag: 'enemy' }), { patrol, cone: true, damage: 20 })
    g.hud.eye(); g.hud.hint('[crouch] makes you small and quiet. Grass is softer than gravel.'); g.hud.goal('Take the *golden pear*', { of: 'pear' })

    const pear = g.model((m) => { m.paint('#ffc93d', 'gloss'); m.lathe([[0, 0], [0.13, 0.03], [0.2, 0.14], [0.17, 0.27], [0.08, 0.4], [0.05, 0.46], [0, 0.48]]); m.paint('#4a3a22', 'wood'); m.cylinder(0.012, 0.1).at(0, 0.52); m.paint('#5f8f3a', 'cloth'); m.box(0.12, 0.012, 0.06, 0.005).turn(0, 0.5, 0.3).at(0.07, 0.55) }).put({ pos: [0, 1, 4.8], tag: 'pear', scale: 1.7 })
    g.cylinder({ pos: [0, 0.5, 4.8], r: 0.42, h: 1, mat: 'marble_white' }); g.light({ pos: [0, 2.6, 4.8], color: '#ffe3a0', power: 0.7, range: 6 })
    g.use(pear, { label: 'Take the pear', hold: 0.8, r: 1.8, run: () => { pear.remove(); g.state.pear = true; g.sfx('gem'); g.hud.goal('Back out through the *gate*', { of: 'gate' }) } })
    // While they look for somebody the gate is shut: whoever was seen has to hide until it is quiet again.
    const gate = g.prop('real_gate_iron', { pos: [0, -3.2, -13.6], body: 'static', tag: 'bars' }); let shut = false
    g.on('alarm', (level) => { const now = level === 'alert' || level === 'search'; if (now === shut) return; shut = now; g.sfx('gate_metal', { at: [0, 1, -13.6] }); g.tween(gate.pos, { y: shut ? 0 : -3.2 }, 0.7); g.hud.toast(shut ? 'The gate falls shut' : 'It is quiet again, the gate is open') })
    g.zone({ pos: [0, -13], r: 1.8, tag: 'gate', stay: () => { if (g.state.pear && !shut && !g.over) g.win({ text: 'It tastes of a hundred summers.', stats: { Time: `${Math.round(g.time)} s`, Alarms: g.alarm.times }, stars: 3 - Math.min(2, g.alarm.times) }) } })
    g.update(() => { if (g.input.pressed('throw')) g.toss(hero, { look: 'stone' }) })
    hero.on('death', () => g.lose({ text: 'You spend the harvest in the cellar.' }))
  },
})
