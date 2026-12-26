// Towers that come with the engine: how each looks in its three stages, what it does, and how its shots look and sound.
import type { Maker } from '../render/sculpt'
import type { TurretOptions } from './defense'
import { shade } from '../world/hamlet'
import { t } from '../ui/lines'
import { PATHS, TOPS, type Help, type PathName } from './towers/paths'
export { PATHS, PATH_STEPS, pathsOf, type Help, type PathName, type PathPreset } from './towers/paths'

export type TowerName = 'archer' | 'cannon' | 'mage' | 'frost' | 'ballista' | 'tesla' | 'mortar' | 'fire' | 'mint' | 'banner'
export interface TowerPreset {
  label: string; text: string; icon: string; color: string; cost: number
  /** For each stage: what the turret does. */ turret?: [Partial<TurretOptions>, Partial<TurretOptions>, Partial<TurretOptions>]
  /** Money each stage earns: [amount, seconds]. */ earns?: [[number, number], [number, number], [number, number]]
  /** What each stage lends to the towers around it. */ helps?: [Help, Help, Help]
  /** Height its shots leave from, for each stage. */ tall: [number, number, number]
}
/** Prices of the second and third stage, as parts of the first. */
export const STEPS = [1, 1.2, 2.2]
/** For what cannot reach fliers. */
const ground = (e: { is(tag: string): boolean }) => !e.is('flying')
export const TOWERS: Record<TowerName, TowerPreset> = {
  archer: { label: t`Archers`, text: t`Quick arrows. Hits fliers.`, icon: 'bow_arrow', color: '#4f8fd6', cost: 50, tall: [1.45, 1.85, 2.25], turret: [{ range: 4.6, rate: 1.5, damage: 9 }, { range: 5.1, rate: 2, damage: 13 }, { range: 5.7, rate: 3, damage: 18 }] },
  cannon: { label: t`Cannon`, text: t`Slow blasts for crowds. Ground only.`, icon: 'cannon', color: '#d9583a', cost: 80, tall: [1.2, 1.5, 1.8], turret: [{ range: 4.1, rate: 0.6, damage: 22, splash: 1.35, kind: 'blast', can: ground }, { range: 4.4, rate: 0.7, damage: 40, splash: 1.55 }, { range: 4.8, rate: 0.95, damage: 62, splash: 1.75 }] },
  mage: { label: t`Mage`, text: t`Magic goes through armour.`, icon: 'magic_wand', color: '#9a5fe0', cost: 90, tall: [1.75, 2.15, 2.6], turret: [{ range: 4.4, rate: 0.8, damage: 22, kind: 'magic' }, { range: 4.8, rate: 0.95, damage: 38 }, { range: 5.3, rate: 1.2, damage: 60 }] },
  frost: { label: t`Frost`, text: t`Little harm, but slows them down.`, icon: 'snowflake', color: '#58c8ee', cost: 70, tall: [1.5, 1.85, 2.25], turret: [{ range: 3.9, rate: 1, damage: 5, kind: 'frost', leaves: ['slow', { seconds: 1.8 }] }, { range: 4.3, rate: 1.3, damage: 9, leaves: ['slow', { seconds: 2.2 }] }, { range: 4.8, rate: 1.7, damage: 15, leaves: ['slow', { seconds: 2.6 }] }] },
  ballista: { label: t`Ballista`, text: t`Far, strong bolts for the toughest.`, icon: 'crossbow', color: '#c9973a', cost: 110, tall: [1.35, 1.7, 2.1], turret: [{ range: 6.6, rate: 0.42, damage: 55, kind: 'pierce', pick: 'strong' }, { range: 7.2, rate: 0.5, damage: 95 }, { range: 8, rate: 0.62, damage: 150 }] },
  tesla: { label: t`Tesla`, text: t`Lightning that jumps to three.`, icon: 'lightning', color: '#ffd23f', cost: 120, tall: [1.75, 2.15, 2.6], turret: [{ range: 3.7, rate: 1.1, damage: 14, kind: 'lightning', jumps: 2 }, { range: 4, rate: 1.4, damage: 22, jumps: 3 }, { range: 4.4, rate: 1.8, damage: 34, jumps: 4 }] },
  mortar: { label: t`Mortar`, text: t`Lobs shells over everything, far off.`, icon: 'bomb', color: '#7d8794', cost: 130, tall: [1.1, 1.4, 1.7], turret: [{ range: 7.4, rate: 0.32, damage: 45, splash: 1.9, kind: 'blast', can: ground }, { range: 8, rate: 0.38, damage: 75, splash: 2.1 }, { range: 8.8, rate: 0.46, damage: 115, splash: 2.3 }] },
  fire: { label: t`Brazier`, text: t`Sets all close by on fire.`, icon: 'fire', color: '#ff8a2a', cost: 85, tall: [1.35, 1.7, 2.1], turret: [{ range: 2.9, rate: 1.6, damage: 6, round: true, kind: 'fire', can: ground, leaves: ['burn', { seconds: 2, damage: 4 }] }, { range: 3.2, rate: 1.9, damage: 10, leaves: ['burn', { seconds: 2, damage: 6 }] }, { range: 3.6, rate: 2.3, damage: 16, leaves: ['burn', { seconds: 2, damage: 8 }] }] },
  mint: { label: t`Mint`, text: t`Earns coins while you fight.`, icon: 'coins', color: '#f2b632', cost: 75, tall: [1.4, 1.7, 2], earns: [[5, 6], [9, 6], [16, 6]] },
  banner: { label: t`War banner`, text: t`Towers beside it shoot faster.`, icon: 'flag', color: '#e0457a', cost: 65, tall: [1.9, 2.3, 2.7], helps: [{ r: 2.9, rate: 1.2 }, { r: 3.2, rate: 1.32 }, { r: 3.6, rate: 1.5 }] },
}

