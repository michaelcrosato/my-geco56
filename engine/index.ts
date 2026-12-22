// Everything a game can import: import { game, vec, THREE } from 'geco'
import * as THREE from 'three'
export { THREE }
export { game, Game } from './game'
export type { GameConfig, Plugin, SceneFn, SceneHooks } from './game'
export { GecoError, fail, warn } from './core/errors'
export { Vec3, Color, Quat, TAU, clamp, lerp, remap, smooth, approach, damp, dampAngle, deg, wrapAngle, angleTo, yawOf, vec, toVec, toColor, Rng, noise2, noise3, fbm, ridged, EASES } from './core/math'
export type { Place, Tint, Ease } from './core/math'
export { Entity } from './core/entity'
export type { EntityOptions, Hurt, HurtOptions } from './core/entity'
export type { Handle, TweenOptions } from './core/time'
export { Prop, boxGeometry } from './world/props'
export type { PropOptions, ShapeOptions } from './world/props'
export type { MaterialLike, MaterialOptions } from './render/materials'
export type { BodyOptions, RayHit, RayOptions } from './physics/physics'
export { Lamp } from './render/renderer'
export type { LookName, LightOptions } from './render/renderer'
export type { CameraMode, CameraOptions } from './render/camera'
export { CameraRig } from './render/camera'
export type { SkyOptions } from './world/sky'
export { GLOBALS, globalUniforms, GLOBAL_PARS } from './render/chunks'

import { builtinPlugins } from './game'
import { loadPhysics, physicsPlugin } from './physics/physics'
import { renderPlugin } from './render/renderer'
import { batchPlugin } from './render/batch'
import { materialsPlugin } from './render/materials'
import { propsPlugin } from './world/props'
import { skyPlugin } from './world/sky'

const load = physicsPlugin.install!
physicsPlugin.install = async (g) => { (globalThis as any).__gecoWasm = await g.assets.bytes('data', 'rapier'); await loadPhysics(); load(g) }
builtinPlugins(physicsPlugin, renderPlugin, batchPlugin, materialsPlugin, propsPlugin, skyPlugin)
