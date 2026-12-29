// Where he looks when nobody tells him: down to where he will land, into the turn that he is about to take, at whatever makes a noise near him,
// at people and things he comes by, the way the camera looks while he stands, into it when it comes round before him, and about him when there is nothing. The eyes go first, the
// head follows, the chest a little (springs.ts, face.ts). Nothing holds his eye for long, and what he has seen he does not look at again soon.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { clamp, fxRng, wrapAngle } from '../../core/math'
import { t as text } from '../../ui/lines'
import type { Feels, HeroHabit } from './habits'

/** Radians to either side that he turns his head for something, and metres at which he notices somebody, and something. */
const ROUND = 1.25, FAR = 7, NEAR = 4.5
class Eyes {
  private what?: Entity; /** Seconds that he looks on, and until he looks round for something else. */ private long = 0; private next = fxRng.range(0.2, 1); private readonly seen = new WeakMap<Entity, number>()
  /** A glance to nowhere: radians to his left and down. */ private aside = 0; private down = 0; private glance = 0; private bored = fxRng.range(2, 5); /** Seconds that the camera has been before him, and until he minds it again. */ private met = 0; private shy = 0
  find(f: Feels) {
    const { cue, at, on, who, size, speed, dt, stood } = f, v = cue.vel, eye = at.y + 1.12 * size.shoulder; if (cue.look) return; this.long -= dt; this.glance -= dt; this.shy -= dt
    if (cue.on === 'air') { const L = cue.landing; this.what = undefined; if (L && v.y < 1 && L.t < 0.9) f.gaze(at.x + v.x * L.t + on.x * 0.6, L.y, at.z + v.z * L.t + on.z * 0.6, 0.85); return } if (cue.on !== 'ground') return
    const yaw = Math.atan2(on.x, on.z), w = who.wish, a = w.x * w.x + w.z * w.z > 0.04 ? wrapAngle(Math.atan2(w.x, w.z) - yaw) : cue.turn * 0.2; if (cue.going && Math.abs(a) > 0.2) { this.way(f, yaw + clamp(a, -1.4, 1.4), 7, eye - 0.7, 0.8); return }
    // A noise close by has his eyes at once, and as far as his neck goes his head.
    if (this.hears(f)) { const p = this.noise, a = wrapAngle(Math.atan2(p.x - at.x, p.z - at.z) - yaw); this.what = undefined; if (Math.abs(a) < ROUND) f.gaze(p.x, p.y, p.z, 0.9); else this.way(f, yaw + clamp(a, -1.5, 1.5), 4, p.y, 0.8); return }
    // Somebody, or something.
    if ((this.next -= dt) < 0) { this.next = fxRng.range(0.35, 0.6); if (!this.what) this.pick(f, yaw) } const e = this.what; if (e) {
      const p = e.actor || e._ob.visible ? e._ob.position : e.pos, tall = (e as { height?: number }).height ?? 0; if (this.long > 0 && e.alive && !e.parent && Math.abs(wrapAngle(Math.atan2(p.x - at.x, p.z - at.z) - yaw)) < ROUND + 0.2) { f.gaze(p.x, p.y + (e.actor ? 0.9 : 0.5) * tall, p.z, speed > 4 ? 0.6 : 0.9); return } this.what = undefined
    }
    if (stood < 0.4) return
    // The way that the camera looks. If it stands before him he looks up at whoever is there, once in a while.
    const player = who.player; if (player && !player.bot && player.input.view === 'third') {
      const c = wrapAngle(player.input.yaw - yaw), eyes = player.camera.three.position, front = Math.abs(wrapAngle(Math.atan2(eyes.x - at.x, eyes.z - at.z) - yaw)) < 0.8; this.met = front ? this.met + dt : 0
      if (front && this.met > 0.7 && this.shy < 0) { if (this.met > 3.2) this.shy = fxRng.range(9, 20); f.gaze(eyes.x, eyes.y, eyes.z, 0.9); return } if (Math.abs(c) > 0.2 && Math.abs(c) < 1.7) { this.way(f, yaw + clamp(c, -1.3, 1.3), 8, eye - Math.sin(player.input.pitch - 0.2) * 4, 0.6); return }
    }
    if ((this.bored -= dt) < 0) { this.glance = fxRng.range(0.6, 1.7); this.bored = this.glance + fxRng.range(1.6, 5.5); this.aside = fxRng.range(0.3, 1) * (fxRng.next() < 0.5 ? -1 : 1); this.down = fxRng.range(-0.12, 0.25) } if (this.glance > 0) this.way(f, yaw + this.aside, 5, eye - this.down * 5, 0.75)
  }
  /** Where the last noise came from that he turned to, seconds that he still looks there, and until he minds the next; and up to when he has listened. */ private readonly noise = new Vector3(); private hark = 0; private dull = 0; private heard = -1
  /** Did something make itself heard near him just now? Not he himself, nothing faint, no steps, and in a din he soon does not mind any more. */
  private hears({ at, who, speed, dt }: Feels): boolean {
    this.hark -= dt; this.dull -= dt; const mix = who.g.audio?.mixer, log = mix?.log, now = who.g.time; if (log && this.dull < 0) for (let i = log.length - 1; i >= 0 && log[i].time > this.heard && log[i].time > now - 0.25; i--) {
      const h = log[i], p = h.at; if (!p || h.lost === 'off' || h.volume < 0.12 || mix!.makers.get(h) === who /* online his own may come from where he was */ || /^(foot)?step/.test(h.name)) continue; const x = p[0] - at.x, z = p[2] - at.z, d2 = x * x + z * z; if (d2 > FAR * FAR || d2 < 1.2 || Math.abs(p[1] - at.y) > 5) continue
      this.noise.set(p[0], p[1] < at.y + 0.3 ? at.y + 0.8 : p[1], p[2]); this.hark = fxRng.range(0.6, 1.3) * (speed > 4 ? 0.5 : 1); this.dull = this.hark + fxRng.range(0.6, 2.6); break
    } this.heard = now; return this.hark > 0
  }
  private way(f: Feels, yaw: number, far: number, y: number, much: number) { f.gaze(f.at.x + Math.sin(yaw) * far, y, f.at.z + Math.cos(yaw) * far, much) }
  /** The nearest of what is worth a look: people before things, what moves before what does not, and nothing twice in a row. */
  private pick(f: Feels, yaw: number) {
    const { at, who } = f, now = who.g.time; let best: Entity | undefined, most = 0; for (const e of who.g.entities) {
      if (e === who || !e.alive || e.parent || e._ob.visible === false) continue; const x = e.pos.x - at.x, z = e.pos.z - at.z, d2 = x * x + z * z; if (d2 > FAR * FAR || d2 < 0.2) continue
      const d = Math.sqrt(d2), fast = Math.abs(e.vel.x) + Math.abs(e.vel.z), worth = e.actor ? 2.4 + (fast > 1 ? 0.5 : 0) + ((e as { player?: object }).player ? 0.8 : 0) : d > NEAR || e.tags.size === 0 ? 0 : e.tags.has('pickup') ? 1.8 : e.body?.kind === 'dynamic' && fast > 1.5 ? 1.9 : 0; if (!worth) continue
      const s = worth - 0.2 * d - Math.max(0, (this.seen.get(e) ?? 0) - now); if (s > most && Math.abs(wrapAngle(Math.atan2(x, z) - yaw)) < ROUND) { most = s; best = e }
    }
    if (best) { this.what = best; const lively = best.actor && Math.abs(best.vel.x) + Math.abs(best.vel.z) > 0.3; this.long = (best.actor ? fxRng.range(1.3, 2.8) : fxRng.range(0.7, 1.4)) * (f.speed > 4 ? 0.5 : 1) * (lively && f.stood > 1 ? 1.6 : 1); this.seen.set(best, now + this.long + fxRng.range(7, 16) * (lively ? 0.5 : 1) /* what moves about is worth another look */) }
  }
}
export const look: HeroHabit = { say: text`Turn, or go past somebody.`, limb: 'head', out: 0.1, back: 0.1, mind: () => new Eyes(), want: (f) => { if (!f.gazing) (f.mind as Eyes).find(f); return f.gazing } }
