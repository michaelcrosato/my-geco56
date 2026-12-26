// The others of a ghost race. Every copy writes down where its own player goes and sends that thirty times a second, by a clock of its own and not by the pictures; and it
// shows the others in their colours, as see-through figures that touch nothing. Nothing in the rules knows of them, so a game does nothing for it.
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import type { Recording } from '../../kit/record'
import type { Shade } from '../../kit/shade'
import { Names } from '../../kit/match/marks'
import type { HubClient, HubInfo } from '../hub'

/** Milliseconds from one message to the next: the hub drops what is above thirty a second. */
const EVERY = 33.4
/** Seconds that go along once more with every message, so that one that is lost costs nothing; and how far behind the newest entry the others are shown, so that they move on smoothly though messages come unevenly. */
const AGAIN = 0.3, LATE = 0.13
/** A message: the area, the number of the recording, the text. */
type News = [area: string, run: number, text: string]
interface Other { id: number; name: string; color: string; area: string; n: number; run?: Recording; shade?: Shade }

export class Ghosts {
  private who?: Entity; private run?: Recording; private n = 0; private text = ''; private due = 0; private readonly timer: ReturnType<typeof setInterval>
  private readonly others: Map<number, Other>; private readonly names: Names
  constructor(readonly g: Game, readonly c: HubClient, readonly info: HubInfo) {
    this.names = new Names(g); this.others = new Map(info.players.filter((p) => p.id !== info.me).map((p) => [p.id, { ...p, area: '', n: -1 }]))
    c.on('message', (d, from) => this.hear(from, d as News)); c.on('leave', ({ id }) => { const o = this.others.get(id); if (o) { this.fade(o); this.others.delete(id) } }); this.timer = setInterval(() => this.send(), 8)
  }
  /** Which part of the game one is in: the others are shown only to whoever is there as well. */
  private get area() { const { challenge: _, $challenge: _c, seed: _s, ...p } = (this.g.sceneParams ?? {}) as Record<string, unknown>; return `${this.g.sceneName} ${JSON.stringify(p)}` }
  /** Whom this copy is about: who the player steers, else what the camera follows. */
  private get hero(): Entity | undefined { const { g } = this, e = g.player.entity ?? g.camera.target; if (!(e instanceof Entity) || !e.alive) return; let top = e; while (top.parent) top = top.parent; return top }

  // ---- out ----
  private send() {
    const { g, c } = this, t = c.time(); if (t < -1500 || !g.sceneName) return; if (t < this.due) return; this.due = Math.max(this.due + EVERY, t - EVERY)
    const e = this.hero; if (e && e !== this.who) { this.who = e; this.run?.stop(); this.run = g.record(e, { seconds: 3 }); this.n++; this.text = '' }
    if (this.run) this.text = this.run.more(AGAIN) || this.text; c.send([this.area, this.n, this.text] satisfies News, { reliable: false })
  }

  // ---- in ----
  private hear(from: number, [area, n, text]: News) {
    const o = this.others.get(from); if (!o || n < o.n) return; if (n !== o.n) { this.fade(o); o.n = n; o.run = undefined } o.area = area
    if (text) { if (!o.run) o.run = this.g.record.read(text); else o.run.take(text) }
  }
  private fade(o: Other) { o.shade?.remove(); o.shade = undefined; this.names.show(o.id, '', '') }
  /** Once a picture: whoever came gets a figure, and the harness of the hub hears where everybody stands. */
  frame() {
    const { g, c, info } = this, e = this.hero, { area } = this
    for (const o of this.others.values()) {
      const here = o.area === area && !!o.run; if (!here) { if (o.shade) this.fade(o); continue } if (!o.shade && e) o.shade = g.ghost(o.run!, { like: e, color: o.color, late: LATE })
      const s = o.shade; if (s?.visible) c.drawn(o.id, s.pos.x, s.pos.y, s.pos.z); this.names.show(o.id, o.name, o.color, s?.visible ? s.pos : undefined, (e as { height?: number } | undefined)?.height)
    }
    if (e && info.me !== null) { const { x, y, z } = e._ob.position; c.drawn(info.me, x, y, z) }
  }
  sceneEnd() { this.names.end(); for (const o of this.others.values()) o.shade = undefined; this.who = this.run = undefined }
  close() { clearInterval(this.timer) }
}
