// Stations: three, long, hoop, flips, spin, pound, heads, hedges: what one can do with one's legs in the air.
import { t, THREE, type Game, type Maker, type Prop } from 'geco'
import type { Body } from '../keys'
import type { V3 } from '../mason'
import { BODY, height, lasts, rise } from '../sizes'
import { station, type Station, type Yard } from '../yard'

const ACROSS = new THREE.Vector3(1, 0, 0), AHEAD = new THREE.Vector3(0, 0, 1), ABOUT = new THREE.Quaternion(0, 1, 0, 0)
const LEFT = Math.PI / 2, BACK = Math.PI, RUN = 5.5, SPRINT = 8.25, MID = 0.52 * BODY.tall
/** Leaps one after the other, each on the step on which he has landed: so many jump heights, and so many notes along each. From a place and a height, the way he goes, m/s. */
function chain([x, y, z]: V3, [dx, dz]: readonly [number, number], speed: number, leaps: readonly (readonly [number, number])[]): V3[] {
  const out: V3[] = []; let at = 0; for (const [jumps, n] of leaps) { const far = speed * lasts(jumps); for (let i = 0; i < n; i++) { const u = (i + 0.7) / (n + 0.3); out.push([x + dx * (at + far * u), y + height(jumps, u) + MID, z + dz * (at + far * u)]) } at += far + speed / 60 } return out
}
const THREE_UP = [[1, 4], [1.35, 5], [1.9, 7]] as const
/** The ditch: half as wide as this, across the track; and how far to the sides. */
const DITCH = 2.7, SIDE = 2.7

export const air: Station[] = [
  station({ id: 'three', at: [22, 8.4], face: LEFT, from: [-9.2, 0], sign: 'One, two, three', post: [-7.7, 1.9], say: '[jump] again each time you land: higher and higher.', moves: ['double', 'triple'], bell: [3.95, rise(1.9) + BODY.tall - 0.1, 0],
    show: 'run 0.56, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.2, stop 0.5',
    build(y) {
      // Where the feet of somebody who runs come down: blue, with a number.
      let x = -6.6; [1, 1.35, 1.9].forEach((jumps, i) => { y.shape('run', new THREE.CircleGeometry(0.75, 28).rotateX(-Math.PI / 2).translate(x, 0.016, 0), { air: true }).paint(`${i + 1}`, [x, 0.024, 0], { flat: true, face: LEFT, tall: 0.8 }); x += RUN * (lasts(jumps) + 1 / 60) })
      y.notes(chain([-6.6, 0, 0], [1, 0], RUN, THREE_UP))
    } }),

  station({ id: 'long', at: [35, 4], from: [0, -6], sign: 'The moat', post: [-2.9, -5.6], say: 'Slide, then [jump], and see how far you fly.', moves: ['long'], pits: [{ at: [0, 0, SIDE * 2, DITCH * 2], deep: 1.05 }],
    show: 'sprint 0.44, crouch 0.05, jump 0.3, until land, sprint 0.25, stop 0.6', build: ditch }),

  station({ id: 'hoop', at: [35, 15], from: [0, -6.5], sign: 'Through the paper', post: [-2.8, -5.6], say: '[roll] while you run: in you go, head first.', moves: ['dive', 'belly', 'roll_out'], show: 'sprint 0.7, roll 0.1, until belly, sprint 0.6, stop 0.5', build: hoop }),

  station({ id: 'flips', at: [26.6, 11.9], face: BACK, look: 0, from: [0, 0], sign: 'Head over heels', post: [-2.3, -1.2], say: 'Stop, [crouch], then [jump]: you turn over backwards.', moves: ['backflip', 'sideflip'], bell: [0, rise(1.65) + BODY.tall + 0.15, 1.3], show: 'crouch 0.3, crouch+jump 0.1, back+run 0.6, until land, stop 0.4, ahead+run 0.7, until land, run 0.06, back+run 0.1, jump 0.3, until land, run 0.1, stop 0.5',
    build(y) { const h = 2.2, z = 3.55; y.block('stone', [0, (h - 0.12) / 2, z], [3.6, h - 0.12, 3]).block('hands', [0, h - 0.06, z], [3.7, 0.12, 3.1], { round: 0.03 }).block('oak', [0, h + 0.002, z], [3.36, 0.02, 2.76], { round: 0.002 }).paint(`${h}`, [0, h - 0.55, z - 1.506], { tall: 0.42 }) } }),

  station({ id: 'spin', at: [21.8, 11.6], from: [-0.2, -0.9], with: 'flips', say: 'Whirl the stick round and [jump]: you sail down.', moves: ['whirl', 'spin_jump'], show: 'run 0.1, left+run 0.13, back+run 0.13, right+run 0.13, ahead+run 0.25, jump 0.3, until land, run 0.08, stop 0.6',
    build(y) {
      // A ring to whirl in, and the way down from it, slowly, to the middle of a target.
      const T = 0.95, far = (u: number) => RUN * T * u - 0.35, ring = Array.from({ length: 8 }, (_, i): V3 => { const a = i * Math.PI / 4; return [Math.sin(a) * 1.1, 1.35, Math.cos(a) * 1.1] })
      y.notes([...ring, ...[0.3, 0.45, 0.6, 0.74, 0.87].map((u): V3 => [0, rise(1.25) * (1 - Math.abs(2 * u - 0.9) ** 2.2) + MID, far(u)])])
      for (const [r, mat] of [[1.1, 'chalk'], [0.72, 'push'], [0.36, 'chalk']] as const) y.shape(mat, new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2).translate(0, 0.024 - r * 0.012, far(1)), { air: true })
      y.shape('chalk', new THREE.RingGeometry(1.02, 1.16, 36).rotateX(-Math.PI / 2).translate(0, 0.012, 0), { air: true })
    } }),

  station({ id: 'pound', at: [17.2, 13.4], from: [-2, -2.7], sign: 'Knock them in', post: [-3.8, -2.4], say: '[crouch] in the air, and you come down hard.', moves: ['pound', 'pound_jump'], show: 'run 0.26, jump 0.3, crouch 0.1, until land, stop 0, jump 0.3, wait 0.1, crouch 0.1, until land, jump 0.3, wait 0.1, crouch 0.1, until land, left+run 0, jump 0.3, wait 0.32, crouch 0.1, until land, stop 0.3, ahead+run 0.4, stop 0.4',
    build: stakes }),

  station({ id: 'heads', at: [21.8, -4], from: [0, -8.6], sign: 'Spring heads', post: [2, -7.9], say: 'Land on one, and it throws you to the next.', moves: ['stomp'], bell: [0, 1.02 + rise() + BODY.tall - 0.1, 11.1], show: 'run 0.42, jump 3.4, until land, stop 0.5',
    build: springheads }),

  station({ id: 'hedges', at: [-29, -5], face: BACK, from: [0, 8.5], sign: 'Two hedges', post: [2.9, 7.6], say: 'Keep jumping as you land: over both of them.', moves: ['double', 'triple'], show: 'run 0.52, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.3, stop 0.4',
    build(y) {
      for (const z of [4, -3.2]) y.block('hedge', [0, 0.44, z], [3.5, 0.92, 0.72], { round: 0.16 })
      y.notes(chain([0, 0, 7.1], [0, -1], SPRINT, THREE_UP.slice(1)))
    } }),
]

