import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const CONTROLS = `controls: { pointer: true, confirm: true, cancel: true }`
test('rules: walking, chance, cover, shoves off a cliff, falling trees as bridges, fire with the wind, going back', async () => {
  const s = await play(`const map = ['1..#....', '..E#.r..', '.T.#....', '.P.#..E.', 'gggg....', 'P.......'], r = g.battleRules({ map, legend: {}, heroes: ['knight', 'mage'], foes: '2 raider', wind: 'right' }); (g as any).r = r`, { config: CONTROLS })
  const out = await s.eval((g) => {
    const r = g.r, S = r.S, [k, m, a] = S.units, C = S.cols, o = {}; o.start = [k.i, m.i, a.i]; o.reach = r.reach(k).cells.length
    const b = r.copy(); o.far = b.act({ id: k.id, to: 0 }) === false; o.same = JSON.stringify(S) === JSON.stringify(b.S)
    const c = r.copy(true); c.unit(k.id).i = 1 * C + 1; c.unit(k.id).left = 0; c.act({ id: k.id, use: 'bash', at: 1 * C + 2 }); o.fell = [c.unit(a.id).dead, c.S.falls]
    const d = r.copy(true); d.unit(m.id).i = 2 * C; d.S.obj[2 * C + 1].hp = 1; d.act({ id: m.id, use: 'spark', at: 2 * C + 1 }); o.tree = [d.S.obj[2 * C + 1], d.S.tile[2 * C + 3]]
    const f = r.copy(); f.light(4 * C); f.finish(() => null); o.fire = [f.S.fire[4 * C] > 0, f.S.fire[4 * C + 1] > 0, f.S.turn]
    const x = r.unit(S.units[3].id), ab = r.abilities.bow; o.cover = [r.odds(m, x, ab, C * 1 + 4, C * 1 + 6).p, r.odds(m, x, ab, C * 0 + 6, C * 1 + 6 + C).p]; return o
  })
  assert.deepEqual(out.start, [25, 40, 10]); assert.ok(out.reach > 6); assert.ok(out.far && out.same); assert.deepEqual(out.fell, [true, 1]); assert.equal(out.tree[0], null); assert.equal(out.tree[1], '='); assert.deepEqual(out.fire, [true, true, 2]); assert.ok(out.cover[0] < out.cover[1], String(out.cover)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('every place gives fair fields, squares and hexagons, and every hero, foe and boss fights to an end in every world', async () => {
  const s = await play(``, { config: CONTROLS }), out = await s.eval((g) => {
    const bad = [], H = ['knight', 'archer', 'rogue', 'mage', 'priest', 'engineer', 'hunter', 'monk', 'witch', 'bard', 'berserker', 'stormcaller'], F = ['raider', 'bowman', 'wolf', 'brute', 'burner', 'shieldman', 'drummer', 'shaman', 'necromancer', 'bomber', 'sniper', 'thief', 'trapper', 'golem'], B = ['warlord', 'dragon', 'titan', 'lich'], P = ['pass', 'village', 'ruins', 'forest', 'harbour', 'roofs', 'station', 'dungeon'], A = ['beat', 'reach', 'escort', 'protect', 'hold', 'last', 'break', 'boss']; let turns = 0
    for (let n = 0; n < 32; n++) { const aim = A[n >> 2], o = { place: P[n % 8], seed: n + 1, hex: n % 3 === 0, aim, world: ['fantasy', 'modern', 'space', 'animals'][n % 4], heroes: [0, 3, 6, 9].map((k) => H[(k + n) % 12]), foes: [F[n % 14], F[(n + 5) % 14], F[(n + 9) % 14], ...(aim === 'boss' ? [B[n % 4]] : [])] }, r = g.battleRules(o), again = g.battleRules(o)
      if (JSON.stringify(r.S) !== JSON.stringify(again.S)) bad.push(`${n} differs`); const f = r.flood(r.S.units[0], r.S.units[0].i, 1e6, true); for (const u of r.S.units) if (!(f.cost[u.i] < 1e8) && u.i !== r.S.units[0].i) bad.push(`${o.place} ${n}: ${u.k} cannot be reached`)
      const t = g.trialOnce(o, n % 2 === 1); turns += t.turn; for (const u of t.units) if (!Number.isFinite(u.hp) || u.i < 0) bad.push(`${n} ${u.k} ${u.hp}`) } return { bad, turns }
  }); assert.deepEqual(out.bad, []); assert.ok(out.turns > 64); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a battle is played: orders, taking back, the forecast tells the truth, saving, the end', async () => {
  const s = await play(`(g as any).b = g.battle({ place: 'forest', seed: 5, heroes: ['knight', 'archer'], foes: '2 raider', music: false })`, { config: CONTROLS })
  await s.run(3); const a = await s.eval((g) => { const b = g.battles[0], r = b.rules, u = r.S.units[0], was = JSON.stringify(r.S), to = r.reach(u).cells[0]; const ok = b.order({ id: u.id, to }), i = b.rules.S.units[0].i; return { ok, moved: i === to, no: b.order({ id: u.id, to: 0 }), was } })
  assert.ok(a.ok && a.moved); assert.equal(a.no, false); await s.run(3)
  const c = await s.eval((g) => { const b = g.battles[0]; b.takeBack(); const back = JSON.stringify(b.rules.S), say = b.forecast().filter((e) => e.t === 'walk').map((e) => [e.id, e.path[e.path.length - 1]]), saved = JSON.parse(g.save.$battle.S).turn; b.finishTurn(); return { back, say, saved, at: b.rules.S.units.map((u) => [u.id, u.i]) } })
  assert.equal(c.back, a.was); assert.equal(c.saved, 1); assert.ok(c.say.length); for (const [id, i] of c.say) assert.deepEqual(c.at.find((x) => x[0] === id), [id, i])
  await s.run(9); const e = await s.eval((g) => { const b = g.battles[0]; return { r: b.auto(), kids: b.figures.all.size } }); assert.ok(e.r && typeof e.r.won === 'boolean' && e.kids >= 4); await s.run(6); assert.ok(await s.eval((g) => !!g.over)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a campaign goes from battle to camp to battle, a party battle ends, turns find the winning move', async () => {
  const s = await play(`(g as any).c = g.campaign({ heroes: ['knight', 'archer'], items: { ring: { label: 'Ring', hp: 3 } }, missions: { a: { name: 'A', place: 'forest', foes: '1 raider', reward: { join: 'mage', item: 'ring' } }, b: { name: 'B', place: 'village', foes: '1 raider', instead: 'c' }, c: { name: 'C', place: 'ruins', foes: '1 raider', after: 'a' }, d: { name: 'D', place: 'pass', foes: '1 raider', after: ['b', 'c'] } } })`, { config: CONTROLS })
  const r = await s.eval((g) => { const c = g.c, t = c.trial(); c.run.done = { a: 2 }; const open = c.open_(); c.run.done.b = 1; c.run.closed.push('c'); const later = c.open_(); return { t: t.map((x) => [x.name, x.won]), open, later } }); assert.deepEqual(r.open, ['b', 'c']); assert.deepEqual(r.later, ['d']); assert.equal(r.t.length, 4); assert.ok(r.t.every((x) => x[1] > 0.7), JSON.stringify(r.t))
  const n = await s.eval((g) => { const t = g.turns({ state: { heap: 10 }, moves: (q) => [1, 2, 3].filter((k) => k <= q.heap), play: (q, k) => { q.heap -= k } }); const first = t.best({ depth: 10, nodes: 20000 }), ok = t.play(first), no = t.play(9); t.undo(); return { first, ok, no, heap: t.state.heap, side: t.side } }); assert.deepEqual(n, { first: 2, ok: true, no: false, heap: 10, side: 'one' })
  assert.deepEqual(await s.errors(), []); await s.close()
  const e = await play(`(g as any).e = g.encounter({ heroes: ['knight', 'mage', 'priest'], foes: '2 raider', music: false, onEnd() {} })`, { config: CONTROLS }); await e.run(1); const x = await e.eval((g) => g.e.auto()); assert.ok(x.won, JSON.stringify(x)); assert.equal(Object.keys(x.health).length, 3); assert.deepEqual(await e.errors(), []); await e.close()
})
test('two of a kind in a campaign are two people: each goes to battle, learns and is hurt for themselves', async () => {
  const s = await play(`(g as any).c = g.campaign({ heroes: ['knight', { like: 'knight', hp: 19 }, 'archer'], missions: { a: { name: 'A', place: 'forest', foes: '1 raider', reward: { join: 'archer' } } } })`, { config: CONTROLS }); assert.match((await s.errors(true)).join(), /"archer", who is there from the beginning: nobody joins/)
  assert.deepEqual(await s.eval((g) => { const { c } = g, t = c.run.team; t[1].learnt.push('crash'); return [t.map((m) => m.key), c.choice('a').map((k) => t.find((m) => m.key === k)).map((m) => { const h = c.armed(m); return [c.nameOf(m), h.hp ?? 0, h.learnt.length] })] }), [['knight', 'knight 2', 'archer'], [['Knight', 0, 0], ['Knight 2', 19, 1], ['Archer', 0, 0]]]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a party battle: whoever is called takes part, whoever is raised waits for their turn, healing counts in the same tens as blows', async () => {
  const s = await play(`(g as any).e = g.encounter({ heroes: ['knight', 'mage', 'priest'], foes: '1 necromancer, 1 raider', music: false, onEnd() {} })`, { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const { e } = g, { rules: R } = e, { units } = R.S, by = (k) => units.find((u) => u.k === k), knight = units[0], priest = by('priest'), dead = by('necromancer'), bones = R.abilities.bones, out = { usual: by('raider').max / R.kinds.raider.hp }
    R.use(dead, bones, R.S.h.findIndex((_, i) => R.aimable(dead, bones, i))); const w = units.at(-1); out.called = [w.max / R.kinds[w.k].hp, R.time.has(w.id), R.guard.get(w.id) > 0]
    e.figures.speed = 0; knight.hp = 10; priest.energy = 6; const mend = R.list(priest).find((a) => a.heal); void e.use(priest, mend, knight.i); await window.__geco.run(2); out.healed = (knight.hp - 10) / mend.heal
    for (const u of units) u.max = u.hp = 1e7; priest.down = true; e.auto(40); R.S.over = ''; priest.down = false; const turns = [], line = R.line.bind(R); R.line = (n) => { const l = line(n); if (n === 1) turns.push(l[0].id); return l }; e.auto(12); out.often = turns.filter((id) => id === priest.id).length; return out
  })
  assert.deepEqual(r.called, [r.usual, true, true]); assert.equal(r.healed, 10); assert.ok(r.often > 0 && r.often < 6, JSON.stringify(r))
  assert.deepEqual(await s.eval((g) => g.battleRules({ heroes: [{ like: 'knight', hp: 7 }, { like: 'knight', hp: 19 }], foes: 'raider' }).S.units.slice(0, 2).map((u) => u.hp)), [7, 19], 'two without names are two'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('mistakes are answered with a fix', async () => {
  const s = await play(``, { config: CONTROLS }), of = (f) => s.eval((g, f) => { try { new Function('g', f)(g); return 'nothing' } catch (e) { return `${e.message} ${e.fix ?? ''}` } }, f)
  assert.match(await of(`g.battleRules({ heroes: ['knigt'], foes: 'raider' })`), /knight/); assert.match(await of(`g.battleRules({ foes: '3 raidr' })`), /raider/); assert.match(await of(`g.battleRules({ foes: 'raider', map: ['....', '...', '....', '....'] })`), /Row 2/); assert.match(await of(`g.battleRules({ foes: 'raider', map: ['..?.', '....', '....', 'P..E'] })`), /legend/); assert.match(await of(`g.battleRules({ foes: 'raider', fighters: { knight: { abilities: ['swrd'] } } })`), /sword/); await s.close()
})
test('the field, its people and marks are drawn', { timeout: 180000 }, async () => {
  const s = await play(`(g as any).b = g.battle({ place: 'village', seed: 4, heroes: ['knight'], foes: '1 raider', music: false })`, { sees: true, page: { width: 480, height: 270 }, config: CONTROLS })
  await s.run(3); const n = await s.eval((g) => { const b = g.battles[0]; return { ground: b.stage.root.children.some((m) => m.name === 'battle ground'), marks: b.stage.root.children.filter((m) => m.name === 'battle mark' && m.visible).length, tags: document.querySelectorAll('.ui-bt-tag').length } }); assert.ok(n.ground); assert.ok(n.marks > 0); assert.equal(n.tags, 2); assert.deepEqual(await s.errors(), []); await s.close()
})
test('on an upright phone the card lies below the aim, however many lines that has, the numbers of the foes can be read, and the menus look as they did before the battle', async () => {
  const s = await play(`(g as any).b = g.battle({ place: 'forest', seed: 5, heroes: ['knight', 'archer'], foes: '3 raider', music: false })`, { config: CONTROLS, device: 'portrait' }); await s.run(3)
  const at = () => s.eval(async (g) => {
    const hud = g.battles[0].hud, box = (q) => document.querySelector(q).getBoundingClientRect(), out = []; for (const more of [0, 5]) { for (let i = 0; i < more; i++) hud.aim.append(Object.assign(document.createElement('div'), { textContent: 'One more thing to see to' })); hud.card(null); hud.card(hud.unitCard(g.battles[0].rules.S.units[0])); out.push(box('.ui-bt-card').top - box('.ui-bt-aim').bottom) }
    return { gaps: out, small: Math.min(...[...document.querySelectorAll('.ui-bt-plan u')].map((e) => parseFloat(getComputedStyle(e).fontSize))) }
  }), r = await at(); assert.ok(r.gaps.every((x) => x >= 3 && x < 12), `${r.gaps} px between them`); assert.ok(r.small >= 11, `${r.small} px`)
  await s.eval((g) => g.ui.shell.pause()); await s.run(0.3); const texts = await s.eval(() => [...document.querySelectorAll('.ui-btn .ui-bt')].filter((e) => e.offsetWidth).map((e) => getComputedStyle(e).position)); assert.ok(texts.length >= 3); assert.deepEqual([...new Set(texts)], ['static']); assert.deepEqual(await s.errors(), []); await s.close()
})
