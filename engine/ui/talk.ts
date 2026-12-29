// People speaking: a box with a face and text that types itself, quick remarks as subtitles, and questions.
import type { Player } from '../input/input'
import type { Layer } from './nav'
import type { Shot } from './studio'
import type { Ui } from './ui'
import { Stage } from './stage'
import { Entity } from '../core/entity'
import { fail } from '../core/errors'
import { wordTimes, type LineMeta, type Voiced, type VoiceEffect, type VoiceName } from '../audio/lines'
import { recorded, utter, voiced, type CastOptions, type Speech, type VoiceKind } from '../audio/voice'
import { RANK, spots, wide } from './room'
import { div, esc } from './ui'
import { pieces, shown, sourceOf } from './lines'

export interface SayOptions {
  /** Shows a face. Default: yes for characters. A name shows that icon instead. */
  portrait?: boolean | string
  /** How they sound: a recorded voice by first name ('nova', 'george' …, docs: story), babble ('man', 'woman', 'child', 'elder', 'giant', 'robot', 'ghost', 'critter', 'alien', 'blip'), or false for silence. Default: their own voice or the one the cast gives them, else babble that fits the name. */
  voice?: VoiceName | VoiceKind | (string & {}) | CastOptions | false
  /** What a recorded voice sounds through, or what kind of being it is: 'radio', 'hall', 'robot', 'giant', 'small', 'ghost'. */
  as?: VoiceEffect | (string & {})
  /** 0.85 is slow and weighty, 1.15 hurried. */
  pace?: number
  /** 1.2 is a higher voice, 0.8 a deeper one. */
  pitch?: number
  /** What is heard in place of the text. For texts with a number or a name that changes, which cannot be recorded. */
  spoken?: string
  /** A remark in passing: it goes away by itself after this long (once it has been spoken), and the player keeps control. */
  seconds?: number
  /** A line of text without a box, as in films. */
  plain?: boolean
  /** Only on this player's part of the screen. */
  player?: Player
  /** The world goes on while the box is open. Default: for somebody who plays alone it stands still as soon as something is after them. */
  live?: boolean
  /** False leaves the camera where it is. Default: in a conversation it moves in and frames both, unless something attacks. */
  camera?: boolean
}
export interface SpeakOptions {
  /** A recorded voice by first name (docs: story) or a babbling kind. Default: their own voice or the one the cast gives them. */
  voice?: VoiceName | VoiceKind | (string & {}) | CastOptions
  /** What a recorded voice sounds through, or what kind of being it is: 'radio', 'hall', 'robot', 'giant', 'small', 'ghost'. */
  as?: VoiceEffect | (string & {})
  /** 0.85 is slow and weighty, 1.15 hurried. */
  pace?: number
  /** 1.2 is a higher voice, 0.8 a deeper one. */
  pitch?: number
  /** 1 is natural, 1.5 a shout. */
  volume?: number
  /** Metres at which somebody in the world can no longer be heard. Default 45. */
  range?: number
}
export interface AskOptions {
  /** Who asks, in their own voice. */
  who?: Entity | string
  /** Shows a face. Default: yes for characters. */
  portrait?: boolean | string
  /** The answer that Back gives, from 0. Without it the question must be answered. */
  cancel?: number
  /** Only this player answers. */
  player?: Player
  /** The world goes on while they think. Default: it waits for somebody who plays alone; with several nobody who is asked can be hurt. */
  live?: boolean
  /** False leaves the camera where it is. */
  camera?: boolean
}
interface Line { read: (quiet?: boolean) => void; el: HTMLElement; box: HTMLElement; /** What its place was found for. */ sat?: string; layer: Layer; letters: HTMLElement[]; wait: number[]; at: number; t: number; left: number; done: boolean; shot?: Shot; end: () => void; voice?: Speech; /** Its recording, if it has one. */ rec?: LineMeta; /** What it is in the language of the source: every language takes as long as that. */ own: string; /** Part of a film: goes on by itself when it has been spoken. */ film: boolean; heard: number; /** Lets the world go on. */ go?: () => void; /** May the world wait for it, and who is asked. */ holds?: boolean; asks?: boolean; who?: Player }

