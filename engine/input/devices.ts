import type { Game } from '../game'
import { wrapAngle } from '../core/math'
import type { Inputs, Player } from './input'
/** Reads keyboard, mouse, gamepads and touch, and turns them into input frames. */
export class Devices {
  private keys = new Set<string>(); private look = { x: 0, y: 0 }
  constructor(readonly g: Game, readonly inputs: Inputs) {
    addEventListener('keydown', (e) => { this.keys.add(e.code) }); addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear())
    addEventListener('mousedown', (e) => this.keys.add('mouse' + e.button)); addEventListener('mouseup', (e) => this.keys.delete('mouse' + e.button)); addEventListener('mousemove', (e) => { if (document.pointerLockElement) { this.look.x += e.movementX; this.look.y += e.movementY } })
  }
  /** @internal fills one player's frame for this step */
  sample(p: Player, v: DataView) {
    let bits = 0; const k = this.keys, cam = p.camera
    this.inputs.actions.forEach((a, i) => { if (a.keys.some((x) => k.has(x))) bits |= 1 << i })
    v.setUint32(0, bits >>> 0, true)
    if (this.inputs.usesMove) { const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0), l = Math.hypot(x, y) || 1; v.setInt8(8, Math.round(x / l * 127)); v.setInt8(9, Math.round(y / l * 127)) }
    v.setUint16(10, Math.round((wrapAngle(cam.yaw) / Math.PI * 0.5 + 0.5) * 65535), true); v.setInt16(12, Math.round(cam.pitch * 10000), true)
  }
  /** @internal */ frame(_dt: number) { const s = 0.0022; if (this.look.x || this.look.y) { this.g.player.camera.turn(this.look.x * s, this.look.y * s); this.look.x = this.look.y = 0 } }
  rumble(_p: Player, _strength: number, _seconds: number) {}
}
