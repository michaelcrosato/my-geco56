// Put into a page before anything else where the browser draws with a driver whose pictures it cannot lay onto the page (soft.mjs). The canvas a page draws on with WebGPU becomes an ordinary one;
// each finished picture is fetched and put there. The page notices nothing. Before a screenshot, __flat() waits for the last picture.
// Whoever reads such a canvas in the same breath, a face for a list, gets nothing yet or the picture before, but with a mark, and before a screenshot the page puts the real one in its place.
(() => {
  if (!navigator.gpu || window.__blind) return
  const real = HTMLCanvasElement.prototype.getContext, read = HTMLCanvasElement.prototype.toDataURL, made = new WeakMap(), under = new Set(), owed = new Map(), MARK = 9
  navigator.gpu.getPreferredCanvasFormat = () => 'rgba8unorm'
  // Twice: for those under way, and for the newest, which waited behind them. Not until none is under way: where a game runs in real time, the next one always is.
  window.__flat = async () => { for (let i = 0; i < 2; i++) await Promise.allSettled([...under]); await Promise.allSettled([...document.images].map((im) => { const url = owed.get(im.src.slice(-MARK)); if (url) { im.src = url; return im.decode() } })) }
  class Flat {
    constructor(canvas) { this.canvas = canvas; this.on = real.call(canvas, '2d', { alpha: false }); this.free = []; this.many = 0 }
    configure(o) { this.o = o; this.leave() }
    unconfigure() { this.leave(); this.o = null }
    getConfiguration() { return this.o ?? null }
    leave() { this.tex?.destroy(); this.tex = undefined; for (const b of this.free) b.destroy(); this.free = [] }
    getCurrentTexture() {
      const { width, height } = this.canvas, { device, format, usage = GPUTextureUsage.RENDER_ATTACHMENT, viewFormats = [] } = this.o
      if (this.tex?.width !== width || this.tex.height !== height) { this.leave(); this.tex = device.createTexture({ label: 'canvas', size: [width, height], format, viewFormats, usage: usage | GPUTextureUsage.COPY_SRC }) }
      if (!this.due) { this.due = true; queueMicrotask(() => { this.due = false; this.show() }) } // a picture is handed over in the same breath as it is asked for: that is the rule for every canvas
      return this.tex
    }
    show() {
      if (!this.tex || !this.o) return; if (this.many > 1) { this.again = true; return } // two on their way are enough: the page is behind, and only the last one counts
      const { canvas } = this; this.many++; void this.fetch((im) => { if (canvas.width === im.width && canvas.height === im.height) this.on.putImageData(im, 0, 0) }).finally(() => { this.many--; if (this.again) { this.again = false; this.show() } })
    }
    /** An address for what the card has drawn just now. */
    address(how) {
      const mark = `#late${String(owed.size).padStart(MARK - 5, '0')}`; owed.set(mark, ''); void this.fetch((im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; real.call(c, '2d').putImageData(im, 0, 0); owed.set(mark, read.apply(c, how)) })
      return read.apply(this.canvas, how) + mark
    }
    /** Brings what the card has drawn so far. */
    fetch(then) {
      const { tex, o } = this, { width, height } = tex, { device } = o, wide = tex.format === 'rgba16float' /* brighter than white: a page cannot show that here */, row = Math.ceil(width * (wide ? 8 : 4) / 256) * 256, size = row * height, b = this.free.pop() ?? device.createBuffer({ label: 'to the page', size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), e = device.createCommandEncoder({ label: 'to the page' })
      e.copyTextureToBuffer({ texture: tex }, { buffer: b, bytesPerRow: row }, [width, height]); device.queue.submit([e.finish()])
      const p = b.mapAsync(GPUMapMode.READ).then(() => {
        const all = b.getMappedRange(), im = new ImageData(width, height), to = new Uint32Array(im.data.buffer), step = row / 4, from = wide ? undefined : new Uint32Array(all)
        if (wide) { const half = new Uint16Array(all), eight = (h) => h & 0x8000 ? 0 : Math.min(255, Math.round(255 * 2 ** ((h >> 10) - 15) * (1 + (h & 1023) / 1024))); for (let y = 0; y < height; y++) for (let x = 0, a = y * row / 2, z = y * width * 4; x < width * 4; x++) im.data[z + x] = (x & 3) === 3 ? 255 : eight(half[a + x]) }
        else for (let y = 0; y < height; y++) for (let x = 0, a = y * step, z = y * width; x < width; x++) to[z + x] = from[a + x] | 0xff000000
        b.unmap(); if (this.tex === tex) this.free.push(b); else b.destroy(); then(im)
      }, () => b.destroy()).finally(() => under.delete(p)); under.add(p); return p
    }
  }
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { if (kind !== 'webgpu' || window.__blind) return real.call(this, kind, ...rest); let c = made.get(this); if (!c) made.set(this, c = new Flat(this)); return c }
  HTMLCanvasElement.prototype.toDataURL = function (...how) { const c = made.get(this); return c?.tex && (c.due || c.many) ? c.address(how) : read.apply(this, how) }
})()
