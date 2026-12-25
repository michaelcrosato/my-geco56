// For a while only: what does it cost a card to use a shader for the first time, after it has said that the shader is ready? And how long does it work on what was uploaded?
import { browser, closeBrowser } from '../tools/browser.mjs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const b = await browser(), p = await (await b.newContext()).newPage(); await p.goto(pathToFileURL(path.resolve('tools/blind.js')).href)
const r = await p.evaluate(async (quick) => {
  const a = await navigator.gpu.requestAdapter(), d = await a.requestDevice(), out = [], say = (s) => out.push(s); let lost = ''; d.lost.then((i) => { lost = i.message })
  const ms = async (f) => { const t = performance.now(); await f(); return Math.round(performance.now() - t) }, done = () => d.queue.onSubmittedWorkDone()
  const seed = Math.random().toFixed(6), long = (n, lines) => `@group(0) @binding(0) var<uniform> u: vec4f;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.5, 1); }
@fragment fn fs(@builtin(position) q: vec4f) -> @location(0) vec4f { var c = vec4f(q.xy * 0.01, ${n}.0 + ${seed}, 1);
${Array.from({ length: lines }, (_, i) => `  c = c * ${(1 + i * 0.001 + n * 0.01).toFixed(4)} + sin(c.yzxw * ${(0.5 + i * 0.03).toFixed(3)} + u) * ${(0.1 + n * 0.001).toFixed(4)}; if (c.${'xyz'[i % 3]} > ${(i * 0.37 + n).toFixed(3)}) { c = c.zxyw + exp(-abs(c)) * ${(i * 0.01).toFixed(3)}; }`).join('\n')}
  return c; }`
  const layout = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: 3, buffer: {} }] }), all = d.createPipelineLayout({ bindGroupLayouts: [layout] }), buffer = d.createBuffer({ size: 16, usage: 72 }), group = d.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer } }] })
  const to = d.createTexture({ size: [64, 64], format: 'rgba8unorm', usage: 16 }).createView(), make = (n, lines) => { const m = d.createShaderModule({ code: long(n, lines) }); return d.createRenderPipelineAsync({ layout: all, vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } }) }
  const draw = (pipes, e = d.createCommandEncoder()) => { for (const p of pipes) { const x = e.beginRenderPass({ colorAttachments: [{ view: to, loadOp: 'load', storeOp: 'store' }] }); x.setPipeline(p); x.setBindGroup(0, group); x.draw(3); x.end() } d.queue.submit([e.finish()]) }
  draw([]); await done(); let at = 0
  for (const [count, lines] of quick ? [[1, 8], [2, 8]] : [[1, 8], [1, 200], [20, 8], [20, 200], [60, 200]]) {
    let l; const made = await ms(async () => { l = await Promise.all(Array.from({ length: count }, () => make(at++, lines))) }), first = await ms(async () => { draw(l); await done() }), again = await ms(async () => { draw(l); await done() })
    const m = await Promise.all(Array.from({ length: count }, () => make(at++, lines))), each = []; const apart = await ms(async () => { for (const p of m) { const t = performance.now(); draw([p]); await done(); each.push(performance.now() - t) } })
    say(`${count} shaders of ${lines} lines: ready after ${made} ms; used first, all at once ${first} ms; again ${again} ms; others, each by itself ${apart} ms, the longest ${Math.round(Math.max(...each))} ms${lost ? ` LOST ${lost}` : ''}`)
  }
  for (const mb of quick ? [16] : [16, 64, 256]) { const n = mb / 16, data = new Uint8Array(2048 * 2048 * 4).map((_, i) => i * 7), t = Array.from({ length: n }, () => d.createTexture({ size: [2048, 2048], format: 'rgba8unorm', usage: 6 })); const up = await ms(async () => { for (const x of t) d.queue.writeTexture({ texture: x }, data, { bytesPerRow: 8192 }, [2048, 2048]); draw([]); await done() }); say(`${mb} MB of pictures sent and there after ${up} ms`); for (const x of t) x.destroy() }
  // What are the milliseconds of this card worth? Sums and looks at pictures whose number is known: an M1 with eight cores does 2600 billion sums and 80 billion looks in a second.
  { const big = d.createTexture({ size: [1920, 1080], format: 'rgba16float', usage: 16 }).createView(), pic = d.createTexture({ size: [1024, 1024], format: 'rgba8unorm', usage: 6 }), smp = d.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' })
    for (const [what, body, count] of [['sums', 'for (var i = 0; i < 500; i++) { c = c * u.x + d; d = d * u.y + c; }', 1920 * 1080 * 500 * 2 * 8 / 1e9], ['looks', 'for (var i = 0; i < 64; i++) { c += textureSampleLevel(t, s, q.xy * 0.001 + f32(i) * 0.0137, 0); }', 1920 * 1080 * 64 / 1e9]]) {
      const m = d.createShaderModule({ code: `@group(0) @binding(0) var<uniform> u: vec4f; @group(0) @binding(1) var t: texture_2d<f32>; @group(0) @binding(2) var s: sampler;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.5, 1); }
@fragment fn fs(@builtin(position) q: vec4f) -> @location(0) vec4f { var c = q * 0.001 + u; var d = q.yxwz * 0.002; ${body} return c + d; }` }), l = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: 2, buffer: {} }, { binding: 1, visibility: 2, texture: {} }, { binding: 2, visibility: 2, sampler: {} }] })
      const pipe = await d.createRenderPipelineAsync({ layout: d.createPipelineLayout({ bindGroupLayouts: [l] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] } }), g = d.createBindGroup({ layout: l, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: pic.createView() }, { binding: 2, resource: smp }] })
      const go = (n) => { for (let i = 0; i < n; i++) { const e = d.createCommandEncoder(), x = e.beginRenderPass({ colorAttachments: [{ view: big, loadOp: 'clear', storeOp: 'store' }] }); x.setPipeline(pipe); x.setBindGroup(0, g); x.draw(3); x.end(); d.queue.submit([e.finish()]) } }; go(2); await done(); const n = quick ? 1 : 20, t = await ms(async () => { go(n); await done() }) / n; say(`${what}: ${count.toFixed(1)} billion in ${t.toFixed(1)} ms = ${(count / t * 1000).toFixed(0)} billion a second`)
    } }
  return { out, info: `${a.info?.vendor} ${a.info?.architecture} ${a.info?.description}`, lost }
}, !!process.env.QUICK)
console.log(r.info, r.lost ? `LOST: ${r.lost}` : ''); console.log(r.out.join('\n')); await closeBrowser(); process.exit(0)
