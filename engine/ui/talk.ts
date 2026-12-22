// People speaking: a box with a face and text that types itself, quick remarks as subtitles, and questions.
import type { Player } from '../input/input'
import type { Layer } from './nav'
import type { Shot } from './studio'
import type { Ui } from './ui'
import { Entity } from '../core/entity'
import { fail } from '../core/errors'
import { div, esc } from './ui'

export interface SayOptions {
  /** Shows a face. Default: yes for characters. A name shows that icon instead. */
  portrait?: boolean | string
  /** How they sound: 'man', 'woman', 'child', 'elder', 'giant', 'robot', 'ghost', 'critter', 'alien', 'blip', or false for silence. Default: one that fits the name. */
  voice?: 'man' | 'woman' | 'child' | 'elder' | 'giant' | 'robot' | 'ghost' | 'critter' | 'alien' | 'blip' | false
  /** 1.2 is a higher voice, 0.8 a deeper one. */
  pitch?: number
  /** A remark in passing: it goes away by itself after this long, and the player keeps control. */
  seconds?: number
  /** A line of text without a box, as in films. */
  plain?: boolean
  /** Only on this player's part of the screen. */
  player?: Player
}
export interface AskOptions {
  /** Who asks. */
  who?: Entity | string
  /** Shows a face. Default: yes for characters. */
  portrait?: boolean | string
  /** The answer that Back gives, from 0. Without it the question must be answered. */
  cancel?: number
  /** Only this player answers. */
  player?: Player
}
interface Line { read: (quiet?: boolean) => void; el: HTMLElement; box: HTMLElement; layer: Layer; letters: HTMLElement[]; wait: number[]; at: number; t: number; left: number; done: boolean; shot?: Shot; end: () => void; voice?: any }

export class Talk {
  private now?: Line; private loose = new Set<Line>(); private queue: (() => void)[] = []; private due: (() => void)[] = []
  constructor(readonly ui: Ui) {}
  /** @internal words that were read let the game's code go on, in game time */
  tick() { if (this.due.length) { for (const f of this.due.splice(0)) f(); this.ui.g.clock.woke = true } }
  clear() { this.now?.shot?.stop(); this.now = undefined; this.ui.el.classList.remove('talking'); this.loose.clear(); this.queue = []; this.due = [] }

  say(who: Entity | string, text: string, o: SayOptions): Promise<void> {
    if (typeof text !== 'string') fail('g.say() needs who speaks and what they say.', "Example: await g.say(guard, 'Nobody gets past me.'), or g.say('Old man', '…'). Pass '' for a narrator.")
    if (this.ui.g.demo) return new Promise(() => { /* the backdrop of the title says nothing */ })
    return new Promise((done) => {
      const go = () => { const l = this.show(who, text, o, () => { this.due.push(done); this.next() }); if (o.seconds === undefined) this.now = l; else this.loose.add(l) }
      if (o.seconds !== undefined || !this.now) go(); else this.queue.push(go)
    })
  }
  ask(question: string, answers: string[], o: AskOptions): Promise<number> {
    if (!Array.isArray(answers) || !answers.length) fail('g.ask() needs a list of answers.', "Example: if (await g.ask('Open the gate?', ['Yes', 'No']) === 0) gate.open().")
    if (this.ui.g.demo) return new Promise(() => { /* nobody is there to answer */ })
    return new Promise((done) => {
      const go = () => {
        const { ui } = this, l = this.now = this.show(o.who ?? '', question, { portrait: o.portrait, player: o.player }, () => {}, true), row = div('ui-choices'), pick = (i: number) => { l.end(); this.due.push(() => done(i)); this.next() }
        answers.forEach((a, i) => row.appendChild(ui.shell.button(a, undefined, () => pick(i)))); l.box.querySelector('.say')!.appendChild(row)
        l.layer.press = (m) => { if (!l.done && (m === 'ok' || m === 'other')) { this.finish(l); return true } }; if (o.cancel !== undefined) l.layer.back = () => pick(o.cancel!); l.box.classList.add('asks'); ui.nav.focus(row.firstElementChild as HTMLElement, true)
      }
      if (this.now) this.queue.push(go); else go()
    })
  }
  /** Takes away what is being said, as if it had been read. Questions stay. */
  skip() { const l = this.now; if (!l || l.box.classList.contains('asks')) return; this.finish(l); l.read(true) }
  private next() { this.now = undefined; this.queue.shift()?.(); if (!this.now) this.ui.el.classList.remove('talking') }

