// Other canvases of the page that the card draws on: a portrait, a model that turns in a menu. WebGPU gives each of them pictures of its own. WebGL2 knows one canvas only:
// there it is drawn on a corner of the game's, just before the game draws its next picture over it, and copied.
import type { Gpu } from './gpu'
import type { Canvas } from './pictures'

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
