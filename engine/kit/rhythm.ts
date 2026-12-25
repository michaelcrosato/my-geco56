// Rhythm games: songs, charts from their notes, one clock for ear, eye and finger, and whole rounds for one or two. The beat is there for every other game too.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import type { Player } from '../input/input'
import { check, closest, fail, suggest, warn } from '../core/errors'
import { clamp } from '../core/math'
import { hz } from '../audio/dsp'
import { Ear, SongPlayer } from '../audio/player'
import { ALBUM, idOf, recorded, Song, styleOf, write, type SongOptions, type SongPart } from '../audio/songs'
import { STYLES } from '../audio/styles'
import { checkChart, LEVELS, makeChart, type ChartNote, type RhythmLevel } from './rhythm/chart'
import { dance, STEPS, type DanceOptions } from './rhythm/dance'
import { delayTest } from './rhythm/delay'
import { Hands, lanesOn } from './rhythm/hands'
import { RhythmHud } from './rhythm/hud'
import { Board, laneColors, LOOKS, type RhythmLook } from './rhythm/look'
import { songList } from './rhythm/menu'
import { Ghost, Track, type Judgement, type Live, type PowerKind } from './rhythm/rules'
import { LightStage } from './rhythm/stage'
import { num, percent, shown, sourceOf, t as text } from '../ui/lines'

export { Song } from '../audio/songs'
export type { SongOptions, SongPart, SongNote } from '../audio/songs'
export type { ChartNote, RhythmLevel } from './rhythm/chart'
export type { DanceOptions } from './rhythm/dance'
export type { RhythmLook } from './rhythm/look'
export type { Judgement, Live, PowerKind } from './rhythm/rules'
export { Track as RhythmTrack } from './rhythm/rules'

export interface RhythmConfig {
  /** The songs to choose from: names of the engine's own, or your own as for g.song: ['Neon Harbour', { track: 'chip_stage_2' }, { style: 'jazz', seed: 4, name: 'Blue Door' }]. Default: all twelve of the engine. */
  songs?: (string | SongOptions)[]
  /** Three, four or five lanes, or 'arrows' for the four directions. Default 4. */
  lanes?: 3 | 4 | 5 | 'arrows'
  /** How the notes come: along a road, down a wall, or out of the middle of a ring. Default 'road'. */
  look?: RhythmLook
  /** What golden notes save up for: 'double' points, a 'shield' under which misses do no harm, 'auto' plays by itself for a while, 'steal' takes the other one's streak. false for none. Default 'double'. */
  power?: PowerKind | false
  /** Misses drain it, and at nothing the song is lost. Default: only on hard and expert. */
  health?: boolean
  /** The levels offered. Default all four: easy, normal, hard, expert. */
  levels?: RhythmLevel[]
}
export interface RhythmOptions {
  /** A song by name, as for g.song, or what g.song gave. Default: the one chosen in the menu. */
  song?: string | SongOptions | Song
  /** Default: as chosen in the menu. */
  level?: RhythmLevel
  /** Your own notes, or a function that changes the engine's: (notes, song) => notes.filter(…). */
  chart?: ChartNote[] | ((notes: ChartNote[], song: Song, player: number) => ChartNote[])
  /** As in game({ rhythm }). */ look?: RhythmLook
  /** As in game({ rhythm }). */ power?: PowerKind | false
  /** As in game({ rhythm }). */ health?: boolean
  /** With two players: true shares the song, one plays the tune and one the drums; false is against each other. Default: as chosen in the menu. */
  together?: boolean
  /** Seconds a note is seen before it is hit. Default 1.9 on easy to 1.1 on expert. */
  ahead?: number
  /** For practice: 0.75 plays slower, at the same pitch. */
  rate?: number
  /** For practice: only this part of the song, in beats or by the name of a part: [32, 64], 'chorus'. It goes round until somebody leaves. */
  part?: [number, number] | SongPart['name']
  /** How well computer players play, 0 to 1. Default by level. */
  skill?: number
  /** The engine's stage of lights. Default: only if the game has built nothing before it calls g.rhythm(). */
  stage?: boolean
  /** Set false to place the camera yourself. */
  camera?: boolean
  /** Where the line lies on which notes are hit. Default [0, 1, 0]. */
  at?: [number, number, number]
  /** Runs at the end instead of the panel with the results. */
  done?: (round: Round) => void
}
/** What g.on('hit') and g.on('miss') tell. */
export interface RhythmHit { player: number; lane: number; how: Judgement; /** Seconds, + is late. */ off: number; gold: boolean; streak: number; /** Where on the board. */ at: Vector3; why?: 'late' | 'let go' | 'avoid' }

/** 97.4% */ const exact = (k: number) => `${num(k * 100, 1)}%`, on = (song: string, level: RhythmLevel) => text`*${song}* (${NAME[level]})` /* a song and how hard it was played */
const AHEAD: Record<RhythmLevel, number> = { easy: 1.9, normal: 1.6, hard: 1.35, expert: 1.12 }, SKILL: Record<RhythmLevel, number> = { easy: 0.62, normal: 0.74, hard: 0.84, expert: 0.92 }, NAME: Record<RhythmLevel, string> = { easy: text`Easy` /* how hard, max 10 */, normal: text`Normal` /* how hard, max 10 */, hard: text`Hard` /* how hard, max 10 */, expert: text`Expert` /* how hard, max 10 */ }
const kits = new WeakMap<Game, { ear: Ear; songs: Map<string, Song>; round?: Round; pulse: Pulse }>()
const kitOf = (g: Game) => { let k = kits.get(g); if (!k) kits.set(g, k = { ear: new Ear(g), songs: new Map(), pulse: new Pulse(g) }); return k }

