// What a shot does to a dark room and to whoever it hits, things one throws, and the still ones that move when nobody looks.
import { CanvasTexture, DodecahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, pickNamed } from '../core/errors'
import { angleTo, clamp, fxRng, noise2, yawOf } from '../core/math'
import { finishSculpt, Maker } from '../render/sculpt'
import { Character } from '../char/character'
import { woundOf } from '../char/throats'
import type { Lamp } from '../render/renderer'

export interface TossOptions {
  /** Default 'bottle': breaks. 'stone' and 'can' bounce and roll, 'flare' burns where it comes to rest. */ look?: 'bottle' | 'stone' | 'can' | 'flare'
  /** Metres per second. Default 13. */ speed?: number
  /** How far its landing is heard, in metres. Default 16 for a bottle, 10 for the others. */ noise?: number
  /** What it does to somebody it hits. Default 6. */ damage?: number
  /** Seconds a flare burns. Default 25. */ seconds?: number
  /** Runs where it first lands. */ land?: (at: Vector3) => void
}
declare module '../game' { interface Game { /** Throws something the way somebody looks: g.toss(hero, { look: 'bottle' }). It flies, breaks, bounces or burns, and hunters go and look where it fell. */ toss(who: Character, o?: TossOptions): Entity } }
const THINGS = { bottle: 16, stone: 10, can: 12, flare: 10 }
function thing(look: keyof typeof THINGS) {
  const m = new Maker(3); if (look === 'bottle') { m.paint('#3f5a34', 'gloss'); m.lathe([[0, 0], [0.036, 0.002], [0.038, 0.02], [0.038, 0.15], [0.03, 0.18], [0.014, 0.21], [0.013, 0.265], [0.016, 0.268], [0.016, 0.28], [0, 0.28]], 12); m.paint('#b9ab88', 'cloth'); m.cylinder(0.0388, 0.07).at(0, 0.09, 0) }
  else if (look === 'stone') { m.paint('#6d675d', 'stone'); m.rock(0.09, 0.07).at(0, 0, 0) }
  else if (look === 'can') { m.paint('#7c2a20', 'metal'); m.cylinder(0.034, 0.11).at(0, 0.055, 0) }
  else { m.paint('#b3261a', 'paint'); m.cylinder(0.013, 0.2).at(0, 0.1, 0); m.paint('#ffd0b0', 'glow'); m.cylinder(0.011, 0.02).at(0, 0.21, 0) }
  return finishSculpt(m, { fade: 0.05, vary: 0.05, shade: 0.8 }, 10)
}
interface Room { holes?: InstancedMesh; next: number; flash?: Lamp; left: number; peak: number; wounds: Map<Entity, Mesh[]>; still: Map<Entity, { pose: any; unseen: number; n: number; jerk: number }>; shapes?: { geo: DodecahedronGeometry; mats: Map<string, MeshStandardMaterial> } }
/** Where a body was opened: colour, glow, how dull. */
const RAW: Record<string, [string, string, number]> = { blood: ['#1c0204', '#000000', 0.3], wound_dark: ['#0b0202', '#000000', 0.35], wound_ice: ['#7d8d95', '#000000', 0.55], wound_ash: ['#0a0504', '#8a2206', 0.95], wound_dust: ['#12100d', '#000000', 1] }
const rooms = new WeakMap<Game, Room>(), roomOf = (g: Game) => { let r = rooms.get(g); if (!r) rooms.set(g, r = { next: 0, left: 0, peak: 0, wounds: new Map(), still: new Map() }); return r }
const _v = new Vector3(), _w = new Vector3()
/** Looks in which a shot in a room is an event and not a click. */
const dark = (g: Game) => !!g.ui?.grave
const real = (e: any) => e instanceof Character && /^real_/.test(e.modelName)

