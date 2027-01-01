// Who leads a room, when machines stand still for seconds at the worst moments: dozens of rooms on a clock of their own (tools/handover.mjs), each another one, and every time the same ones.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { room } from '../tools/handover.mjs'

/** Plays these rooms. What went wrong in one can be looked at with node tools/handover.mjs <seed> 1 <size> --tell, and with --moves where people come and go. */
const all = async (from, many, size, least, moves = false) => {
  const wrong = []; let terms = 0, compared = 0; for (let seed = from; seed < from + many; seed++) { const r = await room(seed, size, { moves }); terms += r.terms; compared += r.compared; if (r.wrong) wrong.push(`seed ${seed} of ${size}${moves ? ' --moves' : ''}: ${r.wrong}`) }
  assert.deepEqual(wrong, []); assert.ok(terms >= least, `the lead has changed only ${terms} times`); assert.ok(compared > many * (moves ? 200 : 500), `only ${compared} steps were compared`); console.log(`# ${many} rooms of ${size}: the lead changed ${terms} times, ${compared} steps were the same`)
}
test('three who stand still for seconds at any moment always find back to each other, and nobody believes to be with the others who is not', () => all(1, 24, 3, 12))
test('the same with four, of whom two may lead at once; with two, and with six', async () => { await all(101, 10, 4, 5); await all(201, 6, 2, 1); await all(301, 2, 6, 1) })
test('some close the page for good in the middle of it, with a word or without one, and others come in: those who are left play on together, and whoever is new is in', async () => { await all(401, 24, 3, 10, true); await all(501, 10, 4, 5, true) })