/** Water in the track, between banks of stone. Whoever flies over it is told how far, from the edge that he left. */
function ditch(y: Yard) {
  const { g } = y, w = SIDE, wide = 1.7 /* the lawn begins to sink a metre and a half from the hole */, bank = DITCH + wide / 2
  for (const s of [-1, 1]) {
    y.block('stone', [0, -0.09, s * bank], [(w + wide) * 2, 0.21, wide], { round: 0.03 }).block('rubble', [0, -0.9, s * (DITCH + 0.5)], [w * 2 + 2, 1.5, 1]).block('stone', [s * (w + wide / 2), -0.09, 0], [wide, 0.21, DITCH * 2], { round: 0.03 }).block('rubble', [s * (w + 0.5), -0.9, 0], [1, 1.5, DITCH * 2])
    // The edge from which one flies, and beyond the water how far it is.
    y.block('run', [0, 0.004, s * bank], [3.2, 0.03, wide - 0.01], { round: 0.004 }).block('chalk', [0, 0.008, s * (DITCH + 0.1)], [3.2, 0.032, 0.16], { round: 0.004 }); for (const far of [6, 7]) y.block('chalk', [0, 0.012, s * (far - DITCH)], [3.2, 0.03, 0.05], { round: 0, air: true }).paint(`${far}`, [-s * 1.95, 0.03, s * (far - DITCH)], { flat: true, face: s > 0 ? 0 : BACK, tall: 0.5 })
  }
  y.notes(chain([0, 0, -DITCH - 0.25], [0, 1], SPRINT * 1.15, [[0.85, 6]]))
  let edge = 0, best = 0; g.update(() => {
    const me = g.player.entity as Body | undefined; if (!me) return; const x = Math.abs(me.pos.x - y.at[0]), z = me.pos.z - y.at[1]; if (!me.grounded) { if (x > 3) edge = 0; return }
    if (edge * z < 0 && Math.abs(z) > DITCH - 0.3) { const far = Math.abs(z) + DITCH, first = !best, more = far > best + 0.05; if (more) best = far; g.hud.popup([me.pos.x, 1.9, me.pos.z], t`${t.num(far, 1)} m` /* so many metres */, { size: more ? 1.7 : 1.2, color: more && !first ? '#ffc020' : '#ffffff' }); if (more && !first) g.sfx('gem', { at: me }) }
    edge = x < 3 && Math.abs(z) < DITCH + 2 ? Math.sign(z) : 0
  })
}