export class Talk {
  private now?: Line; private loose = new Set<Line>(); private queue: (() => void)[] = []; private due: (() => void)[] = []
  /** Voices that come from nowhere in the world (a radio, an announcer) take turns: seconds until the next may speak, and who waits. */ private air = 0; private turns: { go: () => void; drop: () => void }[] = []
  private mouths = new WeakMap<Entity, Speech>()
  /** How conversations are filmed. g.ui.talk.stage.camera = false leaves the camera alone in all of them. */ readonly stage: Stage
  constructor(readonly ui: Ui) { this.stage = new Stage(ui) }
  /** Somebody is speaking or asking in a box. */ get busy() { return !!this.now }
  /** Somebody who plays alone is reading, and nothing said that the world goes on meanwhile. */ get reading() { return !!this.now?.holds && !this.now.film }
  /** @internal words that were read let the game's code go on, in game time */
  tick(dt: number) {
    this.stage.tick(dt)
    if (this.air > 0 && (this.air -= dt) <= 0) this.turns.shift()?.go()
    const l = this.now; if (l) this.shield(l); if (l?.film && (l.heard += dt) > (l.rec ? l.rec.dur + 0.7 : Math.max(2.4, 1.5 + l.own.length * 0.065))) { if (!l.done) this.finish(l); l.read(true) }
    for (const x of [...this.loose]) if ((x.left -= dt) <= 0) x.end()
    this.settle()
  }
  /** @internal Whoever waited for an answer goes on. */
  settle() { if (this.due.length) { for (const f of this.due.splice(0)) f(); this.ui.g.clock.woke = true } }
  /** Nobody is hunted or hurt while a box keeps their hands: the world waits, or with several they are safe. */
  private shield(l: Line) {
    const { g } = this.ui; if (l.film || g.over) return; if (l.holds) { if (!l.go && (l.asks || this.danger())) l.go = this.ui.ask() }
    else if (l.asks && g.config.waits !== false && !g.net?.session?.on /* there every machine does it: net.ts */) for (const p of g.players) { const e = p.entity; if (e && !p.bot && (!l.who || p === l.who)) e.safe = Math.max(e.safe, 0.3) }
  }
  private danger() { const { g } = this.ui, me = g.player?.entity; return !!me && (g.time - (me.data.$hurtAt ?? -99) < 6 || (g.ai?.brains ?? []).some((b) => b.on && b.e.alive && b.target === me && b.level === 'alert' && b.e.dist(me) < 30)) }
  /** @internal somebody strikes at a player who is held by a box: the world stops there and then. True when it did. */
  spares(e: Entity) { const l = this.now; if (!l?.holds || l.film || this.ui.g.player?.entity !== e) return false; l.go ??= this.ui.ask(); return true }
  /** What is being said or asked belongs to a life that is over: it goes away and is not answered. */
  drop(asks = false) { const l = this.now; if (!l || l.film || asks && !l.asks || l.layer.born === this.ui.g.clock.tick) return; this.queue = []; l.end(); this.next() }
  clear() { this.stage.clear(); this.now?.go?.(); for (const l of [this.now, ...this.loose]) if (l) this.ui.room.hold(l, 0); this.now?.shot?.stop(); this.now = undefined; this.hush(false); this.loose.clear(); this.queue = []; this.due = []; this.air = 0; this.turns = [] }
  /** Lets a voice from nowhere speak when the one before it has finished. */
  private turn(go: () => void, drop: () => void) { if (this.air <= 0) return go(); if (this.turns.length > 5) this.turns.shift()!.drop(); this.turns.push({ go, drop }) }
  /** How somebody sounds who has no recorded voice. */
  private babble(who: Entity | string, o: { pitch?: number }): Voiced { const e = who instanceof Entity ? who : undefined, own = (e as any)?.babble as Voiced | undefined, name = sourceOf(e ? e.name : String(who)); return own ? { ...own, pitch: (own.pitch ?? 1) * (o.pitch ?? 1) } : { voice: voiceOf(name, e), pitch: (o.pitch ?? 1) * (0.92 + hash(name) % 17 / 100) } }
  /** Gives words to somebody, who stops saying what they said before. */
  private utter(who: Entity | string, text: string, v: Voiced, o: { seconds?: number; volume?: number; range?: number; near?: boolean }, where: string): Speech {
    const e = who instanceof Entity ? who : undefined; if (e) this.mouths.get(e)?.stop()
    const s = utter(this.ui.g.audio.mixer, text, v, { ...o, ...(e ? { at: e } : {}) }, where); if (e) { this.mouths.set(e, s); (e as any).talk?.(s.seconds, () => s.level) } return s
  }

