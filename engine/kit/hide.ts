// Places to hide in: step in, look out through the slats, hold your breath. Whoever hunts you loses sight, unless it saw you go in.
import { Box3, Matrix4, Object3D, Quaternion, Vector3, type Mesh } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed } from '../core/errors'
import { wallNear } from './devices'
import { angleTo, clamp, toVec, wrapAngle, yawOf, type Place } from '../core/math'
import { visit } from '../core/save'
import { finishSculpt, Maker } from '../render/sculpt'
import type { CameraRig } from '../render/camera'
import { Character } from '../char/character'
import { INTO, OUT, Shell, type Inside } from './inside'
import { t as text } from '../ui/lines'

const LOOKS = { locker: { size: [0.72, 2.02, 0.66], eye: 1.52, turn: 0.6, down: 0.4 }, closet: { size: [1.1, 2.05, 0.62], eye: 1.52, turn: 0.6, down: 0.4 }, bed: { size: [1.06, 0.62, 2.05], eye: 0.21, turn: 0.75, down: 0.16 }, crate: { size: [1.15, 1.12, 1.15], eye: 0.84, turn: 0.6, down: 0.3 } } as const
export interface HideOptions {
  /** Where it stands. Without rot it steps back to the nearest free wall of the room. With an entity as model: where that is. */ at?: Place
  /** What one sees from inside. Default 'locker'; with your own model what its name and shape suggest. */ look?: Inside
  /** Which way its front faces, in radians. If a wall is there, one looks out to the freest side. */ rot?: number
  /** Your own thing to hide in, instead of a built one: the name of a library model, or an entity. */ model?: Entity | string
  color?: string
  /** Seconds one can hold the breath with sprint. Default 7. */ breath?: number
  /** Default 'Hide'. */ label?: string
}
/** A place to hide in. */
export interface Hideout { /** The thing itself. */ entity: Entity; /** Who is inside. */ who?: Character; /** What is left of the breath, 0..1. */ breath: number; /** Lets whoever is inside out. */ leave(): void; /** @internal Where whoever is inside came from, and whether their torch was on. */ _from: { pos: Vector3; lit: boolean }; /** @internal Out at once, without a sound: they are put somewhere else. */ _lift(): void; /** @internal Somebody opens it from outside. */ _find(by?: Entity): void }
declare module '../char/character' { interface Character { /** Leaning round a corner, -1 left to 1 right. The actions lean_left and lean_right do it. */ peek: number } }
declare module '../game' { interface Game { /** Puts down something to hide in: g.hide({ at: [3, 4], look: 'locker', rot: Math.PI }), or makes your own thing one: g.hide({ model: wardrobe }). Interact gets in and out; one looks out through slats, gaps or from under the bed. Creatures neither see nor find you, unless one saw you step in, or stands right before it and hears you breathe: holding sprint holds the breath. Needs the action interact. */ hide(o: HideOptions): Hideout } }
function build(look: keyof typeof LOOKS, color?: string): Object3D {
  const m = new Maker(8), [w, h, d] = LOOKS[look].size; if (look === 'closet') {
    m.paint(color ?? '#4a3322', 'wood'); m.both(() => m.box(0.035, h, d, 0.006).at(w / 2 - 0.017, h / 2, 0)); m.box(w, h - 0.02, 0.02, 0.004).at(0, h / 2, -d / 2 + 0.01); m.box(w + 0.08, 0.06, d + 0.06, 0.012).at(0, h, 0.01); m.box(w, 0.1, d, 0.008).at(0, 0.05, 0); const z = d / 2, q = w / 2 - 0.022
    m.both((s = 1) => m.part(s > 0 ? 'door' : 'door2', [s * q, 0, z], () => { m.both(() => m.box(0.07, h - 0.16, 0.026, 0.005).at(q / 2 - 0.037, 0, 0)).at(s * q / 2, h / 2 + 0.03, z); for (const [y, t] of [[0.15, 0.1], [1.02, 0.09], [h - 0.1, 0.1]]) m.box(q - 0.1, t, 0.026, 0.005).at(s * q / 2, y, z); m.box(q - 0.12, 0.8, 0.012, 0.003).at(s * q / 2, 0.58, z - 0.004); m.row(13, 0.066, () => m.box(q - 0.12, 0.05, 0.007, 0.001).turn(0.75), 'y').at(s * q / 2, 1.49, z) })); m.paint('#8a7446', 'metal'); m.both(() => m.cylinder(0.014, 0.03).turn(Math.PI / 2).at(0.045, 1.02, z + 0.026)); return finishSculpt(m, { fade: 0.14, vary: 0.1, shade: 0.75 }, 14)
  }
  if (look === 'locker') { // open inside, so that one looks out through its own slats
    m.paint(color ?? '#303b37', 'matte'); m.both(() => m.box(0.02, h, d, 0.004).at(w / 2, h / 2, 0)); m.box(w, h, 0.02, 0.004).at(0, h / 2, -d / 2); m.box(w, 0.02, d, 0.004).at(0, h, 0); m.box(w, 0.06, d, 0.004).at(0, 0.03, 0); const z = d / 2
    m.part('door', [w / 2 - 0.01, 0, z], () => { m.both(() => m.box(0.13, h - 0.08, 0.018, 0.004).at(w / 2 - 0.075, h / 2 + 0.02, z)); m.box(w - 0.28, 1.28, 0.018, 0.004).at(0, 0.7, z); m.box(w - 0.28, 0.2, 0.018, 0.004).at(0, h - 0.12, z); m.row(9, 0.056, () => m.box(w - 0.27, 0.03, 0.006, 0.001).turn(0.75), 'y').at(0, 1.6, z); m.paint('#8f948f', 'metal'); m.box(0.02, 0.11, 0.03, 0.005).at(-w / 2 + 0.17, 1.12, z + 0.02); m.paint('#c9c5b4', 'paint'); m.box(0.1, 0.05, 0.004, 0.001).at(0, h - 0.12, z + 0.011) }); return finishSculpt(m, { fade: 0.12, vary: 0.05, shade: 0.7 }, 14)
  }
  if (look === 'bed') { m.paint('#6e726e', 'metal'); m.both(() => { m.cylinder(0.02, 0.95).at(w / 2 - 0.03, 0.475, -d / 2 + 0.03); m.cylinder(0.02, 0.62).at(w / 2 - 0.03, 0.31, d / 2 - 0.03); m.box(0.03, 0.05, d - 0.08, 0.006).at(w / 2 - 0.03, 0.42, 0) }); m.row(5, 0.2, () => m.cylinder(0.009, 0.42).at(0, 0, 0), 'x').at(0, 0.72, -d / 2 + 0.03); for (const y of [0.93, 0.5]) m.cylinder(0.014, w - 0.06).turn(0, 0, Math.PI / 2).at(0, y, -d / 2 + 0.03); m.paint('#b7ad97', 'cloth'); m.box(w - 0.08, 0.15, d - 0.08, 0.05).at(0, 0.52, 0); m.paint(color ?? '#5b6656', 'cloth'); m.box(w + 0.02, 0.1, d * 0.6, 0.045).turn(0, 0.03).at(0.01, 0.575, 0.3); m.box(0.02, 0.24, d * 0.5, 0.01).turn(0, 0, 0.06).at(w / 2 + 0.012, 0.47, 0.32); m.paint('#d3cab6', 'cloth'); m.box(0.62, 0.12, 0.36, 0.055).turn(0.1, 0.2).at(0.04, 0.65, -0.72); return finishSculpt(m, { fade: 0.1, vary: 0.07, shade: 0.8 }, 14) }
  m.paint(color ?? '#7b5b38', 'wood'); for (const y of [0.09, 0.27, 0.45, 0.63, 0.96]) { m.both(() => m.box(0.03, 0.15, d, 0.006).at(w / 2, y, 0)); for (const s of [-1, 1]) m.box(w, 0.15, 0.03, 0.006).at(0, y, s * d / 2) } m.row(6, w / 6, () => m.box(w / 6 - 0.012, 0.03, d, 0.005), 'x').at(0, h, 0); for (const s of [-1, 1]) m.both(() => m.box(0.07, h, 0.07, 0.008).at(w / 2, h / 2, s * d / 2)); return finishSculpt(m, { fade: 0.14, vary: 0.12, shade: 0.75 }, 14)
}
/** How far it is from the middle of a thing to its side, that way. */
const reachOf = (b: Box3, a: number) => { const s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a)); return Math.min(s > 1e-3 ? (b.max.x - b.min.x) / 2 / s : 9, c > 1e-3 ? (b.max.z - b.min.z) / 2 / c : 9) }
/** Its box as it stands turned to the front. */
function boxOf(e: Entity, or: readonly number[]) { const b = new Box3(), one = new Box3(), inv = new Matrix4(), m = new Matrix4(); e._ob.updateMatrixWorld(true); const k = e._ob.getWorldScale(new Vector3()); inv.makeScale(k.x, k.y, k.z).multiply(m.copy(e._ob.matrixWorld).invert()); e._ob.traverse((n) => { const x = n as Mesh; if (!x.isMesh || /_lod\d$/.test(x.name)) return; if (!x.geometry.boundingBox) x.geometry.computeBoundingBox(); one.copy(x.geometry.boundingBox!).applyMatrix4(m.multiplyMatrices(inv, x.matrixWorld)); b.union(one) }); if (b.isEmpty() || b.max.y - b.min.y < 0.2) b.set(new Vector3(-or[0] / 2, 0, -or[2] / 2), new Vector3(or[0] / 2, or[1], or[2] / 2)); return b }
/** What it is, by its name and its shape. */
const guess = (e: Entity, b: Box3): Inside => { const n = `${(e as any).modelName ?? ''} ${e.name ?? ''}`.toLowerCase(), h = b.max.y - b.min.y; return /bed|bunk|couch|sofa|table|desk|gurney|stretcher|cot\b/.test(n) || h < 0.75 ? 'bed' : /locker|fridge|freezer|metal|steel/.test(n) ? 'locker' : /crate|chest|barrel|bin|trunk/.test(n) || h < 1.35 ? 'crate' : 'closet' }
interface Out { c: Character; shell?: Shell; rig?: CameraRig; mid: Vector3; at: Vector3; yaw: number; hold: number; doors: Object3D[]; since: number; left: number; torn: boolean; /** Taken out of the picture at once. */ gone?: boolean; from: { at: Vector3; turn: Quaternion } }
export const hidePlugin: Plugin = {
  name: 'hide', order: 9,
  install(g) {
    const outs: Out[] = (g as any)._hidden = []
    g.hide = (given) => {
      let o = given
      check(o, 'HideOptions', 'g.hide'); if (o.look) pickNamed(LOOKS, o.look, 'hiding place', 'g.hide()'); if (!o.at && !(o.model instanceof Entity)) fail('g.hide() was not told where.', "Example: g.hide({ at: [3, 4], look: 'closet' }), or g.hide({ model: wardrobe }) for a thing that stands there already.")
      if (o.rot === undefined && !o.model) { const w = wallNear(g, toVec(o.at!, new Vector3(), (x, z) => g.groundAt(x, z), 'g.hide at'), LOOKS[o.look ?? 'locker'].size as any); if (w) o = { ...o, at: [w.pos.x, w.pos.y, w.pos.z], rot: w.rot } }
      const own = o.model instanceof Entity ? o.model : typeof o.model === 'string' ? g.prop(o.model, { pos: o.at, rot: o.rot ?? 0 } as any) as unknown as Entity : undefined, first = o.look ?? 'locker', e = own ?? g.add(build(first, o.color), { pos: o.at as any, rot: o.rot ?? 0, body: 'static', shape: 'box', tag: 'hideout', name: first, data: { $at: LOOKS[first].size[0] } }), box = boxOf(e, LOOKS[first].size), look = o.look ?? (own ? guess(own, box) : first), L = LOOKS[look], bed = look === 'bed'; (e.data as any).$inside = look
      const mid = new Vector3(), tall = box.max.y - box.min.y, eyes = Math.min(L.eye, tall * (bed ? 0.42 : 0.84)), H: Hideout & { seen: number } = { entity: e, breath: 1, seen: 0, leave: () => leave(), _from: { pos: new Vector3(), lit: false }, _lift: () => leave(false, true), _find: (by) => found(by) }, was = H._from.pos, at = new Vector3(), _d = new Vector3(); let wait = 0, air = 0, near = 0, yaw = 0, eye = 0, limp: Out | undefined; e.data.$hideout = H
      // Out through its front; if that is walled up, the side one came from, or the freest one.
      const way = (from: Vector3) => {
        mid.set((box.min.x + box.max.x) / 2, 0, (box.min.z + box.max.z) / 2).applyAxisAngle(_up, e.yaw).add(e.pos); mid.y = e.pos.y + box.min.y; at.copy(mid).setY(mid.y + eyes); const came = yawOf(from.x - mid.x, from.z - mid.z)
        const free = (a: number) => { const r = reachOf(box, a - e.yaw), d = g.physics.ray(at, _d.set(Math.sin(a), 0, Math.cos(a)), { max: r + 5, ignore: [e, ...(H.who ? [H.who] : [])] })?.dist ?? r + 5; return d - r }
        let best = e.yaw, most = -1; if (!bed && free(e.yaw) > 1.6) most = 99; for (let i = 0; i < 8 && most < 99; i++) { if (bed && i % 2) continue; const a = e.yaw + i * Math.PI / 4, f = free(a) - Math.abs(angleTo(came, a)) * 0.9; if (f > most || !i) { most = f; best = a } }
        yaw = wrapAngle(best); const r = reachOf(box, yaw - e.yaw) + 0.05; at.x += Math.sin(yaw) * r; at.z += Math.cos(yaw) * r
      }
      const leave = (torn = false, lifted = false) => { const c = H.who; if (!c) return; H.who = undefined; wait = OUT; c.hiding = undefined; c.steers = true; c.eye = eye; c.visible = true; c.pos.copy(was); c._snap?.(); const t = g.torches.get(c); if (t && H._from.lit) t.on = true; if (limp) { limp.left = lifted ? -1 : g.time; limp.torn = torn; limp.gone = lifted; limp = undefined } if (!lifted) g.sfx?.(bed ? 'cloth_flap' : look === 'locker' ? 'door_metal_2' : 'door_open', { at: e, volume: torn ? 0.9 : 0.4 }); c.emit('hide', { inside: false, place: e }) }
      const found = (by?: Entity) => { const c = H.who; if (!c) return; leave(true); c.player?.camera.shake?.(0.7); c.emit('found', by) }
      g.use(e, { label: o.label ?? text`Hide` /* button: somebody gets into a locker or under a bed, max 14 */, r: 2, when: (w) => !H.who && wait <= 0 && !w.hiding, run: (c: Character) => {
        // Whoever looks on from near by is not fooled. Guards come and open it themselves.
        H.seen = g.ai?.brains.some((b) => b.on && !b.keen && b.e.alive && b.sees && b.target === c && b.e.dist(c) < 9) ? 1.8 : 0
        H.who = c; way(c.pos); c.hiding = e; c.steers = false; was.copy(c.pos); eye = c.eye; H.breath = 1; wait = INTO; air = 2.6; near = 0; c.vel.set(0, 0, 0); c.aiming = 0; if (c.gun) c.gun.reloading = 0; const t = g.torches.get(c); H._from.lit = !!t?.on; if (t) t.on = false
        const cam = c.player?.camera; c.yaw = yaw; if (cam && (cam.mode === 'first' || cam.mode === 'third')) { cam.yaw = yaw; cam.pitch = 0 } outs.push(limp = { c, mid: mid.clone().setY(at.y), at: at.clone(), yaw, hold: 0, doors: ['door', 'door2'].map((n) => e._ob.getObjectByName(n)!).filter((n) => n && !own), since: g.time, left: -1, torn: false, from: { at: cam?.three.position.clone() ?? new Vector3(), turn: cam?.three.quaternion.clone() ?? new Quaternion() } /* only its picture asks for these */ })
        if (c.player?.local && !c.player.bot && g.inputs.index.has('sprint') && !visit(g).$breath && g.ai?.brains.length) { visit(g).$breath = true; void c.player.hud.hint(text`Hold [sprint] to hold your breath`, { seconds: 5 }) }
        // Those who were after it come and look, and pass close by.
        if (!H.seen && g.ai?.brains.some((b) => b.on && b.e.alive && b.hostile(c) && b.level !== 'calm' && b.e.dist(c) < 16)) g.after(1.2, () => { if (H.who === c) g.noise([at.x + Math.sin(yaw) * 1.1, e.pos.y, at.z + Math.cos(yaw) * 1.1], 16, c) })
        g.sfx?.(bed ? 'cloth_flap' : look === 'locker' ? 'door_metal_1' : 'door_open', { at: e, volume: 0.4 }); c.emit('hide', { inside: true, place: e })
      } })
      g.update((dt) => {
        const c = H.who; wait -= dt; if (!c) return; if (!c.alive || !e.alive) { leave(true); return } const p = c.player, i = p?.input; c.vel.set(0, 0, 0); c.eye = eyes + mid.y - e.pos.y; c.pos.copy(e.pos); if (wait < INTO - 0.4) c.visible = false
        if (p && (p.camera.mode === 'first' || p.camera.mode === 'third')) { const d = wrapAngle(p.camera.yaw - yaw); if (Math.abs(d) > L.turn) p.camera.yaw = yaw + Math.sign(d) * L.turn; p.camera.pitch = clamp(p.camera.pitch, -L.down, L.down) }
        const holds = !!i && g.inputs.index.has('sprint') && i._does('sprint') && H.breath > 0; if (limp) limp.hold = holds ? 1 : 0; H.breath = clamp(H.breath + (holds ? -dt / (o.breath ?? 7) : dt / 9))
        if (holds && H.breath <= 0) { g.sfx?.('gasp', { at: c }); g.noise(c.pos, 7, c); air = 2; near += 2 } else if (!holds && (air -= dt) <= 0) { air = 2.8; g.noise(c.pos, 1.7, c); if (g.ai?.brains.some((b) => b.on && b.e.alive && b.hostile(c) && b.e.pos.distanceTo(at) < 1.9)) near++; else near = Math.max(0, near - 0.5) }
        if (H.seen > 0 && (H.seen -= dt) <= 0 || near >= 3) { near = 0; found((g.ai?.brains.find((b) => b.e.alive && b.e.pos.distanceTo(at) < 2.4) ?? g.ai?.brains.find((b) => b.on && b.e.alive && b.target === c))?.e); return }
        if (i) i._own = true; if (wait <= INTO - 0.5 && i?.pressed('interact')) leave(); if (i) i._own = false
      }); return H
    }
  },
  sceneStart(g) { g.on('view', (rig: CameraRig) => { for (const h of (g as any)._hidden as Out[]) if (h.shell) { h.shell.root.visible = false; for (const d of h.doors) d.visible = h.rig !== rig || !h.shell.inner || !!g.replay?.playing; if (h.rig === rig && !g.replay?.playing) { let near = 9; for (const b of g.ai?.brains ?? []) if (b.e.alive && b.hostile(h.c)) near = Math.min(near, b.e.pos.distanceTo(h.at)); h.shell.look(h.hold, clamp(1 - near / 5)) } } }) },
  sceneEnd(g) { for (const h of (g as any)._hidden as Out[]) h.shell?.dispose(); (g as any)._hidden.length = 0 },
  frame(g) {
    const outs = (g as any)._hidden as Out[]; for (let i = outs.length - 1; i >= 0; i--) {
      const h = outs[i], p = h.c.player, t = g.time - h.since, out = h.left < 0 ? -1 : g.time - h.left, rig = p?.local && !p.bot ? p.camera : undefined
      if (!h.shell && !h.gone && rig && h.left < 0 && (rig.mode === 'first' || rig.mode === 'third')) { h.rig = rig; const e = h.c.hiding; h.shell = new Shell(g, (e && (e.data as any).$inside) ?? 'locker', h.at, h.yaw, h.mid, rig, h.from) } if (h.left >= 0) h.shell?.leave(h.torn)
      const open = out < 0 ? Math.sin(clamp(t / 0.95) * Math.PI) : Math.sin(clamp(out / 0.9) * Math.PI); h.doors.forEach((d, k) => { d.rotation.y = (k ? 1 : -1) * 1.5 * Math.min(1, open * 1.5) })
      if (h.gone || out > 0.95) { h.shell?.dispose(); for (const d of h.doors) { d.rotation.y = 0; d.visible = true } outs.splice(i, 1) } else if (h.shell?.done) { h.shell.dispose(); for (const d of h.doors) d.visible = true; h.shell = undefined; h.rig = undefined }
    }
  },
  tick(g, dt) { if (!g.inputs.index.has('lean_left') && !g.inputs.index.has('lean_right')) return; for (const p of g.players) { const c = p.entity as Character | undefined; if (!c?.actor || !c.alive) continue; const has = (a: string) => g.inputs.index.has(a) && p.input.down(a), want = c.hiding || c.sprinting ? 0 : (has('lean_right') ? 1 : 0) - (has('lean_left') ? 1 : 0); let to = want; if (to && g.physics.ray(c.eyes, _side.set(-Math.cos(c.yaw) * to, 0, Math.sin(c.yaw) * to), { max: 0.6, ignore: [c] })) to = 0; c.peek = (c.peek ?? 0) + clamp(to - (c.peek ?? 0), -dt * 5, dt * 5) } },
}
const _side = new Vector3()
const _up = new Vector3(0, 1, 0)
