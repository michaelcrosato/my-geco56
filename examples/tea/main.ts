// Fires to rest at, a flask with too few sips, shells that only the right blow breaks and a hook from ring to ring: four bowls of porcelain in a lake of tea.
// Its own rule: whoever rests takes embers along in his ladle. For half a minute it sets fire to what it strikes, and nothing else breaks the blue glaze.
import { game, type Creature, type Game } from 'geco'

type Place = [number, number, number]
interface Bowl { at: Place; r: number; name: string; blue: number; white: number }
const EMBERS = 32, BOWLS: Bowl[] = [
  { at: [0, 0, 0], r: 9, name: 'First Cup', blue: 0, white: 2 }, { at: [3, 3, 28], r: 9, name: 'Bitter Leaf', blue: 2, white: 0 }, { at: [-3, 6, 59], r: 9, name: 'Long Steep', blue: 1, white: 1 }, { at: [0, 10, 98], r: 13, name: 'The Lid', blue: 0, white: 0 },
]

game({
  title: 'Tea for the Mountain', tagline: 'It has slept for a hundred years. Wake it gently.', look: 'clay', theme: { accent: '#e2503a' },
  controls: ['attack', 'heavy', 'block', 'roll', 'jump', 'lock', 'interact', 'flask', 'hook'], menu: { howto: 'Rest at a hearth, and your ladle glows for half a minute: only fire breaks the *blue glaze*. Hold [hook] to swing on a ring, let go on the way up.' },
  play(g) {
    const s = g.state; Object.assign(s, { gems: 0, embers: 0, lit: 0 }); g.sky({ time: 'golden', clouds: 0.35 }); g.water({ level: -4, color: '#d98a3c', deep: '#7a3a14', clear: 1.5, waves: 0.04 }); g.music({ style: 'folk' })
    const mountain = g.creature({ kind: 'golem', eyes: 'big', lids: 1, material: 'stone', color: '#8d8f86', pattern: 'moss' }, { pos: [0, -30, 175], rot: Math.PI, tall: 70, physics: 'none' }); mountain.expression('sleepy'); g.box({ pos: [0, -31, 175], size: [60, 2, 60] })
    for (const b of BOWLS) bowl(g, b.r).put({ pos: b.at, body: 'static' })
    const hero = s.hero = g.creature('panda', { pos: [0, 0, -4], control: true, hp: 100, tall: 1.5, name: 'Bao' }), cup = hero.hold('right', ladle(g))
    hero.flask = { of: 2, heals: 45, color: '#7ddc8a' }; g.hook(hero, { color: '#e2503a' }); for (const at of [[3, 3, 20.6], [0, 11, 43], [-1, 15, 72], [0, 18, 82]] as Place[]) g.hook.post(at, { color: '#e2503a' })

    // The embers: they glow, they set fire to whatever the ladle strikes, and they go out.
    let glow: ReturnType<Game['fx']> | undefined; g.update((dt) => { if (s.embers > 0 && (s.embers -= dt) <= 0) { glow?.stop(); g.fx('puff', [0, 1, 0.06], { on: cup }) } })
    g.on('hurt', 'enemy', (e, i) => { if (s.embers > 0 && i.from === hero && i.kind !== 'burn') e.afflict('burn', { from: hero }) })
    // Whoever goes over the rim falls into hot tea.
    g.every(0.2, () => { for (const e of [hero, ...g.all('enemy')] as Creature[]) if (e.alive && e.pos.y < -3.6) { g.fx('splash', e.pos, { scale: 2 }); if (e !== hero) e.die(); else { hero.hurt(20, { force: true }); if (hero.alive) g.respawn(hero) } } })

    // A hearth on every bowl; under the Lid there is one as well, for whoever opens him.
    const shop = { money: 'gems', travel: true, upgrades: [{ id: 'belly', label: 'Warm belly', icon: 'heart', text: '25 more health', cost: [3, 6], run: (who: any, n: number) => { who.maxHp = 100 + 25 * n } }, { id: 'pot', label: 'Deeper flask', icon: 'water_flask', text: 'One more sip', cost: [4, 8], run: (who: any, n: number) => { who.flask.of = 2 + n } }] }
    const hearth = (b: Bowl) => g.rest([b.at[0] - 4, b.at[1], b.at[2] + 2], { name: b.name, ...(b !== BOWLS[3] && shop), run: () => { glow?.stop(); glow = g.fx('embers', [0, 1, 0.06], { on: cup, scale: 0.5 }); s.embers = EMBERS } }).entity.addTag('hearth')
    BOWLS.slice(0, 3).forEach(hearth)
    g.on('lit', (_who, fire) => { fire.entity.removeTag('hearth'); s.lit++; g.shake(0.3); mountain.play(s.lit < 4 ? 'sniff' : 'stretch'); if (s.lit === 4) void wake() })
    const wake = async () => { mountain.restyle({ lids: 0 }); mountain.expression('joy'); g.fx('petals', hero, { seconds: 8 }); await g.cutscene(() => g.camera.shot([6, 16, 78], [2, 24, 96], [0, 14, 120], [0, 26, 170], 4.5)); g.win({ title: 'Good morning, Mountain', stats: { Time: `${Math.round(g.time)} s`, Jade: s.gems }, stars: hero.deaths ? 2 : 3 }) }

    const golem = (b: Bowl, i: number, blue: boolean) => { const a = i * 0.9 + 0.4 /* away from the hearth and from where he comes up */, e = g.creature({ kind: 'golem', material: 'smooth', ...GLAZE[blue ? 'blue' : 'white'] }, { pos: [b.at[0] + Math.sin(a) * b.r * 0.55, b.at[1], b.at[2] + 1 + Math.cos(a) * b.r * 0.5], rot: Math.PI, tall: 1.8, hp: 45, tag: 'enemy', brain: { kind: 'melee', damage: 12, sight: 6, leash: 10, roam: 2 } }); if (blue) e.ward({ breaks: 'fire', color: '#4f8dff' }); return e }
    for (const b of BOWLS) for (let i = 0; i < b.blue + b.white; i++) golem(b, i, i < b.blue)
    const lid = s.lid = g.creature({ kind: 'golem', material: 'smooth', ...GLAZE.blue, hat: 'crown' }, { pos: [0, 10, 102], rot: Math.PI, tall: 4, hp: 260, tag: ['enemy', 'boss'], name: 'The Lid', brain: { kind: 'boss', damage: 18, sight: 22 } }); lid.ward({ breaks: 'hook', blocks: 0.9, back: 16, daze: 5, color: '#ffd9a0' }); lid.on('incoming', (i) => { i.push = 0 }) /* nobody shoves him into the tea */; lid.on('death', () => hearth(BOWLS[3]))

    g.on('death', 'enemy', (e: Creature) => { g.shatter(e, { from: hero.pos }); g.loot(e, { gem: e === lid ? 9 : 2 }, () => s.gems++) })
    hero.on('death', () => g.lose({ text: 'The tea has gone cold.' }))
    g.hud.bar('health', hero); g.hud.bar('embers', { value: () => s.embers, max: EMBERS, icon: 'flame', color: '#ff8a3a' }); g.hud.count('jade', { value: () => s.gems, icon: 'gem' }); g.hud.goal('Light the *four hearths*', { of: 'hearth', icon: 'campfire', value: () => `${s.lit} / 4` })
  },
})
const GLAZE = { white: { colors: { main: '#f5f1e8', second: '#e4ddd0', accent: '#c9b48a', eyes: '#3a3f4a' } }, blue: { pattern: 'rings' as const, colors: { main: '#f2f5fb', second: '#2f62c9', accent: '#2f62c9', eyes: '#17305f' } } }