  say(who: Entity | string, text: string, o: SayOptions): Promise<void> {
    if (typeof text !== 'string') fail('g.say() needs who speaks and what they say.', "Example: await g.say(guard, 'Nobody gets past me.'), or g.say('Old man', '…'). Pass '' for a narrator.")
    who ??= ''; const v = o.voice === false ? undefined : voiced(this.ui.g, who, o, 'g.say') // a wrong name stops here
    if (this.ui.g.demo && !this.ui.shell.acting) return this.ui.shell.nobody('g.say()')
    return new Promise((done) => {
      // A remark in passing ends by itself, and not the conversation beside it.
      const go = () => { const l = this.show(who, text, o, () => { this.due.push(done); if (o.seconds === undefined) this.next() }); if (o.seconds === undefined) this.now = l; else { this.loose.add(l); if (l.rec && !(who instanceof Entity)) this.air = l.rec.dur + 0.3 } }
      if (o.seconds !== undefined) { if (!(who instanceof Entity) && recorded(this.ui.g, v, o.spoken ?? text)) this.turn(go, done); else go() } else if (!this.now) go(); else this.queue.push(go)
    })
  }
  speak(who: Entity | string, text: string, o: SpeakOptions): Promise<void> {
    const { g } = this.ui; if (typeof text !== 'string') fail('g.speak() needs who speaks and what they say.', "Example: g.speak(guard, 'Over there!'), or g.speak('Announcer', 'Final lap!').")
    who ??= ''; text = shown(text); const v = voiced(g, who, o, 'g.speak') ?? this.babble(who, o); if (g.demo || v.voice === false) return g.demo ? new Promise(() => { /* nobody listens */ }) : Promise.resolve()
    return new Promise((done) => {
      const go = () => { const s = this.utter(who, text, v, { volume: o.volume, range: o.range }, 'g.speak'); if (!(who instanceof Entity)) this.air = s.seconds + 0.25; g.clock.after(s.seconds, () => { g.clock.woke = true; done() }) }
      if (who instanceof Entity) go(); else this.turn(go, done)
    })
  }
  ask(question: string, answers: string[], o: AskOptions): Promise<number> {
    if (!Array.isArray(answers) || !answers.length) fail('g.ask() needs a list of answers.', "Example: if (await g.ask('Open the gate?', ['Yes', 'No']) === 0) gate.open().")
    if (this.ui.g.demo && !this.ui.shell.acting) return this.ui.shell.nobody('g.ask()')
    return new Promise((done) => {
      const go = () => {
        const { ui } = this, l = this.now = this.show(o.who ?? '', question, { portrait: o.portrait, player: o.player, camera: o.camera, live: o.live }, () => {}, true), row = div('ui-choices'), pick = (i: number) => { l.end(); this.due.push(() => done(i)); this.next() }
        answers.forEach((a, i) => row.appendChild(ui.shell.button(a, undefined, () => pick(i)))); l.box.querySelector('.geco-say')!.appendChild(row)
        l.layer.press = (m) => { if (!l.done && (m === 'ok' || m === 'next' || m === 'other')) { this.finish(l); return true } }; if (o.cancel !== undefined) l.layer.back = l.layer.drop = () => pick(o.cancel!); else l.layer.drop = () => { l.end(); this.next() }; l.box.classList.add('ui-asks'); this.part(l); ui.nav.focus(row.firstElementChild as HTMLElement, true)
      }
      if (this.now) this.queue.push(go); else go()
    })
  }
  /** Takes away what is being said, as if it had been read. Questions stay. */
  skip() { const l = this.now; if (!l || l.box.classList.contains('ui-asks')) return; this.finish(l); l.read(true) }
  private next() { this.now = undefined; this.queue.shift()?.(); if (!this.now) { this.hush(false); this.stage.end() } }
  /** While somebody talks, signs and lessons are away: on the whole screen, or in the part of whoever listens. */
  private hush(on: boolean, p?: Player) { const { ui } = this, one = p && ui.g.render.rigs.length > 1; for (const h of ui.huds) h.el.classList.toggle('ui-talking', on && (!one || !h.player || h.player === p)) }

