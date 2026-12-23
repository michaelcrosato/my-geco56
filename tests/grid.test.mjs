import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
test('squares and hexagons: places, neighbours, paths, reach, runs, moving pieces', async () => {
  const s = await play(`g.plane({ size: 40 }); const q = g.grid({ cols: 6, rows: 5, cell: 2 }), h = g.grid({ cols: 5, rows: 5, hex: true, at: [20, 0] }); (g as any).q = q; (g as any).h = h
    for (const r of [0, 1, 2, 3]) q.put(g.box({ size: 1 }), q.at(3, r)); const p = g.box({ size: 0.5, tag: 'pawn' }); q.put(p, q.at(0, 0)); q.move(p, q.path(q.at(0, 0)!, q.at(5, 0)!)!, { seconds: 0.05 })
    q.cells.forEach((c) => { c.data.k = c.r === 4 && c.c < 4 ? 'a' : 'b' + c.c + c.r })`, { config: `controls: { pointer: true, confirm: true }` })
  await s.run(1.2)
  const r = await s.eval((g) => { const { q, h } = g; return { under: [q.under(q.at(2, 3).pos).c, q.under(q.at(2, 3).pos).r], hexUnder: h.cells.every((c) => h.under(c.pos) === c), near: [q.beside(q.at(0, 0)).length, q.beside(q.at(2, 2), true).length, h.beside(h.at(2, 2)).length], hexNear: h.beside(h.at(2, 2)).every((c) => h.dist(c, h.at(2, 2)) === 1), pawn: [q.of(g.find('pawn')).c, q.of(g.find('pawn')).r], way: q.path(q.at(0, 0), q.at(5, 0), (c) => !c.piece || c.piece === g.find('pawn'))?.length, reach: q.reach(q.at(0, 4), 2).size, runs: q.runs((a, b) => a.data.k === b.data.k).map((x) => x.length), blocked: h.path(h.at(0, 0), h.at(4, 4), () => false) } })
  assert.deepEqual(r.under, [2, 3]); assert.ok(r.hexUnder); assert.deepEqual(r.near, [2, 8, 6]); assert.ok(r.hexNear); assert.deepEqual(r.pawn, [5, 0]); assert.equal(r.way, 13); assert.equal(r.reach, 5); assert.deepEqual(r.runs, [4]); assert.equal(r.blocked, null); assert.deepEqual(await s.errors(), []); await s.close()
})
