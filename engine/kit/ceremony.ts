// The end of a cup, a match or a whole game: three steps, whoever earned them, a cup, everybody else beside them clapping. One picture for all who sit at this machine.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, guard } from '../core/errors'
import { Rng, yawOf } from '../core/math'
import type { Sculpture } from '../render/sculpt'
import type { WorldOptions } from '../world/world'
import { Furniture, scrap } from '../world/track/furniture'
import { landmark, type LandmarkKind } from '../world/track/landmarks'
import { STYLES } from '../world/track/style'
import { figure, lives, type Figure } from './figure'
import { inPlace, styled } from './race/hud'
import { mount, type RacerOptions, type Standing } from './race/race'
import { Vehicle } from './vehicle'
import { esc } from '../ui/ui'
import { shown as inWords, t as text } from '../ui/lines'

/** Somebody who takes part in a ceremony. What a cup gives fits as it is. */
export interface HonourOptions {
  name: string
  /** 1 is first. Default: by the order of the list; those with the same place share it. */
  place?: number
  /** Shown beside the place. */
  points?: number
  color?: string
  /** Somebody who sits at this machine: the last panel is about them. */
  player?: boolean
  /** Who stands there: a kind of creature ('crab'), { kind: 'crab', color: 'teal' }, a character of the library, a g.model, an entity or a function that gives one. */
  who?: Figure
  /** Or what they race with, as in g.race({ racers }): then they come with it. */
  racer?: RacerOptions
}
export interface CeremonyOptions {
  /** Who came where, the best first. */
  standings: (HonourOptions | Standing)[]
  /** What it was about: over the names, and in the last panel. */
  name?: string
  /** Who stands on the steps, for all at once: (one) => CAST[one.name]. Default: what each entry says in who or racer. */
  who?: (one: HonourOptions, index: number) => Figure | undefined
  /** Where it takes place: options for g.world, or a function that builds the place around [0, 0], which is seen from +Z. Default a meadow in the evening. */
  around?: WorldOptions | ((g: Game) => void)
  /** What is won. Default a golden cup, false none. */
  trophy?: Figure | false
  /** Runs at the end instead of the usual panel. */
  done?: () => void
}
interface Params extends CeremonyOptions { again: string; params: any }

declare module '../game' {
  interface Game {
    /** The podium, for a cup, a match or a whole game: g.ceremony({ name: 'Harbour Cup', standings: [{ name: 'Ada', who: 'crab', points: 30, player: true }, …] }). A scene of its own: third, second and first drop in, the others clap, then the last panel, whose "Again" starts the scene it was called from. */
    ceremony(o: CeremonyOptions): void
  }
}
export function installCeremony(g: Game) {
  g.ceremony = (o) => {
    check(o, 'CeremonyOptions', 'g.ceremony'); if (!Array.isArray(o?.standings) || !o.standings.length) fail('g.ceremony() needs to know who came where.', "Example: g.ceremony({ standings: [{ name: 'Ada', who: 'crab' }, { name: 'Bo', who: 'fox' }] }).")
    g.go('podium', { ...o, again: g.sceneName, params: g.sceneParams } satisfies Params)
  }
  g.builtin.podium = (g, p) => podium(g, p as Params)
}

/** Outlines of the figures on the steps. */
const DIGITS: [number, number][][] = [
  [[-0.12, 0.3], [0.08, 0.45], [0.08, -0.45], [-0.08, -0.45], [-0.08, 0.2], [-0.16, 0.16]], [[-0.26, 0.24], [-0.1, 0.45], [0.16, 0.42], [0.27, 0.2], [0, -0.28], [0.28, -0.28], [0.28, -0.45], [-0.28, -0.45], [-0.28, -0.32], [0.08, 0.16], [0.02, 0.28], [-0.1, 0.22]],
  [[-0.24, 0.45], [0.26, 0.45], [0.26, 0.32], [0.06, 0.08], [0.28, -0.1], [0.2, -0.4], [-0.1, -0.46], [-0.27, -0.28], [-0.12, -0.2], [0.08, -0.28], [0.1, -0.1], [-0.1, -0.02], [0.04, 0.3], [-0.24, 0.3]],
]
const TONES = ['#ffc83d', '#cfd6e2', '#d98b52'], CROWD = ['#e5262b', '#1f6fe5', '#ffc814', '#1fa850', '#ff7ab8', '#ffffff', '#7a35f0'], TRIM: [string, string, string] = ['#7a2fb0', '#f6ecd6', '#ffc23d']
interface Guest { e: Entity; s: HonourOptions; x: number; y: number; z: number; v?: Vehicle }

