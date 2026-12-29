// What stands in a level, one by one: games find a thing here, hang a prompt on it, pick it up, or take it over as a model of their own.
import { Object3D, Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import type { LevelLamp } from './light'
import type { LevelRoom } from './map'
import type { Level } from './level'
import type { Low } from './light'
import type { Still } from './mesh'

/** What only lies about where nobody has cleaned for years. */
export const LITTER = /^(papers|debris|bag_rubbish|tile_fallen|ceiling_gap|rubble|books_fallen|tray_fallen|shelf_fallen|panel_open|cables_floor|corks|crate_broken)$/
/** One thing in a level: furniture, a lamp, a tin on a shelf. It is a place, so g.use(thing, …), g.sfx(name, { at: thing }) and g.fx(name, thing) take it as it is. */
export class LevelThing {
  /** What it stands on, and what stands on it. */ base?: LevelThing; readonly holds: LevelThing[] = []
  /** The light it gives. Change power, color or on. */ lamp?: LevelLamp
  /** The same thing at the other time of its room, unless the years have taken it. */ twin?: LevelThing
  /** false once it has been taken. */ here = true
  /** Yours to use. */ data: Record<string, any> = {}
  /** @internal */ stills: Still[] = []; /** @internal */ solid = -1; /** @internal Everything of it that one bumps into, where that is more than one box. */ readonly solids: number[] = []; /** @internal */ low?: Low; private own?: Object3D; /** @internal */ ent?: Entity
  constructor(private level: Level, /** Its name in the library, such as 'real_generator'. */ readonly name: string, readonly room: LevelRoom, /** Where it stands. */ readonly pos: Vector3, /** Its front looks this way. */ readonly yaw: number, /** Width, height, depth in metres. */ readonly size: [number, number, number], /** Height of its upper side in the world: what you put there stands on it. */ readonly top: number) {}
  private get g(): Game { return this.level.g }
  /** A place to stand before it, on the floor. */
  get front(): Vector3 { const b = this.base ?? this, r = b.size[2] / 2 + 0.55; return this.level.nearest([b.pos.x + Math.sin(b.yaw) * r, this.room.ground, b.pos.z + Math.cos(b.yaw) * r], 0.3) }
  /** A model of its own in place of the one that is drawn with the level: move it, turn it, tint it. */
  get object(): Object3D { if (this.own) return this.own; const o = this.own = this.level.lift(this); this.level.stills.hide(this.stills); if (this.here) this.g.scene.add(o); return o }
  /** An entity at its place, for what needs one: tag it, hurt it, let it follow. Made when first asked for. */
  get entity(): Entity { return this.ent ??= Object.assign(new Entity(this.g, { pos: this.pos.clone(), rot: this.yaw, tag: 'thing' }), { name: this.name, data: { $size: this.size, $made: () => this.level.as(this) } }) }
  /** Takes it away, with what stands on it: picked up, sold, burnt. Its light goes out and the way is free. */
  take(): this { if (!this.here) return this; for (const t of [...this.holds]) t.take(); this.level.drop(this); this.end(); const l = this.base?.holds; if (l) l.splice(l.indexOf(this), 1); return this }
  /** @internal What became of it goes: the model and the entity of its own. */ end() { this.here = false; this.own?.removeFromParent(); this.ent?.remove() }
}
/** Is a word part of a thing's name? Spaces and other words for the same thing count. */
const ALIKE: [RegExp, string][] = [[/^(tv|telly)$/, 'television'], [/^(phone|telephone)$/, 'phone'], [/^(computer|terminal|pc)$/, 'laptop|crt|desk_office|console'], [/^(wardrobe|closet)$/, 'wardrobe|cabinet'], [/^(medkit|first_aid|medicine)$/, 'first_aid|cabinet_glass|cabinet_medical'], [/^(fusebox|breaker|switch)$/, 'fuse_box|switchgear'], [/^bed$/, 'bed_|bunk'], [/^casks?$/, 'tun|cask|barrel'], [/^(train|wagon|car)$/, 'carriage|car_|van'], [/^lockers?$/, 'locker'], [/^cabinets?$/, 'cabinet|commode'], [/^(barrel|drum)$/, 'drum|barrel'], [/^(sofa|couch)$/, 'sofa'], [/^radio$/, 'radio'], [/^(boiler|furnace)$/, 'boiler|stove'], [/^generator$/, 'generator|turbine']]
export function namedLike(word: string): (name: string) => boolean { const w = word.trim().toLowerCase().replace(/[\s-]+/g, '_'), r = ALIKE.find(([a]) => a.test(w)), parts = (r ? r[1] : w).split('|'); return (n) => n === w || parts.some((p) => n.includes(p)) }
