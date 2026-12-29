// What one eye has of a place. Two people on one screen may be in different rooms, one of them outside or above the roof, and whoever sees a room in a mirror or on a monitor is not in it: so each eye has the air of its own room,
// its own way through the open doors, its own roof and its own cut through the walls. What the shaders are told of all that is worked out once in a frame for every eye, written down, and told again just before its picture.
import { Color } from 'three'
import { GLOBALS, PICTURES, Told } from '../../gpu/globals'
import type { Render } from '../../render/renderer'
import type { Cutaway } from './cut'
import { LV } from './wgsl'

/** The light and the air of one eye, as the shaders are told of them. */
export class Air {
  private readonly told = new Told([GLOBALS.gFog, GLOBALS.gFogColor, GLOBALS.gFogSun, GLOBALS.gFogMix, GLOBALS.gEnv, PICTURES.envMap, ...Object.values(LV)]); private ambient = 1; private dust = 0; private motes = 0; private dim = 1; private room = 0
  /** Writes down how it is just now. */
  take(r: Render) { const P = r.pipeline; this.told.take(); this.ambient = r.ambient; this.dust = P.dust; this.motes = P.air.dust; this.dim = P.dim; this.room = P.room }
  /** Makes it like that again. */
  give(r: Render) { const P = r.pipeline; this.told.give(); r.ambient = this.ambient; GLOBALS.gEnv.value.x = this.ambient * (r.look.ambient ?? 1); P.dust = this.dust; P.air.dust = this.motes; P.dim = this.dim; P.room = this.room }
}
/** What a level keeps for one eye. */
export class Gaze {
  /** The air of the room it is in and the colour of its dark: from room to room they change within a second. */ readonly color = new Color(); haze = -1; readonly tone = new Color(-1)
  /** Does it look in from above at somebody under this roof? Then roof and ceilings are open for it. */ above = false
  /** Its own cut through the walls. */ cut?: Cutaway; /** Its light and air, where several look. */ air?: Air
  /** The rooms it sees, and from where: looked for anew when it has moved or turned, or a few pictures later. */ readonly rooms: Uint8Array; yaw = 0; flat = 9; x = 0; z = 0; wait = 0
  constructor(rooms: number) { this.rooms = new Uint8Array(rooms) }
}
