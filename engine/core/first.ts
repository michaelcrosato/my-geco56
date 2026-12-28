// The first page: what a player sees from the first moment, while most of the file is still on its way. It is a program of its own that the build puts right behind the loading screen (tools/page.mjs),
// so it runs before anything else is there, and in browsers in which the game itself does not run. The engine goes on with it through loading.ts.
import { Board } from './board'
import { rightToLeft, say as told, tongue, type Blank } from './tongue'
import { WORDS, type LoadingWordOptions } from './words'
import { askFor, type Asked } from '../gpu/ask'

/** Whether the page lists its texts (the build knows): only then can this screen be in another language than the game's own. */ declare const LINES: boolean
/** What the build knows. */
interface Given { title: string; /** Size of all that the game needs to begin. */ bytes: number; words?: LoadingWordOptions; tips?: string[]; /** For the tools: only the screen, halfway. */ still?: boolean }
export interface First {
  readonly board: Board
  /** The last start on this device ended without a word, most likely because the memory was full. */ readonly lean: boolean
  /** Scripts between the parts of the file say how much of it has come; told runs then. whole: nothing more will. */ got(bytes: number, whole?: boolean): void; told?: () => void; whole: boolean
  /** Shows a title in its own font once that is there. */ font(family: string): void
  /** Goes behind the menu of the title, and only a line goes on telling how far it is; or comes back. False for a screen of the game's own. */ under(on: boolean): boolean
  readonly still?: boolean
  /** The graphics card, on its way since these words are there. */ card?: Asked; /** The engine has asked for one: nobody else has to. */ asked?: boolean
}
const w = window as any, given = w.__gecoLoad as Given, tool = w.__GECO_TOOL, root = document.getElementById('geco')!, el = document.getElementById('geco-load')!, W = { ...WORDS, ...given.words }
const each = (name: string, fn: (e: HTMLElement) => void) => el.querySelectorAll<HTMLElement>(`[data-load=${name}]`).forEach(fn), say = (name: string, text: string) => each(name, (e) => { if (e.textContent !== text) e.textContent = text })
/** One of the words, or any other line, as the player reads it. */
const line = (text: string, o: Record<string, Blank> = {}) => LINES ? told(text, o) : text.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? '')), mb = (n: number) => Math.round(n / 2 ** 20)
const title = LINES ? String(tongue().names[given.title] ?? line(given.title)) : given.title; if (LINES && rightToLeft(tongue().code)) el.dir = 'rtl'
/** *Words* between stars stand out. Which button [jump] is nobody knows yet, and the pictures behind :coin: are still on their way. */
const rich = (e: HTMLElement, text: string) => { e.textContent = ''; text.replace(/\[(\w+)\]/g, '*$1*').replace(/ ?:[a-z]\w*:/g, '').split(/\*([^*]+)\*/).forEach((s, i) => { const t = i % 2 ? document.createElement('em') : document.createTextNode(s); if (i % 2) t.textContent = s; e.append(t) }) }
/** A word that is wider than the window makes the title smaller. */
const fit = () => each('title', (e) => { e.style.fontSize = e.style.maxWidth = ''; if (e.scrollWidth <= e.clientWidth + 1) return; e.style.maxWidth = '90vw'; e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * 0.98 * Math.min(1, e.clientWidth / e.scrollWidth) + 'px' })
each('title', (e) => { if (!e.textContent || title !== given.title) e.textContent = title }); fit(); addEventListener('resize', fit)

// A tab that the system stops for want of memory says nothing. What it leaves behind is this mark, which every other end takes away.
const MARK = 'geco-start:' + location.pathname, store = (fn: (s: Storage) => string | null | void) => { try { return fn(sessionStorage) } catch { return null /* storage is blocked */ } }
const since = Date.now() - Number(store((s) => s.getItem(MARK)) || NaN), lean = !tool && since > 3000 && since < 900e3 /* sooner: another copy of the game beside this one */
if (!tool) { store((s) => s.setItem(MARK, String(Date.now()))); addEventListener('pagehide', () => clean()) }
const clean = () => { store((s) => s.removeItem(MARK)) }