type M = Maker
/** The body all of them stand on: timber, then a stone keep, then a proud one with gold, buttresses and pennants. */
function body(m: M, s: number, c: string, h: number, r = 0.5) {
  const stone = ['#a79f93', '#b4b0a8', '#cfcac0'][s - 1], dark = shade(stone, 0.78), wood = '#a06a3c'
  m.paint(dark, 'stone'); m.cylinder(r + 0.16, 0.16, { top: r + 0.1, sides: 16 }).at(0, 0.08)
  if (s === 1) { m.paint(stone, 'stone'); m.cylinder(r + 0.04, 0.3, { top: r - 0.02, sides: 12 }).at(0, 0.3); m.paint(wood, 'wood'); m.cylinder(r - 0.07, h - 0.45, { top: r - 0.12, sides: 10 }).at(0, 0.42 + (h - 0.45) / 2).to('#a8713f'); m.around(5, r - 0.08, () => m.box(0.09, h - 0.4, 0.09, 0.02).at(0, 0.42 + (h - 0.4) / 2)); m.paint(c); m.cylinder(r - 0.03, 0.12, { sides: 12 }).at(0, h * 0.62) }
  else {
    m.paint(stone, 'stone'); m.cylinder(r + 0.04, h - 0.14, { top: r - 0.08, sides: 14 }).at(0, 0.14 + (h - 0.14) / 2).to(shade(stone, 1.1)); m.paint(dark, 'stone'); for (let i = 0; i < 9; i++) m.box(0.15, 0.08, 0.05, 0.015).turn(0, 0).at(0, 0, r - 0.015).turn(0, i * 2.4).at(0, 0.32 + (i / 9) * (h - 0.6))
    m.paint(c); m.cylinder(r - 0.02, 0.13, { sides: 16 }).at(0, h * 0.58); m.paint('#3b2a20', 'wood'); m.box(0.2, 0.34, 0.06, 0.03).at(0, 0.32, -r - 0.01)
    if (s === 3) { m.paint(shade(stone, 0.92), 'stone'); m.around(4, r + 0.05, () => { m.box(0.17, h * 0.62, 0.2, 0.03).at(0, h * 0.31 + 0.05); m.cone(0.13, 0.16, 4).turn(0, 0.785).at(0, h * 0.62 + 0.13) }).turn(0, 0.785); m.paint('gold'); m.ring(r + 0.01, 0.03).at(0, h * 0.58 + 0.09); m.ring(r + 0.02, 0.03).at(0, h * 0.58 - 0.09) }
  }
  yard(m, s, h, r); deck(m, s, c, h, r)
}
/** The platform on top with its battlements. */
function deck(m: M, s: number, c: string, h: number, r: number) {
  const stone = ['#a8713f', '#b4b0a8', '#cfcac0'][s - 1]; m.paint(stone, s === 1 ? 'wood' : 'stone'); m.cylinder(r - 0.02, 0.13, { top: r + 0.13, sides: 16 }).at(0, h - 0.02); m.cylinder(r + 0.13, 0.09, { sides: 16 }).at(0, h + 0.08); m.paint(shade(c, 0.92)); m.cylinder(r + 0.02, 0.02, { sides: 20, bevel: 0.004 }).at(0, h + 0.13)
  m.around(s === 1 ? 7 : 10, r + 0.08, (i) => { const own = s === 1 || i % 2; m.paint(own ? shade(c, 1.08) : shade(stone, 1.06), own ? undefined : 'stone') /* its colour is seen from above, at any stage */; m.box(0.17, s === 1 ? 0.18 : 0.2, 0.09, 0.02).at(0, h + 0.2) })
  if (s > 1) m.around(s === 3 ? 4 : 2, r + 0.14, () => { m.paint(c, 'cloth'); m.plate([[-0.11, 0], [0.11, 0], [0.11, -0.34], [0, -0.45], [-0.11, -0.34]], 0.025, 0).at(0, h + 0.04); m.paint(s === 3 ? 'gold' : '#f5ead2'); m.ball(0.04, 8).scale(1, 1, 0.5).at(0, h - 0.16, 0.02) })
  if (s === 3) { m.paint('gold'); m.ring(r + 0.135, 0.028).at(0, h + 0.08) }
}
/** The height of a tower without what stands on it. */
const trunk = (name: TowerName, s: number) => TOWERS[name].tall[s - 1] - (name === 'mage' || name === 'tesla' ? 0.75 : name === 'banner' ? 1.05 : 0.45)
/** A tower that took one of its two roads. q: 0 for its third stage, 1 for its fourth. */
export function pathModel(m: M, name: PathName, q: number, c: string) {
  const of = PATHS[name].of, h = trunk(of, 3) + q * 0.14, r = of === 'mortar' || of === 'cannon' ? 0.54 : 0.48; body(m, 3, c, h, r); TOPS[name](m, q, c, h + 0.12, crew); if (!q) return
  m.paint('#d9d4ca', 'stone'); m.cylinder(r + 0.34, 0.12, { top: r + 0.27, sides: 20 }).at(0, 0.05); m.paint('gold'); m.ring(r + 0.3, 0.028).at(0, 0.12); m.around(4, r + 0.24, () => { m.paint('#6b4526', 'wood'); m.cylinder(0.022, 0.78).at(0, 0.5); m.paint('gold'); m.ball(0.045, 8).at(0, 0.9); m.paint(c, 'cloth'); m.plate([[0, 0], [0.3, -0.09], [0, -0.2]], 0.02, 0).at(0.02, 0.86) }).turn(0, 0.785)
}
/** Named parts: head turns to the foe, barrel slides back with a shot, spin turns all the time, float hovers. */
export function towerModel(m: M, name: TowerName, s: number, c: string) {
  const h = trunk(name, s), top = h + 0.12, k = 0.85 + s * 0.1; body(m, s, c, h, name === 'mortar' || name === 'cannon' ? 0.54 : 0.48)
  if (name === 'archer') {
    m.part('head', [0, top, 0], () => { const spots = s === 1 ? [[0, 0]] : s === 2 ? [[0.19, 0.02], [-0.19, 0.02]] : [[0, 0.2], [0.22, -0.06], [-0.22, -0.06]]; for (const [x, z] of spots) m.group(() => { m.paint(c, 'cloth'); m.cylinder(0.14, 0.3, { top: 0.09, sides: 10 }).at(0, 0.16); m.paint('#f0c09a'); m.ball(0.1, 12).at(0, 0.4, 0.015); m.paint(['#5f9a3c', '#4c8a34', '#e8c24a'][s - 1], 'cloth'); m.ball(0.118, 12).scale(1, 1, 0.9).at(0, 0.425, -0.025); m.cone(0.09, 0.17, 8).turn(-0.7).at(0, 0.5, -0.07); m.paint('#6b4526', 'wood'); m.tube([[0.02, 0.02, 0.17], [0.02, 0.13, 0.26], [0.02, 0.24, 0.28], [0.02, 0.35, 0.26], [0.02, 0.46, 0.17]], 0.018, 6); m.paint('#f2e8d0'); m.cylinder(0.006, 0.44, { sides: 4 }).at(0.02, 0.24, 0.17); m.paint(s === 3 ? 'gold' : '#d9c49a'); m.cylinder(0.01, 0.3, { sides: 5 }).turn(Math.PI / 2).at(0.02, 0.24, 0.2) }).at(x, top, z) })
    if (s === 3) flagOn(m, c, 0, top, -0.42, 0.95)
  } else if (name === 'cannon') m.part('head', [0, top, 0], () => {
    m.paint('#7a5230', 'wood'); for (const x of s === 3 ? [-0.34, 0, 0.34] : [-0.2, 0.2]) m.box(0.08, 0.3, 0.46, 0.03).at(x, top + 0.17, -0.02); m.paint('#5b4028', 'wood'); m.box(s === 3 ? 0.76 : 0.48, 0.09, 0.5, 0.02).at(0, top + 0.06)
    crew(m, s === 3 ? 0.42 : 0.33, top, -0.22, c, 'helmet', -0.35); if (s > 1) crew(m, s === 3 ? -0.42 : -0.33, top, -0.2, c, 'cap', 0.35); m.part('barrel', [0, top + 0.3, 0], () => { for (const x of s === 3 ? [-0.17, 0.17] : [0]) { const r = [0.13, 0.17, 0.14][s - 1], l = [0.72, 0.86, 0.95][s - 1]; m.paint(s === 1 ? '#5a5f68' : '#3f444d', 'iron'); m.lathe([[0, 0], [r * 1.15, 0.02], [r * 1.2, 0.12], [r, 0.2], [r * 0.86, l * 0.86], [r * 1.12, l * 0.9], [r * 1.1, l], [r * 0.62, l], [r * 0.55, l * 0.8], [0, l * 0.8]], 18).turn(Math.PI / 2 - 0.12).at(x, top + 0.27, -0.24); m.paint(s === 3 ? 'gold' : c); m.ring(r * 1.02, 0.022).turn(Math.PI / 2 - 0.12).at(x, top + 0.31, 0.08); m.ring(r * 1.08, 0.022).turn(Math.PI / 2 - 0.12).at(x, top + 0.28, -0.1) } }) })
  else if (name === 'mage' || name === 'tesla') {
    if (name === 'mage') { m.paint(shade(c, 0.8)); m.around(s + 3, 0.34, () => { m.box(0.07, 0.62, 0.07, 0.02).at(0, top + 0.31).turn(0) }); m.paint(c); m.cylinder(0.5, 0.1, { top: 0.44, sides: 12 }).at(0, top + 0.62); m.cylinder(0.44, 0.5 * k, { top: 0.05, sides: 12 }).at(0, top + 0.66 + 0.25 * k).to(shade(c, 1.3)); m.paint('gold'); m.ball(0.06, 10).at(0, top + 0.7 + 0.5 * k); if (s > 1) m.ring(0.47, 0.022).at(0, top + 0.67) }
    if (name === 'mage') crew(m, 0, top, -0.34, c, 'hood', Math.PI); if (name === 'mage') m.part('float', [0, top + 0.32, 0], () => { m.paint(shade(c, 1.35), 'neon'); m.lathe([[0, -0.2], [0.13 * k, 0], [0, 0.24]], 6).facets().at(0, top + 0.32) }); else {
      m.paint('#9a6a3a', 'copper'); m.cylinder(0.13, 0.72, { top: 0.09, sides: 10 }).at(0, top + 0.36); for (let i = 0; i < 3 + s; i++) { m.paint(i % 2 ? 'copper' : 'iron'); m.ring(0.25 - i * 0.022, 0.032).at(0, top + 0.14 + i * 0.12) } m.part('float', [0, top + 0.86, 0], () => { m.paint('#fff3a8', 'neon'); m.ball(0.13 + s * 0.025, 14).at(0, top + 0.86) }); if (s > 1) m.around(s === 3 ? 4 : 2, 0.42, () => { m.paint('copper'); m.cylinder(0.035, 0.4, { top: 0.02 }).at(0, top + 0.2); m.paint('#fff3a8', 'glow'); m.ball(0.055, 8).at(0, top + 0.43) }) }
    if (s === 3) m.part('spin', [0, top + 0.35, 0], () => { m.paint(name === 'mage' ? shade(c, 1.3) : '#fff3a8', 'glow'); m.around(5, 0.66, (i) => m.box(0.075, 0.12, 0.075, 0.01).turn(0.6, 0, 0.6).at(0, top + 0.35 + (i % 2) * 0.12)) })
  } else if (name === 'frost') {
    m.paint('#bfeaff', 'gloss'); m.around(4 + s, 0.25, (i) => m.lathe([[0, 0], [0.09, 0.05], [0.07, 0.3 + (i % 3) * 0.09], [0, 0.45 + (i % 3) * 0.1]], 5).facets().turn(0.35).at(0, top)); m.part('float', [0, top + 0.45, 0], () => { m.paint('#8fe4ff', 'neon'); m.lathe([[0, -0.32], [0.17 * k, 0], [0, 0.42 * k]], 6).facets().at(0, top + 0.48) }); if (s === 3) m.part('spin', [0, top + 0.5, 0], () => { m.paint('#d8f6ff', 'glow'); m.around(6, 0.6, () => m.lathe([[0, -0.09], [0.045, 0], [0, 0.11]], 5).facets().at(0, top + 0.5)) })
  } else if (name === 'ballista') m.part('head', [0, top, 0], () => {
    m.paint('#6b4526', 'wood'); m.cylinder(0.14, 0.24).at(0, top + 0.12); m.box(0.16, 0.12, 1, 0.03).at(0, top + 0.3, 0.05); crew(m, 0.27, top, -0.24, s === 1 ? '#5f8a4a' : c, 'cap', -0.3); if (s === 3) crew(m, -0.27, top, -0.24, c, 'helmet', 0.3); m.paint(s === 3 ? 'gold' : 'iron'); m.box(0.19, 0.05, 0.16, 0.015).at(0, top + 0.38, 0.42); for (const q of s === 3 ? [0, 0.14] : [0]) { m.paint(s === 1 ? '#8a5a34' : c, 'wood'); m.tube([[-0.58 * k, top + 0.33 + q, 0.16], [-0.32, top + 0.33 + q, 0.4], [0, top + 0.33 + q, 0.46], [0.32, top + 0.33 + q, 0.4], [0.58 * k, top + 0.33 + q, 0.16]], (t) => 0.05 - Math.abs(t - 0.5) * 0.04, 8); m.paint('#f2e8d0'); m.both(() => m.cylinder(0.009, Math.hypot(0.58 * k, 0.36), { sides: 4 }).turn(Math.PI / 2, Math.atan2(0.58 * k, 0.36)).at(0.29 * k, top + 0.34 + q, -0.02)) }
    m.part('barrel', [0, top + 0.4, 0], () => { m.paint('#c9a066', 'wood'); m.cylinder(0.026, 0.85, { sides: 6 }).turn(Math.PI / 2).at(0, top + 0.4, 0.15); m.paint('metal'); m.cone(0.06, 0.18, 4).turn(Math.PI / 2).at(0, top + 0.4, 0.65) }) })
  else if (name === 'mortar') m.part('head', [0, top, 0], () => { m.paint('#5b4028', 'wood'); m.box(0.62, 0.12, 0.62, 0.03).at(0, top + 0.05); m.part('barrel', [0, top + 0.1, 0], () => { m.paint(s === 1 ? '#5f6672' : '#454b57', 'iron'); m.lathe([[0, 0], [0.24 * k, 0.02], [0.28 * k, 0.16], [0.25 * k, 0.5 * k], [0.31 * k, 0.55 * k], [0.31 * k, 0.65 * k], [0.21 * k, 0.65 * k], [0.18 * k, 0.4 * k], [0, 0.4 * k]], 20).turn(0.42).at(0, top + 0.1, -0.05); m.paint(s === 3 ? 'gold' : c); m.ring(0.285 * k, 0.026).turn(0.42).at(0, top + 0.27, 0.03) }); m.paint('#2e3036', 'iron'); crew(m, 0.36, top, -0.2, c, 'helmet', -0.3); if (s > 1) for (let i = 0; i < s; i++) m.ball(0.09, 10).at(-0.34 + i * 0.16, top + 0.2, -0.3) })
  else if (name === 'fire') { m.paint(s === 3 ? 'gold' : 'iron'); m.lathe([[0.1, 0], [0.14, 0.1], [0.36 * k, 0.28], [0.4 * k, 0.32], [0.32 * k, 0.3], [0, 0.2]], 16).at(0, top); m.paint('#4a2a1a'); m.around(5, 0.12, () => m.rock(0.16, 0.12).at(0, top + 0.28)); m.part('float', [0, top + 0.28, 0], () => { m.paint('#ff8a1f', 'neon'); m.lathe([[0, 0], [0.2 * k, 0.1], [0.14 * k, 0.32], [0, 0.6 * k]], 8).at(0, top + 0.24); m.paint('#ffe07a', 'neon'); m.lathe([[0, 0], [0.12 * k, 0.08], [0, 0.38 * k]], 8).at(0.05, top + 0.28, 0.07) }) }
  else if (name === 'mint') { m.paint(c); m.cylinder(0.56, 0.5, { top: 0.12, sides: 12 }).at(0, top + 0.32).to(shade(c, 1.2)); m.part('spin', [0, top + 0.82, 0], () => { m.paint('gold'); m.cylinder(0.2 * k, 0.06, { sides: 20 }).turn(Math.PI / 2).at(0, top + 0.8); m.paint('#a8741a', 'gold'); m.box(0.05, 0.2 * k, 0.075, 0.01).at(0, top + 0.8) }); m.paint('gold'); for (let i = 0; i < s * 4; i++) { const a = i * 1.7; m.cylinder(0.075, 0.035, { sides: 12 }).at(Math.cos(a) * 0.68, 0.18 + (i % 3) * 0.035, Math.sin(a) * 0.68) } }
  else { m.paint('#6b4526', 'wood'); m.cylinder(0.05, 1.25).at(0, top + 0.6); m.box(0.72, 0.05, 0.05, 0.01).at(0, top + 1.1); m.paint('gold'); m.ball(0.08, 10).at(0, top + 1.28); m.part('float', [0, top + 1.1, 0], () => { m.paint(c, 'cloth'); m.plate([[-0.32, 0], [0.32, 0], [0.32, -0.7], [0, -0.92], [-0.32, -0.7]], 0.035, 0.005).at(0, top + 1.09, 0.03); m.paint('gold'); m.lathe([[0, -0.16], [0.12, 0], [0, 0.18]], 5).scale(1, 1, 0.25).at(0, top + 0.72, 0.06) }); if (s > 1) m.around(s === 3 ? 6 : 3, 0.36, () => { m.paint('gold'); m.cone(0.05, 0.22, 6).at(0, top + 0.12) }) }
}
/** Somebody at work on a tower, about 0.45 m tall, looking along +Z. */
function crew(m: M, x: number, y: number, z: number, cloth: string, hat: 'helmet' | 'cap' | 'hood', yaw = 0) {
  m.group(() => {
    m.paint('#4c3a30'); m.both(() => m.box(0.06, 0.1, 0.07, 0.01).at(0.045, 0.05)); m.paint(cloth, 'cloth'); m.cylinder(0.1, 0.2, { top: 0.075, sides: 10 }).at(0, 0.19); m.both(() => m.capsule(0.028, 0.13).turn(-0.9).at(0.1, 0.22, 0.05)); m.paint('#3a2a20'); m.cylinder(0.098, 0.025, { sides: 10 }).at(0, 0.14); m.paint('gold'); m.box(0.035, 0.03, 0.02, 0).at(0, 0.14, 0.095)
    m.paint('#f0c09a'); m.ball(0.085, 12).at(0, 0.36, 0.01); m.both(() => m.ball(0.026, 6).at(0.115, 0.19, 0.125)); m.paint('#2a1c14'); m.both(() => m.ball(0.012, 5).at(0.03, 0.37, 0.09))
    if (hat === 'helmet') { m.paint('#b4bcc6', 'metal'); m.ball(0.095, 12).scale(1, 0.75, 1).at(0, 0.405); m.cylinder(0.12, 0.016, { sides: 12 }).at(0, 0.395); m.paint(cloth); m.cone(0.025, 0.09, 6).at(0, 0.5) } else if (hat === 'cap') { m.paint(shade(cloth, 0.75), 'cloth'); m.cylinder(0.09, 0.05, { top: 0.08, sides: 12 }).at(0, 0.43); m.box(0.11, 0.015, 0.07, 0).at(0, 0.415, 0.09) } else { m.paint(shade(cloth, 0.85), 'cloth'); m.cone(0.115, 0.26, 10).turn(-0.15).at(0, 0.5, -0.02); m.cylinder(0.15, 0.018, { sides: 14 }).at(0, 0.41); m.paint('#f4f0e6'); m.cone(0.055, 0.14, 7).turn(Math.PI).at(0, 0.28, 0.07) }
  }).turn(0, yaw).at(x, y, z)
}
/** What stands about at the foot: stores, ivy, a lantern by the door. */
function yard(m: M, s: number, h: number, r: number) {
  m.paint('#a8713f', 'wood'); m.box(0.2, 0.18, 0.2, 0.02).turn(0, 0.4).at(r + 0.13, 0.09, 0.2); m.paint(shade('#a8713f', 0.7), 'wood'); m.box(0.21, 0.03, 0.21, 0).turn(0, 0.4).at(r + 0.13, 0.13, 0.2); m.paint('#8a5a34', 'wood'); m.cylinder(0.09, 0.2, { sides: 10 }).at(-r - 0.12, 0.1, 0.1); m.paint('iron'); m.ring(0.093, 0.01).at(-r - 0.12, 0.06, 0.1); m.ring(0.093, 0.01).at(-r - 0.12, 0.15, 0.1)
  m.paint('#5f8f3c'); for (let i = 0; i < 9; i++) { const a = 2.2 + (i % 3) * 0.16, y = 0.2 + i * h * 0.055; m.ball(0.075, 6).scale(1, 0.8, 0.5).turn(0, a).at(Math.sin(a) * (r + 0.02), y, Math.cos(a) * (r + 0.02)) }
  if (s > 1) for (const a of [Math.PI + 0.75, Math.PI - 0.75, 0.6]) { m.paint('#3a2a20', 'wood'); m.box(0.14, 0.23, 0.03, 0.01).turn(0, a).at(Math.sin(a) * (r - 0.03), h * 0.74, Math.cos(a) * (r - 0.03)); m.paint('#ffc56a', 'lamp'); m.box(0.085, 0.16, 0.05, 0.004).turn(0, a).at(Math.sin(a) * (r - 0.03), h * 0.74, Math.cos(a) * (r - 0.03)) }
  m.paint('iron'); m.box(0.02, 0.02, 0.14, 0).at(0.2, 0.56, -r - 0.03); m.paint('#ffc56a', 'lamp'); m.box(0.06, 0.085, 0.06, 0.01).at(0.2, 0.49, -r - 0.08);
}
function flagOn(m: M, c: string, x: number, y: number, z: number, h: number) { m.paint('#6b4526', 'wood'); m.cylinder(0.022, h).at(x, y + h / 2, z); m.paint('gold'); m.ball(0.04, 8).at(x, y + h, z); m.paint(c, 'cloth'); m.plate([[0, 0], [0.42, -0.1], [0, -0.22]], 0.02, 0).at(x + 0.02, y + h - 0.03, z) }
