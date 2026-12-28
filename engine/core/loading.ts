// What is shown while something is being made ready. The first page has a program of its own, which is there long before the engine (first.ts); between two scenes the last picture stays, dimmed,
// and the same words and the same bar stand over it when it takes long enough to wonder. Both are told here how far the work is.
import { Board, EVEN, SLOWER, type LoadingNews } from './board'
import type { First } from './first'
import { WORDS, type LoadingWordOptions } from './words'
import { say, shown, t } from '../ui/lines'

/** What shows between two scenes: g.go('play', { level: 2 }, { card: { title: 'The mill' } }). */
export interface CardOptions {
  /** Large, in the letters of the title. */
  title?: string
  /** A sentence or two below it. *Words* between stars stand out, [jump] is the button for it. */
  text?: string
  /** A picture above it: one of the library or of the game's assets, or HTML such as an <svg>. */
  picture?: string
  /** It stays at least so long, in seconds, or until somebody presses something. Default: long enough to be read. */
  seconds?: number
}
export interface SceneChangeOptions {
  /** Seconds the change begins with. Default 0.35. */
  fade?: number
  /** What to show on the way: a card that says where it goes. Without one, words and a bar come by themselves when it takes longer than half a second. */
  card?: CardOptions
}
export interface LoadingOptions {
  /** Sentences that take turns at the foot of the loading screen, and where a scene takes long. *Words* between stars stand out. */
  tips?: string[]
  /** In place of the title on the loading screen: an <svg>, or a picture in the game's folder such as 'page/logo.png'. */
  logo?: string
  /** CSS for the loading screen and the cards between scenes, added last: '.geco-first h1 { letter-spacing: .1em }'. */
  css?: string
  /** Other words: { read: 'Fetching the island', build: 'Growing trees' }. */
  words?: LoadingWordOptions
}
export interface PageOptions {
  /** One or two sentences about the game, for search engines, link previews and catalogues. */
  about?: string
  /** The sign in the browser's tab: a library icon such as 'flag', an <svg>, or a picture in the game's folder such as 'page/icon.png'. Default: the first letter of the title. */
  icon?: string
  /** Colour of the browser's own bars, as #rrggbb. Default: the edge of the loading screen. */
  color?: string
  /** Language the game is written in: 'en', 'de', 'pt-BR'. Default 'en'. */
  lang?: string
  /** More <meta> tags by name: { author: 'Ada', 'hub:genre': 'Racing' }. A list writes one for each entry; false takes one of the engine's away. */
  meta?: Record<string, string | number | false | string[]>
}
declare module '../game' {
  interface GameConfig {
    /** The page around the game, in plain texts, because the build reads it (docs: page). */
    page?: PageOptions
    /** The loading screen: tips, a logo, other words, CSS, in plain texts. */
    loading?: LoadingOptions
  }
}

/** Seconds that a scene took to build on this machine, at which share of them each of its steps began, and what the engine said at them. Kept from visit to visit, so that the bar is right from the second time on. */
export interface Took { s: number; at: number[]; say?: Word[] }
type Word = keyof typeof WORDS
/** Calls of g that can take long, and what they say while they work. */
const LONG: Record<string, Word> = { world: 'world', level: 'level', dungeon: 'level', city: 'town', village: 'town', town: 'town', track: 'track' }
const first = (): First | undefined => (globalThis as any).__gecoLoad
/** Notes when a part of the start was done, for whoever measures it: performance.getEntriesByType('mark'), names that begin with 'geco'. */
export const mark = (what: string) => { performance.mark?.(`geco ${what}`) }
/** Resolves when the browser has drawn what was changed; hidden pages do not draw, and wait for nothing. */
const drawn = () => new Promise<void>((done) => { const c = new MessageChannel(); c.port1.onmessage = () => done(); requestAnimationFrame(() => c.port2.postMessage(0)); setTimeout(done, 120) })