export function installDeeds(g: Game) {
  g.toss = (who, o = {}) => {
    check(o, 'TossOptions', 'g.toss'); const look = o.look ?? 'bottle'; pickNamed(THINGS, look, 'thing to throw', 'g.toss()'); const dir = who.aim.clone(), from = who.eyes.clone().addScaledVector(dir, 0.45).addScaledVector(who.right, 0.16), e = g.add(thing(look), { pos: from as any, body: 'dynamic', shape: look === 'stone' ? 'ball' : 'box', mass: 0.6, tag: 'tossed', name: look } as any)
    e.vel.copy(dir).multiplyScalar(o.speed ?? 13); e.vel.y += 2.4; e.body?.rb.setAngvel?.({ x: g.range(-9, 9), y: g.range(-4, 4), z: g.range(-9, 9) }, true); if (who.can('throw')) who.play('throw', { upper: 1, speed: 1.6 }); if ((who as unknown) instanceof Character) (who as any).reach(from.clone().addScaledVector(dir, 0.5), 'push'); g.sfx?.('whoosh', { at: who, volume: 0.4 })
    let down = false, lamp: Lamp | undefined; const born = g.time, land = (hit?: Entity) => {
      if (down) return; down = true; const at = e.pos.clone(); g.noise(at, o.noise ?? THINGS[look], who); o.land?.(at); if (hit && hit !== who && (hit as any).hurt && hit.hp > 0 && hit.hp < Infinity) hit.hurt(o.damage ?? 6, { from: who, point: at, push: 3, kind: 'throw' })
      if (look === 'bottle') { g.sfx?.('break_glass', { at }); g.shatter(e, { pieces: 16, force: 3.4, sfx: false, seconds: 6 }) } else g.sfx?.(look === 'can' ? 'impact_metal' : 'impact_stone', { at, volume: 0.8 }); if (look === 'flare') g.after(o.seconds ?? 25, () => { lamp?.remove(); g.tween(e.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.5); g.after(0.6, () => e.remove()) })
    }
    if (look === 'flare') { lamp = g.light({ on: e, pos: [0, 0.22, 0], color: '#ff4a2c', power: 1.1, range: 9, flicker: 0.4, glow: true } as any); const puff = g.every(0.16, () => { if (!e.alive || g.time - born > (o.seconds ?? 25)) { (puff as any)?.cancel?.(); return } g.fx?.('gun_smoke', e.pos, { scale: 0.8, dir: [0, 1, 0] } as any) }) }
    e.on('impact', (i: { other?: Entity } | undefined) => { if (g.time - born > 0.04) land(i?.other) }); g.after(3, () => land()); return e
  }
}
export function deedsStart(g: Game) {
  const R = roomOf(g); R.flash = undefined; R.left = 0; R.holes = undefined; R.next = 0; R.wounds.clear(); R.still.clear()
  g.on('bullet', (at: Vector3, n: Vector3) => hole(g, at, n))
  // A gun in the dark: what is left in it, and a point to aim with, unless the game shows its own.
  g.on('draw', (c: Character, gun: any) => {
    const p = c.player; if (!dark(g) || !p?.local || p.bot || p.camera.mode !== 'first' || !gun?.o || gun.o.kind === 'melee' || !isFinite(gun.o.mag)) return; const H = p.hud as any
    if (!H.items.has('ammo')) H.count('ammo', { value: () => c.gun?.o.kind === 'melee' ? 0 : c.gun?.loaded ?? 0, max: () => c.gun && isFinite(c.gun.spare) ? c.gun.spare : '', icon: 'ammo_box' }); if (!H.items.has('crosshair') && !H.aimed /* it may have said that it wants none */) H.crosshair('dot')
  })
  g.on('fire', (c: Character, gun: any) => {
    if (!gun?.o || gun.o.kind === 'melee') return; const o = gun.o, last = o.mag > 0 && gun.loaded === 0 && gun.spare <= 0, first = c.player?.local && !c.player.bot && c.player.camera.mode === 'first'
    if (last) c.emit('last_shot', gun); if (!dark(g) || o.color) return
    // For two frames the whole room is there, then the dark is darker.
    R.flash ??= g.light({ pos: [0, -50, 0], color: '#ffc987', power: 0, range: 32 }); R.flash._looks = true; R.flash.pos.copy(c.eyes).addScaledVector(c.aim, 0.9); R.flash.pos.y += 0.25; R.peak = (24 + 7 * Math.min(3, o.recoil)) * (last ? 1.4 : 1); R.left = last ? 0.13 : 0.075
    const p = R.flash.pos.clone().addScaledVector(c.aim, 0.1).setY(c.eyes.y - 0.12); g.fx?.('gun_smoke', p, { dir: c.aim, scale: 0.8 + o.recoil * 0.22 } as any); if (first) { c.player!.camera.shake(0.12 + 0.07 * Math.min(3, o.recoil)) }
    // Thunder: the same shot again, deep, out of the walls.
    const inside = isFinite((g as any).roofAt?.(c.pos) ?? Infinity), boom = typeof o.sfx === 'string' ? o.sfx : 'pistol'; g.sfx?.(boom, { at: c, volume: 0.55, pitch: 0.42 }); if (inside) { g.after(0.09, () => g.sfx?.(boom, { at: c, volume: 0.24, pitch: 0.5 })); g.after(0.24, () => g.sfx?.(boom, { at: c, volume: 0.1, pitch: 0.36 })) }
    if (last && first) { g.after(0.5, () => { g.sfx?.('gun_empty', { at: c, volume: 0.8 }) }); g.after(1.1, () => { if (g.assets.has('sfx', 'gasp')) g.sfx?.('gasp', { at: c, volume: 0.35 }) }) }
  })
  g.on('hurt', (e: Entity, i: any) => { if (real(e) && !i.soft && !i.blocked && i.amount > 0) wounded(g, e as Character, i) })
}
/** What a shot leaves behind would come a moment late, seen for the first time in the middle of a fight: it is made ready with the scene. */
export function deedsReady(g: Game) { const R = roomOf(g), later = [...(dark(g) ? [holesOf(R)] : []), ...(g.assets.names('model').some((n) => n.startsWith('real_')) ? [new Mesh(shapesOf(R).geo, rawOf(R, 'blood'))] : [])]; if (later.length) void g.prepare(() => later) }
const HOLES = 64, FRONT = new Vector3(0, 0, 1), _m = new Matrix4(), _q = new Quaternion()
/** A hole stays in the wall: dark in the middle, chipped plaster round it. */
function holesOf(R: Room) {
  if (!R.holes) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = 'rgba(196,186,166,.8)'; x.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = 17 + ((i * 7) % 5) * 2.6; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r) } x.fill(); const f = x.createRadialGradient(32, 32, 3, 32, 32, 15); f.addColorStop(0, '#050403'); f.addColorStop(0.55, '#0c0a08'); f.addColorStop(1, 'rgba(40,32,24,0)'); x.fillStyle = f; x.fillRect(0, 0, 64, 64)
    const h = R.holes = new InstancedMesh(new PlaneGeometry(0.115, 0.115), new MeshStandardMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), HOLES); h.count = 0; h.frustumCulled = false; h.receiveShadow = true; h.userData.noCollide = true; h.name = 'bullet holes'
  } return R.holes
}
function hole(g: Game, at: Vector3, n: Vector3) {
  if (!dark(g)) return; const R = roomOf(g), h = holesOf(R), i = R.next++ % HOLES; if (!h.parent) g.scene.add(h); const s = 0.8 + fxRng.next() * 0.5; _q.setFromUnitVectors(FRONT, n); h.setMatrixAt(i, _m.compose(_v.copy(at).addScaledVector(n, 0.006), _q, _w.set(s, s, s))); h.instanceMatrix.needsUpdate = true; h.count = Math.min(HOLES, R.next)
}
const shapesOf = (R: Room) => R.shapes ??= { geo: new DodecahedronGeometry(1, 1), mats: new Map() }
const rawOf = (R: Room, of: string) => { const S = shapesOf(R), [color, glow, rough] = RAW[of]; let m = S.mats.get(of); if (!m) S.mats.set(of, m = new MeshStandardMaterial({ color, roughness: rough, metalness: 0, emissive: glow })); return m }
/** Opened flesh where it was struck, a stumble, a limp, a cry. */
function wounded(g: Game, e: Character, i: any) {
  const R = roomOf(g), k = i.amount / Math.max(1, e.maxHp), left = e.hp / Math.max(1, e.maxHp), D = e.data as any, foe = !e.player
  if (foe && e.alive && i.kind !== 'fall') { // it is thrown off its step, and from a third of its health on drags a leg
    if (k > 0.14) { e.rooted = Math.max(e.rooted, Math.min(0.55, 0.2 + k)); if (i.from instanceof Entity) { const d = _v.copy(e.pos).sub(i.from.pos).setY(0).normalize(); e.push(d.multiplyScalar(Math.min(5, 1.6 + k * 7)).clone()) } }
    if (left < 0.36 && !D.$limps && e.maxHp < 400) { D.$limps = true; e.speed *= 0.72; e.sprintSpeed *= 0.72 }
  }
  const at = i.point as Vector3 | undefined; if (!at || i.kind === 'fall' || !g.ui) return; let list = R.wounds.get(e); if (!list) R.wounds.set(e, list = [])
  let bone: Object3D | undefined, near = 0.6; e._ob.updateMatrixWorld(); e._ob.traverse((n: any) => { if (!n.isBone || /finger|thumb|index|middle|ring|pinky|eye|jaw|toe/i.test(n.name)) return; const d = _w.setFromMatrixPosition(n.matrixWorld).distanceTo(at); if (d < near) { near = d; bone = n } }); if (!bone) return
  const m = new Mesh(shapesOf(R).geo, rawOf(R, woundOf(e.modelName, !!e.nerves?.beast))), s = 0.012 + Math.min(0.022, k * 0.05) + fxRng.next() * 0.006, bs = bone.getWorldScale(_v).x || 1
  bone.attach?.(m); const inner = _w.setFromMatrixPosition(bone.matrixWorld), q = at.clone().lerp(inner, Math.min(0.5, 0.035 / Math.max(0.05, near))); m.position.copy(bone.worldToLocal(q)); m.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), bone.worldToLocal(at.clone()).sub(bone.worldToLocal(inner.clone())).normalize()); m.scale.set(s * (0.8 + fxRng.next() * 0.7), s * (0.9 + fxRng.next() * 1.2), s * 0.4).divideScalar(bs); m.userData.noCollide = true; bone.add(m); list.push(m); if (list.length > 9) list.shift()!.removeFromParent()
}
const POSES: [string, number][] = [['scream', 0.42], ['lunge', 0.38], ['listen', 0.3], ['scared', 0.4], ['stalk', 0.25], ['cry', 0.5], ['lurch', 0.6], ['rush', 0.3], ['crouch', 0.5], ['angry', 0.45], ['fours_idle', 0.4], ['doll_idle', 0.5]]
/** Those that stand quite still: each caught in another moment, turned to the player once he has looked away. */
export function deedsTick(g: Game) {
  if (g.clock.tick % 3) return; const R = roomOf(g)
  for (const e of g.entities) {
    if (!(e instanceof Character) || !e.alive || e.player || !(e.rest === 'frozen' || e.rest === 'idle' && /^real_(frozen|mannequin)/.test(e.modelName)) || (e as any).brain || (e as any).nerves?.statue || e.pacing > 0.1) { const S = e instanceof Character && R.still.get(e); if (S && S.pose) { S.pose.ending = true; S.pose = undefined } continue }
    let S = R.still.get(e); if (!S) R.still.set(e, S = { pose: undefined, unseen: 0, n: e.id, jerk: 0 }); const A = (e as any).anim; if (!A?.play) continue
    const take = () => { const f = 'freeze_' + (1 + (S!.n * 7) % 10), fc = e.can(f) && (e as any).clip(f); if (fc) { S!.pose = A.play({ clip: fc, speed: 0, hold: true, fadeIn: 0.001, w: 1 }); return } for (let j = 0; j < POSES.length; j++) { const [name, at] = POSES[(S!.n * 5 + j) % POSES.length], clip = e.can(name) && (e as any).clip(name); if (clip) { S!.pose = A.play({ clip, t: clip.dur * at, speed: 0, hold: true, fadeIn: 0.001, w: 1 }); return } } }
    if (!A.actions.includes(S.pose) && !e.busy) take()
    let seen = false, by: Entity | undefined, d = 15; for (const p of g.players) { const c = p.entity; if (!c || p.bot) continue; const q = c.dist(e); if (q < d) { d = q; by = c } if (q < 26 && Math.abs(angleTo(p.input.yaw, yawOf(e.pos.x - c.pos.x, e.pos.z - c.pos.z))) < 1.05) seen = true }
    if (seen || !by) { S.unseen = 0; continue } S.unseen += 0.05; if (S.unseen > 0.5 && S.unseen < 0.56) { e.yaw = yawOf(by.pos.x - e.pos.x, by.pos.z - e.pos.z); if (d < 9) { S.n++; if (S.pose) S.pose.ending = true; take() } }
  }
}
export function deedsFrame(g: Game, dt: number) {
  const R = roomOf(g); if (R.flash) { if (R.left > 0) { R.left -= dt; R.flash.power = R.left > 0.04 ? R.peak : R.peak * clamp(R.left / 0.04) * 0.5 } else if (R.flash.power) R.flash.power = 0 }
  const cam = g.player?.camera; for (const [e, S] of R.still) { if (!e.alive || !cam) { R.still.delete(e); continue } const me = g.player!.entity; if (!me) continue; const a = Math.abs(angleTo(cam.yaw, yawOf(e.pos.x - me.pos.x, e.pos.z - me.pos.z))), M = (e as Character).model; S.jerk -= dt; if (a > 0.5 && a < 1 && S.jerk < -1.6 - (e.id % 5) * 0.4) S.jerk = 0.16; const k = S.jerk > 0 ? 1 : 0; M.rotation.z = k * noise2(g.time * 31, e.id) * 0.07; M.rotation.y = k * noise2(g.time * 27, e.id + 9) * 0.12 }
}
