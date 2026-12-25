// Stands in for the physics library where nothing in a game is solid (tools/build.mjs puts it there): a world that is always empty. What stands still may be put into it and does nothing;
// what would have to fall, walk, drive or notice a touch is refused by Body (physics.ts), with the way to get the library back.

/** A body, a collider, a shape: it can be told anything, and stays where it is. */
const still: any = new Proxy(function () {}, { get: (_t, k) => k === 'handle' ? -1 : k === 'x' || k === 'y' || k === 'z' ? 0 : k === 'w' ? 1 : k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? [][Symbol.iterator] : still, set: () => true, apply: () => still, construct: () => still })
const nothing = () => null, quiet = () => {}
class World {
  timestep = 1 / 60
  constructor(public gravity: { x: number; y: number; z: number }) {}
  castRay = nothing; castRayAndGetNormal = nothing; castShape = nothing; projectPoint = nothing
  intersectionsWithPoint = quiet; intersectionsWithShape = quiet; collidersWithAabbIntersectingAabb = quiet; forEachCollider = quiet; propagateModifiedBodyPositionsToColliders = quiet
  step = quiet; free = quiet; removeCollider = quiet; removeRigidBody = quiet
  createCollider() { return still } createRigidBody() { return still }
}
class EventQueue { free = quiet; drainCollisionEvents = quiet; drainContactForceEvents = quiet }
class Ray { constructor(public origin: unknown, public dir: unknown) {} }
class Ball { constructor(public radius: number) {} }
const own: Record<string | symbol, unknown> = { none: true, init: async () => {}, World, EventQueue, Ray, Ball }
export default new Proxy(own, { get: (t, k) => k in t ? t[k] : still })
