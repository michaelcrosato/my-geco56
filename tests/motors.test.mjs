// The realistic vehicles: every one stands, opens, lights up and drives; mistakes say what to do.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from './part.mjs'
import { play } from './harness.mjs'

const all = JSON.parse(fs.readFileSync(new URL('../assets/catalog/models-real.json', import.meta.url), 'utf8')).assets, NAMES = Object.keys(all).filter((k) => all[k].motor).map((k) => k.slice(6))
test('the library has fourteen of them, within their budget', () => {
  assert.equal(NAMES.length, 14); for (const n of NAMES) { const m = all['model:' + n]; assert.ok(m.tris < 16000, `${n}: ${m.tris} triangles`); assert.ok(m.motor.seat && m.motor.eye && m.motor.boxes.length, n) }
  assert.ok(new Set(NAMES.flatMap((n) => all['model:' + n].needs)).size === 3, 'they share one set of pictures')
})
const small = { page: { width: 320, height: 180 } }, floor = `g.box({ size: [900, 1, 900], pos: [0, -0.5, 0], mat: '#667' })`, quoted = NAMES.map((n) => `'${n}'`).join(', ')
test('parked ones share their draw calls, open and light up; mistakes say what to do', async () => {
  const s = await play(`${floor}; const S = g.state, row = ([${quoted}] as string[]).map((n, i) => g.prop(n, { pos: [i * 14 - 90, 0, 0] }) as any); for (let i = 0; i < 5; i++) g.prop('real_sedan', { pos: [i * 4, 0, 20], color: '#884422' })
    S.batched = row.every((e) => e.slot); S.open = []; for (const e of row) for (const d of e.doors) { e.open(d, 0.1); S.open.push(e.model + ' ' + d + ' ' + e.opened(d)) }
    row[0].lights({ alarm: true, hazard: true }); row[1].wear(0.7); g.prop('real_van', { pos: [0, 0, 40], wreck: true }); S.said = {}
    for (const [k, f] of [['door', () => row[0].open('sunroof')], ['paint', () => g.prop('real_crowbar', { color: 'red' })], ['wear', () => g.prop('real_van', { wear: 3 })], ['body', () => g.vehicle('car', { body: 'real_crowbar' })], ['lamps', () => g.vehicle('car').lights()]] as [string, () => any][]) try { f() } catch (e: any) { S.said[k] = e.message }`, small)
  await s.run(0.5); const o = await s.eval((g) => ({ batched: g.state.batched, open: g.state.open, said: g.state.said })); await s.close()
  assert.ok(o.batched); assert.ok(o.open.length > 24 && o.open.every((x) => x.endsWith('true')), o.open.join()); assert.match(o.said.door, /sunroof/); assert.match(o.said.paint, /real_sedan/); assert.match(o.said.wear, /0 is new/); assert.match(o.said.body, /real_pickup/); assert.match(o.said.lamps, /realistic body/)
})
test('every one drives as its kind does, with somebody at the wheel and the eye at the windscreen', async () => {
  const land = NAMES.filter((n) => !/boat|helicopter/.test(n)), s = await play(`${floor}; g.state.v = ([${land.map((n) => `'${n}'`).join(', ')}]).map((n, i) => g.vehicle(n, { pos: [(i - 6) * 14, 0, -400], lights: true, ...(n === 'real_sedan' ? { control: true, auto: false, camera: 'first', driver: 'real_casual_m' } : {}) }))
    for (const v of g.state.v) if (!v.player) v.drive({ gas: 1 })`, { page: small.page, config: "controls: ['gas', 'brake']" })
  await s.run(12); const o = await s.eval((g) => { const w = g.state.v.map((v) => [v.motor.name, v.kind, v.speed / v.tune.speed, Math.abs(v.pos.x - Math.round(v.pos.x / 14) * 14)]), me = g.vehicles.find((v) => v.player), cam = g.render.rigs[0].three.position; return { w, seat: !!me.rider, eye: cam.distanceTo(me.pos), wheel: me.rig.wheels.length } }); await s.run(0.2)
  for (const [n, kind, share, off] of o.w) if (n !== 'real_sedan') assert.ok(share > 0.6 && off < 0.5, `${n} (${kind}) reached ${share.toFixed(2)} of its speed, ${off.toFixed(2)} m off its line`)
  assert.ok(o.seat && o.eye > 1 && o.eye < 2 && o.wheel === 4, JSON.stringify(o)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('head lamps shine and paint takes its colour, and a parked one is ready to be lit', async () => {
  const s = await play(`g.sky.set({ indoor: '#050505' }); ${floor}; const a = g.prop('real_van', { color: '#20a040' }); g.state.a = a; g.frame(() => g.camera.look([0, 1, 7], [0, 1, 0]))`, { sees: true, page: { width: 480, height: 270 }, tool: { quality: 'medium' } })
  const read = () => s.page.evaluate(async () => { const g = window.__geco.g, c = document.createElement('canvas'); c.width = 480; c.height = 270; window.__geco.draw?.(); await window.__flat?.(); const x = c.getContext('2d'); x.drawImage(g.render.canvas, 0, 0, 480, 270); const d = x.getImageData(0, 0, 480, 270).data; let green = 0, bright = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 1] > d[i] * 1.25 && d[i + 1] > d[i + 2] * 1.25) green++; if (d[i] > 225) bright++ } return { green, bright } })
  await s.run(1.2); const off = await read(); await s.eval((g) => { g.state.a.lights(true) }); await s.run(0.5); const on = await read(); assert.ok(off.green > 1500, JSON.stringify(off)); assert.ok(on.bright > off.bright + 150, JSON.stringify([off, on])); assert.deepEqual(await s.eval((g) => g.render.info.late), []); assert.deepEqual(await s.errors(true), []); await s.close()
})