/** Makes, or finds, a song. */
function song(g: Game, o: string | SongOptions | Song, where = 'g.song'): Song {
  if (o instanceof Song) return o; if (typeof o === 'string') o = ALBUM.some((a) => idOf(a.name) === idOf(o as string)) ? { name: o } : g.assets.has('music', o) || (g.tool.catalog?.music ?? []).includes(o) ? { track: o } : styleOf(o) ? { style: o } : { name: o }
  check(o, 'SongOptions', where); const all = kitOf(g).songs, key = JSON.stringify(o); let s = all.get(key); if (s) return s
  const own = o.name !== undefined && !o.style && !o.track ? ALBUM.find((a) => idOf(a.name) === idOf(o.name!)) : undefined, opt: SongOptions = { ...own, ...o }
  if (opt.key !== undefined && Number.isNaN(hz(opt.key + '4'))) fail(`${where}({ key: '${opt.key}' }) is not a note.`, "Use a letter from A to G, with # or b if you like: 'D', 'F#', 'Bb'.")
  if (opt.track) {
    const m = g.assets.meta('music', opt.track) as any; if (!m) fail(`${where}({ track: '${opt.track}' }): there is no such recording in this game.`, `${closest(opt.track, [...g.assets.names('music'), ...(g.tool.catalog?.music ?? [])], 3).map((n) => `"${n}"`).join(', ') || 'Put the MP3 into assets/music of your game'}. Search with ./geco find music.`)
    if (!m.rhythm) fail(`${where}({ track: '${opt.track}' }): the build has not looked for its beats.`, `Write the name in quotes in your code, or add it to game({ assets: ['${opt.track}'] }).`); s = recorded(opt, opt.track, m.rhythm, m.title?.replace(/^.*: /, ''))
  } else {
    const st = styleOf(opt.style ?? ''); if (!st) fail(opt.style ? `${where}({ style: '${opt.style}' }): there is no such style.` : `${where}: there is no song called "${opt.name}".`, opt.style ? suggest(opt.style, Object.keys(STYLES)) : `The engine has ${ALBUM.map((a) => `'${a.name}'`).join(', ')}. To have one written add a style: { name: '${opt.name}', style: 'jazz' }.`)
    s = write(opt, st!)
  }
  s.name = opt.name ?? (s.name || `${s.style[0].toUpperCase()}${s.style.slice(1)} ${opt.seed ?? 1}`); s.id = idOf(s.name); s.place = opt.place ?? s.place; s.by = opt.by ?? s.by; const like = ALBUM.find((a) => a.style === s!.style) ?? ALBUM[(opt.track?.length ?? 0) % ALBUM.length]; s.colors = opt.colors ?? like.colors; all.set(key, s); return s
}

/** The beat as the rules know it: it moves in steps, follows what is heard, and never goes back while a piece plays. */
class Pulse {
  beat = 0; spb = 0; private was = -1; private id: unknown; private part?: SongPart
  constructor(readonly g: Game) {}
  tick(dt: number, r?: Round) {
    const { g } = this
    if (r && !r.over) { if (this.id !== r) { this.id = r; this.was = -1; this.part = undefined } this.spb = r.spb; this.beat = r.beat; this.tell(r); return }
    const m = g.audio.music, bpm = m.player.bpm; if (!bpm) { this.spb = 0; this.beat = 0; this.id = undefined; return }
    const now = m.player.now; if (this.id !== now) { this.id = now; this.beat = 0; this.was = -1 } this.spb = 60 / bpm; const E = kitOf(g).ear, heard = E.live && !g.pace ? m._beatAt(E.heard()) : undefined
    if (heard === undefined) this.beat += dt / this.spb; else { const next = this.beat + dt / this.spb, off = heard - next; this.beat = Math.abs(off) > 1 ? heard : next + clamp(off * 0.2, -0.4 * dt / this.spb, dt / this.spb); if (heard < this.was - 1) this.was = -1 } this.tell()
  }
  private tell(r?: Round) {
    const b = Math.floor(this.beat + 1e-6); if (b === this.was || this.beat < 0) return; if (b < this.was) this.was = b - 1; const M = r?.song.meter ?? 4; this.was = b
    if (r) { const s = r.song.section(b); if (s !== this.part) { this.part = s; this.g.emit('section', s) } } if (b % M === 0) this.g.emit('bar', b / M); this.g.emit('beat', b, b % M)
  }
}

