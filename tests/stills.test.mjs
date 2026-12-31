// Pictures of a game's own things: g.picture, and figures that several choices make together.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

/** Reads pictures by their address: how large they are, which share of each is free, and where what is seen begins and ends. */
const LOOK = `window.looked = async (src) => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let l = 1, r = 0, t = 1, b = 0, free = 0; const sum = [0, 0, 0]; let n = 0
  for (let y = 0; y < c.height; y++) for (let q = 0; q < c.width; q++) { const i = (y * c.width + q) * 4; if (d[i + 3] < 20) free++; else { l = Math.min(l, q / c.width); r = Math.max(r, (q + 1) / c.width); t = Math.min(t, y / c.height); b = Math.max(b, (y + 1) / c.height) } if (d[i + 3] > 240) { n++; for (let k = 0; k < 3; k++) sum[k] += d[i + k] } } return { w: c.width, h: c.height, free: free / c.width / c.height, box: [l, t, r, b], corner: d[3], color: sum.map((s) => Math.round(s / Math.max(1, n))) } }`
const SOUP = `const soup = g.model((m) => { m.paint('#b5532e', 'gloss'); m.lathe([[0.1, 0], [0.5, 0.05], [0.62, 0.35], [0.5, 0.2]]); m.paint('#5fa03c'); m.ball(0.2).at(0, 0.3) })`

test('a model, a thing of the library, somebody and a creature: cut out, as large as it goes, each taken once', async () => {
  for (const tool of [{}, { webgl: true }]) {
    const s = await play(`${SOUP}; const hero = g.character('ranger_f', { control: true, pos: [3, 1], rot: 2 }), P = (of: any, o?: any) => g.picture(of, { size: 96, ...o })
      const all = { soup: P(soup), red: P(() => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#d02020' }))), chest: P('chest'), hero: P(hero), wave: P('knight_m', { move: 'wave' }), panda: P('panda'), own: P({ kind: 'fox', color: 'teal', hat: 'crown' }), face: P('knight_m', { view: 'face' }), wide: P(soup, { size: [160, 64], background: '#2040c0', outline: true }), shade: P(soup, { shadow: true }), stands: P(g.prop('chest', { pos: [2, 6], rot: 1 })), pot: P(soup.put({ pos: [-2, 6] })) }
      Object.assign(g.state, { soup, hero, all, again: () => [P(soup) === P(soup), P('chest', {}) === P('chest'), P({ kind: 'fox', color: 'teal', hat: 'crown' }) === P({ kind: 'fox', color: 'teal', hat: 'crown' })] })
      g.hud.html('tray', '<div style="width:300px;height:60px">' + Object.entries(all).map(([k, src]) => '<img id="p-' + k + '" src="' + src + '" width="30">').join('') + '</div>')`, { sees: true, config: "assets: ['chest', 'knight_m', 'panda', 'fox']", tool: { quality: 'medium', ...tool } })
    await s.run(0.2); assert.deepEqual(await s.errors(), []); await s.page.evaluate(LOOK); const all = await s.eval(async () => Object.fromEntries(await Promise.all([...document.querySelectorAll('[id^=p-]')].map(async (e) => [e.id.slice(2), await looked(e.src)]))))
    for (const [k, p] of Object.entries(all)) {
      const say = `${tool.webgl ? 'WebGL2' : 'WebGPU'} ${k}: ${JSON.stringify(p)}`; assert.deepEqual([p.w, p.h], k === 'wide' ? [160, 64] : [96, 96], say); if (k === 'wide') { assert.equal(p.corner, 255, say); continue }
      if (k !== 'face') { assert.equal(p.corner, 0, say); assert.ok(p.free > 0.15 && p.free < 0.93, say); const [l, t, r, b] = p.box; if (k !== 'shade') { assert.ok(Math.max(r - l, b - t) > 0.84 && l > 0.02 && t > 0.02 && r < 0.98 && b < 0.98, say); assert.ok(Math.abs(l + r - 1) < 0.05 && Math.abs(t + b - 1) < 0.05, `in the middle: ${say}`) } }
    }
    const [r, gr, b] = all.red.color; assert.ok(r > 130 && gr < 70 && b < 70, JSON.stringify(all.red)); const teal = all.own.color; assert.ok(teal[1] > teal[0], `it wears its colour: ${teal}`)
    assert.deepEqual(await s.eval((g) => g.state.again()), [true, true, true]); assert.equal(await s.eval((g) => g.entities.length), 1 + await s.eval((g) => g.entities.filter((e) => e !== g.state.hero).length), 'nothing of it stands in the world')
    // Somebody has changed: the same picture is taken once more, and takes the place of the first.
    const was = await s.eval(() => document.querySelector('#p-soup').src); await s.eval((g) => { g.picture(g.state.soup, { size: 96, again: true }) }); await s.run(0.1); assert.ok((await s.eval(() => document.querySelector('#p-soup').src)).startsWith('data:image/webp'), was.slice(0, 40)); assert.deepEqual(await s.errors(), []); await s.close()
  }
})

