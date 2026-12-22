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