/** One song being played. */
export class Round {
  readonly song: Song; readonly level: RhythmLevel; readonly lanes: number; readonly arrows: boolean; readonly look: RhythmLook; readonly together: boolean; readonly practice: boolean
  /** One for each player: score, streak, best, accuracy, stars, counts, charge, power, health, late. */ readonly tracks: Track[] = []
  /** Seconds of the song now, at the speed it is played. Below 0 before the first beat. */ time: number
  /** Seconds of a beat. */ readonly spb: number
  /** The song is over, or lost. */ over = false; won = false
  /** Places round the stage where dancers are well seen, nearest first. */ readonly spots: [number, number][]
  /** The board of each player: at(lane) gives a place in the world. */ readonly boards: Board[] = []
  private ghosts: (Ghost | undefined)[] = []; private stand: boolean[] = []; private player: SongPlayer; private ear: Ear; private hands: Hands; private hud?: RhythmHud; private stage?: LightStage; private from: number; private to: number; private begun = false; private halted = false; private waited = 0; private count = 9; private drift = 0; private kick = 0; private seen = 0; private zones: { l: number; r: number; spots: { x: number; y: number }[] }[] = []; private laid = ''; private eased: boolean[] = []; private bend = 0; private readonly demo: boolean; private taught = new Set<string>(); private shown = 0; private readonly colors: string[]
  constructor(readonly g: Game, readonly o: RhythmOptions, C: RhythmConfig) {
    const P = g.sceneParams ?? {}, opt = (k: string) => { try { return g.option(k) } catch { return undefined } }; this.demo = !!g.demo
    this.song = song(g, o.song ?? (P.level !== undefined ? named(C, String(P.level)) : undefined) ?? list(C)[this.demo ? Math.floor(g.rng.next() * list(C).length) : 0], 'g.rhythm → song')
    const lv = o.level ?? P.difficulty ?? opt('difficulty') ?? 'normal', low = String(lv).toLowerCase() as RhythmLevel; if (!LEVELS.includes(low)) fail(`g.rhythm({ level: '${lv}' }): there is no such level.`, suggest(String(lv), LEVELS)); this.level = low
    this.arrows = C.lanes === 'arrows'; this.lanes = C.lanes === 'arrows' ? 4 : C.lanes ?? 4; this.look = o.look ?? C.look ?? 'road'; if (!LOOKS.includes(this.look)) fail(`g.rhythm({ look: '${this.look}' }): there is no such look.`, suggest(this.look, LOOKS))
    const who = this.demo ? g.players.slice(0, 1) : g.players.slice(0, 2), two = who.length > 1, kind = o.power ?? C.power ?? 'double', power = kind === 'steal' && !two ? 'double' : kind, S = this.song, rate = clamp(o.rate ?? 1, 0.4, 2), health = this.demo ? false : o.health ?? C.health ?? (this.level === 'hard' || this.level === 'expert')
    if (g.players.length > 2 && !this.demo) warn(`g.rhythm() is for one or two players, not ${g.players.length}.`, 'Set players: { max: 2 }.')
    this.together = two && (o.together ?? (P.mode === 'together' || sourceOf(String(opt('two'))) === 'Together')); this.practice = !!o.part; this.ear = kitOf(g).ear; this.player = new SongPlayer(g, S, g.audio.music.kit, { rate }); this.spb = this.player.spb
    const part = typeof o.part === 'string' ? (() => { const x = S.sections.find((x) => x.name === o.part); if (!x) fail(`g.rhythm({ part: '${o.part}' }): this song has no such part.`, `It has ${[...new Set(S.sections.map((x) => x.name))].join(', ')}.`); return [x!.at, x!.at + x!.beats] })() : o.part ?? (this.demo ? [S.sections.find((x) => x.name === 'chorus')?.at ?? 0, S.beats] : undefined)
    this.from = part ? this.player.time(part[0]) : 0; this.to = part ? this.player.time(part[1]) : S.seconds / rate; const lead = this.demo ? 0.4 : Math.max(2.4, 4 * this.spb); this.time = this.from - lead
    const colors = this.colors = laneColors(this.lanes, S.colors), at = o.at ?? [0, 1, 0]
    who.forEach((p, i) => {
      const base = makeChart(S, this.level, this.lanes, this.together ? (i ? 'drums' : 'tune') : 'all'), notes = typeof o.chart === 'function' ? checkChart(o.chart(base, S, i), S, this.lanes, 'the notes that chart() gave') : o.chart ? checkChart(o.chart, S, this.lanes) : base
      const inside = part ? notes.filter((n) => n.t >= part[0] && n.t < part[1]) : notes, tell = (n: Live, how: Judgement, off: number, why?: RhythmHit['why']): RhythmHit => ({ player: i, lane: why ? n.lane : n.state === 2 && n.to !== undefined ? n.to : n.lane, how, off, gold: !!n.gold, streak: this.tracks[i].streak, at: this.boards[i].at(n.lane), why })
      const T = new Track(inside, (b) => this.player.time(b), this.level, this.lanes, power, health, {
        hit: (n, how, off, tail) => { const h = tell(n, how, off); if (tail && n.to === undefined) { this.boards[i].burst(n.lane, 1); return } this.boards[i].burst(h.lane, how === 'perfect' ? 0 : how === 'great' ? 1 : 2, n.gold); this.hud?.judge(i, how, off); this.ease(i, true); if (how === 'perfect') this.kick = Math.max(this.kick, 0.35); g.emit('hit', h) },
        miss: (n, why) => { this.boards[i].miss(n.lane, why === 'avoid'); this.boards[i].burst(n.lane, 3); this.hud?.judge(i, 'miss', 0, why === 'avoid' ? text`Ouch!` /* touched a thorn */ : why === 'let go' ? text`Let go` /* a long note was not held to its end */ : ''); if (why === 'avoid') { this.sound('zap', 0.5); this.rumble(p, 0.7) } this.ease(i, false); g.emit('miss', tell(n, 'miss', 0, why)) },
        stray: () => {}, streak: (n) => { if (!this.demo) { this.hud?.shout(text`${n} in a row`, two ? p.name : ''); this.sound('gem', 0.35) } g.emit('streak', { player: i, n }) }, broke: (n) => { g.emit('streak', { player: i, n: 0, was: n }) },
        power: (on) => { if (on) { this.sound('levelup', 0.5); this.rumble(p, 0.5); this.kick = 1; if (T.kind === 'steal') { const x = this.tracks[1 - i], n = Math.floor(x.streak / 2); x.streak -= n; T.streak += n; T.best = Math.max(T.best, T.streak); this.boards[1 - i].miss(0, true) } } g.emit('power', { player: i, on }) }, charged: () => this.sound('powerup', 0.35), down: () => this.fall(i),
      }, 4 * this.spb)
      this.tracks.push(T); const B = new Board(this.look, this.lanes, S.colors, S.colors[2], this.arrows, T); B.ahead = (o.ahead ?? AHEAD[this.level]) * (this.look === 'fall' ? 0.9 : this.look === 'ring' ? 0.85 : 1); const w = this.width(two); B.group.position.set(at[0] + (two ? (i ? -1 : 1) * w / 2 : 0), at[1] + (this.look === 'ring' ? 2.6 : this.look === 'fall' ? -0.4 : 0), at[2]); g.scene.add(B.group); this.boards.push(B)
      this.ghosts.push(this.demo || p.bot ? new Ghost(T, this.demo ? 0.97 : o.skill ?? SKILL[this.level], g.rng) : undefined); this.stand.push(p.bot && !this.demo)
    })
    this.spots = [[4.4, 5.5], [-4.4, 5.5], [7.2, 8], [-7.2, 8], [4, 11], [-4, 11], [10.4, 11.5], [-10.4, 11.5], [7, 14.5], [-7, 14.5]].map(([x, z]) => [at[0] + x + (two ? Math.sign(x) * 2.2 : 0), at[2] + z])
    this.hands = new Hands(g, this.lanes, (ms) => this.over || g.paused || !this.begun || this.halted ? undefined : this.heard(ms), (x, y, t) => this.under(x, y, t))
    if (!this.demo) { this.hud = new RhythmHud(g, this.tracks, who.map((p) => two ? p.name : undefined), colors, `${shown(S.name)} · ${NAME[this.level]}`, S.sections.map((s) => [s.beats, s.name]), !!power); this.relabel(); g.on('device', () => this.relabel()); g.on('setting', () => this.relabel()); if (!this.practice) this.hud.shout(shown(S.name), [S.place, S.by].map((x) => x && shown(x)).filter(Boolean).join(' · '), true) }
    if (g.music.now) g.music(null, { fade: 0.4 }); kitOf(g).round?.leave(); kitOf(g).round = this; g.onEnd(() => this.leave())
    if (o.stage ?? !(g.terrainHeight || g.entities.length)) this.stage = new LightStage(g, S, two)
  }
  private gone = false
  private sound(name: string, volume: number) { if (!this.demo) this.g.sfx(name, { volume, bus: 'sfx' }) }
  private rumble(p: Player, k: number) { if (p.local && !p.bot) p.input.rumble(k, 0.2) }
  /** The tune is only heard while it is hit. */
  private ease(i: number, on: boolean) { if (this.demo || this.eased[i] === !on) return; this.eased[i] = !on; const two = this.tracks.length > 1; this.player.ease(this.together ? (i ? 'drums' : 'tune') : 'all', on || two && !this.together ? 1 : 0.25) }
  private relabel() { const { g } = this, D = g.inputs.devices; this.tracks.forEach((_, i) => { const p = g.players[i]; if (!p) return; const kind = p.bot || !p.local ? 'none' : D.kind(p), half = p.local && !p.bot ? D.seat(p).keys : ''; const one = (a: string) => { if (kind === 'none' || kind === 'touch') return ''; if (kind === 'keyboard' && half) { const x = g.inputs.actions.find((x) => x.name === a); return x ? D.keys.name(x[half][0] ?? '').replace(/^Arrow/, '') : '' } return g.glyph(a, p) }; this.hud?.label(i, [...this.tracks[0].down.map((_, l) => one(`lane${l + 1}`)), kind === 'touch' ? text`Tap` /* with a finger, max 8 */ : one('power') || text`Power` /* a control: doubles the points for a while, max 8 */]) }) }

