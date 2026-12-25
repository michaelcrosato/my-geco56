// The alarm that guards share. One has seen somebody and calls, then all of them know where; when nobody is seen any more it goes down by the clock:
// they search, then they are careful for a while, then all is as it was.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { toVec, type Place } from '../core/math'
import type { Brain } from './brain'

export type AlarmLevel = 'calm' | 'caution' | 'search' | 'alert'
/** How far they see at each stage, as a share of what they see in peace. */
const WARY: Record<AlarmLevel, number> = { calm: 1, caution: 1.15, search: 1.2, alert: 1.25 }

export class Alarm {
  /** 'calm', 'caution' (they walk faster and look more closely), 'search' (they look for somebody) or 'alert' (they know where somebody is). */ level: AlarmLevel = 'calm'
  /** Seconds until it goes down a stage. It stands still while somebody is seen. */ left = 0
  /** Seconds each stage lasts when nobody is seen: g.alarm.clock.search = 40. */ readonly clock = { alert: 6, search: 22, caution: 30 }
  /** How often it was raised in this scene. */ times = 0
  /** How many come running, the nearest first. The others stay at their posts and look out. */ most = 3
  /** Where somebody was last seen or something was found. */ readonly last = new Vector3()
  /** Whom they are after. */ who?: Entity
  /** Everybody who shares it. */ readonly guards: Brain[] = []
  constructor(readonly g: Game, /** What it is called in the option alarm; '' is the usual one. */ readonly name: string) {}

  /** @internal how closely they look now */ get wary() { return WARY[this.level] }
  private at(p: Place) { toVec(p, this.last, (x, z) => this.g.groundAt(x, z), 'g.alarm') }
  private set(level: AlarmLevel) { this.left = level === 'calm' ? 0 : this.clock[level]; const was = this.level; if (level === was) return; this.level = level; this.g.emit('alarm', level, was, this) }

  /** Somebody was seen here: the nearest come running. For cameras, trip wires and bells of your own: g.alarm.raise(camera.pos, hero). */
  raise(at: Place, who?: Entity) {
    this.at(at); if (who) this.who = who; if (this.level !== 'alert') this.times++; this.set('alert')
    const awake = this.guards.filter((b) => b.on && b.e.alive && !(b.asleep > 0)), busy = awake.filter((b) => b.level === 'alert').length
    for (const b of awake.filter((b) => b.level !== 'alert').sort((a, b) => a.e.dist(this.last) - b.e.dist(this.last)).slice(0, Math.max(0, this.most - busy))) b.after(this.g.range(0.3, 1.1), () => {
      if (b.level === 'alert' || b.asleep > 0) return; const T = this.who
      if (T?.alive && b.hostile(T)) { b.senses.tell(T, true, 'call'); b.senses.sees = false; b.senses.last.copy(this.last) } else b.senses.wonder('call', this.last)
    })
  }
  /** Something was found that should not be there: they are careful from now on, or search the place ('search'). */
  warn(at: Place, stage: 'caution' | 'search' = 'caution') { if (this.level === 'alert' || this.level === 'search' && stage === 'caution') return; this.at(at); this.set(stage); if (stage === 'search') for (const b of this.near(this.most)) if (b.level === 'calm') { b.senses.wonder('call', this.last); b.senses.set('lost') } }
  /** All is well again, at once. */
  calm() { this.set('calm'); this.who = undefined; for (const b of this.guards) if (b.on && b.level !== 'calm') b.senses.set('calm') }
  private near(n: number) { return this.guards.filter((b) => b.on && b.e.alive && !(b.asleep > 0)).sort((a, b) => a.e.dist(this.last) - b.e.dist(this.last)).slice(0, n) }

  /** @internal */ tick(dt: number) {
    if (this.level === 'calm') return; let seen = false
    for (const b of this.guards) { if (!b.on || b.level !== 'alert' || b.senses.unseen > 1.5) continue; seen = true; if (b.sees && b.target) { this.last.copy(b.target.pos); this.who = b.target } }
    if (seen && this.level === 'alert') { this.left = this.clock.alert; return }
    // Those who have lost somebody go on looking as long as the search lasts.
    if (this.level === 'search') for (const b of this.guards) if (b.level === 'lost') b.senses.since = this.g.time
    if ((this.left -= dt) > 0) return
    if (this.level === 'alert') this.set('search'); else if (this.level === 'search') { this.set('caution'); for (const b of this.guards) if (b.on && b.level === 'lost') b.senses.set('calm') } else { this.set('calm'); this.who = undefined }
  }
}