  /** @internal A remark in passing stands at the bottom in the middle, above what the display has there or between the thumbs, wherever less of the picture is taken; in a film on the lower black bar. */
  stand() {
    const { ui } = this, { room, g } = ui; if (this.now) room.hold(this.now, RANK.speech, [ui.boxOf(this.now.box)])
    for (const l of this.loose) {
      if (!l.el.isConnected) continue; const { area, safe } = l.who && g.render.rigs.length > 1 ? l.who.hud : ui.huds[0], u = ui.u, gap = 8 * u, mid = (area.l + area.r) / 2, film = !!(g as any).filming, low = film ? area.b - (area.b - area.t) * 0.11 - 10 * u : safe.b, S = l.el.style, list = film ? [] : room.near(area, RANK.speech, l), now = () => `${l.box.outerHTML} ${low} ${spots([safe, ...list])}`; if (l.sat === now()) continue
      const size = (width: number): [number, number] => { S.setProperty('--mw', `${width}px`); return [Math.max(ui.snug(l.box), l.box.offsetWidth), l.box.offsetHeight] }, most = Math.min(parseFloat(getComputedStyle(l.box).fontSize) * 40, wide(safe))
      // Where there is no room it speaks in smaller letters, and then covers a warning rather than what lies under a thumb.
      const lean = (on: boolean) => l.box.classList.toggle('ui-lean', on), seek = (least: number, walls = list) => room.row({ l: safe.l, t: area.t, r: safe.r, b: low }, { from: low, up: true, till: area.t + (area.b - area.t) * 0.3, mid, most, least: least * u, aside: 0.5, gap }, walls, size); lean(false); let r = seek(200)
      if (!r) { lean(true); r = seek(150) ?? seek(150, room.near(area, RANK.part)) } if (r) size(r.width); else { const [w, h] = size(Math.floor(most)); r = { width: most, l: mid - w / 2, t: low - h, r: mid + w / 2, b: low } }
      S.left = `${r.l.toFixed(0)}px`; S.top = `${r.t.toFixed(0)}px`; room.hold(l, RANK.speech, [r]); l.sat = now()
    }
  }