  // ---- time ----
  /** Second of the song that is heard at a moment of performance.now(). */
  private heard(ms?: number) { return this.ear.live && this.player.on ? this.player.at(this.ear.heard(ms)) : this.time }
  /** The beat now, with its fraction. */ get beat() { return this.song.beat(this.time) * this.player.rate }
  /** How full the song is just now, 0 to 1. */ get full() { return this.beat < 0 ? 0.35 : this.song.section(this.beat).level }
  private sync(fade = 0.02) { this.ear.look(); const heard = this.ear.heard(), wait = Math.max(0.05, this.g.audio.ctx.currentTime - heard + 0.07); this.player.play(this.time + wait, heard + wait, fade); this.drift = 0 }
  /** @internal one step, before anybody's input is read */
  _advance(dt: number) {
    if (this.over || this.gone) return; const { g, ear, player } = this, online = !!g.pace
    if (!this.begun) { if (ear.live && !online && !player.ready(this.song.beat(this.from) * player.rate) && (this.waited += dt) < 9) return; this.begun = true }
    // After a pause the song comes back a little earlier, with a count: what was hit stays hit.
    if (this.halted) { this.halted = false; if (this.time > this.from) { this.time = Math.max(this.from - 0.5, this.time - Math.max(1.6, 3 * this.spb)); this.count = 3; this.resumed = this.time } }
    this.time += dt
    if (ear.live && (player.on || player.ready(Math.max(0, this.beat)))) {
      if (!player.on) this.sync(this.time > 0.1 ? 0.5 : 0.02); const off = this.heard() - this.time
      if (online) { this.drift = Math.abs(off) > 0.045 ? this.drift + dt : 0; if (this.drift > 0.6) this.sync(0.05) } // everybody runs the same steps, so the sound follows them
      else if (Math.abs(off) > 0.35) this.time += off; else this.time += clamp(off * 0.25, -dt * 0.6, dt * 1.5)
    }
  }
  private resumed = -1e9
  /** @internal one step, once input is there */
  _tick(dt: number) {
    if (this.over || this.gone || !this.begun) return; const { g } = this, t = this.time, online = !!g.pace, end = this.to
    // Three, two, one: before the first beat, and before the place where it was paused.
    const zero = this.resumed > -1e8 ? this.resumed + Math.max(1.6, 3 * this.spb) : this.from, left = Math.ceil((zero - t) / this.spb - 1e-6); if (left !== this.count && left >= 0 && left <= 3) { this.count = left; if (left > 0) { this.hud?.shout(String(left)); this.sound('tick', 0.7) } else this.resumed = -1e9 }
    this.tracks.forEach((T, i) => {
      // Somebody who leaves an online game is replaced by the computer, and the computer by somebody who comes.
      const p = g.players[i]; if (p?.bot && !this.ghosts[i]) { this.ghosts[i] = new Ghost(T, this.o.skill ?? SKILL[this.level], g.rng, t); this.stand[i] = true } else if (p && !p.bot && this.stand[i]) { this.ghosts[i] = undefined; this.stand[i] = false }
      const ghost = this.ghosts[i]; if (ghost) ghost.tick(t); else if (p) for (let l = 0; l < this.lanes; l++) { const a = `lane${l + 1}`, I = p.input; if (I.pressed(a)) T.press(l, Hands.time(p, l, t)); else if (I.released(a)) T.release(l, Hands.time(p, l, t)) }
      if (!ghost && g.inputs.index.has('power') && p?.input.pressed('power')) this.use(i); T.tick(t, dt, online ? 0.22 : g.tool.hold ? 0 : 0.03)
    })
    if (p2(this.tracks) && this.together) { /* two on one song stand and fall together */ const h = (this.tracks[0].health + this.tracks[1].health) / 2; for (const x of this.tracks) x.health += (h - x.health) * dt }
    if (t < end) return; if (this.practice || this.demo) { this.time = this.from - (this.demo ? 0 : 2 * this.spb); for (const T of this.tracks) { for (const n of T.notes) { n.state = 0; n.paid = 0; n.how = undefined } T.skip(this.from) } this.ghosts = this.ghosts.map((x, i) => x && new Ghost(this.tracks[i], this.demo ? 0.97 : this.o.skill ?? SKILL[this.level], g.rng)); if (this.ear.live) this.sync(0.05); return } this.finish()
  }
  /** Lights the power of a player, if golden notes have filled it. */ use(player = 0) { return this.tracks[player]?.use() ?? false }
  /** Lets the computer play for somebody: skill 1 hits every note to the millisecond. For tests, scripts and demonstrations. */
  play(skill = 1, player = 0) { const T = this.tracks[player]; this.ghosts[player] = new Ghost(T, skill, this.g.rng, this.time); this.stand[player] = false; return this }
  /** Goes to a beat of the song at once. */
  skip(beat: number) { this.time = this.player.time(beat) - 0.05; for (const T of this.tracks) T.skip(this.time); this.ghosts = this.ghosts.map((x, i) => x && new Ghost(this.tracks[i], this.o.skill ?? 1, this.g.rng, this.time)); this.begun = true; if (this.ear.live && this.player.ready(beat)) this.sync(0.05); else this.player.stop() }

