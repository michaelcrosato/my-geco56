// Places to hide in: step in, look out, hold your breath. Whoever hunts you loses sight, unless it saw you go in.
import { Object3D, Vector3 } from 'three'
import type { Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, pickNamed } from '../core/errors'
import { clamp, wrapAngle, type Place } from '../core/math'
import { finishSculpt, Maker } from '../render/sculpt'
import type { Character } from '../char/character'

const LOOKS = { locker: { size: [0.72, 2.02, 0.66], eye: 1.58, deep: -0.14, turn: 0.62 }, bed: { size: [1.06, 0.62, 2.05], eye: 0.2, deep: 0, turn: 1.1 }, crate: { size: [1.15, 1.12, 1.15], eye: 0.86, deep: 0, turn: 3.2 } } as const
export interface HideOptions {
  /** Where it stands. */ at: Place
  /** Default 'locker'. */ look?: keyof typeof LOOKS
  /** Which way its front faces, in radians. */ rot?: number
  /** Your own thing to hide in, instead of a built one. */ model?: Entity
  color?: string
  /** Seconds one can hold the breath with sprint. Default 7. */ breath?: number
  /** Default 'Hide'. */ label?: string
}
/** A place to hide in. */
export interface Hideout { /** The thing itself. */ entity: Entity; /** Who is inside. */ who?: Character; /** What is left of the breath, 0..1. */ breath: number; /** Lets whoever is inside out. */ leave(): void }
declare module '../char/character' { interface Character { /** Leaning round a corner, -1 left to 1 right. The actions lean_left and lean_right do it. */ peek: number } }
declare module '../game' { interface Game { /** Puts down something to hide in: g.hide({ at: [3, 4], look: 'locker', rot: Math.PI }). Interact gets in and out; inside, creatures neither see nor find you, unless one saw you step in; breathing is faintly heard, holding sprint holds it. Needs the action interact. */ hide(o: HideOptions): Hideout } }
function build(look: keyof typeof LOOKS, color?: string): Object3D {
  const m = new Maker(8), [w, h, d] = LOOKS[look].size; if (look === 'locker') { // open inside, so that one looks out through its own slats
    m.paint(color ?? '#5d6a63', 'paint'); m.both(() => m.box(0.02, h, d, 0.004).at(w / 2, h / 2, 0)); m.box(w, h, 0.02, 0.004).at(0, h / 2, -d / 2); m.box(w, 0.02, d, 0.004).at(0, h, 0); m.box(w, 0.06, d, 0.004).at(0, 0.03, 0); const z = d / 2
    m.both(() => m.box(0.13, h - 0.08, 0.018, 0.004).at(w / 2 - 0.075, h / 2 + 0.02, z)); m.box(w - 0.28, 1.28, 0.018, 0.004).at(0, 0.7, z); m.box(w - 0.28, 0.2, 0.018, 0.004).at(0, h - 0.12, z); m.row(9, 0.056, () => m.box(w - 0.27, 0.03, 0.006, 0.001).turn(0.75), 'y').at(0, 1.6, z); m.paint('#8f948f', 'metal'); m.box(0.02, 0.11, 0.03, 0.005).at(-w / 2 + 0.17, 1.12, z + 0.02); m.paint('#c9c5b4', 'paint'); m.box(0.1, 0.05, 0.004, 0.001).at(0, h - 0.12, z + 0.011); return finishSculpt(m, { fade: 0.12, vary: 0.05, shade: 0.7 }, 14)
  }
  if (look === 'bed') { m.paint('#6e726e', 'metal'); m.both(() => { m.cylinder(0.02, 0.95).at(w / 2 - 0.03, 0.475, -d / 2 + 0.03); m.cylinder(0.02, 0.62).at(w / 2 - 0.03, 0.31, d / 2 - 0.03); m.box(0.03, 0.05, d - 0.08, 0.006).at(w / 2 - 0.03, 0.42, 0) }); m.row(5, 0.2, () => m.cylinder(0.009, 0.42).at(0, 0, 0), 'x').at(0, 0.72, -d / 2 + 0.03); for (const y of [0.93, 0.5]) m.cylinder(0.014, w - 0.06).turn(0, 0, Math.PI / 2).at(0, y, -d / 2 + 0.03); m.paint('#b7ad97', 'cloth'); m.box(w - 0.08, 0.15, d - 0.08, 0.05).at(0, 0.52, 0); m.paint(color ?? '#5b6656', 'cloth'); m.box(w + 0.02, 0.1, d * 0.6, 0.045).turn(0, 0.03).at(0.01, 0.575, 0.3); m.box(0.02, 0.24, d * 0.5, 0.01).turn(0, 0, 0.06).at(w / 2 + 0.012, 0.47, 0.32); m.paint('#d3cab6', 'cloth'); m.box(0.62, 0.12, 0.36, 0.055).turn(0.1, 0.2).at(0.04, 0.65, -0.72); return finishSculpt(m, { fade: 0.1, vary: 0.07, shade: 0.8 }, 14) }
  m.paint(color ?? '#7b5b38', 'wood'); for (const y of [0.09, 0.27, 0.45, 0.63, 0.96]) { m.both(() => m.box(0.03, 0.15, d, 0.006).at(w / 2, y, 0)); for (const s of [-1, 1]) m.box(w, 0.15, 0.03, 0.006).at(0, y, s * d / 2) } m.row(6, w / 6, () => m.box(w / 6 - 0.012, 0.03, d, 0.005), 'x').at(0, h, 0); for (const s of [-1, 1]) m.both(() => m.box(0.07, h, 0.07, 0.008).at(w / 2, h / 2, s * d / 2)); return finishSculpt(m, { fade: 0.14, vary: 0.12, shade: 0.75 }, 14)
}
export const hidePlugin: Plugin = {
  name: 'hide', order: 9,
  install(g) {
    g.hide = (o) => {
      check(o, 'HideOptions', 'g.hide'); const look = o.look ?? 'locker'; pickNamed(LOOKS, look, 'hiding place', 'g.hide()'); const L = LOOKS[look], e = o.model ?? g.add(build(look, o.color), { pos: o.at as any, rot: o.rot ?? 0, body: 'static', shape: 'box', tag: 'hideout', name: look }), bed = look === 'bed'
      let out = 0, air = 0; const was = { pos: new Vector3(), eye: 0, yaw: 0, limits: undefined as [number, number] | undefined }, H: Hideout & { seen: number } = { entity: e, breath: 1, seen: 0, leave() { const c = H.who; if (!c) return; H.who = undefined; out = 0.4; c.hiding = undefined; c.steers = true; c.eye = was.eye; c.pos.copy(was.pos); c._snap?.(); c.player?.camera.cut(); g.sfx?.(bed ? 'cloth' : 'door_close', { at: e, volume: 0.5 }); c.emit('hide', { inside: false, place: e }) } };       g.use(e, { label: o.label ?? 'Hide', r: 2, when: (w) => !H.who && out <= 0 && !w.hiding, run: (c: Character) => {
        // Whoever looks on from near by is not fooled.
        H.seen = g.entities.some((x: any) => x.senses?.sees && x.senses.target === c && x.pos.distanceTo(c.pos) < 9) ? 1.4 : 0
        H.who = c; c.hiding = e; c.steers = false; was.pos.copy(c.pos); was.eye = c.eye; was.yaw = e.yaw; H.breath = 1; out = 0.35; air = 1.5; c.vel.set(0, 0, 0); c.aiming = 0; if (c.gun) c.gun.reloading = 0; const cam = c.player?.camera; c.yaw = e.yaw; if (cam) { cam.yaw = e.yaw; cam.pitch = 0; cam.cut() } g.sfx?.(bed ? 'cloth' : 'door_open', { at: e, volume: 0.5 }); c.emit('hide', { inside: true, place: e })
      } })
      g.update((dt) => {
        const c = H.who; if (!c) { out -= dt; return } if (!c.alive || !e.alive) { H.leave(); return } const p = c.player, i = p?.input; c.eye = L.eye * (c.crouching ? 1.5 : 1); c.vel.set(0, 0, 0); c.pos.copy(e.pos); c.pos.x += Math.sin(e.yaw) * L.deep; c.pos.z += Math.cos(e.yaw) * L.deep
        if (p) { const d = wrapAngle(p.camera.yaw - e.yaw); if (Math.abs(d) > L.turn) p.camera.yaw = e.yaw + Math.sign(d) * L.turn }
        const holds = !!i && g.inputs.index.has('sprint') && i.down('sprint') && H.breath > 0; H.breath = clamp(H.breath + (holds ? -dt / (o.breath ?? 7) : dt / 9)); if (holds && H.breath <= 0) { g.sfx?.('gasp', { at: c }); g.noise(c.pos, 7, c); air = 2 } else if (!holds && (air -= dt) <= 0) { air = 2.8; g.noise(c.pos, 1.7, c) }
        out -= dt; if (H.seen > 0 && (H.seen -= dt) <= 0) { const by = g.entities.find((x: any) => x.senses?.target === c); c.emit('found', by); H.leave(); return }
        if (out <= 0 && i?.pressed('interact')) H.leave()
      }); return H
    }
  },
  tick(g, dt) { if (!g.inputs.index.has('lean_left') && !g.inputs.index.has('lean_right')) return; for (const p of g.players) { const c = p.entity as Character | undefined; if (!c?.actor || !c.alive) continue; const has = (a: string) => g.inputs.index.has(a) && p.input.down(a), want = c.hiding || c.sprinting ? 0 : (has('lean_right') ? 1 : 0) - (has('lean_left') ? 1 : 0); let to = want; if (to && g.physics.ray(c.eyes, _side.set(-Math.cos(c.yaw) * to, 0, Math.sin(c.yaw) * to), { max: 0.6, ignore: [c] })) to = 0; c.peek = (c.peek ?? 0) + clamp(to - (c.peek ?? 0), -dt * 5, dt * 5) } },
}
const _side = new Vector3()