test('texts, counters and buttons show a picture by its name, and an address that was written down too early becomes the picture', async () => {
  const s = await play(`${SOUP}; g.state.early = g.picture(soup, { name: 'soup' }); g.hud.goal('Bring *Ann* some :soup:'); g.hud.count('soups', { icon: 'soup', value: () => 3 }); g.hud.toast('One more :soup:'); g.hud.html('row', '<div style="width:80px;height:40px">' + g.ui.icon('soup') + '</div>')
    const el = document.createElement('div'); el.id = 'late'; el.style.background = 'url("' + g.state.early + '") center/contain'; g.root.append(el)`, { live: true, blind: true, tool: { slow: 150 }, config: "controls: ['jump']" })
  assert.match(await s.eval((g) => g.state.early), /^data:image\/svg/, 'its shaders are still on their way, and the game goes on')
  await s.page.waitForFunction(() => !document.querySelector('[src*="geco-still-"],[style*="geco-still-"]') && document.querySelectorAll('.ui-still').length > 2, null, { timeout: 60000 }); assert.match(await s.eval(() => document.querySelector('#late').style.backgroundImage), /data:image\/webp/)
  // The game kept the first address, and puts it onto the page long after.
  assert.match(await s.eval(async (g) => { const im = new Image(); im.src = g.state.early; g.root.append(im); const d = document.createElement('div'); d.innerHTML = `<i style='background-image:url("${g.state.early}")'></i>`; g.root.append(d); await new Promise((r) => setTimeout(r, 50)); return im.src.slice(0, 15) + d.firstChild.style.backgroundImage.slice(0, 20) }), /^data:image\/webp.*data:image\/web/); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a picture painted for the display changes nothing in the shaders of the game: one made while it opened had all of them made twice', async () => {
  const s = await play(`g.sky({ time: 13 }); g.plane({ size: 40 }); const hero = g.character('ranger_f', { control: true }); g.hud.html('tray', '<img src="' + g.picture(hero, { size: 64 }) + '">')`, { live: true, blind: true, config: "assets: ['ranger_f']", tool: { quality: 'medium' } })
  // Every change of a switch is written down for as long as one that nobody needs would go on.
  const seen = await s.eval(async (g) => { const T = g.render.gpu.turns, was = { ...T }, out = []; while (g.time < 4) { await new Promise((r) => setTimeout(r, 40)); for (const k in T) if (T[k] !== was[k]) { out.push(`${k} ${T[k]} at ${g.time.toFixed(1)}`); was[k] = T[k] } } return { out, roof: T.ROOF, stills: document.querySelectorAll('img[src^="data:image/webp"]').length } })
  assert.deepEqual(seen, { out: [], roof: false, stills: 1 }); assert.deepEqual(await s.errors(), []); await s.close()
})