/** Paper in a hoop that hangs from a beam. A dive goes through it; whoever only runs at it swings the hoop, and tears it too. */
function hoop(y: Yard) {
  const { g } = y, top = 2.42, r = 0.8, mid = 1.32, low = mid - top, at = (make: (m: Maker) => void) => y.model([0, top, 0], make, { sculpt: { shape: 'none' } })
  for (const s of [-1, 1]) y.block('oak', [s * 1.5, top / 2, 0], [0.17, top, 0.17]).block('oak', [s * 1.5, 0.1, 0], [0.2, 0.2, 1.1]); y.block('oak', [0, top, 0], [3.5, 0.17, 0.2], { round: 0.03 })
  // Three things that swing together, seen from the beam: the ring on its ropes, the paper in it, and what is left of that.
  const ring = at((m) => {
    for (let i = 0; i < 12; i++) { m.paint(i % 2 ? '#f6f3ea' : '#e23c28', 'gloss'); m.geometry(new THREE.TorusGeometry(r, 0.055, 8, 5, Math.PI / 6 + 0.01).rotateZ(i * Math.PI / 6)).at(0, low, 0) }
    m.paint('#8a5f38', 'cloth'); for (const s of [-1, 1]) m.tube([[s * 0.55, -0.05, 0], [s * 0.5, low + 0.64, 0]], 0.018)
  }), torn = at((m) => { m.paint('#f3ead2', 'cloth'); for (let i = 0; i < 11; i++) { const a = i * Math.PI * 2 / 11, l = 0.26 + 0.16 * ((i * 7) % 5) / 4; m.plate([[-0.2, 0], [0.2, 0], [0.05, -l]], 0.006).turn(0.5).at(0, r - 0.03, 0).turn(0, 0, -a).at(0, low, 0) } }), sheet = at((m) => {
    m.paint('#f3ead2', 'cloth'); m.cylinder(r - 0.02, 0.012, { sides: 40, bevel: 0 }).turn(LEFT).at(0, low, 0); m.paint('#2f86dd', 'matte'); m.plate(Array.from({ length: 10 }, (_, i): [number, number] => { const a = i * Math.PI / 5, l = i % 2 ? 0.2 : 0.48; return [Math.sin(a) * l, Math.cos(a) * l] }), 0.03).at(0, low, 0)
  }); torn.visible = false; let swing = 0, fast = 0, gone = -9, way = 1, was = 0
  g.update((dt) => {
    fast -= (13 * Math.sin(swing) + 1.6 * fast) * dt; swing += fast * dt; if (Math.abs(swing) + Math.abs(fast) > 1e-4) for (const e of [ring, torn, sheet]) e.quat.setFromAxisAngle(ACROSS, swing)
    if (way < 0) torn.quat.multiply(ABOUT) // the shreds hang the way he went
    if (torn.visible && g.time - gone > 2.6 && Math.abs(swing) < 0.12) { torn.visible = false; sheet.visible = true; fast += 0.35; g.sfx('paper_slide', { at: ring, volume: 0.5 }) }
    const me = g.player.entity as Body | undefined; if (!me) return; const z = me.pos.z - y.at[1], v = me.vel.z, before = was; was = z; if (Math.abs(me.pos.x - y.at[0]) > 0.95 || Math.abs(z) > 0.45 && Math.sign(z) === Math.sign(before) || Math.abs(v) < 1) return
    // Stretched out he fits through. Upright he pushes the hoop before him.
    const flat = me.motion?.name === 'dive' || me.motion?.name === 'roll_out'; if (!flat) { if (z * v < 0 && Math.abs(fast) < 1) fast = Math.sign(-v) * Math.min(4.6, Math.abs(v)) } else if (Math.sign(z) === Math.sign(before)) return; else fast -= Math.sign(v) * 0.7
    if (torn.visible) return; torn.visible = true; sheet.visible = false; gone = g.time; way = Math.sign(v)
    g.sfx('paper_tear', { at: ring }); g.fx('confetti', y.to(0, mid, 0), { dir: [0, 0.25, way], amount: 0.45, scale: 0.8 }); if (flat) g.emit('paper', me)
  })
}

