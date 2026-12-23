// Every blow has a cue before and after it: whoever is about to strike is heard, and pointed at while out of view; a hit shows on the side it came from. For looks and sound only.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { angleTo, clamp, fxRng, yawOf } from '../core/math'
import type { Character } from '../char/character'
import type { Player } from '../input/input'

/** What the creatures of horror sound like, and how high: a sound of the library if it is in the build. */
const VOICES: Record<string, [string, number]> = {
  real_gaunt: ['monster_growl_3', 0.95], real_brute: ['monster_growl_3', 0.7], real_wraith: ['monster_growl_3', 1.25], real_screamer: ['monster_scream_3', 1.1], real_crawler: ['creature_growl_small', 1], real_waif: ['creature_growl_small', 1.35], real_hound: ['dog_growl_2', 0.85],
  real_husk: ['zombie_attack_2', 0.95], real_frozen: ['zombie_attack_2', 0.8], real_drowned: ['zombie_attack_2', 0.7], real_mannequin: ['wood_creak', 1.5],
  real_stilt: ['skeleton_bones_rattle', 0.7], real_pall: ['cloth_flap', 0.55], real_yoke: ['zombie_attack_2', 1.1],
}
interface Arc { at: Vector3; by?: Entity; t: number; life: number; power: number; hit: boolean }
interface View { arcs: Arc[]; el?: HTMLElement; svg?: SVGSVGElement; paths: SVGPathElement[]; was: number[]; /** The head thrown to a side and back. */ side: number; nod: number }
/** Cries that are cut off after a while. */ let ending: { s: { stop(fade?: number): void }; t: number }[] = []
const views = new WeakMap<Player, View>(), viewOf = (p: Player) => { let v = views.get(p); if (!v) views.set(p, v = { arcs: [], paths: [], was: [], side: 0, nod: 0 }); return v }
const NS = 'http://www.w3.org/2000/svg', _v = new Vector3(), SHOWN = 4, LAYERS = 5
/** Eye level: what is behind is not seen. */
const level = (p: Player) => p.camera.mode === 'first' || p.camera.mode === 'third'
/** Which way something lies from where the camera looks: 0 ahead, positive to the left. */
const bearing = (p: Player, at: Vector3) => { const e = p.entity!; return angleTo(p.camera.yaw, yawOf(at.x - e.pos.x, at.z - e.pos.z)) }
const unseen = (p: Player, at: Vector3) => { const c = p.camera.three, e = c.matrixWorld.elements, x = at.x - c.position.x, y = at.y + 1 - c.position.y, z = at.z - c.position.z, far = -(x * e[8] + y * e[9] + z * e[10]), side = x * e[0] + y * e[1] + z * e[2]; return far < 0.05 || Math.abs(side) / far > Math.tan(c.fov * Math.PI / 360) * c.aspect * 0.94 }
const local = (g: Game, e: unknown) => g.players.find((p) => p.entity === e && p.local && !p.bot)

