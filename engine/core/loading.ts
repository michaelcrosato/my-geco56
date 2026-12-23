// The loading screen (its page and colours come from tools/build.mjs). The bar is moved by the browser itself, so it glides on even while a level is being built and nothing else can run.
const el = <T extends HTMLElement>(q: string) => document.querySelector<T>('#geco-load ' + q)
let at = 0, began = 0
/** Shares of the bar: reading the file (the page does that), unpacking, building the first scene, translating the shaders. */
const UNPACK = 0.35, BUILD = 0.55, SHADERS = 0.86
/** Moves the bar to a place, 0..1, within some seconds. It never goes back. */
function to(p: number, seconds = 0.25, ease = 'ease-out') { const bar = el('b'); if (!bar || p <= at) return; at = p; bar.style.transition = `transform ${seconds}s ${ease}`; bar.style.transform = `scaleX(${p})` }
export const loading = {
  /** 0..1 of the models, pictures and fonts are ready. */
  unpacked(p: number) { to(UNPACK + (BUILD - UNPACK) * p) },
  /** The title is drawn in its own font as soon as that is there. */
  font(family: string) { const h = el('h1'); if (h) h.style.fontFamily = `'${family}',system-ui,sans-serif` },
  /** The first scene is built next, in one go. took: how many seconds that took on this machine the last time. */
  async building(took?: number) {
    if (!el('b')) return; began = performance.now(); to(SHADERS, took ? took * 1.1 : Math.max(2, began / 1000 * 4), took ? 'linear' : 'cubic-bezier(.1,.6,.3,1)' /* nobody knows yet: ever slower */)
    await new Promise<void>((r) => { const go = () => setTimeout(r); requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(r, 120) }) // the browser has to see the bar start
  },
  /** The scene stands. Gives the seconds it took, or 0 if nobody watched. */
  built() { const s = began && (performance.now() - began) / 1000; began = 0; to(SHADERS + 0.001); return s },
  /** 0..1 of the shaders are ready. */
  shaded(p: number) { to(SHADERS + (1 - SHADERS) * p) },
}

export interface CurtainStyle { /** How the picture leaves. */ kind: 'fade' | 'iris' | 'slide' | 'strips' | 'tiles' | 'gate'; /** What it is dimmed with, "r,g,b". */ shade: string; accent: string }
const ALL = 'polygon(0 0,100% 0,100% 50%,0 50%,0 50%,100% 50%,100% 100%,0 100%)', STRIPS = 9
/** Slats side by side, each cut down to a share of its height. */
const slats = (k: number) => `polygon(${Array.from({ length: STRIPS }, (_, i) => { const a = i * 100 / STRIPS, b = a + 100 / STRIPS * k + (k === 1 ? 0.1 : 0); return `0 ${a}%,100% ${a}%,100% ${b}%,0 ${b}%` }).join(',')})`
/**
 * Between two scenes the last picture stays, dimmed in the colours of the game, until the next scene has been built and drawn once; then it leaves
 * in the style of the theme and shows what is behind it. The browser moves all of it by itself: a scene is built in one go, and nothing else can run then.
 */
export function curtain(box: HTMLElement, way: 'in' | 'out', seconds: number, o: CurtainStyle, picture: () => HTMLCanvasElement | undefined, later: (seconds: number, fn: () => void) => void) {
  const ms = Math.max(60, seconds * 1000), div = (css: string) => Object.assign(document.createElement('div'), { style: css })
  if (way === 'out') {
    box.replaceChildren(); const view = picture(), all = div('inset:0;overflow:hidden'); if (view) { view.style.cssText = `position:absolute;inset:0;width:100%;height:100%;${o.kind === 'tiles' ? 'image-rendering:pixelated' : ''}`; all.append(view) }
    const dim = div(`position:absolute;inset:0;background:radial-gradient(120% 120% at 50% 45%,rgba(${o.shade},.16),rgba(${o.shade},.62))`), wait = div(`position:absolute;left:50%;bottom:9%;width:min(150px,30vw);height:3px;margin-left:calc(min(150px,30vw) / -2);border-radius:3px;overflow:hidden;background:rgba(255,255,255,.18);opacity:0`), run = div(`width:40%;height:100%;border-radius:3px;background:${o.accent}`)
    wait.append(run); all.append(dim, wait); box.append(all); all.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms * 0.9, fill: 'both', easing: 'ease-out' })
    wait.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: ms + 450, fill: 'both' }); run.animate([{ transform: 'translateX(-110%)' }, { transform: 'translateX(260%)' }], { duration: 1100, iterations: Infinity, easing: 'ease-in-out' }) // only if it takes long enough to wonder
    return
  }
  const all = box.firstElementChild as HTMLElement | null; if (!all) return; all.lastElementChild!.remove(); for (const a of all.getAnimations?.() ?? []) a.cancel()
  const go = (a: Keyframe, b: Keyframe, easing = 'cubic-bezier(.45,0,.3,1)', el = all) => el.animate([a, b], { duration: ms, fill: 'both', easing })
  if (o.kind === 'iris') { go({ clipPath: 'circle(75% at 50% 50%)' }, { clipPath: 'circle(0% at 50% 50%)' }); go({ opacity: 1 }, { opacity: 0 }, 'cubic-bezier(.8,0,1,1)') }
  else if (o.kind === 'slide') { all.style.borderRight = `14px solid ${o.accent}`; all.style.right = '-14px'; go({ transform: 'none' }, { transform: 'translateX(-106%)' }, 'cubic-bezier(.6,0,.3,1)') }
  else if (o.kind === 'gate') { go({ clipPath: ALL }, { clipPath: 'polygon(0 0,100% 0,100% 0,0 0,0 100%,100% 100%,100% 100%,0 100%)' }, 'cubic-bezier(.6,0,.2,1)'); for (const s of [-1, 1]) { const e = div(`left:0;right:0;top:50%;height:2px;background:${o.accent};box-shadow:0 0 14px ${o.accent}`); box.append(e); go({ transform: 'none', opacity: 1 }, { transform: `translateY(${s * 51}vh)`, opacity: 0.6 }, 'cubic-bezier(.6,0,.2,1)', e) } }
  else if (o.kind === 'strips') go({ clipPath: slats(1) }, { clipPath: slats(0) })
  else if (o.kind === 'tiles') { const c = all.querySelector('canvas'), x = c?.getContext('2d'), n = c ? Math.max(8, Math.round(c.width / 40)) : 0; if (c && x) { const w = c.width, h = c.height; x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, n, Math.round(n * h / w)); x.drawImage(c, 0, 0, n, Math.round(n * h / w), 0, 0, w, h) } go({ opacity: 1 }, { opacity: 0 }, 'steps(5)') }
  else go({ opacity: 1 }, { opacity: 0 }, 'ease-in-out')
  later(seconds + 0.25, () => { if (box.firstElementChild === all) box.replaceChildren() })
}