let under: HTMLElement | undefined /* the last picture, where it lies below the menu */, board: Board | undefined, build = 0 /* number of the step in which a scene is built; light and shaders follow it */, took: Took | undefined, usual = 0 /* seconds the last scene took */, began = 0, steps: number[] = [], said: Word[] = [], own = false, until = 0
/** Hears whether somebody presses something, from the moment the bar is full: then a card has been read. The last pictures before the curtain opens take a moment more, and what is pressed meanwhile counts as well. */
interface Ear { heard: boolean; tell?: () => void; close(): void } let ear: Ear | undefined
function listen() {
  if (ear || !until) return; const held = () => { try { return [...navigator.getGamepads?.() ?? []].map((p) => p?.buttons.findIndex((b) => b.pressed) ?? -1).join() } catch { return '' /* not allowed in this frame */ } }, before = held()
  const hear = () => { e.heard = true; e.tell?.() }, key = (x: Event) => { if (!(x as KeyboardEvent).repeat) hear() }, pads = setInterval(() => { if (held() !== before) hear() }, 50), e: Ear = { heard: false, close: () => { clearInterval(pads); removeEventListener('keydown', key, true); removeEventListener('pointerdown', key, true) } }; ear = e
  addEventListener('keydown', key, true); addEventListener('pointerdown', key, true)
}
/** One of the words, in the player's language. */ const word = (k: Word) => say(loading.words[k])
const tell = (x: LoadingNews) => { document.getElementById('geco')?.dispatchEvent(new CustomEvent('geco-loading', { detail: x })) }
export const loading = {
  words: { ...WORDS },
  /** The last start on this device ended halfway, most likely because its memory was full. */ get lean() { return !!first()?.lean },
  /** 0..1 of the models, pictures and fonts are ready. */
  unpacked(p: number) { first()?.board.set(1, p) },
  /** The title is drawn in its own font as soon as that is there. */
  font(family: string) { first()?.font(family) },
  /** Everything is unpacked: the engine gets ready and builds the first scene. before: how that went the last time. */
  async open(before?: Took) { board = first()?.board; build = 2; began = performance.now(); board?.begin(build); this.expect(before); await drawn() /* the browser has to see the bar start */ },
  /** The bar moves by itself for as long as the scene took the last time, or ever slower if nobody knows: it is most of the way there when the time that others took is over. */
  expect(before?: Took, delay = 0) { took = before; board?.glide(1, before ? before.s * 1.05 : Math.max(2, Math.min(8, usual ? usual * 2 : performance.now() / 250)), before ? EVEN : SLOWER, delay, before?.say?.map((w, i) => [before.at[i] / 1.05, word(w)])) },
  /** Building begins now. opening: it is the first scene, and began with the engine itself. */
  begin(scene: string, opening = false) { if (!opening) began = performance.now(); steps = []; said = []; own = false; if (board) board.scene = scene },
  /** Lets the long calls of the engine say what they do, where a scene does not. While one works the browser cannot draw; but it knows when to say it the next time. */
  tell(g: any) { for (const [k, w] of Object.entries(LONG)) { const run = g[k]; if (typeof run === 'function') g[k] = Object.assign((...a: any[]) => { if (began && !own && board) { steps.push((performance.now() - began) / 1000); said.push(w); board.note(word(w)) } return run(...a) }, run) } },
  /** A scene that builds in steps goes on with the next one, of this name, or is so far (0..1) with the present one. The page draws it before the work goes on. */
  async step(x?: string | number) {
    if (!own) { own = true; steps = []; said = [] } const share = (n: number) => took && !took.say && took.at.length >= steps.length ? n ? took.at[n - 1] ?? 1 : 0 : 1 - 0.7 ** n
    if (typeof x === 'number') { const a = share(steps.length); board?.set(build, a + (share(steps.length + 1) - a) * x) }
    else if (x) { steps.push((performance.now() - began) / 1000); const n = steps.length, a = share(n), b = share(n + 1), long = took ? took.s * (b - a) : 2 * steps[n - 1] / n + 0.3; board?.set(build, a, shown(x)); board?.glide(a + (b - a) * 0.97, long, took ? EVEN : SLOWER) }
    await drawn()
  },
  /** The scene stands. Gives how it went. */
  built(): Took { const s = (performance.now() - began) / 1000, r = (v: number) => Math.round(v * 1e3) / 1e3; began = 0; usual = s; board?.begin(build + 1); return { s: r(s), at: steps.map((t) => r(t / s)), ...(said.length ? { say: said } : {}) } },
  /** Lays the loading screen behind the menu, with nothing but a line to say how far it is, or brings it back. False if there is none, or one of the game's own. */
  under(on: boolean): boolean { return !!first()?.under(on) },
  /** The first scene was left before anybody saw it: the bar goes on with another one. */
  again(before?: Took) { began = performance.now(); board?.begin(build); this.expect(before) },
  /** 0..1 of the shaders are ready. */
  shaded(p: number) { if (p >= 1) listen(); board?.set(build + 1, p) },
  /** Is the last picture still over the game, whatever the curtain does? */ get covered() { return !!under },
  /** The next scene can be seen. A card stays for its time, or until somebody presses something. */
  async done() {
    listen(); board?.set(build + 1, 1); board?.el.classList.add('geco-done'); const left = until - performance.now()
    if (left > 0 && board && !ear?.heard) await new Promise<void>((go) => { ear!.tell = go; setTimeout(go, left) })
    ear?.close(); ear = undefined; until = 0
    board = undefined
  },
}

export interface CurtainStyle {
  /** How the picture leaves. */ kind: 'fade' | 'iris' | 'slide' | 'strips' | 'tiles' | 'gate'
  /** What it is dimmed with, "r,g,b". */ shade: string; accent: string
  /** What stands over it: the HTML of a card, or nothing but words and a bar, which show only if it takes long enough to wonder. */ card?: string; /** Seconds a card stays at least. */ stay?: number; tip?: string; /** The last picture lies in here, below everything, until the curtain opens: what is drawn meanwhile is not seen, although the curtain is not closed yet. */ below?: HTMLElement
}
const ALL = 'polygon(0 0,100% 0,100% 50%,0 50%,0 50%,100% 50%,100% 100%,0 100%)', STRIPS = 9
/** Slats side by side, each cut down to a share of its height. */
const slats = (k: number) => `polygon(${Array.from({ length: STRIPS }, (_, i) => { const a = i * 100 / STRIPS, b = a + 100 / STRIPS * k + (k === 1 ? 0.1 : 0); return `0 ${a}%,100% ${a}%,100% ${b}%,0 ${b}%` }).join(',')})`
/**
 * Between two scenes the last picture stays, dimmed in the colours of the game, until the next scene has been built and drawn once; then it leaves
 * in the style of the theme and shows what is behind it. The browser moves all of it by itself: a scene is built in one go, and nothing else can run then.
 */