  // ---- the end ----
  private stats(T: Track) { const c = T.counts, late = Math.round(T.late * 1000); return { [text`Score`]: T.score, [text`Accuracy`]: exact(T.accuracy), [text`Best streak` /* hits in a row */]: T.best, [text`Perfect, great, good` /* how many of each */]: `${num(c.perfect)} · ${num(c.great)} · ${num(c.good)}`, [text`Missed` /* how many notes */]: c.miss, [text`Timing` /* how exactly somebody hits the beat */]: Math.abs(late) < 1 ? text`${0} ms` /* thousandths of a second */ : late > 0 ? text`${late} ms late` : text`${-late} ms early` } }
  private fall(i: number) {
    if (this.over) return; const two = this.tracks.length > 1; if (two && !this.together) { const x = this.tracks[1 - i]; if (!x.out) return } this.over = true; this.player.stop(1.4); this.hud?.hide(); this.sound('powerdown', 0.7); const done = clamp((this.time - this.from) / (this.to - this.from)); this.g.emit('songover', this)
    if (this.o.done) { this.o.done(this); return } this.g.lose({ title: text`The music stops`, text: text`${percent(Math.round(done * 100) / 100)} of *${this.song.name}* (${NAME[this.level]})` /* so far somebody came in a song, and how hard it was */, stats: this.stats(this.tracks[0]), tip: text`Health comes back with every note you hit. The easier levels have none to lose.`, delay: 1.4 })
  }
  private finish() {
    const { g, tracks, song: S } = this; this.over = true; this.won = true; this.player.stop(0.4); this.hud?.hide(); const [T, U] = tracks, sum = tracks.reduce((s, x) => s + x.score, 0); this.boards.forEach((b) => { for (let l = 0; l < this.lanes; l++) b.burst(l, 0, true) }); this.sound('cheer', 0.5); g.emit('songover', this); let fresh = false
    if (!U || this.together) { const all = { ...g.save.songs }, key = this.together ? `${this.level}+` : this.level, was = all[S.id]?.[key], acc = tracks.reduce((s, x) => s + x.final, 0) / tracks.length; fresh = !this.ghosts[0] && (!was || sum > was.score); if (!this.ghosts[0] && (this.player.rate >= 1)) { all[S.id] = { ...all[S.id], [key]: { score: Math.max(sum, was?.score ?? 0), accuracy: Math.max(acc, was?.accuracy ?? 0), streak: Math.max(T.best, was?.streak ?? 0), stars: Math.max(stars(acc), was?.stars ?? 0), full: !!was?.full || tracks.every((x) => x.full) } }; g.save.songs = all } fresh &&= !!was }
    if (this.o.done) { this.o.done(this); return } const acc = tracks.reduce((s, x) => s + x.final, 0) / tracks.length, late = T.late * 1000, tip = Math.abs(late) > 22 && !this.ghosts[0] && !U ? late > 0 ? text`Your taps come ${Math.round(late)} ms late. The *Timing* test in the settings puts that right.` : text`Your taps come ${Math.round(-late)} ms early. The *Timing* test in the settings puts that right.` : undefined
    if (U && !this.together) { const w = T.score >= U.score ? 0 : 1, mine = g.players.filter((p) => p.local && !p.bot), won = mine.length !== 1 || mine[0].index === w, o = { title: T.score === U.score ? text`A draw!` : text`${g.players[w].name} wins!`, text: on(S.name, this.level), scores: tracks.map((x, i) => ({ name: g.players[i].name, color: g.players[i].color, score: x.score, text: `${exact(x.accuracy)} · ${text`best streak ${x.best}`}` })), delay: 1.2 }; if (won) g.win(o); else g.lose(o); return }
    const full = tracks.every((x) => x.full); g.win({ title: full ? text`Not one missed!` : fresh ? text`New record!` : S.name, text: `${full || fresh ? on(S.name, this.level) : NAME[this.level]}${this.together ? ` · ${text`Together` /* two play a song together */}` : ''}`, stars: stars(acc), stats: U ? { [text`Score`]: sum, [text`Accuracy`]: exact(acc), [text`${g.players[0].name}, tune` /* who played the tune */]: percent(T.accuracy), [text`${g.players[1].name}, drums` /* who played the drums */]: percent(U.accuracy) } : this.stats(T), tip, delay: 1.2 })
  }
  /** @internal */ _mute(on: boolean) { this.player.loud(on ? 0 : 1, 0.5) }
  /** Ends the round and frees everything. The scene does it by itself. */
  leave() { if (this.gone) return; this.gone = this.over = true; this.player.end(0.3); this.hands.end(); this.hud?.remove(); for (const b of this.boards) b.dispose(); const k = kitOf(this.g); if (k.round === this) k.round = undefined }
  /** Somebody or something dances to it: r.dance(g.character('toy_knight', { pos: r.spots[0] })). */
  dance(who: Entity | Entity[], o: DanceOptions = {}) { this.g.dance(who, o) }

