// Runs before anything else in a page and in all frames of it: time passes there from one event to the next, each as long as this machine takes to work it out. So games that
// play together in one page do so as smoothly as on machines of their own, however busy this one is, and whatever is measured is measured the same everywhere.
// Only while a game is still loading the clock goes slower than the one on the wall, for what the browser does beside the page takes real time.
(() => {
  const real = performance.now.bind(performance), H = window === top ? window.__held = make() : top.__held, from = H.now, own = new Map(); let last = 0
  performance.now = () => (H.now += 0.0005) - from; Date.now = () => Math.round(H.day + H.now) // whoever waits in a loop for some time to pass gets there
  const later = (fn, ms, every, more) => { const id = ++last; own.set(id, H.timer(window, typeof fn === 'function' ? fn : () => (0, eval)(fn), Math.max(0, +ms || 0), every, more, () => own.delete(id))); return id }, stop = (id) => { own.get(id)?.(); own.delete(id) }
  window.setTimeout = (fn, ms, ...more) => later(fn, ms, false, more); window.setInterval = (fn, ms, ...more) => later(fn, Math.max(1, +ms || 0), true, more); window.clearTimeout = window.clearInterval = window.cancelAnimationFrame = stop
  window.requestAnimationFrame = (fn) => { const id = ++last; own.set(id, H.picture(window, (now) => { own.delete(id); fn(now - from) })); return id }

  /** One clock for all windows of a page. */
  function make() {
    const RATE = 1000 / 60, raf = window.requestAnimationFrame.bind(window), H = {
      now: 0, day: Date.now(), /** Pictures so far, and the real milliseconds spent on them. */ pictures: 0, spent: 0, real, /** What has to be over before time goes on: asked after every picture. */ after: null, /** false: games work out their pictures, but do not draw them. */ draws: true,
      /** Waits until what the games have drawn is on the page, and until all shaders are there that it asked for. */ async shown() { const end = real() + 20000; for (const w of games()) { const gpu = w.__geco?.g.render?.gpu; await gpu?.device.queue.onSubmittedWorkDone(); while (gpu?.pending().length && real() < end) await new Promise((r) => raf(r)) } for (let i = 0; i < 3; i++) await new Promise((r) => raf(r)) },
    }
    let timers = [], pictures = [], n = 0, next = RATE, wall = real(), loads = true
    const put = (x) => { let i = timers.length; while (i && (timers[i - 1].at > x.at || timers[i - 1].at === x.at && timers[i - 1].n > x.n)) i--; timers.splice(i, 0, x) }
    const call = (x, fn) => { if (!x.off && !x.w.closed) try { fn() } catch (e) { x.w.reportError(e) } }
    H.timer = (w, fn, ms, every, more, done) => { const x = { w, at: H.now + ms, n: ++n, run() { if (every) { x.at = Math.max(x.at + ms, H.now); put(x) } else done(); fn(...more) } }; put(x); return () => { x.off = true } }
    H.picture = (w, fn) => { const x = { w, fn }; pictures.push(x); return () => { x.off = true } }
    const games = () => [...document.querySelectorAll('iframe')].flatMap((f) => { try { return f.contentWindow.location.href === 'about:blank' ? [] : [f.contentWindow] } catch { return [] } })
    /** Does any game in here still load? */
    const busy = () => { const all = games(); for (const w of all) { const g = w.__geco?.g; if (g && w.__geco.ready && !g.$held) { const frame = g._frame; g.$held = true; g._frame = (dt, alpha, draw = true) => frame.call(g, dt, alpha, draw && H.draws) } } return all.length !== document.querySelectorAll('iframe').length || !all.length || all.some((w) => !w.__geco?.ready && !w.__geco?.failed) }
    // What the windows have sent each other arrives between two events.
    const line = new MessageChannel(); line.port1.onmessage = async () => { try { await step() } finally { line.port2.postMessage(0) } }; line.port2.postMessage(0)
    const step = async () => {
      while (timers[0]?.off) timers.shift(); const x = timers[0], to = Math.min(x?.at ?? Infinity, next)
      if (loads) { const t = real(), may = H.now + (t - wall) / 3; wall = t; if (to > may) { H.now = may; return } }
      H.now = Math.max(H.now, to); if (x && x.at <= next) { timers.shift(); call(x, x.run); return }
      next = Math.max(next + RATE, H.now); H.pictures++; loads = busy(); if (!loads) wall = real(); const all = pictures, at = H.now, t = real(); pictures = []; for (const first of [true, false]) for (const x of all) if (first === (x.w === window)) call(x, () => x.fn(at)); H.spent += real() - t; if (H.after) await H.after()
    }
    return H
  }
})()
