// Plays a song from any beat on, and knows to the millisecond what the ear hears.
import type { Game } from '../game'
import { Band, Kit } from './band'
import { Track } from './music'
import { drumming, tuneful, type Song } from './songs'

/** Seconds every compressor on the way holds the sound back to look ahead: one on the desk, one more in a band. */
const DESK = 0.006
/** What the ear hears at a moment of the page's clock, in time of the sound card. The card's clock moves in jumps and the page's does not, so one is followed with the other. */
export class Ear {
  private k = -1e9; /** Seconds from the sound card to the ear. */ lag = 0.02; private at = -9; private fresh = true; private first: number[] = []
  constructor(readonly g: Game) {}
  private odd = 0
  private get ctx() { return this.g.audio.ctx as AudioContext }
  /** Is there a sound card, and does it run in the same time as the game? */ get live() { return !this.g.tool.hold && this.ctx.state === 'running' && !!this.g.audio.live }
  /** Called often. */
  look() {
    if (this.g.tool.hold) return; const c = this.ctx, p = performance.now() / 1000, k = c.currentTime - p
    // It is never ahead of its true time, only behind by up to one block: the furthest ahead is right. It may drift a little.
    if (Math.abs(k - this.k) > 0.1) { this.k = k; this.fresh = true } else this.k = Math.max(k, this.k - 0.00001)
    if (p - this.at < 0.1) return; this.at = p
    const base = c.baseLatency > 0 && c.baseLatency < 0.3 ? c.baseLatency : 0.005, out = c.outputLatency > 0 && c.outputLatency < 0.7 ? c.outputLatency : 0.012; let lag = base + out
    // The browser also stamps which sample leaves the loudspeaker right now. Where both agree roughly, the stamp is the better one.
    try { const s = c.getOutputTimestamp?.(), x = s?.contextTime && s.performanceTime ? this.k - (s.contextTime - s.performanceTime / 1000) : 0; if (x > 0.001 && x < 0.7 && Math.abs(x - lag) < 0.1) lag = x } catch { /* an older browser */ }
    // Single readings jump about by a block: the middle of the first ones is taken, then it only follows slowly.
    if (this.fresh || Math.abs(lag - this.lag) > 0.05 && ++this.odd > 8) { this.first = []; this.fresh = false; this.odd = 0 } else if (Math.abs(lag - this.lag) <= 0.05) this.odd = 0
    if (this.first.length < 15) { this.first.push(lag); const s = [...this.first].sort((a, b) => a - b); this.lag = s[s.length >> 1] } else if (!this.odd) this.lag += (lag - this.lag) * 0.02
  }
  /** Milliseconds this player's loudspeaker is later, and the screen: found by the delay test. */
  get delays(): { sound: number; picture: number } { const d = this.g.save.$delay; return { sound: +(d?.sound ?? 0) || 0, picture: +(d?.picture ?? 0) || 0 } }
  /** Sound card time that is heard at performance.now() = ms. */
  heard(ms = performance.now()) { return ms / 1000 + this.k - this.lag - DESK - this.delays.sound / 1000 }
}
export interface SongPlayerOptions { /** 0.75 is slower. */ rate?: number; volume?: number }
/** One song that can be played, stopped, and played on from anywhere. Seconds count from its first beat at the speed it is played. */
export class SongPlayer {
  private band?: Band; private track?: Track; private zero = 0; on = false; private fails = false; readonly rate: number; readonly spb: number; private from = 0; private volume: number
  constructor(readonly g: Game, readonly song: Song, kit: Kit, o: SongPlayerOptions = {}) {
    this.rate = o.rate ?? 1; this.spb = 60 / song.bpm / this.rate; this.volume = (o.volume ?? 1) * song.gain; const m = g.audio.mixer; if (g.tool.hold) return
    if (song.score) { this.band = new Band(kit, song.style, { score: song.score, plan: song.sections.map((s) => [s.at, s.level]), rate: this.rate }, m.graph.bus.music, song.sheet); this.band.out.gain.value = this.volume }
  }
  /** Seconds at this speed. */ time(beat: number) { return this.song.time(beat) / this.rate }
  private cut(at: number) { const m = this.g.audio.mixer, s = this.song; this.track = new Track(m, s.track!, m.graph.bus.music, { from: Math.max(0, at * this.rate + (s.found?.beat ?? 0)) }, 0.5); this.track.rate = this.rate; this.track.loop = [0, 1e6]; this.from = at }
  /** Gets ready to play from a beat on. True when it can. */
  ready(at = 0): boolean {
    if (this.g.tool.hold || this.fails) return true; if (this.band) return this.band.has(Math.max(0, at)) || this.g.audio.mixer.ctx.state === 'closed'
    if (!this.track || Math.abs(this.from - this.time(at)) > 0.01) { this.track?.stop(this.g.audio.ctx.currentTime, 0); this.cut(this.time(at)) } return this.track!.ready
  }
  /** Plays so that second s of the song is heard when the sound card says at. s may be below 0: there is silence first. */
  play(s: number, at: number, fade = 0.02) {
    if (this.g.tool.hold) return; const c = this.g.audio.ctx; this.on = true; this.zero = at - s; const first = Math.max(s, 0), when = this.zero + first
    if (this.band) { const b = this.band, beat = first <= 0 ? 0 : this.beatOf(first); b.seek(beat, when); b.start = this.zero; b.out.gain.cancelScheduledValues(0); b.out.gain.setValueAtTime(0.0001, c.currentTime); b.out.gain.linearRampToValueAtTime(this.volume, Math.max(c.currentTime, when - 0.01) + fade) }
    else { const t = this.track; if (!t || Math.abs(this.from - first) > 0.01 || t.started) { t?.stop(c.currentTime, 0.02); this.cut(first) } this.due = when; const o = this.track!.out.gain; o.setValueAtTime(0.0001, c.currentTime); o.linearRampToValueAtTime(this.volume, Math.max(c.currentTime, when - 0.01) + fade) }
  }
  private due = 0
  private beatOf(s: number) { let a = 0, b = this.song.beats + 8; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (this.time(m) < s) a = m; else b = m } return b }
  /** Called on every frame: hands the next notes to the sound card. */
  frame() {
    if (!this.on) return; const c = this.g.audio.ctx, until = c.currentTime + 0.6; if (this.band) { this.band.play(until); return }
    const t = this.track!; if (!t.ready) return; if (!t.started) { t.begin(this.due); if (c.currentTime > this.due) { /* late: it joins where it should be by now */ const late = c.currentTime + 0.25 - this.due; if (late > 0.3) { const s = this.from + late; this.play(s, c.currentTime + 0.25); return } } } t.play(until)
  }
  /** Second of the song at a moment of the sound card's clock. */ at(card: number) { return card - this.zero - (this.band ? DESK : 0) }
  /** Softer or louder. */ loud(v: number, seconds = 0.3) { this.volume = v *= this.song.gain; const o = this.band?.out ?? this.track?.out; o?.gain.setTargetAtTime(v, this.g.audio.ctx.currentTime, seconds / 3) }
  /** The tune, or the drums, step back or return. */
  ease(part: 'all' | 'tune' | 'drums', to: number) { if (this.band) this.band.ease(part === 'tune' ? tuneful : part === 'drums' ? drumming : tuneful, to); else this.track?.out.gain.setTargetAtTime(this.volume * (0.55 + 0.45 * to), this.g.audio.ctx.currentTime, 0.03) }
  stop(fade = 0.08) { if (!this.on) return; this.on = false; const c = this.g.audio.ctx, now = c.currentTime; if (this.band) { this.band.out.gain.cancelScheduledValues(now); this.band.out.gain.setTargetAtTime(0, now, fade / 4); this.band.hush(fade * 1.5) } else { this.track?.stop(now, fade); this.track = undefined } }
  /** For good. */
  end(fade = 0.3) { const now = this.g.audio.ctx.currentTime; this.on = false; this.band?.stop(now, fade); this.track?.stop(now, fade); this.band = this.track = undefined; this.fails = true }
}
