// What the physics library makes of one loose body on a step, worked out by hand, so that it can be played on ahead of a world that stands still meanwhile. It is done the library's own way.
// A step is cut into parts. In each of them whatever the body touches as the step begins holds it up and rubs along it; where the body has sunk in it is let out; and once the step is over it is
// thrown back by a share of the speed it came with. So it stays with the library to the centimetre for half a second, over edges and slopes as well (tests/hub.test.mjs measures it).
import type { Ball, Capsule, Collider, Cuboid, RigidBody, RoundCuboid, Shape } from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { STEP } from '../../core/time'
import type { Physics } from '../../physics/physics'

/** Metres from which on two things touch for the library. */
const SKIN = 0.02
/** How fast it lets out what has sunk in: by this share of the depth, and at most so many metres, in a second. */
const OUT = 17, MOST = 3
/** Whoever stands on legs of their own holds out against a push up to so many metres per second on a step. */
const LEGS = 0.4
const _v = new Vector3(), _s = new Vector3(), _c = new Vector3(), _q = new Quaternion(), ORIGIN = new Vector3()
/** What two things have in common, as the library reckons: the middle, the less, both at once or the more of it, by the stronger of their two rules. */
const mixed = (a: number, b: number, ...rules: number[]) => [(a + b) / 2, Math.min(a, b), a * b, Math.max(a, b)][Math.max(...rules)]
/** The same shape with the skin around it. */
function skinned({ R }: Pick<Physics, 'R'>, shape: Shape) {
  const T = R.ShapeType, { x, y, z } = (shape as Cuboid).halfExtents ?? ORIGIN
  return shape.type === T.Ball ? new R.Ball((shape as Ball).radius + SKIN) : shape.type === T.Capsule ? new R.Capsule((shape as Capsule).halfHeight, (shape as Capsule).radius + SKIN) : shape.type === T.Cuboid || shape.type === T.RoundCuboid ? new R.RoundCuboid(x, y, z, ((shape as RoundCuboid).borderRadius ?? 0) + SKIN) : shape
}

/** One step of it: where it is, how fast it goes and how it turns are changed. What is loose itself gives way, the lighter the more, but stays where it is. Gives back what it met, and how hard. */
export function carry(P: Pick<Physics, 'R' | 'world' | 'gravity' | 'owners'>, e: { pos: Vector3; vel: Vector3; quat: Quaternion }, rb: RigidBody, colliders: Collider[], spin: Vector3): { o: Collider; hard: number }[] {
  const { R, world, gravity } = P, v = e.vel, mass = rb.mass(), parts = world.numSolverIterations, dt = STEP / parts, fall = gravity * rb.gravityScale() * dt, drag = 1 / (1 + rb.linearDamping() * dt), slow = 1 / (1 + rb.angularDamping() * dt), [first] = colliders
  // Only a ball is asked how it turns. It rolls, and then nothing rubs any more; all others slide.
  const r = first?.shape.type === R.ShapeType.Ball ? (first.shape as Ball).radius : 0, turns = r ? rb.effectiveWorldInvInertia().elements[0] * mass * r * r : 0
  const met = colliders.flatMap((c) => {
    const at = _v.copy(c.translationWrtParent() as Vector3 ?? ORIGIN).applyQuaternion(e.quat).add(e.pos), near: Collider[] = []; world.intersectionsWithShape(at, e.quat, skinned(P, c.shape), (o) => { near.push(o); return true }, R.QueryFilterFlags.EXCLUDE_SENSORS, c.collisionGroups(), undefined, rb)
    return near.flatMap((o) => {
      const t = o.contactShape(c.shape, at, e.quat, SKIN), on = o.parent(); if (!t) return []; const n = new Vector3().copy(t.normal1 as Vector3), its = new Vector3(); if (on && !on.isFixed()) its.copy(on.velocityAtPoint(t.point1) as Vector3)
      return [{ o, n, its, gap: t.distance, hard: 0, back: Math.max(0, its.dot(n) - v.dot(n)) * mixed(c.restitution(), o.restitution(), c.restitutionCombineRule(), o.restitutionCombineRule()), rubs: mixed(c.friction(), o.friction(), c.frictionCombineRule(), o.frictionCombineRule()), share: on?.isDynamic() ? on.mass() / (on.mass() + mass) : 1, holds: P.owners.get(o.handle)?.actor ? LEGS / parts : 0 }]
    })
  })
  for (let i = 0; i < parts; i++) {
    v.y -= fall; v.multiplyScalar(drag); spin.multiplyScalar(slow)
    for (const t of met) {
      const along = _s.copy(v).sub(t.its), away = along.dot(t.n), need = -Math.max(0, t.gap) / dt - away, kick = Math.min(need, t.holds) + Math.max(0, need - t.holds) * t.share; if (need <= 0) continue; t.hard += kick; v.addScaledVector(t.n, kick)
      along.addScaledVector(t.n, -away); if (turns) along.addScaledVector(_c.crossVectors(spin, t.n), -r); const slip = along.length(), rub = Math.min(slip / (1 + turns), t.rubs * kick); if (slip < 1e-6) continue
      v.addScaledVector(along.divideScalar(slip), -rub); if (turns) spin.addScaledVector(_c.crossVectors(t.n, along), rub * turns / r)
    }
    e.pos.addScaledVector(v, dt)
    for (const t of met) { t.gap += (v.dot(t.n) - t.its.dot(t.n)) * dt; if (t.gap < 0) { const out = Math.min(MOST, -OUT * t.gap) * dt; e.pos.addScaledVector(t.n, out); t.gap += out } }
  }
  for (const t of met) { const more = (t.back - v.dot(t.n) + t.its.dot(t.n)) * t.share; if (t.hard && more > 0) { v.addScaledVector(t.n, more); t.hard += more } } const w = turns ? spin.length() : 0
  if (w > 1e-4) e.quat.premultiply(_q.setFromAxisAngle(_c.copy(spin).divideScalar(w), w * STEP)).normalize(); return met
}