/** Posts that a pound drives in by a third. One that is all the way in comes up again after a while, and throws whoever still stands on it. */
function stakes(y: Yard) {
  const { g } = y, tall = 0.96, post = g.model((m) => { m.paint('#8a5f38', 'wood'); m.cylinder(0.4, 1.5, { top: 0.44, sides: 14 }).at(0, tall - 0.89, 0); m.paint('#e23c28', 'paint'); m.cylinder(0.47, 0.2, { sides: 20, bevel: 0.05 }).at(0, tall - 0.1, 0); m.paint('#f6f3ea', 'paint'); m.cylinder(0.3, 0.02, { sides: 20 }).at(0, tall + 0.004, 0); for (const h of [tall / 3, tall * 2 / 3]) { m.paint('#f6f3ea', 'paint'); m.cylinder(0.436, 0.05, { sides: 14 }).at(0, h - 0.02, 0) } }, { shape: 'cylinder' })
  for (const [i, x] of [-2, 0, 2].entries()) stake(y, post.put({ pos: y.to(x, 0, 0), name: 'stake', body: 'kinematic', climb: false, data: { surface: 'wood' } }), tall, 0.9 + i * 0.12)
}
function stake({ g }: Yard, e: Prop, tall: number, pitch: number) {
  let knocks = 0, down = 0, speed = 0, since = 0; const at = (up: number): [number, number, number] => [e.pos.x, up, e.pos.z]
  e.on('pounded', () => { if (knocks === 3) return; since = g.time; knocks++; g.sfx('impact_wood', { at: e, pitch: 0.8 + 0.2 * knocks }); g.fx('dust', at(0.05), { scale: 1.1 }); if (knocks === 3) { g.sfx('checkpoint', { at: e, pitch, volume: 0.6 }); g.fx('stars', at(0.5), { scale: 0.7 }) } })
  e.update = (dt) => {
    // In it goes at once, up it comes like a spring that is let go.
    const to = -knocks * (tall - 0.06) / 3; if (knocks === 3 && g.time - since > 3) { knocks = 0; speed = 9; g.sfx('bounce', { at: e }); for (const o of g.entities) { const b = o as Body & { jumpUp?(height: number): void }; if (b.grounded && b.jumpUp && Math.hypot(b.pos.x - e.pos.x, b.pos.z - e.pos.z) < 0.6 && b.pos.y < 0.3) b.jumpUp(rise(2)) } }
    speed += (420 * (to - down) - 26 * speed) * dt; down += speed * dt; e.pos.y = down
  }
}

/** Fellows made of a spring and a head, who like to be trodden on, and how tall they are. */ const TALL = 1.02
function springheads(y: Yard) {
  const { g } = y, one = g.model((m) => {
    m.paint('#6b4a2c', 'wood'); m.cylinder(0.34, 0.12, { sides: 18 }).at(0, 0.06, 0); m.paint('#b9c2c9', 'metal'); m.geometry(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, k) => new THREE.Vector3(Math.sin(k * 1.05) * 0.15, 0.12 + k * 0.013, Math.cos(k * 1.05) * 0.15))), 40, 0.02, 5))
    m.paint('#e2783c', 'cloth'); m.ball(0.36).scale(1.12, 0.84, 1.08).at(0, 0.7, 0); m.paint('#ffc020', 'cloth'); m.cylinder(0.2, 0.05, { sides: 18, bevel: 0.02 }).at(0, 1, 0)
    m.paint('#ffffff', 'gloss'); m.both(() => m.ball(0.09).scale(1, 1.15, 0.6).at(0.14, 0.76, -0.33)); m.paint('#1c2430', 'gloss'); m.both(() => m.ball(0.042).at(0.13, 0.775, -0.385)); m.capsule(0.022, 0.16).turn(0, 0, LEFT).at(0, 0.6, -0.375)
  }, { shape: 'cylinder' })
  // As far from each other as a leap goes at a run. Feet ask how tall somebody is, and how wide.
  for (let i = 0; i < 4; i++) springhead(g, Object.assign(one.put({ pos: y.to(0, 0, -3.45 + 4.12 * i), name: 'springhead', hp: Infinity, body: 'kinematic' }), { height: TALL, radius: 0.42 }), i)
}
function springhead(g: Game, e: Prop, i: number) {
  let low = 0, speed = 0, free = 0; e.on('incoming', (blow) => { blow.amount = 0; speed = -1.6; free = 0.06 }) // it does not hurt
  // Trodden on it gives way under the feet, goes flat and wide when they leave it, and comes up too high; left alone it sways.
  e.update = (dt) => { if (free > 0 && (free -= dt) <= 0) speed -= 11; speed += (-560 * low - 9 * speed) * dt; low = Math.max(-0.62, low + speed * dt); Object.assign(e, { height: TALL * (1 + low) }); e.quat.setFromAxisAngle(AHEAD, 0.045 * Math.sin(g.time * 1.7 + i * 2) * (1 + 3 * Math.abs(low))) }
  g.frame(() => { e._ob.scale.set(1 - low * 0.45, 1 + low, 1 - low * 0.45) })
}
