// Being hurt and afraid: what pain, fear, poison and cold do to the eyes and ears, and how it looks to die. For looks and sound only.
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { fail, pickNamed } from '../core/errors'
import { clamp, noise2, Rng } from '../core/math'
import type { Character } from '../char/character'
import type { Player } from '../input/input'
import { eased } from './fair'
import { clearBlows, hearBlows, reel, showBlows } from './cues'

const KINDS = { fear: 1, poison: 1, cold: 1 }
export type DreadKind = keyof typeof KINDS
interface State { want: Record<DreadKind, number>; now: Record<DreadKind, number>; pain: number; /** Who hurt it last. */ by?: Entity; beat: number; breath: number; el?: HTMLElement; shown: string; fall?: { t: number; by?: Entity; yaw: number; from: number } }
const states = new WeakMap<Player, State>(), KEYS = ['vignette', 'saturation', 'rush', 'fringe', 'warmth', 'tintShift', 'exposure'] as const, _m = new Matrix4(), _q = new Quaternion(), _r = new Quaternion(), _v = new Vector3(), UP = new Vector3(0, 1, 0), FRONT = new Vector3(0, 0, 1), RIGHT = new Vector3(1, 0, 0)
const fresh = (): State => ({ want: { fear: 0, poison: 0, cold: 0 }, now: { fear: 0, poison: 0, cold: 0 }, pain: 0, beat: 0, breath: 0, shown: '' })
const CSS = '.geco-blows{position:absolute;pointer-events:none;z-index:5;overflow:hidden}.geco-blows b{position:absolute;left:0;top:0;opacity:0;will-change:transform,opacity;background:currentColor;-webkit-mask-image:radial-gradient(closest-side,#000,rgba(0,0,0,.32) 52%,transparent);mask-image:radial-gradient(closest-side,#000,rgba(0,0,0,.32) 52%,transparent)}.geco-blows i{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse 72% 72% at 50% 50%,transparent 58%,rgba(170,12,4,.5) 88%,rgba(150,8,2,.85) 104%)}.geco-dread{position:absolute;pointer-events:none;z-index:4;overflow:hidden}.geco-dread i{position:absolute;inset:0;opacity:0}.geco-dread .ui-p{background:radial-gradient(ellipse 72% 72% at 50% 50%,transparent 52%,rgba(96,4,2,.42) 82%,rgba(58,0,0,.88) 108%)}.geco-dread .ui-f{background:radial-gradient(ellipse 66% 66% at 50% 50%,transparent 40%,rgba(1,3,10,.5) 80%,rgba(1,3,10,.95) 108%)}.geco-dread .ui-v{background:radial-gradient(ellipse 72% 72% at 50% 50%,transparent 56%,rgba(44,72,8,.3) 86%,rgba(20,36,2,.82) 110%)}.geco-dread .ui-c{background-repeat:no-repeat;background-position:0 0,100% 0,100% 100%,0 100%;background-size:auto 58%}'
let ice: string | undefined
/** Frost that grows out of the four corners of the picture: needles with side needles, clear in the middle. Drawn once, when somebody first freezes. */
function frost() {
  if (ice) return ice; const N = 420, rng = new Rng('frost'), out: string[] = []
  for (let k = 0; k < 4; k++) {
    const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); if (!x) return ''; x.translate(N / 2, N / 2); x.rotate(k * Math.PI / 2); x.translate(-N / 2, -N / 2); x.lineCap = 'round'
    const needle = (px: number, py: number, a: number, l: number, w: number, deep: number) => { const n = Math.max(3, Math.round(l / 9)); for (let i = 0; i < n; i++) { const t = i / n, qx = px + Math.cos(a) * l / n, qy = py + Math.sin(a) * l / n; x.strokeStyle = `rgba(${206 + 40 * t | 0},${230 + 18 * t | 0},255,${(0.5 * (1 - t * 0.8) * (deep ? 0.75 : 1)).toFixed(3)})`; x.lineWidth = Math.max(0.5, w * (1 - t)); x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; if (deep < 2 && i > 0) for (const s of [-1, 1]) if (rng.chance(0.72)) needle(px, py, a + s * 1.047, l * (deep ? 0.2 : 0.17) * (1 - t) * rng.range(0.6, 1.2), w * 0.55, deep + 1) } }
    for (let i = 0; i < 58; i++) { const s = rng.next() ** 1.7 * 0.92, side = i % 2, far = 1 - s; needle(side ? s * N : 0, side ? 0 : s * N, side ? Math.PI / 2 - rng.range(-0.35, 0.6) : rng.range(-0.35, 0.6), N * (0.1 + 0.46 * far * rng.range(0.55, 1)), 2.4, 0) }
    out.push(`url(${c.toDataURL()})`)
  }
  return ice = out.join(',')
}
declare module '../game' {
  interface Game {
    /** Fear, poison or cold gets hold of a player: g.dread(0.7) darkens the edges, the heart pounds, the hands shake; g.dread(0) lets go. It stays until you change it and ends with the scene, with death and on the end screen. Low health shows by itself in first person. With game({ dread: true }) fear and music follow the hunters by themselves; g.dread.auto switches that while playing. */
    dread: ((amount: number, kind?: DreadKind, who?: Entity) => void) & { auto?: boolean }
  }
  interface GameConfig {
    /** Whether low health shows at the edges of the picture and is heard. Default: in first person and in the look 'horror'. */ pain?: boolean
    /** Fear and the music follow whoever hunts the players, by themselves: quiet while nobody does, tense while somebody looks for them, all out while they are seen. A game that calls g.music.mood itself keeps the music. Default: in scenes with g.guard. */ dread?: boolean
  }
}
export const dreadPlugin: Plugin = {
  name: 'dread', order: 8,
  install(g) {
    const style = document.createElement('style'); style.textContent = CSS; g.root.append(style); const base = new Map<string, [number, number]>(); (g as any)._dread = { base }
    g.dread = Object.assign((amount: number, kind: DreadKind = 'fear', who?: Entity) => {
      if (typeof amount !== 'number' || !isFinite(amount)) fail(`g.dread(${amount}) needs how strong it is.`, 'From 0 to 1: g.dread(0.6), g.dread(0.4, \'poison\'), and g.dread(0) to end it.'); pickNamed(KINDS, kind, 'kind of dread', 'g.dread()')
      for (const p of g.players) if (!p.bot && (!who || p.entity === who)) { let s = states.get(p); if (!s) states.set(p, s = fresh()); s.want[kind] = clamp(amount) }
    }, { auto: undefined })
  },
  sceneStart(g) {
    const F: Follow = (g as any)._follows ??= { of: new Map() }; F.wait = 0; F.of.clear(); F.theirs = false; F.said = -1; g.dread.auto = undefined
    if (!F.mood && g.music?.mood) { const own = F.mood = g.music.mood.bind(g.music); g.music.mood = (x: number, seconds?: number) => { F.theirs = true; own(x, seconds) } }
    clear(g); hearBlows(g); g.on('view', (rig: unknown) => { if (!g.replay?.playing) for (const p of g.players) if (p.local && !p.bot && p.camera === rig) stagger(g, p, states.get(p)) }); const calm = () => { for (const p of g.players) { const s = states.get(p); if (s) s.want = { fear: 0, poison: 0, cold: 0 } } }; g.on('win', calm); g.on('lose', calm)
    g.on('hurt', (e: Entity, i: any) => { const p = (e as Character).player; if (!p?.local || p.bot || !(i?.from instanceof Entity)) return; let s = states.get(p); if (!s) states.set(p, s = fresh()); s.by = i.from })
    g.on('death', (e: Entity, i: any) => { const p = (e as Character).player; if (!p?.local || p.bot) return; let s = states.get(p); if (!s) states.set(p, s = fresh()); s.want = { fear: 0, poison: 0, cold: 0 }; if (p.camera.mode === 'first') s.fall = { t: 0, by: i?.from instanceof Entity && i.from !== e ? i.from : undefined, yaw: p.camera.yaw, from: 0 } })
  },
  sceneEnd(g) { clear(g); clearBlows(g) },
  frame(g, dt) {
    follow(g, g.paused ? 0 : dt); const chased = (g as any)._follows.of as Map<Entity, number>, local = g.players.filter((p) => p.local && !p.bot), post = g.render.pipeline.post, sum = { vignette: 0, saturation: 0, rush: 0, fringe: 0, warmth: 0, tintShift: 0, exposure: 0 }; const over = g.over || !!(g as any).filming; if (g.paused) dt = 0; showBlows(g, dt); if (eased(g)) sum.exposure += 0.14 /* a softer try */
    for (let i = 0; i < local.length; i++) {
      const p = local[i], c = p.entity as Character | undefined; let s = states.get(p); if (!c && s?.el) { s.el.remove(); states.delete(p) } if (!c || (!s && c.hp >= c.maxHp && !c.hiding && !((chased.get(c) ?? 0) > 0.2))) continue; if (!s) states.set(p, s = fresh())
      const first = p.camera.mode === 'first', hurts = g.config.pain ?? (first || g.render.lookName === 'horror'), k = c.maxHp > 0 ? c.hp / c.maxHp : 1, want = hurts && c.alive && !over ? clamp((0.5 - k) / 0.42) : 0; s.pain += (want - s.pain) * (1 - Math.exp(-(want > s.pain ? 7 : 2.2) * dt)); if (Math.abs(s.pain) < 0.004 || over) s.pain = 0
      for (const q of ['fear', 'poison', 'cold'] as const) { const aim = q === 'fear' && !over && c.alive ? Math.max(s.want.fear, (hurts ? 0.8 : 0.4) * clamp(((chased.get(c) ?? 0) - 0.2) / 0.8)) : s.want[q]; s.now[q] += (aim - s.now[q]) * (1 - Math.exp(-(g.over ? 5 : 2) * dt)); if (s.now[q] < 0.004) s.now[q] = 0 }
      const { fear, poison, cold } = s.now, stress = Math.max(s.pain, fear * 0.9), T = g.time; let pulse = 0
      if (stress > 0.12 && c.alive && dt) { const gap = 1.05 - stress * 0.5; s.beat += dt; if (s.beat > gap) { s.beat = 0; g.sfx?.('heartbeat', { volume: 0.16 + stress * 0.42 }) } pulse = Math.exp(-s.beat * 7) * stress }
      if (c.alive && dt && (s.pain > 0.45 || fear > 0.55 || cold > 0.5)) { s.breath += dt; if (s.breath > 3.6 - stress) { s.breath = 0; if (g.assets.has('sfx', 'gasp')) g.sfx?.('gasp', { volume: 0.1 + stress * 0.16, pitch: 0.82 + noise2(T, 2) * 0.05 } as any) } }
      if (!i && c.hiding) sum.exposure += 0.12 /* the eyes get used to the dark */
      if (!i) { sum.vignette += fear * 0.25; sum.saturation -= s.pain * 0.5 + fear * 0.15 + cold * 0.12; sum.rush += s.pain * 0.32 + fear * 0.22 + poison * 0.4 + pulse * 0.2; sum.fringe += poison * 0.6 + pulse * 0.35; sum.warmth -= cold * 0.3; sum.tintShift -= poison * 0.22 }
      const view = g.render.views[g.render.rigs.indexOf(p.camera)] ?? { x: 0, y: 0, w: 1, h: 1 }, on = [s.pain * (0.62 + pulse * 0.5), fear * (0.58 + pulse * 0.25), poison * (0.75 + 0.2 * Math.sin(T * 2.1)), cold * 0.9].map((x) => clamp(x).toFixed(2)), key = on.join() + view.x + view.y + view.w + view.h
      if (key !== s.shown && (s.el || on.some((x) => +x > 0))) { if (!s.el) { s.el = document.createElement('div'); s.el.className = 'geco-dread'; s.el.innerHTML = '<i class="ui-p"></i><i class="ui-f"></i><i class="ui-v"></i><i class="ui-c"></i>'; g.root.append(s.el) } s.shown = key; const S = s.el.style, pc = (x: number) => (x > 1.0001 ? `${x}px` : `${x * 100}%`); S.left = pc(view.x); S.top = pc(view.y); S.width = pc(view.w); S.height = pc(view.h); if (+on[3] > 0) { const I = (s.el.children[3] as HTMLElement).style; if (!I.backgroundImage) I.backgroundImage = frost() } on.forEach((x, j) => { (s!.el!.children[j] as HTMLElement).style.opacity = x }) }
      if (s.fall) { if (c.alive) s.fall = undefined; else if (first) { s.fall.t += dt; const down = clamp(s.fall.t / 0.62) ** 2; sum.vignette += 0.35 * down; sum.saturation -= 0.45 * down } }
    }
    // Added to what the look has set, never written over it.
    const base: Map<string, [number, number]> = (g as any)._dread.base; for (const k of KEYS) { let b = base.get(k); if (!b) { if (!sum[k]) continue; base.set(k, b = [post[k], NaN]) } if (post[k] !== b[1]) b[0] = post[k]; post[k] = b[1] = b[0] + sum[k]; if (!sum[k]) base.delete(k) }
  },
}
// ---- fear and music that follow the hunters ----
interface Follow { wait: number; /** How much each player is hunted now. */ of: Map<Entity, number>; mood?: (x: number, seconds?: number) => void; /** The game leads the music itself. */ theirs: boolean; said: number }
/** How much somebody is hunted, 0 to 1: who is after them, whether they are seen, how near that is. */
export function hunted(g: Game, me: Entity): number {
  const A = g.ai?.alarms.get(''), stage = A?.guards.length ? { calm: 0, caution: 0.25, search: 0.5, alert: 0.75 }[A.level] : 0; let most = stage
  for (const b of g.ai?.brains ?? []) {
    if (!b.on || !b.e.alive || b.asleep > 0 || b.def.peaceful || !b.hostile(me)) continue; const near = clamp(1 - b.e.dist(me) / 24), mine = b.target === me
    most = Math.max(most, b.level === 'alert' ? (mine ? 0.72 : 0.5) + 0.28 * near : b.level === 'lost' ? 0.42 + 0.25 * near : b.level === 'suspicious' ? 0.26 + 0.28 * near : 0.2 * near ** 2)
  } return Math.min(1, most)
}
function follow(g: Game, dt: number) {
  const F: Follow = (g as any)._follows; if (!F || (F.wait -= dt) > 0) return; F.wait = 0.2; const on = g.dread.auto ?? g.config.dread ?? !!g.ai?.brains.some((b) => b.keen); let most = 0; F.of.clear(); if (!on && F.said < 0 || g.over || g.demo) return
  if (on) for (const p of g.players) if (p.local && !p.bot && p.entity?.alive) { const k = hunted(g, p.entity); F.of.set(p.entity, k); most = Math.max(most, k) }
  const mood = 0.12 + 0.88 * most; if (!F.theirs && F.mood && Math.abs(mood - F.said) > 0.05) { F.said = mood; F.mood(mood) }
}
/** Moves the eye itself, when the camera has done its work: leaning, reeling, falling. */
function stagger(g: Game, p: Player, s: State | undefined) {
  const c = p.entity as Character | undefined; if (!c || p.camera.mode !== 'first') return; const T = g.time, first = true, poison = s?.now.poison ?? 0, fear = s?.now.fear ?? 0, pain = s?.pain ?? 0
  const eye = p.camera.three; if (first && c.alive && !p.camera.inShot) { const sick = poison * 0.05 + fear * 0.008 + pain * 0.012; if (sick > 0.0005) { eye.quaternion.multiply(_q.setFromAxisAngle(FRONT, Math.sin(T * 0.9) * sick)); eye.updateMatrixWorld() } const hit = reel(g, p); if (hit) { eye.quaternion.multiply(_q.setFromAxisAngle(FRONT, clamp(hit.side, -1, 1) * 0.085)).multiply(_q.setFromAxisAngle(RIGHT, -Math.min(1, hit.nod) * 0.045)); eye.updateMatrixWorld() } const L = c.peek ?? 0; if (Math.abs(L) > 0.002) { eye.position.add(_v.set(-Math.cos(p.camera.yaw), 0, Math.sin(p.camera.yaw)).multiplyScalar(L * 0.42)); eye.quaternion.multiply(_q.setFromAxisAngle(FRONT, -L * 0.17)); eye.updateMatrixWorld() } }
  // Dying: the knees give way, the head hits the floor and turns to whoever did it.
  const f = s?.fall; if (f && first && !c.alive) {
    const down = clamp(f.t / 0.62) ** 2, hop = f.t > 0.62 ? Math.max(0, Math.sin(Math.min(1, (f.t - 0.62) / 0.24) * Math.PI)) * 0.05 : 0, floor = c.pos.y + 0.2, turn = f.by?.alive !== undefined ? clamp((f.t - 0.7) / 0.9) : 0, soft = turn * turn * (3 - 2 * turn); eye.position.y = Math.max(floor, eye.position.y + (floor - eye.position.y) * down) + hop
    _q.setFromAxisAngle(FRONT, 1.05 * down).premultiply(eye.quaternion); if (f.by) { const b = f.by as any; _m.lookAt(eye.position, _v.set(b.pos.x, b.pos.y + (b.height ?? 1.7) * 0.8, b.pos.z), UP); _r.setFromRotationMatrix(_m).multiply(new Quaternion().setFromAxisAngle(FRONT, 0.62)); _q.slerp(_r, soft) } eye.quaternion.copy(_q); eye.updateMatrixWorld();
  }
}
/** Nothing of it outlives a scene. */
function clear(g: Game) { const base: Map<string, [number, number]> = (g as any)._dread.base, post = g.render.pipeline.post; for (const k of KEYS) { const b = base.get(k); if (b && post[k] === b[1]) post[k] = b[0] } base.clear(); for (const p of g.players) { states.get(p)?.el?.remove(); states.delete(p) } }
/** Is somebody lying on the floor and looking at their killer? */
export const fallen = (g: Game) => { for (const p of g.players) { const c = p.entity; if (p.local && !p.bot && c && !c.alive && p.camera.mode === 'first') return { by: (states.get(p)?.by ?? undefined) as Entity | undefined } } return undefined }