export function curtain(box: HTMLElement, way: 'in' | 'out', seconds: number, o: CurtainStyle, picture: () => HTMLCanvasElement | undefined, later: (seconds: number, fn: () => void) => void) {
  const ms = Math.max(60, seconds * 1000), div = (css: string, cls = '', html = '') => Object.assign(document.createElement('div'), { style: css, className: cls, innerHTML: html })
  if (way === 'out') {
    ear?.close(); ear = undefined; box.replaceChildren(); under?.remove(); under = undefined; const view = picture(), all = div('inset:0;overflow:hidden'); if (view) { view.style.cssText = `position:absolute;inset:0;width:100%;height:100%;${o.kind === 'tiles' ? 'image-rendering:pixelated' : ''}`; if (o.below) { view.className = 'ui-last'; o.below.prepend(under = view) } else all.append(view) }
    const dim = div(`position:absolute;inset:0;background:${o.card ? `rgba(${o.shade},.74)` : `radial-gradient(120% 120% at 50% 45%,rgba(${o.shade},.16),rgba(${o.shade},.62))`}`)
    box.dir = t.rtl ? 'rtl' : ''; const next = div(o.card ? '' : `background:linear-gradient(transparent 55%,rgba(${o.shade},.72) 88%)`, `geco-next${o.card ? ' geco-card' : ''}`, `${o.card ?? ''}<div class="geco-wait"><div class="geco-load-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><b data-load="bar"></b></div><div class="geco-load-now"><span data-load="words" role="status"></span><span data-load="percent" aria-hidden="true"></span></div></div>${o.tip ? `<p class="geco-load-tip">${o.tip}</p>` : ''}`)
    all.append(dim, next); box.setAttribute('aria-live', 'polite'); box.append(all); all.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms * 0.9, fill: 'both', easing: 'ease-out' }); if (!o.card) next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: ms + 450, fill: 'both' }) // only if it takes long enough to wonder
    board = new Board(next, [{ words: word('build'), share: 0.75 }, { words: word('light'), share: 0.25 }], tell); build = 0; until = o.card ? performance.now() + ms + (o.stay ?? 0) * 1000 : 0
    return
  }
  const all = box.firstElementChild as HTMLElement | null; if (under) { if (all) all.prepend(under); else under.remove(); under = undefined } if (!all) return; if (!o.card) all.querySelector(':scope>.geco-next:not(.geco-card)')?.remove(); for (const a of all.getAnimations?.() ?? []) a.cancel()
  const go = (a: Keyframe, b: Keyframe, easing = 'cubic-bezier(.45,0,.3,1)', el = all) => el.animate([a, b], { duration: ms, fill: 'both', easing })
  if (o.kind === 'iris') { go({ clipPath: 'circle(75% at 50% 50%)' }, { clipPath: 'circle(0% at 50% 50%)' }); go({ opacity: 1 }, { opacity: 0 }, 'cubic-bezier(.8,0,1,1)') }
  else if (o.kind === 'slide') { all.style.borderRight = `14px solid ${o.accent}`; all.style.right = '-14px'; go({ transform: 'none' }, { transform: 'translateX(-106%)' }, 'cubic-bezier(.6,0,.3,1)') }
  else if (o.kind === 'gate') { go({ clipPath: ALL }, { clipPath: 'polygon(0 0,100% 0,100% 0,0 0,0 100%,100% 100%,100% 100%,0 100%)' }, 'cubic-bezier(.6,0,.2,1)'); for (const s of [-1, 1]) { const e = div(`left:0;right:0;top:50%;height:2px;background:${o.accent};box-shadow:0 0 14px ${o.accent}`); box.append(e); go({ transform: 'none', opacity: 1 }, { transform: `translateY(${s * 51}vh)`, opacity: 0.6 }, 'cubic-bezier(.6,0,.2,1)', e) } }
  else if (o.kind === 'strips') go({ clipPath: slats(1) }, { clipPath: slats(0) })
  else if (o.kind === 'tiles') { const c = all.querySelector('canvas'), x = c?.getContext('2d'), n = c ? Math.max(8, Math.round(c.width / 40)) : 0; if (c && x) { const w = c.width, h = c.height; x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, n, Math.round(n * h / w)); x.drawImage(c, 0, 0, n, Math.round(n * h / w), 0, 0, w, h) } go({ opacity: 1 }, { opacity: 0 }, 'steps(5)') }
  else go({ opacity: 1 }, { opacity: 0 }, 'ease-in-out')
  later(seconds + 0.25, () => { if (box.firstElementChild === all) box.replaceChildren() })
}