  /** @internal A box for one player lies over their part of a divided picture. A long speech is written as small as it takes to stand there. */
  part(l: { el: HTMLElement; who?: Player } | undefined = this.now) {
    if (!l) return; const { ui } = this, { g } = ui, view = l.who && g.render.rigs.length > 1 ? g.render.rects()[l.who.view] : undefined, box = l.el.firstElementChild as HTMLElement, words = box.querySelector<HTMLElement>('.ui-words')!
    l.el.style.cssText = view ? `left:${view[0]}px;width:${view[2]}px;right:auto;bottom:${view[1]}px` : ''; words.style.fontSize = ''; const room = ui.boxOf(l.el).b - (view ? ui.h - view[1] - view[3] : 0) - 2 * parseFloat(getComputedStyle(l.el).paddingBottom)
    for (let px = parseFloat(getComputedStyle(words).fontSize); px > 11 && box.offsetHeight > room;) words.style.fontSize = `${(px *= 0.93).toFixed(1)}px`
  }
  private show(who: Entity | string, text: string, o: SayOptions, after: () => void, asks = false): Line {
    text = shown(text)
    // Whoever speaks moves their mouth and hands, and turns to the one they speak to.
    const by: any = who instanceof Entity ? who : undefined
    if (o.seconds === undefined) this.stage.begin(by, o.player, o.camera !== false && !o.plain)
    else if (by?.actor && !by.player && !by.watching) { const hero = (o.player ?? this.ui.g.player)?.entity; if (hero && hero !== by && by.dist(hero) < 9) by.look?.(hero) }
    const { ui } = this, { g } = ui, e = who instanceof Entity ? who : undefined, name = e ? e.name : String(who), plain = o.plain ?? o.seconds !== undefined, film = !asks && (!!(g as any).filming || !!g.attract?.now) && o.seconds === undefined
    const el = div(`ui-talk ${o.seconds !== undefined ? 'ui-pass' : ''}`), box = div(plain ? 'ui-sub' : 'ui-box'), words = ui.rich(text, o.player); box.innerHTML = plain ? `${name ? `<b>${esc(name)}</b> ` : ''}<span class="ui-words">${words}</span>` : `<div class="geco-say">${name ? `<div class="ui-who">${esc(name)}</div>` : ''}<div class="ui-words">${words}</div></div><span class="geco-more">${ui.icon('chevron_down')}</span>`
    el.dataset.layer = ''; box.setAttribute('role', 'button'); el.appendChild(box)
    // One remark at a time for the same ears.
    if (plain) for (const x of this.loose) if (x.who === o.player) { x.el.remove(); ui.room.hold(x, 0) } if (o.seconds === undefined) { if (ui.under() && !g.demo) el.classList.add('ui-upon'); ui.put(el, ui.shell.acting) } else ui.el.insertBefore(el, ui.el.querySelector(':scope>.ui-screen,:scope>.ui-wipe'))
    let shot: Shot | undefined
    if (!plain && o.portrait !== false && (o.portrait || (e && typeof (e as any).play === 'function'))) { const f = div('ui-face'); box.insertBefore(f, box.firstChild); if (typeof o.portrait === 'string') f.innerHTML = ui.icon(o.portrait); else if (e) shot = ui.studio.face(f, e); else f.innerHTML = ui.icon('user') }
    // In a cutscene the buttons stay with the game, which skips the scene when one is held.
    const v = o.voice === false ? undefined : voiced(g, who, o, 'g.say') ?? (name ? this.babble(who, o) : undefined), aloud = o.spoken === undefined ? text : shown(o.spoken), rec = v?.voice ? recorded(g, v, aloud)?.[1] : undefined
    const own = sourceOf(text), l: Line = { rec, own, film, heard: 0, read: (quiet) => { if (!l.done) { this.finish(l); return } if (!quiet) ui.sound('ui_move'); l.end(); after() }, el, box, letters: [], wait: [], at: 0, t: 0, left: o.seconds === undefined ? Infinity : Math.max(o.seconds, rec ? rec.dur + 0.4 : 0), done: false, shot, layer: { el, at: null, loose: o.seconds !== undefined || film, ears: film ? () => l.read() : undefined, light: true, player: o.player && g.players.length > 1 ? o.player : undefined, press: (m) => { if (m === 'start') return false; if (m === 'ok' || m === 'back' || m === 'next' || m === 'other') l.read(); return true } }, asks, who: o.player, holds: o.seconds === undefined && ui.waits(o), end: () => { l.go?.(); l.voice?.stop?.(); shot?.stop(); this.loose.delete(l); ui.nav.close(l.layer); el.remove(); ui.room.hold(l, 0) } }
    if (o.seconds === undefined) { ui.nav.open(l.layer); this.hush(true, o.player) } else { const stop = l.end; l.end = () => { stop(); after() }; ui.swipes.note(box, () => l.end()) }
    if (plain && o.seconds !== undefined) { l.done = true } else this.split(l, text); if (o.seconds === undefined) this.part(l); ui.room.turn++
    this.shield(l); if (rec) this.follow(l, aloud === text && own === text ? wordTimes(rec.w) : undefined)
    if (v?.voice) l.voice = this.utter(who, aloud, v, { near: o.seconds === undefined, seconds: Math.max(0.4, l.wait.reduce((a, b) => a + b, 0) || Math.min(o.seconds ?? 3, own.length / 24)) }, asks ? 'g.ask' : 'g.say'); else by?.talk?.(Math.min(7, 0.6 + own.length * 0.045))
    return l
  }
  /** Puts every letter in an element of its own, so the text never jumps while it types: whole letters, or whole words where letters join. In another language it takes as long as in that of the source. */
  private split(l: Line, text: string) {
    const box = l.box.querySelector('.ui-words')!, walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), parts: (Text | HTMLElement)[] = []
    // Buttons and icons come as a whole, also those that are only a drawing.
    while (walk.nextNode()) { const n = walk.currentNode as Text | HTMLElement, chip = (n instanceof Element ? n : n.parentElement!).closest('.geco-glyph,.ui-key,.ui-ic'); if (n === chip || !chip && n instanceof Text) parts.push(n) }
    for (const t of parts) { if (t instanceof HTMLElement) { l.letters.push(t); l.wait.push(0.06); continue } const f = document.createDocumentFragment(); for (const c of pieces(t.data)) { const s = document.createElement('s'); s.textContent = c; f.appendChild(s); l.letters.push(s); l.wait.push(pause(c)) } t.replaceWith(f) }
    if (l.own !== text) { const all = (w: number[]) => w.reduce((a, b) => a + b, 0), k = all([...l.own.replace(/\[\w+\]|:\w+:/g, '·').replace(/\*/g, '')].map(pause)) / Math.max(0.02, all(l.wait)); l.wait = l.wait.map((w) => w * k) }
    if (!l.letters.length) this.finish(l)
  }
  /** Lets the letters appear as their words are spoken. times: when each word begins, one for every space in the text. */
  private follow(l: Line, times?: number[]) {
    const n = l.letters.length, end = l.rec!.dur; if (!n) return
    if (!times) { const all = l.wait.reduce((a, b) => a + b, 0); l.wait = l.wait.map((w) => w * end / all); return }
    let word = 0, gap = true, i = 0; const at = new Array<number>(n), walk = document.createTreeWalker(l.box.querySelector('.ui-words')!, NodeFilter.SHOW_ELEMENT)
    while (walk.nextNode()) { const e = walk.currentNode as Element; if (e === l.letters[i] && e.tagName !== 'S') { gap = false; at[i++] = word } else if (e === l.letters[i]) { if (/\s/.test(e.textContent!)) { if (!gap) word++; gap = true } else gap = false; at[i++] = word } else if (e.tagName === 'BR') { if (!gap) word++; gap = true } else if (e.matches('.geco-glyph,.ui-key,.ui-ic')) gap = false }
    const count = new Map<number, number>(); for (const w of at) count.set(w, (count.get(w) ?? 0) + 1)
    let was = -1, k = 0; const when = at.map((w) => { k = w === was ? k + 1 : 0; was = w; const a = times[w] ?? end, b = times[w + 1] ?? end; return a + k * Math.min(0.06, Math.max(0, b - a) / count.get(w)!) })
    l.t = -when[0]; l.wait = when.map((t, j) => j + 1 < n ? Math.max(0, when[j + 1] - t) : 0)
  }
  private finish(l: Line) { for (let i = l.at; i < l.letters.length; i++) l.letters[i].classList.add('ui-y'); l.at = l.letters.length; l.done = true; l.box.classList.add('ui-done') }
  frame(dt: number) {
    this.stage.frame(this.ui.g.paused && !this.ui.asking ? 0 : dt)
    const l = this.now, { g } = this.ui; if (g.hurry > 1) { for (const s of [...g.audio.mixer.talk]) s.stop(); if (l) { this.skip(); return } }
    if (l && !l.done && !(l.rec && g.paused && !this.ui.asking)) { l.t += dt; while (l.at < l.letters.length && l.t >= 0) { l.letters[l.at].classList.add('ui-y'); l.t -= l.wait[l.at]; if (!l.voice && l.at % 3 === 0) this.ui.sound('ui_type'); l.at++ } if (l.at >= l.letters.length) this.finish(l) }
  }
}
/** How long a letter stands before the next one comes: a breath after a sentence. */
const pause = (c: string) => /[\p{Sentence_Terminal}…]/u.test(c) ? 0.24 : /[,;:，、；：،؛]/.test(c) ? 0.12 : 0.021 * (/\p{Script=Arabic}/u.test(c) ? c.length : 1)
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const voiceOf = (name: string, e?: Entity): VoiceKind => { const w = `${name} ${[...e?.tags ?? []].join(' ')} ${e?.g.assets.meta('model', e.name)?.tags ?? ''}`.toLowerCase(); return /robot|droid|android|computer|system|\bai\b|terminal|unit/.test(w) ? 'robot' : /ghost|spirit|voice/.test(w) ? 'ghost' : /child|kid|boy|girl/.test(w) ? 'child' : /old|elder|grand|wizard|sage/.test(w) ? 'elder' : /giant|troll|ogre|golem|king|dragon|boss/.test(w) ? 'giant' : /alien|martian/.test(w) ? 'alien' : /cat|dog|bird|frog|fox|panda|mouse|rabbit|bear|creature|critter|slime|goblin|gecko/.test(w) ? 'critter' : /woman|female|lady|queen|princess|witch|miss|mrs|_f\b|mother|aunt|sister/.test(w) ? 'woman' : 'man' }