test('what a round has made goes with it, whatever pictures were taken of it', async () => {
  const s = await play(`const w = window as any, mine: any[] = []; (w.made ??= []).push(mine); const made = <T extends object>(x: T): T => { mine.push(new WeakRef(x)); return x }
    const soup = made(g.model((m) => { m.paint('#b5532e'); m.ball(0.3) })), hero = made(g.character('ranger_f', { control: true })), box = made(() => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()))
    for (const o of [{}, { again: true }]) for (const x of [soup, hero, box]) g.picture(x, o); g.ui.studio.portrait(null, hero); g.ui.studio.portrait(null, box)`)
  for (let i = 0; i < 3; i++) { await s.run(0.5); await s.eval((g) => g.restart(0)) } await s.run(1.2) /* the voice of whoever fell fades out for most of a second, and knows until then whose it is */; await (await s.ctx.newCDPSession(s.page)).send('HeapProfiler.collectGarbage')
  assert.deepEqual(await s.eval(() => window.made.slice(0, -1).map((l) => l.map((x) => !!x.deref()))), Array(3).fill([false, false, false]), 'a model, somebody, a function'); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('mistakes with pictures say what to do', async () => {
  const s = await play(`${SOUP}; const w = (f: () => any) => { try { f() } catch (e: any) { return e.message } return 'fine' }; g.state.all = [w(() => g.picture(undefined as any)), w(() => g.picture(soup, { size: 4 })), w(() => g.picture(soup, { name: 'hot soup' })), w(() => g.picture('knight_m', { move: 'flutter' })), w(() => g.picture('knihgt_m')), w(() => g.picture({ kind: 'fox', hatt: 'crown' } as any)), w(() => g.picture((() => 7) as any))]
    for (let i = 0; i < 45; i++) g.picture(() => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), { size: 16 })`, { config: "assets: ['knight_m']" })
  const all = await s.eval((g) => g.state.all); [/needs something to take a picture of/, /no size for a picture/, /hot_soup/, /no move 'flutter'[^]*geco find move/, /knihgt_m[^]*knight_m/, /hatt[^]*hat/, /is no model/].forEach((re, i) => { assert.match(all[i], re); assert.match(all[i], /Fix: /) })
  assert.ok((await s.errors(true)).some((t) => /40 new functions/.test(t) && /name: 'card_3'/.test(t)), 'pictures that are made anew every time'); await s.close()
})

test('a figure that several choices make together stands on the card, in the strip and in every list', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Dress up', controls: ['jump'], players: { max: 4, bots: true }, menu: { picks: { animal: { items: ['fox', 'panda', 'frog'], same: true }, hat: { items: ['crown', 'wizard', 'none'], same: true } }, figure: ({ animal, hat }) => ({ kind: animal, hat }) }, play(g) { g.plane({ size: 20 }); g.state.who = () => g.players.map((p) => JSON.stringify(g.ui.shell.chosenBy(p)?.model)) } })`, { sees: true, tool: { scene: 'title', quality: 'low' } })
  await s.run(0.3); await s.eval((g) => { g.ui.shell.play() }); await s.run(0.3); const seen = () => s.eval(async (g) => { for (let i = 0; i < 4; i++) __geco.draw(0.1); await g.ui.studio.stills.done(); return { cards: [...document.querySelectorAll('.ui-seat .ui-pic img')].map((e) => e.src), strip: [...document.querySelectorAll('.ui-mug img')].map((e) => e.src) } })
  const a = await seen(); assert.equal(a.cards.length, 4); assert.equal(a.strip.length, 3); assert.equal(new Set(a.strip).size, 3)
  await s.eval(() => { document.querySelectorAll('.ui-seat')[0].querySelector('[data-d="1"][data-r="1"]').click() }); const b = await seen(); assert.notEqual(b.cards[0], a.cards[0], 'another hat, another picture'); assert.notEqual(b.strip[1], a.strip[1], 'every animal of the strip tries on the hat'); assert.equal(b.cards[1], a.cards[1])
  await s.eval(() => { [...document.querySelectorAll('.ui-lobby .ui-btn')].find((e) => /start/i.test(e.textContent)).click() }); await s.run(1.5); const who = await s.eval((g) => g.state.who()); assert.equal(who[0], JSON.stringify({ kind: 'fox', hat: 'wizard' })); assert.equal(who.length, 4); assert.deepEqual(await s.errors(), []); await s.close()
})
test('while somebody plays, the picture of a face does not hold the game up: it is read and packed beside it', async () => {
  const s = await play(`g.plane({ size: 20 }); g.box({ pos: [0, 1, 0] })`, { config: "assets: ['knight_m']", live: true, tool: { quality: 'medium' } })
  const r = await s.page.evaluate(async () => {
    const { g } = __geco, el = document.createElement('i'), C = HTMLCanvasElement.prototype, was = C.toDataURL, size = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok([i.width > 100, i.width === i.height]); i.src = src }); let held = 0
    C.toDataURL = function (...a) { held++; return was.apply(this, a) }; document.body.append(el); g.ui.studio.portrait(el, 'knight_m'); for (const end = performance.now() + 9000; !el.firstChild && performance.now() < end;) await new Promise(requestAnimationFrame); C.toDataURL = was
    const src = el.querySelector('img')?.src ?? ''; return { held, kind: src.slice(0, 15), size: src && await size(src), card: g.render.gpu.card.kind, patient: g.render.gpu.patient }
  }); assert.deepEqual(r, { held: 0, kind: 'data:image/webp', size: [true, true], card: 'webgpu', patient: false }); assert.deepEqual(await s.errors(), []); await s.close()
})
test('faces that are on their way when the graphics card is lost come from the next one, and then no more shaders are translated at once than before', async () => {
  const s = await play(`g.plane({ size: 20 }); g.box({ pos: [0, 1, 0] })`, { config: "assets: ['knight_m']", live: true, tool: { quality: 'medium' } })
  const r = await s.page.evaluate(async () => {
    const { g } = __geco, el = document.createElement('i'), got = []; document.body.append(el); while (g.render.gpu.hurry) await new Promise(requestAnimationFrame); g.herd.likeness('fox', { size: 64, view: 'face' }, (src) => got.push(src)); g.ui.studio.portrait(el, 'knight_m'); const { studio } = g.ui, print = studio.print; let sent = 0
    studio.print = function (...a) { const done = print.apply(this, a); if (done) sent++; return done }; for (const end = performance.now() + 9000; !sent && performance.now() < end;) await new Promise(requestAnimationFrame); g.herd.likeness('panda', { size: 64, view: 'face' }, (src) => got.push(src)); await g.render.lose()
    for (const end = performance.now() + 9000; (got.length < 2 || !el.firstChild) && performance.now() < end;) await new Promise(requestAnimationFrame); return { faces: got.map((x) => x.slice(0, 15)), thing: el.querySelector('img')?.src.slice(0, 15), hurry: g.render.gpu.hurry }
  }); assert.deepEqual(r, { faces: ['data:image/webp', 'data:image/webp'], thing: 'data:image/webp', hurry: false }); assert.deepEqual(await s.errors(), []); await s.close()
})
test('models that turn in a menu take turns where there is no time for all of them, and none is left out', async () => {
  const s = await play(`g.plane({ size: 20 }); (window as any).model = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())`, { live: true, tool: { quality: 'medium' } })
  for (const n of [3, 5, 6]) {
    await s.page.evaluate((n) => { window.shots = Array.from({ length: n }, () => { const e = document.createElement('div'); e.style.cssText = 'width:40px;height:40px;position:absolute'; document.body.append(e); const x = __geco.g.ui.studio.show(e, () => window.model()); x.spin = true; return x }) }, n)
    // Nobody has a turn before the shaders of the studio are there, and how long those take is up to the card: turns are counted from when all have been seen.
    await s.page.waitForFunction(() => window.shots.every((x) => x.drawn)); const r = await s.page.evaluate(async () => {
      const { studio } = __geco.g.ui, { shoot } = studio, { shots } = window, did = new Map(); studio.shoot = function (x) { did.set(x, (did.get(x) ?? 0) + 1); for (const end = performance.now() + 2; performance.now() < end;); return shoot.call(this, x) }
      for (let i = 0; i < 40; i++) await new Promise(requestAnimationFrame); delete studio.shoot; for (const x of shots) { x.stop(); x.pane.canvas.parentNode.remove() } return shots.map((x) => did.get(x) ?? 0)
    }); assert.ok(Math.min(...r) > 4 && Math.max(...r) - Math.min(...r) <= Math.max(3, Math.max(...r) * 0.5), `${n} models: ${r}`)
  } assert.deepEqual(await s.errors(), []); await s.close()
})