let over = false, here = 0, last = 0; const timers: number[] = [], every = (ms: number, fn: () => void) => { timers.push(window.setInterval(fn, ms)) }
const page = w.__gecoLoad = {
  lean, whole: false as boolean, still: tool?.still, told: undefined as (() => void) | undefined, card: undefined as Asked | undefined, asked: false as boolean,
  board: new Board(el, [{ words: line(W.read), share: 0.35 }, { words: line(W.unpack), share: 0.2 }, { words: line(W.build), share: 0.31 }, { words: line(W.light), share: 0.14 }], (x) => root.dispatchEvent(new CustomEvent('geco-loading', { detail: x }))),
  got(bytes: number, whole = false) {
    if (page.still) { if (!whole) return; bytes = given.bytes * 0.6 }
    here = Math.min(bytes, given.bytes); last = performance.now(); page.whole = whole
    if (!over) page.board.set(0, here / given.bytes, undefined, here < given.bytes ? line(W.mb, { done: mb(here), all: mb(given.bytes) }) : ''); page.told?.()
  },
  under(on: boolean) {
    if (over || !el.classList.contains('geco-first')) return false; const bar = el.querySelector<HTMLElement>('[data-load=bar]')
    if (on && !el.querySelector('.geco-load-line')) { const line = document.createElement('div'); line.className = 'geco-load-line'; line.innerHTML = '<b data-load="bar"></b>'; (line.firstChild as HTMLElement).style.transform = bar?.style.transform ?? ''; el.append(line) }
    void el.offsetWidth; el.classList.toggle('geco-under', on); return true
  },
  font(family: string) { each('title', (e) => { e.style.fontFamily = `'${family}',system-ui,sans-serif` }); fit() },
} satisfies First

// Not before these words are seen: what draws them has to answer that as well.
if (!page.still && navigator.gpu && !tool?.webgl && !new URLSearchParams(location.search).has('webgl')) requestAnimationFrame(() => setTimeout(() => { if (page.asked) return /* a page that nobody sees draws nothing, and the engine was quicker */; page.card = askFor(!!tool?.hold); page.card.catch(() => {}) }))

every(500, () => {
  if (over || here >= given.bytes) { if (!lean) say('note', ''); return } const now = performance.now(), left = now / here * (given.bytes - here) / 1000
  say('note', now - last > 12000 ? line(W.still) : now > 5000 && here && left > 4 ? line(W.slow, { seconds: Math.ceil(left / 5) * 5 }) : lean ? line(W.lean) : '')
}); if (lean) say('note', line(W.lean))
if (given.tips?.length) { const { tips } = given; let i = Math.floor(Math.random() * tips.length); const next = () => each('tip', (e) => { const p = document.createElement('p'); rich(p, line(tips[i % tips.length])); e.replaceChildren(p) }); next(); if (tips.length > 1) every(7000, () => { i++; next() }) }

/** Says in plain words that and why the game cannot start, with a way on. */
function fail(text: string) {
  if (over) return; over = true; timers.forEach(clearInterval); w.AIHub?.fail(text) // in a round of 52in1 the others go on without it
  const why = /cannot draw 3D/.test(text) ? 'no3d' : /memory|allocat/i.test(text) ? 'memory' : /^broken$|atob|correctly encoded|incorrect (header|data)|unexpected (EOF|end of)|invalid (stored|distance|block|code|gzip|file)|compressed/i.test(text) ? 'broken' : /SyntaxError/.test(text) ? 'old' : ''
  if (why !== 'memory') clean() // the next start is a lean one
  const make = (tag: string, cls: string, ...inside: (string | Node)[]) => { const e = document.createElement(tag); e.className = cls; e.append(...inside); return e }, again = make('button', 'geco-again', line(W.again))
  again.onclick = () => location.reload(); el.setAttribute('role', 'alert'); el.classList.add('geco-failed')
  el.replaceChildren(make('h1', '', title), make('h2', '', line(W.failed)), ...(why ? [make('p', '', line(W[why as 'old']))] : []), again, ...(text !== 'broken' ? [make('details', '', make('summary', '', line(W.detail)), make('pre', '', text))] : [])); if (!why) el.querySelector('details')!.open = true
  again.focus(); every(150, () => { try { for (const p of navigator.getGamepads?.() ?? []) if (p?.buttons.some((b, i) => i < 4 && b.pressed)) location.reload() } catch { /* not allowed in this frame */ } })
}
root.addEventListener('geco-ready', () => { if (over) return; over = true; clean(); timers.forEach(clearInterval); if (tool) { el.remove(); return } el.style.pointerEvents = 'none'; el.style.opacity = '0'; setTimeout(() => el.remove(), 600) })
root.addEventListener('geco-fatal', (e) => { if (!e.defaultPrevented) fail(String((e as CustomEvent).detail)) })
addEventListener('DOMContentLoaded', () => { if (!page.whole) fail('broken') })