  private show(who: Entity | string, text: string, o: SayOptions, after: () => void, asks = false): Line {
    // Whoever speaks moves their mouth and hands, and turns to the one they speak to.
    const by: any = who instanceof Entity ? who : undefined, long = Math.min(7, 0.6 + text.length * 0.045); if (by?.talk) by.talk(long); else if (by?.feel) { by.feel('talk', long); if (!by.busy && by.can('talk') && by.pacing < 0.5) void by.play('talk', { upper: 0.8, seconds: undefined }) }
    if (by?.actor && !by.player && !by.watching) { const hero = (o.player ?? this.ui.g.player)?.entity; if (hero && hero !== by && by.dist(hero) < 9) by.look?.(hero) }
    const { ui } = this, { g } = ui, e = who instanceof Entity ? who : undefined, name = e ? e.name : String(who ?? ''), plain = o.plain ?? o.seconds !== undefined, film = !asks && !!(g as any).filming && o.seconds === undefined
    const el = div(`ui-talk ${o.seconds !== undefined ? 'pass' : ''}`), box = div(plain ? 'ui-sub' : 'ui-box'), words = ui.rich(text, o.player); box.innerHTML = plain ? `${name ? `<b>${esc(name)}</b> ` : ''}<span class="words">${words}</span>` : `<div class="say">${name ? `<div class="who">${esc(name)}</div>` : ''}<div class="words">${words}</div></div><span class="more">${ui.icon('chevron_down')}</span>`
    el.dataset.layer = ''; box.setAttribute('role', 'button'); el.appendChild(box); const view = o.player && g.render.rigs.length > 1 ? g.render.rects()[o.player.view] : undefined; if (view) el.style.cssText = `left:${view[0]}px;width:${view[2]}px;right:auto;bottom:${view[1]}px`
    const old = plain ? ui.el.querySelector('.ui-sub') : null; old?.parentElement?.remove(); ui.el.insertBefore(el, ui.el.querySelector(':scope>.ui-screen,:scope>.ui-wipe'))
    let shot: Shot | undefined
    if (!plain && o.portrait !== false && (o.portrait || (e && typeof (e as any).play === 'function'))) { const f = div('face'); box.insertBefore(f, box.firstChild); if (typeof o.portrait === 'string') f.innerHTML = ui.icon(o.portrait); else if (e) shot = ui.studio.face(f, e); else f.innerHTML = ui.icon('user') }
    // In a cutscene the buttons stay with the game, which skips the scene when one is held.
    const l: Line = { read: (quiet) => { if (!l.done) { this.finish(l); return } if (!quiet) ui.sound('ui_move'); l.end(); after() }, el, box, letters: [], wait: [], at: 0, t: 0, left: o.seconds ?? Infinity, done: false, shot, layer: { el, at: null, loose: o.seconds !== undefined || film, ears: film ? () => l.read() : undefined, light: true, player: o.player && g.players.length > 1 ? o.player : undefined, press: (m) => { if (m === 'start') return false; if (m === 'ok' || m === 'back' || m === 'other') l.read(); return true } }, end: () => { l.voice?.stop?.(); shot?.stop(); this.loose.delete(l); ui.nav.close(l.layer); el.remove() } }
    if (o.seconds === undefined) { ui.nav.open(l.layer); ui.el.classList.add('talking') } else { const stop = l.end; l.end = () => { stop(); after() } }
    if (plain && o.seconds !== undefined) { l.done = true } else this.split(l)
    if (o.voice !== false && name) { const v = (g as any).audio?.voice; if (v) try { l.voice = v.call((g as any).audio, text.replace(/\[\w+\]|:\w+:|\*/g, ''), { kind: o.voice ?? voiceOf(name, e), pitch: (o.pitch ?? 1) * (0.92 + hash(name) % 17 / 100), seconds: Math.max(0.4, l.wait.reduce((a, b) => a + b, 0) || Math.min(o.seconds ?? 3, text.length / 24)), ...(e ? { at: e } : {}) }) } catch { /* silent */ } }
    return l
  }
  /** Puts every letter in an element of its own, so the text never jumps while it types. */
  private split(l: Line) {
    const box = l.box.querySelector('.words')!, walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), texts: Text[] = []; while (walk.nextNode()) texts.push(walk.currentNode as Text)
    for (const t of texts) { if (t.parentElement!.closest('.g-glyph,.ui-key,.ic')) continue; const f = document.createDocumentFragment(); for (const c of t.data) { const s = document.createElement('s'); s.textContent = c; f.appendChild(s); l.letters.push(s); l.wait.push(/[.!?…]/.test(c) ? 0.24 : /[,;:]/.test(c) ? 0.12 : 0.021) } t.replaceWith(f) }
    if (!l.letters.length) this.finish(l)
  }
  private finish(l: Line) { for (let i = l.at; i < l.letters.length; i++) l.letters[i].className = 'y'; l.at = l.letters.length; l.done = true; l.box.classList.add('done') }
  frame(dt: number) {
    const l = this.now; if (l && (this.ui.g as any).hurry > 1) { this.skip(); return }
    if (l && !l.done) { l.t += dt; while (l.at < l.letters.length && l.t >= 0) { l.letters[l.at].className = 'y'; l.t -= l.wait[l.at]; if (!l.voice && l.at % 3 === 0) this.ui.sound('ui_type'); l.at++ } if (l.at >= l.letters.length) this.finish(l) }
    if (!this.ui.g.paused) for (const x of [...this.loose]) if ((x.left -= dt) <= 0) x.end()
  }
}
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const voiceOf = (name: string, e?: Entity) => { const w = `${name} ${[...e?.tags ?? []].join(' ')} ${e?.g.assets.meta('model', e.name)?.tags ?? ''}`.toLowerCase(); return /robot|droid|android|computer|system|\bai\b|terminal|unit/.test(w) ? 'robot' : /ghost|spirit|voice/.test(w) ? 'ghost' : /child|kid|boy|girl/.test(w) ? 'child' : /old|elder|grand|wizard|sage/.test(w) ? 'elder' : /giant|troll|ogre|golem|king|dragon|boss/.test(w) ? 'giant' : /alien|martian/.test(w) ? 'alien' : /cat|dog|bird|frog|fox|panda|mouse|rabbit|bear|creature|critter|slime|goblin|gecko/.test(w) ? 'critter' : /woman|female|lady|queen|princess|witch|miss|mrs|_f\b|mother|aunt|sister/.test(w) ? 'woman' : 'man' }