/** A bowl of porcelain with a blue band, filled with moss. */
const bowl = (g: Game, r: number) => g.model((m) => {
  m.paint('#f4f0e6', 'gloss'); m.lathe([[r * 0.4, -r * 0.62], [r * 0.46, -r * 0.6], [r * 0.5, -r * 0.5], [r * 0.82, -r * 0.3], [r * 0.99, 0.02], [r, 0.12], [r * 0.95, 0.12], [r * 0.94, 0]], 48); m.paint('#2f62c9', 'gloss')
  m.ring(r * 0.965, 0.09).at(0, -0.18, 0); m.ring(r * 0.86, 0.06).at(0, -r * 0.235, 0); m.around(18, r * 0.925, () => m.ball(0.24, 8).scale(1, 1.3, 0.4).at(0, -0.62, 0)); m.paint('#7c9a4e', 'cloth'); m.cylinder(r * 0.95, 0.5, { sides: 48 }).at(0, -0.25, 0)
}, { shape: 'mesh' })
/** A long wooden ladle with a copper cup, for embers. */
const ladle = (g: Game) => g.model((m) => { m.paint('#7a4f2e', 'wood'); m.cylinder(0.028, 1.15, { sides: 8 }).at(0, 0.35, 0); m.paint('copper'); m.lathe([[0.02, 0], [0.1, 0.03], [0.13, 0.11], [0.11, 0.11], [0.09, 0.05], [0, 0.04]], 14).at(0, 0.92, 0.06); m.paint('#ff7a2a', 'glow'); m.ball(0.075, 8).at(0, 0.99, 0.06) })