/** The scene. Seen from +Z; the first step is in the middle, the second to the left of the picture. */
function podium(g: Game, p: Params) {
  // One picture, whatever the game showed before.
  styled(); if (g.render.rigs.length > 1) g.render.split(1); for (const q of g.players) q.view = 0
  const list = (p.standings ?? []).map((s, i) => ({ ...s, place: s.place ?? i + 1 })) as (HonourOptions & Partial<Standing> & { place: number })[], F = new Furniture(g, { ...STYLES.asphalt, trim: TRIM }), rng = new Rng('podium'); g.scene.add(F.root); g.onEnd(() => scrap(F.root)); const name = inWords(p.name ?? text`Final`) /* the last of several rounds */
  let land: { clear(at: [number, number], r: number): unknown } | undefined; if (typeof p.around === 'function') guard('g.ceremony around', () => (p.around as (g: Game) => void)(g)); else land = g.world({ biome: 'meadow', size: 150, seed: 4, time: 'golden', paths: false, landmarks: false, flat: [{ at: [0, 0], r: 26 }], ...p.around } as WorldOptions); const base = g.groundAt(0, 0)

  // ---- who is there ----
  const guests: Guest[] = list.slice(0, 12).map((s, i) => {
    const own = p.who ? p.who(s, i) : s.who, ride = own === undefined && (s.racer || s.kind) ? { kind: s.kind, color: s.color, accent: s.accent, style: s.style || undefined, driver: s.driver, ...s.racer } as RacerOptions : undefined; if (ride && i > 2) return undefined
    if (ride) { const v = mount(g, ride, { kind: 'kart', color: ride.color, accent: ride.accent, style: ride.style, driver: 'racer', number: s.place, seed: s.name, at: new Vector3(0, base, 0), where: 'g.ceremony' }); v.name = s.name; v.held = true; return { e: v, v, s, x: 0, y: 0, z: 0 } }
    const e = figure(g, own ?? { seed: i * 7 + 3, ...(s.color ? { color: s.color } : {}) }, `g.ceremony → ${s.name}`, { pos: [0, base, 0], name: s.name, tall: i < 3 ? 1.75 : 1.5 }); const wide = (e as { radius?: number }).radius ?? 0; if (i < 3 && wide > 1.05) (e as { resize?(tall: number): void }).resize?.(1.75 * 1.05 / wide) // a crab is wider than a step
    return { e, s, x: 0, y: 0, z: 0 }
  }).filter((x) => x) as Guest[]
  const riding = guests.some((q) => q.v), W = riding ? 3.1 : 2, H = riding ? [1.6, 1.15, 0.8] : [1.35, 1, 0.74], X = [0, W + 0.3, -W - 0.3], top = guests.slice(0, 3), rest = guests.slice(3), floor = base + 0.24, k = W / 3.1
  // ---- the stage ----
  land?.clear([0, 0], 9 * k + 3.4)
  const R = g.physics.R; for (let i = 0; i < 3; i++) g.physics.addWorld(R.ColliderDesc.cuboid(W / 2, H[i] / 2, W * 0.55).setTranslation(X[i], floor + H[i] / 2, 0)); g.physics.addWorld(R.ColliderDesc.cylinder(0.12, 9 * k + 2).setTranslation(0, base + 0.12, 0))
  g.model((m) => {
    m.paint('#efe6d8', 'stone'); m.cylinder(9 * k + 2, 0.28, { top: 9 * k + 1.8, sides: 56 }).at(0, 0.1); m.paint('#a3243a', 'cloth'); m.box(1.7 * k + 0.6, 0.05, 9 * k + 1).at(0, 0.26, 4.5 * k + 0.8)
    X.forEach((x, i) => {
      m.paint('#f7f1e6', 'paint'); m.box(W, H[i], W * 1.1, 0.1).at(x, 0.24 + H[i] / 2); m.paint(TONES[i], i ? 'gloss' : 'gold'); m.box(W + 0.08, 0.14, W * 1.1 + 0.08, 0.05).at(x, 0.24 + H[i] - 0.05); m.box(W + 0.06, 0.1, W * 1.1 + 0.06, 0.04).at(x, 0.32)
      const h = (H[i] - 0.3) * 0.98; m.plate(DIGITS[i].map(([a, b]) => [a * h, b * h] as [number, number]), 0.07).at(x, 0.24 + H[i] / 2 - 0.02, W * 0.55 + 0.02)
    })
    // An arch of flags behind them, and two lights.
    m.both(() => { m.paint(TRIM[0], 'paint'); m.box(0.4, 5.4 * k + 1, 0.4, 0.06).at(W * 1.9, (5.4 * k + 1) / 2 + 0.2, -W * 0.95); m.paint('gold'); m.ball(0.26).at(W * 1.9, 5.4 * k + 1.4, -W * 0.95) })
    m.paint(TRIM[0], 'cloth'); m.plate([[-W * 1.9, 0], [W * 1.9, 0], [W * 1.9, 1.05 * k + 0.2], [0, 1.6 * k + 0.2], [-W * 1.9, 1.05 * k + 0.2]], 0.08).at(0, 4.2 * k + 0.6, -W * 0.95); m.paint(TRIM[2], 'gold'); m.box(W * 3.8, 0.09, 0.14, 0.03).at(0, 4.2 * k + 0.6, -W * 0.95)
    for (let i = 0; i < 13; i++) { m.paint(['#fff6e4', TRIM[2], '#e8436f'][i % 3], 'cloth'); m.plate([[-0.26, 0], [0.26, 0], [0, -0.52]], 0.04).at((i - 6) * W * 0.29, 4.16 * k + 0.6, -W * 0.93) }
  }).put({ pos: [0, base, 0], body: 'none' })
  g.light({ pos: [-W * 1.6, base + 5.5 * k + 1.5, W * 2.2], color: '#ffe2b8', power: 5, range: 24 }); g.light({ pos: [W * 1.6, base + 5 * k + 1.5, W * 2], color: '#ffc8d8', power: 2.6, range: 18 })
  // The cup stands beside the winner, on a column, and hides nobody.
  const cup = p.trophy === false ? undefined : p.trophy !== undefined ? figure(g, p.trophy, 'g.ceremony trophy', { pos: [0, base, 0] }) : trophy(g).put({ pos: [0, base, 0], body: 'none' }); if (cup) { cup.pos.set(X[0] + W * 0.5 + 0.02, floor + H[1] + 0.02, W * 0.55 + 0.5); cup._snap(); const at = cup.pos; g.model((m) => { m.paint('#f7f1e6', 'stone'); m.cylinder(0.3, H[1], { top: 0.26, sides: 20 }).at(0, H[1] / 2); m.paint(TRIM[2], 'gold'); m.cylinder(0.34, 0.07, { sides: 20 }).at(0, H[1]) }).put({ pos: [at.x, floor, at.z], body: 'none' }) }

  // ---- the public, and the sights around ----
  if (typeof p.around !== 'function') {
    const far = 9 * k + 13, stands = Array.from({ length: 7 }, (_, i) => { const a = -1.5 + i * 0.5; return { x: Math.sin(a) * far, y: base, z: -Math.cos(a) * far, yaw: yawOf(-Math.sin(a), Math.cos(a)) } }), crowd: { x: number; y: number; z: number; yaw: number; s: number; color: string }[] = []
    for (const s of stands) { land?.clear([s.x, s.z], 6.5); const x = Math.sin(s.yaw), z = Math.cos(s.yaw); for (let r = 0; r < 5; r++) for (let c = 0; c < 12; c++) if (rng.chance(0.82)) { const a = (c - 5.5) * 0.7, b = -r * 0.92 - 0.1; crowd.push({ x: s.x + x * b + z * a, y: base + 0.62 + r * 0.62, z: s.z + z * b - x * a, yaw: s.yaw + rng.range(-0.3, 0.3), s: rng.range(0.95, 1.15), color: rng.pick(CROWD) }) } }
    F.many(F.stand(), stands); F.many(F.person(), crowd, { mat: 'crowd', shadow: false }); F.many(F.flag(), Array.from({ length: 11 }, (_, i) => { const a = -2.4 + i * 0.48; return { x: Math.sin(a) * (far - 6), y: base, z: -Math.cos(a) * (far - 6), yaw: 0.5, color: TRIM[i % 3] } }), { mat: 'flag' })
    const turns = ([['wheel', -40, -58, '#e5262b'], ['balloon', 30, -62, '#1f8fe5'], ['cup', 4, -72, '#7a2fb0'], ['balloon', -66, -34, '#ffc814'], ['mill', 62, -40, '#1fa850']] as [LandmarkKind, number, number, string][]).map(([kind, x, z, c]) => landmark(F, kind, { x, y: g.groundAt(x, z), z, yaw: Math.atan2(-x, -z) }, c)).filter(Boolean); g.frame((dt) => { for (const m of turns) m!.rotateZ(dt * 0.25) })
  }

  // ---- how it goes ----
  const glad = (q: Guest, move: string) => { const e = (q.v ? q.v.rider : q.e) as any; if (!lives(e)) return; e.expression?.('joy'); const m = [move, 'cheer', 'clap', 'wave'].find((x) => e.can?.(x) ?? true); if (m && !q.v) guard('g.ceremony', () => { void e.play(m, { loop: true }) }) }
  top.forEach((q, i) => { q.x = X[i]; q.y = floor + H[i]; q.e.yaw = riding ? 0.35 - q.x * 0.09 : -q.x * 0.08; q.e.pos.set(q.x, q.y, 0); q.e._ob.visible = false; q.e._snap(); if (q.v) q.v.vel.set(0, 0, 0) })
  rest.forEach((q, i) => { const side = i % 2 ? -1 : 1, n = i >> 1; q.x = side * (W * 2.3 + 0.3 + n * 1.3); q.z = (n % 2) * 0.8 - 0.7; q.y = Math.max(g.groundAt(q.x, q.z), Math.hypot(q.x, q.z) < 9 * k + 1.7 ? floor : -1e9); q.e.pos.set(q.x, q.y, q.z); q.e.yaw = Math.atan2(-q.x * 0.7, 3 - q.z * 0.2); q.e._snap(); g.after(0.4 + i * 0.12, () => glad(q, 'clap')) })
  const sign = document.createElement('div'); sign.className = 'ui-rc ui-rc-show'; g.root.appendChild(sign); g.onEnd(() => sign.remove()); const say = (small: string, big: string) => { sign.innerHTML = `<div class="ui-rc-title"><small>${esc(small)}</small><b>${esc(big)}</b></div>` }, film = (on: boolean) => { (g as any).filming = on; g.emit('filming', on) }; film(true)
  const cheer = () => { for (const x of [-W * 1.7, W * 1.7]) g.fx('confetti', [x, base + 3, 1], { scale: 1.8 }) }, first = top.length - 1, EACH = 1.9, total = 0.4 + (first + 1) * EACH; const wide = 9 * k + 2.4; let shown = -1, t = 0, over = false
  // Third, second, first: each drops in with a word and a view of their own, then all of them are glad together.
  g.update((dt) => {
    t += dt; if (t > 0.8 && t < total && g.players.some((q) => !q.bot && q.input._any())) t = Math.max(t, total) // seen enough
    const n = Math.min(first, Math.floor((t - 0.4) / EACH)); while (shown < n) {
      const i = first - ++shown, q = top[i], at = q.s.place!; q.e._ob.visible = true; q.e.pos.y = q.y + (q.v ? 1.3 : 2.6); q.e._snap(); if (q.v) { q.v.vel.y = -3 } else void g.tween(q.e.pos, { y: q.y }, 0.38, { ease: 'in' }).then(() => { g.fx('land', [q.x, q.y, 0], { scale: 1.3 }) }); g.after(0.4, () => glad(q, i ? 'cheer' : 'dance'))
      g.camera.look([q.x * 1.22 - 1.5 * k, q.y + 1.45 * k + 0.1, 6.3 * k + 0.6], [q.x, q.y + 0.62 * k + (q.v ? 0 : 0.35), 0], 46); say(q.s.points === undefined ? inPlace(at) : `${inPlace(at)} · ${text.n(q.s.points, { one: '{count} point', other: '{count} points' })}`, inWords(q.s.name)); g.sfx(i ? 'applause' : 'cheer', { volume: i ? 0.5 : 0.9 }); if (!i) { cheer(); (g as any).music?.stinger?.('win'); g.fx('fireworks', [0, base + 7, -6]) }
    }
    if (t < total || over) return; over = true; const won = list.filter((s) => s.place === list[0].place); say(name, won.length > 1 ? text`${text.list(won.map((s) => inWords(s.name)))} share it!` /* they have the same number of points: the first place */ : list[0].player && !list.some((s, i) => i && s.player) ? text`You win!` /* the player, on the podium */ : text`${list[0].name} wins!`)
    g.camera.follow([0, base + 1.5 * k + 0.4, 0], { mode: 'orbit', distance: wide, pitch: 0.13, yaw: Math.PI - 0.5, spin: 0.1, fov: 46 }); cheer(); g.every(1.3, cheer); g.every(3.4, () => g.fx('fireworks', [g.range(-6, 6), base + 8, -8])); top.forEach((q, i) => { if (q.v) g.after(i * 0.28, () => g.every(i ? 1.7 : 1.15, () => { q.v!.jump(i ? 2.6 : 3.4); if (g.chance(0.3)) q.v!.emit('honk') })) })
    g.after(3.4, () => end())
  })
  // An upright screen sees all three steps from further away.
  g.frame(() => { if (over) g.camera.distance = wide * (g.render.height > g.render.width ? 1.55 : 1) })
  /** The last panel: about whoever sits here. Its button starts the game again, not this scene. */
  const end = () => {
    const here = list.filter((s) => s.player), me = here[0]; film(false); if (p.done) { sign.remove(); g.sceneName = p.again; g.sceneParams = p.params; p.done(); return } if (!me) return; sign.remove(); g.sceneName = p.again; g.sceneParams = p.params
    const scores = list.map((s) => ({ name: s.name, color: s.color, place: s.place, score: s.points, me: s.player, portrait: guests.find((q) => q.s === s)?.e })), nth = inPlace(me.place)
    if (here.length > 1) g.win({ title: here[1].place === me.place ? text`A draw!` : text`${me.name} wins!`, text: name, scores } as any); else if (me.place <= Math.min(3, Math.max(1, list.length - 1))) g.win({ title: me.place === 1 ? text`Champion!` /* won the cup */ : text`${nth} in the ${name}` /* came 3rd in the Sunny Cup */, scores, stars: 4 - me.place } as any); else g.lose({ title: text`${nth} in the ${name}`, text: list.length > 3 ? text`The top three stand on the podium.` : undefined, scores } as any)
  }
}
/** A golden cup with two handles. */
const trophy = (g: Game): Sculpture => g.model((m) => { m.paint('#3a2a22', 'wood'); m.cylinder(0.24, 0.14, { sides: 24 }).at(0, 0.07); m.paint('gold'); m.lathe([[0, 0.14], [0.19, 0.14], [0.17, 0.2], [0.06, 0.27], [0.055, 0.4], [0.12, 0.46], [0.24, 0.62], [0.28, 0.84], [0.29, 0.9], [0.25, 0.9], [0.22, 0.66], [0, 0.5]]); m.both(() => m.tube([[0.26, 0.82, 0], [0.42, 0.8, 0], [0.42, 0.6, 0], [0.22, 0.56, 0]], 0.03)); m.paint('#ffffff', 'gloss'); m.plate([[0, 0.12], [0.035, 0.04], [0.12, 0.035], [0.055, -0.02], [0.075, -0.1], [0, -0.055], [-0.075, -0.1], [-0.055, -0.02], [-0.12, 0.035], [-0.035, 0.04]], 0.03).at(0, 0.72, 0.27) })