  // ---- what one sees ----
  private width(two: boolean) { return (this.look === 'ring' ? 7 : this.lanes) + (two ? 1.3 : 0) }
  /** @internal */ _sample(p: Player, v: DataView) { this.hands.sample(p, v, this.time) }
  /** @internal once per picture */
  _frame(dt: number) {
    if (this.gone) return; const { g, ear, player } = this; if (g.paused && !this.halted && this.begun && !this.over && !this.demo) { this.halted = true; this.player.stop(0.06); this.hands.free() } if (!g.paused || this.demo) player.frame()
    const live = ear.live && player.on, t = live ? this.heard() + ear.delays.picture / 1000 : this.time + (g.paused || this.over ? 0 : (g.alpha - 1) / 60); this.seen = live && Math.abs(t - this.seen) < 0.05 ? Math.max(this.seen, t) : t
    const beat = this.song.beat(this.seen) * player.rate, x = ((beat % 1) + 1) % 1, pulse = beat < -4 ? 0 : Math.exp(-x * 5), power = this.tracks.some((T) => T.power > 0); this.kick *= Math.exp(-dt * 5)
    this.boards.forEach((b) => b.frame(dt, this.seen, beat, this.spb, pulse)); this.stage?.frame(dt, beat, this.over ? 1 : this.full, pulse, power); if (this.over) for (const b of this.boards) b.u.uFade.value *= Math.exp(-dt * 3); else this.hud?.frame(dt, (this.seen - this.from) / (this.to - this.from), this.seen < this.from)
    this.lay(dt, pulse); if (!this.demo && !this.over) this.teach()
  }
  /** The first time a kind of note comes, a line says what to do with it. */
  private teach() {
    if (this.practice || this.ghosts[0] || this.g.tool.quiet) return; const T = this.tracks[0]; for (; this.shown < T.notes.length && T.notes[this.shown].at < this.seen + this.boards[0].ahead * 0.9; this.shown++) { const n = T.notes[this.shown], kind = n.avoid ? 'avoid' : n.to !== undefined ? 'slide' : n.d ? 'hold' : n.gold && T.kind ? 'gold' : ''; if (!kind || this.taught.has(kind)) continue; this.taught.add(kind); const seen = this.g.save.$notes ?? {}; if ((seen[kind] ?? 0) >= 2) continue; this.g.save.$notes = { ...seen, [kind]: (seen[kind] ?? 0) + 1 }; this.g.hud?.toast({ avoid: text`Thorns: *leave them alone*` /* notes with thorns must not be hit */, slide: text`Slide: press, then end on the *other lane*` /* a long note that leads from one lane to another */, hold: text`Press and *hold* to the end` /* a long note */, gold: text`Gold fills your *power*: half full is enough` /* golden notes */ }[kind]!, { icon: kind === 'avoid' ? 'warning' : 'star', kind: kind === 'avoid' ? 'bad' : 'good' }) }
  }
  /** The camera fits the lanes into any screen; then the names of keys and the zones of fingers follow from where the lanes are on it. */
  private lay(dt: number, pulse: number) {
    const { g, look } = this, two = this.boards.length > 1, rig = g.camera, cam = rig.three, W = g.root.clientWidth || 1, H = g.root.clientHeight || 1, asp = W / H, tall = asp < 0.8, fov = 50, tan = Math.tan(fov * Math.PI / 360), ring = look === 'ring', wide = this.width(two) * this.boards.length - (two ? 1.3 : 0), at = this.o.at ?? [0, 1, 0]
    if (this.o.camera !== false && !g.over) {
      const part = tall ? 0.95 : two ? (asp < 1.9 ? 0.66 : 0.7) : asp < 1.4 ? 0.62 : look === 'road' ? 0.42 : 0.5, high = ring ? 7 : 9.8, d0 = wide / part / (2 * tan * asp), d = look === 'road' ? d0 : Math.max(d0, high / 2 / tan / (tall ? 0.8 : 1)); this.bend += ((this.tracks.some((T) => T.power > 0) ? 1 : 0) - this.bend) * Math.min(1, dt * 3); const calm = g.save.$shake ?? 1, in1 = 1 - 0.03 * this.bend - (0.006 * pulse * this.full + 0.012 * this.kick) * calm, sway = this.demo ? Math.sin(this.seen * 0.13) * 2.4 : 0
      if (look === 'road') { const lift = tall ? 0.66 : 0.5, D = d * in1, y = tall ? 0.2 : 0.14, aim = lift - Math.atan((1 - 2 * y) * tan); rig.look([at[0] + sway, at[1] + D * Math.sin(lift), at[2] - D * Math.cos(lift)], [at[0] + sway * 0.4, at[1] + D * Math.sin(lift) - 10 * Math.sin(aim), at[2] - D * Math.cos(lift) + 10 * Math.cos(aim)], fov) }
      else { const y = at[1] + (ring ? 2.6 : 3.6); rig.look([at[0] + sway, y + (ring ? 0.5 : 0), at[2] - d * in1], [at[0], y, at[2]], fov) }
    }
    cam.updateMatrixWorld(); const key = `${W}|${H}|${this.boards.length}|${Math.round(cam.position.z * 4)}|${this.hud ? 1 : 0}`; if (key === this.laid || !this.hud) return; this.laid = key; cam.updateProjectionMatrix()
    const u = parseFloat(getComputedStyle(g.root).getPropertyValue('--g-u')) || 1, touch = g.inputs.devices.kind(g.player) === 'touch', px = (p: Vector3) => { p.project(cam); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H } }
    this.zones = this.boards.map((b, i) => {
      b.group.updateWorldMatrix(true, false); const spots = this.tracks[i].down.map((_, l) => px(b.at(l, new Vector3()))), l = spots[0].x, r = spots.at(-1)!.x, mid = ring ? px(b.group.localToWorld(new Vector3(0, 0, 0))) : { x: (l + r) / 2, y: 0 }, a = two ? (i ? W / 2 : 0) : 0, z = two ? W / 2 : W, n = this.lanes; if (!ring) mid.y = Math.min(...spots.map((s) => s.y)) - H * (tall ? 0.2 : 0.24); else mid.y -= H * 0.13
      const keys = spots.map((s) => ({ x: ring ? s.x + (s.x - mid.x) * 0.3 : s.x, y: ring ? s.y + (s.y - mid.y - H * 0.13) * 0.3 : Math.min(H - 16 * u, s.y + 40 * u) })), zones = touch && !ring ? spots.map((_, k): [number, number] => [a + (z - a) * k / n, a + (z - a) * (k + 1) / n]) : null, edge = (r - l) / Math.max(1, n - 1) / 2; this.hud!.place(i, keys, mid, zones, tall, W, H, u, ring ? mid.x - (spots[0].y, H * 0.42) : l - edge, ring ? mid.x + H * 0.42 : r + edge, this.colors); return { l: a, r: z, spots }
    })
  }
  /** Which lane lies under a finger: the whole width of the screen belongs to the lanes, so that thumbs have room; on a ring it is the nearest. A mouse has to be near. */
  private under(x: number, y: number, t: Element | null): ReturnType<import('./rhythm/hands').Seen> {
    const box = this.g.root.getBoundingClientRect(), pow = t?.closest?.<HTMLElement>('[data-player]'); if (pow) return { player: +pow.dataset.player!, power: true }; if (t?.closest?.('[data-f],button,.ui-pause')) return null; const X = x - box.left, Y = y - box.top, i = this.zones.findIndex((z) => X >= z.l && X < z.r); if (i < 0) return null; const z = this.zones[i], n = this.lanes
    if (t && Y < box.height * 0.16) return null; if (this.look === 'ring') { let best = 0, d = 1e9; z.spots.forEach((s, k) => { const q = Math.hypot(s.x - X, s.y - Y); if (q < d) { d = q; best = k } }); return { player: i, lane: best } }
    return { player: i, lane: clamp(Math.floor((X - z.l) / (z.r - z.l) * n), 0, n - 1) }
  }
}
const p2 = (l: unknown[]) => l.length > 1
const stars = (a: number) => a >= 0.93 ? 3 : a >= 0.8 ? 2 : a >= 0.55 ? 1 : 0
const list = (C: RhythmConfig): (string | SongOptions)[] => C.songs?.length ? C.songs : ALBUM.map((a) => a.name)
/** The song of the menu with this id. */
const named = (C: RhythmConfig, id: string) => list(C).find((s, i) => idOf(typeof s === 'string' ? s : s.name ?? s.track ?? `${s.style} ${s.seed ?? 1}`) === idOf(id) || String(i + 1) === id)

