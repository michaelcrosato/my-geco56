import { game, type Place } from 'geco'
// Six kinds of enemies, each with its own marked attack, in a keep seen from above and on a meadow seen from behind.
const FOES = {
  rattle: { model: 'toy_skeleton_warrior', hp: 34, tall: 1.7, brain: { kind: 'melee', damage: 10, attacks: ['cone'] }, hold: { right: 'toy_sword_bone' } },
  archer: { model: 'toy_skeleton_rogue', hp: 24, tall: 1.65, brain: { kind: 'ranged', damage: 9, attacks: ['shot'], shot: { model: 'arrow' } }, hold: { left: 'toy_bow_short' } },
  brute: { model: 'orc', hp: 90, tall: 2.3, brain: { kind: 'melee', damage: 16, attacks: ['charge', 'slam'] } },
  witch: { model: 'toy_skeleton_mage', hp: 30, tall: 1.7, brain: { kind: 'ranged', damage: 11, attacks: ['volley', { kind: 'ring', afflict: 'slow' }] } },
  slime: { creature: 'slime', hp: 40, tall: 1, brain: { kind: 'melee', damage: 9, attacks: [{ kind: 'leap', afflict: 'poison' }] } },
  bomb: { creature: 'mushroom', hp: 20, tall: 1.1, brain: { kind: 'swarm', damage: 14, speed: 4, attacks: ['burst'] } },
} as const
type Foe = keyof typeof FOES
const ROUNDS: Foe[][] = [['rattle', 'rattle', 'slime'], ['archer', 'rattle', 'bomb', 'bomb'], ['brute', 'witch', 'slime', 'archer']]
function fight(g: any, spot: () => Place, hero: any, over: () => void) {
  let n = 0; const s = g.state; s.gold = 0
  const spawn = (k: Foe, at: any) => { const { model, creature, brain, ...o } = FOES[k] as any, e = model ? g.character(model, { pos: at, tag: 'enemy', brain, ...o }) : g.creature(creature, { pos: at, tag: 'enemy', brain, ...o }); g.fx('appear', at); e.data.kind = k; return e }
  g.prepare(() => { for (const k in FOES) spawn(k as Foe, [0, 0]) }) // whoever comes later does not come a moment late
  const next = () => { if (n >= ROUNDS.length) return over(); g.hud.banner(`Round ${n + 1}`); for (const k of ROUNDS[n++]) spawn(k, spot()) }
  g.on('death', 'enemy', (e: any) => { g.loot(e, { coin: g.int(2, 5), heart: g.chance(0.35) ? 1 : 0 }, (what: string) => { if (what === 'heart') hero.heal(15); else s.gold++ }); g.after(0.05, () => { if (!g.count('enemy')) g.after(1.5, next) }) })
  g.hud.bar('health', hero); g.hud.count('gold', { value: () => s.gold, icon: 'coin' }); hero.on('death', () => g.lose({ text: 'They were many.' })); return { next, spawn }
}
game({
  title: 'Six Ways to Hurt', tagline: 'Read the floor.', look: 'cinematic', controls: ['attack', 'heavy', 'block', 'roll', 'interact'],
  scenes: {
    play(g: any, p: any) {
      const l = g.level(['###########', '#.........#', '#.........#', '#..o...o..#', '#.........+', '#.........#', '#..o...o..#', '#.........#', '#.........#', '####+######'], { style: 'castle', dress: 0.4 })
      const hero = g.character('knight_m', { pos: l.at(5, 5), control: true, camera: 'top', hp: 100, hold: { right: 'sword_long', left: 'shield_round' }, fight: true }); g.music({ style: 'battle' })
      const f = fight(g, () => l.random({ from: hero, away: 6 }), hero, () => g.go('meadow')); if (p.foe) f.spawn(p.foe, l.random({ from: hero, away: 4 })); else if (!p.none) g.after(1, f.next); g.F = f
    },
    meadow(g: any, p: any) {
      const w = g.world({ biome: 'meadow', time: 'golden', size: 120, flat: [{ at: [0, 0], r: 22 }] }); g.music({ style: 'battle' })
      const hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 100, hold: { right: 'sword_long', left: 'shield_round' }, fight: true })
      const f = fight(g, () => w.random({ near: hero.pos, r: 13 }), hero, () => g.win({ text: 'The meadow is quiet.' })); if (p.foe) f.spawn(p.foe, w.random({ near: hero.pos, r: 8 })); else if (!p.none) g.after(1, f.next); g.F = f
    },
  },
} as any)
