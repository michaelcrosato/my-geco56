// Other canvases of the page that the card draws on: a portrait, a model that turns in a menu. WebGPU gives each of them pictures of its own. WebGL2 knows one canvas only:
// there it is drawn on a corner of the game's, just before the game draws its next picture over it, and copied.
import { DataUtils } from 'three'
import type { Card } from './card'
import type { Gpu } from './gpu'
import type { Canvas } from './pictures'

/** What was drawn in the format of the page's canvases and read back, as red, green, blue and alpha of each pixel. */
export function plain(card: Card, d: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
  if (card.glow) { const from = new Uint16Array(d.buffer, d.byteOffset, d.length / 2), to = new Uint8ClampedArray(from.length); for (let i = 0; i < to.length; i++) to[i] = 255 * DataUtils.fromHalfFloat(from[i]); return to }
  const to = new Uint8ClampedArray(d.buffer as ArrayBuffer, d.byteOffset, d.length); if (card.format === 'bgra8unorm') for (let i = 0; i < to.length; i += 4) { const b = to[i]; to[i] = to[i + 2]; to[i + 2] = b } return to
}
/** A canvas as the address of an image that holds all of it. The browser packs it beside the page, which goes on meanwhile. */
export async function packed(c: HTMLCanvasElement, fine: number): Promise<string> {
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', fine)); if (!b) return c.toDataURL('image/webp', fine)
  return new Promise((r, no) => { const f = new FileReader(); f.onload = () => r(f.result as string); f.onerror = () => no(f.error); f.readAsDataURL(b) })
}
/**
 * A picture for the page that is drawn once, as the address of an image. Asking a canvas for that holds the page up until the card has done all it was given before; this one comes a moment later instead.
 * Tools want it at once, and so does WebGL2, which has no other canvas to draw on: these take a Pane.
 */
export async function still(gpu: Gpu, w: number, h: number, paint: (on: Canvas) => void, fine = 0.92): Promise<string> {
  const { pictures: P, card } = gpu, to = P.sheet('still', w, h, card.format); try { paint({ w, h, colors: [to.faces[0]], fine: [], formats: [card.format], samples: 1 }) } catch (e) { to.dispose(); throw e }
  const d = plain(card, await P.read(to.tex).finally(() => to.dispose())), c = document.createElement('canvas'); for (let i = 3; i < d.length; i += 4) d[i] = 255
  c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true })!.putImageData(new ImageData(d, w, h), 0, 0); return packed(c, fine)
}
/** Can a picture come a moment later here? */
export const waits = (gpu: Gpu) => !gpu.patient && gpu.card.kind === 'webgpu'
/** A canvas of the page that the graphics card draws on. */
export class Pane {
  private context?: GPUCanvasContext; private device?: GPUDevice
  constructor(readonly gpu: Gpu, readonly canvas: HTMLCanvasElement = document.createElement('canvas')) {}
  /** Makes it w by h pixels and lets somebody draw on it. What they have handed over when they return is what the page shows. */
  draw(w: number, h: number, paint: (on: Canvas) => void) {
    const { gpu: { card }, canvas } = this; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    if (card.kind === 'webgpu') {
      const c = this.context ??= canvas.getContext('webgpu')!; if (this.device !== card.device) c.configure({ device: this.device = card.device, format: card.format, alphaMode: 'opaque', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }) // also after the last one was lost
      paint({ w, h, colors: [c.getCurrentTexture().createView()], fine: [], formats: [card.format], samples: 1 }); return
    }
    const all = card.canvas, k = Math.min(1, all.width / w, all.height / h), a = Math.floor(w * k), b = Math.floor(h * k)
    paint({ w: all.width, h: all.height, colors: [card.context.getCurrentTexture().createView()], fine: [], formats: [card.format], samples: 1, rect: [0, 0, a, b] }); canvas.getContext('2d')!.drawImage(all, 0, 0, a, b, 0, 0, w, h)
  }
}