export interface RhythmCall {
  /** Plays a song as a whole round, with notes, points and results. In a game with game({ rhythm }) it needs nothing: g.rhythm(). */
  (o?: RhythmOptions): Round
  /** The round that is playing. */ readonly now?: Round
  /** The songs of the menu. */ readonly songs: Song[]
  /** The notes of a song for a level, to look at or to change. */ chart(song: string | SongOptions | Song, level: RhythmLevel, lanes?: number): ChartNote[]
  /** The ten second test of loudspeaker and screen. It also stands in the settings, as Timing. */ timing(): Promise<{ sound: number; picture: number } | null>
}
declare module '../game' {
  interface GameConfig {
    /** Makes it a rhythm game: buttons for the lanes, a list of songs, four levels and the timing test come by themselves. true, or { songs, lanes, look, power, health, levels }. */
    rhythm?: boolean | RhythmConfig
  }
  interface Game {
    /** A song with a beginning, verses, a chorus that comes back larger, a break and an ending: g.song('Neon Harbour'), g.song({ style: 'jazz', seed: 4 }), g.song({ track: 'chip_stage_2' }). Knows its beats, parts and notes; g.rhythm({ song }) plays it. */
    song(o: string | SongOptions): Song
    /** Plays a song as a whole round of a rhythm game. */
    rhythm: RhythmCall
    /** Beats since the music began, with the fraction: what is heard right now, also with g.music. For rules as well as looks. g.on('beat', (n, inBar) => …) and g.on('bar', …) tell each one. */
    readonly beat: number
    /** Is it on the beat just now? Seconds to either side, default 0.1. every: 2 asks for every other beat, 0.5 for halves. For shots, jumps and blows in time. */
    onBeat(within?: number, every?: number): boolean
    /** Somebody or something dances to the music that plays: people with moves of their own, anything else bounces, sways and hops on the beat. Looks only. */
    dance(who: Entity | Entity[], o?: DanceOptions): () => void
  }
}
/** Runs before the input is read: moves the song on. */
export const pulsePlugin: Plugin = {
  name: 'pulse', order: -60,
  install(g) {
    const R = g.config.rhythm, C: RhythmConfig = R && typeof R === 'object' ? check(R, 'RhythmConfig', 'game({ rhythm })') : {}, off = (what: string) => fail(`${what} needs a rhythm game.`, "Add rhythm: true to game({ … }), or rhythm: { songs: ['Neon Harbour'], lanes: 4 }.")
    if (R) {
      if (C.lanes !== undefined && ![3, 4, 5, 'arrows'].includes(C.lanes)) fail(`game({ rhythm: { lanes: ${JSON.stringify(C.lanes)} } }) is not possible.`, "Use 3, 4, 5 or 'arrows'.")
      const c = g.config.controls, own = Array.isArray(c) ? Object.fromEntries(c.map((n) => [n, true])) : c ?? {}, two = (() => { const p = g.config.players; return (typeof p === 'number' ? p : p?.max ?? 1) > 1 })(); g.config.controls = { move: false, look: false, ...lanesOn(C.lanes === 'arrows' ? 4 : C.lanes ?? 4, C.lanes === 'arrows'), ...own } as any
      if (C.power === false) delete (g.config.controls as any).power
      if (g.config.menu !== false) {
        const M: any = g.config.menu = { ...(g.config.menu as any) }, lv = (C.levels ?? LEVELS).map((l) => { if (!LEVELS.includes(l)) fail(`game({ rhythm: { levels } }): there is no level "${l}".`, suggest(l, LEVELS)); return { id: l, label: NAME[l] } })
        M.options = { difficulty: { label: text`Level` /* how hard */, choices: lv, value: lv.find((l) => l.id === 'normal')?.id ?? lv[0].id, icon: 'target' }, ...(two ? { two: { label: text`For two` /* how two people play a song */, choices: [text`Against each other`, text`Together`], icon: 'people' } } : {}), ...M.options }; M.words = { levels: text`Songs`, next: text`Next song`, ...M.words }
        M.levels ??= list(C).map((s) => { const own = typeof s === 'string' ? ALBUM.find((a) => idOf(a.name) === idOf(s)) : s, name = own?.name ?? (typeof s === 'string' ? s : s.track ?? `${s.style} ${s.seed ?? 1}`); return { id: idOf(name), label: name, text: own?.place } })
        M.howto ??= [{ title: text`On the line`, icon: 'music', text: text`Press a lane when its note reaches the bright line.` }, { title: text`Hold and slide`, icon: 'hand', text: text`Hold long notes to their end. If one leads to another lane, end it there.` }, ...(C.power === false ? [] : [{ title: text`Gold is power`, icon: 'star', text: text`Golden notes fill it. From half full on, [power] lights it.` }]), { title: text`Thorns`, icon: 'warning', text: text`Red thorns on a lane: do not touch it.` }]
      }
    }
    g.song = (o) => song(g, o)
    const f = ((o = {}) => { if (!R) off('g.rhythm()'); return new Round(g, check(o, 'RhythmOptions', 'g.rhythm') ?? {}, C) }) as RhythmCall
    f.chart = (s, level, lanes) => makeChart(song(g, s, 'g.rhythm.chart'), level, lanes ?? (C.lanes === 'arrows' ? 4 : C.lanes ?? 4)); f.timing = () => delayTest(g, kitOf(g).ear)
    Object.defineProperties(f, { now: { get: () => kitOf(g).round }, songs: { get: () => list(C).map((s) => song(g, s, 'game({ rhythm: { songs } })')) } }); g.rhythm = f
    Object.defineProperty(g, 'beat', { get: () => kitOf(g).pulse.beat, configurable: true })
    g.onBeat = (within = 0.1, every = 1) => { const P = kitOf(g).pulse; if (!P.spb) return false; const x = P.beat / every, d = Math.abs(x - Math.round(x)) * every * P.spb; return d <= within }
    g.dance = (who, o = {}) => {
      check(o, 'DanceOptions', 'g.dance'); if (o.move && !(STEPS as readonly string[]).includes(o.move)) for (const e of [who].flat()) if (typeof (e as any).can === 'function' && !(e as any).can(o.move)) fail(`g.dance: ${e.label} has no move "${o.move}".`, `Anything can do ${STEPS.map((s) => `'${s}'`).join(', ')}.`)
      const now = () => { const P = kitOf(g).pulse, r = kitOf(g).round; return { beat: P.beat + (r || P.spb ? (g.alpha - 1) / 60 / (P.spb || 1) : 0), spb: P.spb, level: r ? r.full : 0.6, power: !!r?.tracks.some((t) => t.power > 0) } }, all = [who].flat().map((e) => dance(g, e, o, now)); return () => all.forEach((s) => s())
    }
  },
  sceneStart(g) { const S = (g as any).ui?.shell; if (g.config.rhythm && S && !S.choose) { S.choose = songList(g, g.rhythm); S.more.push({ icon: 'clock', label: text`Timing`, note: text`Loudspeaker and screen in time`, run: () => void g.rhythm.timing() }) } if (g.config.rhythm) { g.audio.music.used = true; g.inputs.fine = (p, v) => kitOf(g).round?._sample(p, v) } },
  tick(g, dt) { const k = kitOf(g); k.ear.look(); k.round?._advance(dt); k.pulse.tick(dt, k.round) },
}
export const rhythmPlugin: Plugin = {
  name: 'rhythm', order: -40,
  tick(g, dt) { kitOf(g).round?._tick(dt) },
  frame(g, dt) { const k = kitOf(g); k.ear.look(); k.round?._frame(dt) },
}