/** What it was made from, whatever the game calls it. */
const nameOf = (e: any): string => e.modelName ?? e.name ?? ''
/** Its cry: the creature's own voice, a moan of the dead, a growl of beasts; people have none. */
export function cry(g: Game, e: any): [string, number] | undefined {
  const own = VOICES[nameOf(e)]; if (own && g.assets.has('sfx', own[0])) return own
  if (own || /zombie|undead|ghoul|skeleton|mummy/.test(nameOf(e))) return ['moan', own ? 0.8 : 1.15]
  if (/wolf|bear|dog|hound|lion|beast|monster|demon|ogre|troll|orc|goblin/.test(nameOf(e)) || e._pose) return ['growl', clamp(1.7 / (e.height ?? 1.7), 0.75, 1.7)]
}
/** Somebody draws back for a blow, or aims. */
function before(g: Game, e: any, target: Entity | undefined, seconds: number, at?: Vector3) {
  const p = local(g, target); if (!p || !level(p) || !(seconds > 0.05)) return; const v = viewOf(p), first = p.camera.mode === 'first', from = at ?? e.pos, hidden = unseen(p, from), last = v.arcs.find((a) => a.by === e && !a.hit)
  if (last && last.t < 0.25) return; if (hidden) v.arcs.push({ at: _v.copy(from).clone(), by: e, t: 0, life: seconds + 0.12, power: 0.8, hit: false })
  // In third person one sees who is in front: only what comes from behind has to be heard.
  if (!first && !hidden) return; const c = cry(g, e), gun = e.gun && e.gun.o?.kind !== 'melee', loud = hidden ? 1.5 : 0.95
  const s = c ? g.sfx?.(c[0], { at: e, volume: loud, pitch: c[1], priority: 8 }) : gun ? g.sfx?.('draw_gun', { at: e, volume: loud * 0.8, pitch: 1.15, priority: 8 }) : e.actor || e.height ? g.sfx?.('swing_heavy', { at: e, volume: loud * 1.2, pitch: 0.7, priority: 8 }) : g.sfx?.('growl', { at: e, volume: loud * 0.6, pitch: 1.3, priority: 8 })
  if (c && s) ending.push({ s, t: seconds + 0.5 })
}
/** The blow has landed. */
function after(g: Game, p: Player, i: any) {
  const e = p.entity as Character; if (i.soft || !(i.amount > 0) || i.blocked) return; const v = viewOf(p), k = clamp(i.amount / Math.max(1, e.maxHp) * 2.4, 0.35, 1), by = i.from instanceof Entity ? i.from : undefined
  const at = by ? by.pos.clone() : i.dir ? e.pos.clone().addScaledVector(i.dir, -3) : i.point && Math.hypot(i.point.x - e.pos.x, i.point.z - e.pos.z) > 0.2 ? new Vector3().copy(i.point) : undefined
  v.arcs = v.arcs.filter((a) => a.hit || a.by !== by); const way = at && Math.hypot(at.x - e.pos.x, at.z - e.pos.z) > 0.15 ? bearing(p, at) : undefined
  if (way === undefined) { v.nod = Math.max(v.nod, k); v.arcs.push({ at: new Vector3(NaN, 0, 0), t: 0, life: 0.9, power: k, hit: true }) } // from below or from nowhere: all round
  else { v.side += Math.sin(way) * k; v.nod += (0.3 + 0.7 * Math.max(0, Math.cos(way))) * k; const same = v.arcs.find((a) => a.hit && a.by === by && by && a.t < 0.3); if (same) { same.t = 0; same.power = Math.min(1, same.power + k * 0.3) } else v.arcs.push({ at: at!, by, t: 0, life: 1.5, power: (0.55 + k * 0.45) * (p.camera.mode === 'first' || unseen(p, at!) ? 1 : 0.6), hit: true }) }
  if (p.camera.mode === 'first' && by) g.sfx?.(k > 0.55 ? 'hit_heavy' : 'hit', { at: [e.pos.x + (at!.x - e.pos.x) * 0.3, e.pos.y + 1.3, e.pos.z + (at!.z - e.pos.z) * 0.3], volume: 0.75 + k * 0.4 })
}
/** What breathes down one's neck: hunters are heard while they come, and more when they are behind. */
const breaths = new WeakMap<object, number>()
function stalk(g: Game, dt: number) {
  for (const b of g.ai?.brains ?? []) {
    if (!b.on || b.level !== 'alert' || !b.e.alive || b.busy) continue; const p = local(g, b.target); if (!p || p.camera.mode !== 'first' || !VOICES[nameOf(b.e)] && !/zombie/.test(nameOf(b.e))) continue; const d = b.e.dist(p.entity!), left = (breaths.get(b) ?? 0.6) - dt; if (left > 0 || d > 14) { breaths.set(b, left); continue }
    breaths.set(b, 2.4 + fxRng.next() * 2 + d * 0.08); const c = cry(g, b.e)!, s = g.sfx?.(c[0], { at: b.e, volume: unseen(p, b.e.pos) ? 0.6 : 0.34, pitch: c[1] * 0.78 }); if (s) ending.push({ s, t: 1.6 })
  }
}
/** @internal listens for a scene */
export function hearBlows(g: Game) {
  for (const p of g.players) { const v = views.get(p); if (v) { v.arcs = []; v.side = v.nod = 0 } }
  g.on('windup', (e: Entity, i: any) => before(g, e, i?.target, i?.seconds ?? 0.5, i?.at && i.r > 3 ? undefined : i?.at)); g.on('hurt', (e: Entity, i: any) => { const p = local(g, e); if (p) after(g, p, i) })
  // Whoever has no mind and strikes by the game's own rules is announced as well.
  ;(g as any)._strikes = (e: Entity, target: Entity | undefined, seconds: number) => { const T = target ?? g.players.map((p) => p.entity).filter((x): x is Entity => !!x?.alive).sort((a, b) => a.dist(e) - b.dist(e))[0]; if (T && T.dist(e) < 4 && !(T.team && T.team === e.team)) before(g, e, T, seconds) }
}
/** Moves the head of whoever was hit. Called when the camera has done its work. */
export function reel(g: Game, p: Player): { side: number; nod: number } | undefined { const v = views.get(p); return v && (Math.abs(v.side) > 0.004 || v.nod > 0.004) ? { side: v.side * (g.save.$shake ?? 1), nod: v.nod * (g.save.$shake ?? 1) } : undefined }
/** @internal */
export function showBlows(g: Game, dt: number) {
  if (dt) stalk(g, dt); if (ending.length) ending = ending.filter((x) => (x.t -= dt) > 0 || x.s.stop(0.4))
  for (const p of g.players) {
    const v = views.get(p); if (!v || !p.local || p.bot) continue; v.side *= Math.exp(-7 * dt); v.nod *= Math.exp(-8 * dt); for (const a of v.arcs) a.t += dt; v.arcs = v.arcs.filter((a) => a.t < a.life && (a.hit || a.by?.alive)); if (v.arcs.length > SHOWN) v.arcs.splice(0, v.arcs.length - SHOWN)
    if (!v.arcs.length && !v.was.some(Boolean)) continue; const r = g.render.views[g.render.rigs.indexOf(p.camera)] ?? { x: 0, y: 0, w: 1, h: 1 }, part = r.w <= 1.0001, W = (part ? g.root.clientWidth : 1) * r.w, H = (part ? g.root.clientHeight : 1) * r.h
    if (!v.el) { v.el = document.createElement('div'); v.el.className = 'g-blows'; v.el.innerHTML = `<i></i><svg xmlns="${NS}">${'<path/>'.repeat(SHOWN * LAYERS)}</svg>`; v.svg = v.el.querySelector('svg')!; v.paths = [...v.el.querySelectorAll('path')] } if (!v.el.isConnected) g.root.append(v.el)
    const S = v.el.style, box = `${W}|${H}`; S.left = `${part ? r.x * g.root.clientWidth : r.x}px`; S.top = `${part ? r.y * g.root.clientHeight : r.y}px`; if (v.el.dataset.box !== box) { v.el.dataset.box = box; S.width = `${W}px`; S.height = `${H}px`; v.svg!.setAttribute('viewBox', `0 0 ${W} ${H}`) }
    const show = g.over || !level(p) || g.filming ? 0 : 1; let round = 0
    for (let n = 0; n < SHOWN; n++) {
      const a = v.arcs[n], fade = !a ? 0 : show * (a.hit ? Math.min(1, (a.life - a.t) / (a.life * 0.65)) * a.power : clamp(a.t / 0.12) * clamp((a.life - a.t) / 0.1) * (0.45 + 0.55 * a.t / a.life)); if (a && isNaN(a.at.x)) { round = Math.max(round, fade); v.was[n] = fade; continue } if (!fade && !v.was[n]) continue; v.was[n] = fade
      if (a?.by?.alive && !a.hit) a.at.copy(a.by.pos); const to = a ? -bearing(p, a.at) : 0, wide = a?.hit ? 0.62 + 0.2 * a.power : 0.42, thick = Math.min(W, H) * (a?.hit ? 0.13 + 0.07 * a.power : 0.075)
      // One over the other, each narrower, they glow from the edge inwards without a filter, which phones would feel.
      for (let k = 0; k < LAYERS; k++) { const q = v.paths[n * LAYERS + k], in_ = (1 - k / LAYERS) ** 1.5; q.style.opacity = (fade * (0.13 + 0.09 * k) * (a?.hit ? 1.15 : 0.95)).toFixed(3); if (!a || !fade) continue; q.style.fill = a.hit ? '#b80f07' : '#ffd9a0'; q.setAttribute('d', arc(W, H, to, wide * (0.6 + 0.4 * in_), thick * in_)) }
    }
    (v.el.firstChild as HTMLElement).style.opacity = round.toFixed(2)
  }
}
/** A crescent along the edge of the picture, thickest in the middle. */
function arc(W: number, H: number, to: number, wide: number, thick: number) {
  const N = 14, X = W * 0.505, Y = H * 0.505; let out = '', back = ''
  for (let i = 0; i <= N; i++) { const f = i / N * 2 - 1, q = to + f * wide, s = Math.sin(q), c = Math.cos(q), t = thick * Math.cos(f * Math.PI / 2) ** 1.4; out += `${i ? 'L' : 'M'}${(W / 2 + s * X).toFixed(1)} ${(H / 2 - c * Y).toFixed(1)}`; back = `L${(W / 2 + s * (X - t)).toFixed(1)} ${(H / 2 - c * (Y - t)).toFixed(1)}` + back }
  return out + back + 'Z'
}
/** @internal */
export function clearBlows(g: Game) { ending = []; for (const p of g.players) { const v = views.get(p); v?.el?.remove(); views.delete(p) } }
