// Puts several pictures on one labelled sheet, so that an agent can judge a whole run with a single look.
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
// A picture costs its reader about a token for every 750 pixels and is shrunk when a side is longer than about 1,570, so sheets are no larger than they need to be. --large gives as much as there is: one picture as it was taken, several as wide as the window.
const LARGE = process.argv.includes('--large'), STRIP = 21 /* the label stands above its picture, so it hides nothing */, TALL = LARGE ? 2400 : 1500
const sum = (row) => row.reduce((t, i) => t + i.a, 0)
/** Splits pictures into n rows of about the same width, in their order. */
function even(items, n) {
  const want = sum(items) / n // ways[i]: the most even way to lay out the first i pictures in the rows so far
  let ways = [[0, []]]; for (let r = 0; r < n; r++) { const next = []; ways.forEach((w, i) => { if (!w) return; let t = 0; for (let j = i; j < items.length; j++) { t += items[j].a; const c = w[0] + (t - want) ** 2; if (!next[j + 1] || c < next[j + 1][0]) next[j + 1] = [c, [...w[1], [i, j + 1]]] } }); ways = next }
  return (ways[items.length]?.[1] ?? [[0, items.length]]).map(([i, j]) => items.slice(i, j))
}
/** Rows that fill the width. */
function lay(rows, width, x0 = 0, y0 = 0) {
  const full = Math.max(...rows.map(sum)), out = []; let y = y0
  for (const row of rows) { const h = Math.floor(Math.min(width / sum(row), width / full * 1.5)) /* rounded up, a picture by itself would be wider than the sheet */; let x = x0; for (const s of row) { const w = Math.floor(h * s.a); out.push({ s, x, y, w, h }); x += w } y += h + STRIP - 2 }
  return { places: out, bottom: y }
}
/** Where every picture goes: wide screens in rows, upright ones in a column of their own beside them, where they are tall enough to be read. */
function plan(items, { width = LARGE ? Math.min(2560, Math.max(1536, ...items.map((i) => i.w))) : items.length <= 2 ? 1000 : items.length <= 6 ? 1160 : 1320, columns } = {}) {
  const per = items.length <= 4 ? 3.4 : items.length <= 9 ? 5.2 : 6.9, rows = (list, want) => even(list, Math.max(1, Math.round(sum(list) / want))), wide = items.filter((i) => i.a >= 0.8), tall = items.filter((i) => i.a < 0.8)
  if (columns) { const r = []; for (let i = 0; i < items.length; i += columns) r.push(items.slice(i, i + columns)); const { places, bottom } = lay(r, width); return { width, height: bottom, places } }
  if (!tall.length || !wide.length) { const { places, bottom } = lay(rows(items, tall.length ? Math.min(sum(items), width / 330) : per), width); return { width, height: bottom, places } }
  // As many rows and as many upright ones above each other as make both kinds a good size.
  let best; const a = Math.max(...tall.map((t) => t.a)); for (let n = 1; n <= Math.min(9, wide.length); n++) for (let deep = 1; deep <= 5; deep++) {
    const r = even(wide, n), stack = Math.ceil(tall.length / deep); let side = width * 0.12, all; for (let i = 0; i < 14; i++) { all = lay(r, width - side); side = (side + stack * (all.bottom / deep - STRIP) * a) / 2 } if (side > width * 0.45) continue
    const h = Math.floor(all.bottom / deep) - STRIP + 2, cost = Math.abs(h - 330) + 1.5 * Math.abs(all.bottom / n - STRIP - width / per); if (!best || cost < best.cost) best = { cost, all, side, stack, h }
  }
  if (best && best.h > 200) { const { all, side, stack, h } = best; tall.forEach((s, i) => { const w = Math.floor(h * s.a); all.places.push({ s, x: Math.min(width - w, Math.floor(width - side + (i % stack) * side / stack)), y: Math.floor(i / stack) * (h + STRIP - 2), w, h }) }); return { width, height: all.bottom, places: all.places } }
  const top = lay(rows(wide, per), width), low = lay(rows(tall, width / 330), Math.min(width, sum(tall) * 360), 0, top.bottom); return { width, height: low.bottom, places: [...top.places, ...low.places] }
}
const measure = (shots) => Promise.all(shots.map(async (s) => { const m = await sharp(s.png).metadata(); return { ...s, a: m.width / m.height, w: m.width, h: m.height } }))
/** shots: [{ png, label }]. Returns the file written. */
export async function sheet(shots, file, o = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true }); const items = await measure(shots)
  if (shots.length === 1) { const m = items[0], k = LARGE ? 1 : Math.min(1, 900 / m.w, 800 / m.h); await sharp(m.png).resize(Math.round(m.w * k)).jpeg({ quality: 88 }).toFile(file); return file }
  const { width, height, places } = plan(items, o), comp = []
  for (const { s, x, y, w, h } of places) {
    comp.push((async () => ({ input: await sharp(s.png).resize(w - 4, h - 4, { fit: 'fill' }).toBuffer(), left: x + 2, top: y + STRIP }))())
    const all = String(s.label ?? ''), room = Math.max(3, Math.floor((w - 6) / 7.2)), bare = all.length > room ? all.replace(/\b(portrait|upright phone)\b(: | · |, | )?/, '') : all /* an upright picture shows that it is one */, t = esc(bare.length > room ? bare.slice(0, Math.floor(room / 2) - 1) + '…' + bare.slice(-Math.ceil(room / 2)) : bare); if (t) comp.push({ input: Buffer.from(`<svg width="${w}" height="${STRIP}"><text x="4" y="15" font-family="sans-serif" font-size="13" font-weight="600" fill="#e9edf5">${t}</text></svg>`), left: x, top: y })
  }
  await sharp({ create: { width, height, channels: 3, background: '#16181d' } }).composite(await Promise.all(comp)).jpeg({ quality: 84 }).toFile(file); return file
}
/** A film of somebody, from t.film: ten pictures in a row, each with its time, move and speed. */
export async function film({ frames, label }, file) {
  const N = 10, w = LARGE ? 200 : 140, h = Math.round(w / 0.62), top = 18, rows = Math.ceil(frames.length / N), words = (x, y, t, size, color) => `<text x="${x}" y="${y}" font-size="${size}" font-family="DejaVu Sans, sans-serif" fill="${color}">${esc(t)}</text>`, comp = []; let svg = words(4, 14, label, 12, '#fff')
  for (const [i, f] of frames.entries()) {
    const x = i % N * w, y = top + Math.floor(i / N) * (h + 14), k = w / f.box[0]; svg += words(x + 3, y + 10, f.label, 9.5, '#cfd6e2')
    if (f.png) comp.push({ input: await sharp(f.png).resize(Math.max(1, Math.min(w - 2, Math.round(f.size[0] * k))), Math.max(1, Math.min(h, Math.round(f.size[1] * k))), { fit: 'fill' }).toBuffer(), left: x + Math.max(0, Math.round(f.box[2] * k)), top: y + 13 + Math.max(0, Math.round(f.box[3] * k)) })
  }
  const width = Math.min(N, frames.length) * w, height = top + rows * (h + 14); fs.mkdirSync(path.dirname(file), { recursive: true })
  await sharp({ create: { width: Math.max(width, 420), height, channels: 3, background: '#2a2d34' } }).composite([...comp, { input: Buffer.from(`<svg width="${Math.max(width, 420)}" height="${height}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`) }]).jpeg({ quality: 86 }).toFile(file); return file
}
const part = (file, i) => i ? file.replace(/(\.\w+)?$/, `-${i + 1}$1`) : file
/** All pictures on one sheet; more sheets (name-2.jpg …) only when one would have to be shrunk until nothing can be read. */
export async function sheets(shots, file, o = {}) {
  const items = await measure(shots), cut = (l, n) => split(l, n, o.columns); let n = 1; while (n < 9 && Math.max(...cut(items, n).map((x) => plan(x, o).height)) > TALL) n++
  return Promise.all(cut(shots, n).map((x, i) => sheet(x, part(file, i), o)))
}
/** Equal parts; with columns no row is torn. */
const split = (list, n, columns = 1) => { const per = Math.ceil(list.length / n / columns) * columns; return Array.from({ length: Math.ceil(list.length / per) }, (_, i) => list.slice(i * per, (i + 1) * per)) }
/** Takes away the pictures of an earlier run, so that nobody looks at those after a failure. */
export function forget(file) { for (let i = 0; i < 9; i++) fs.rmSync(part(file, i), { force: true }); const dir = path.dirname(file), old = `${path.basename(file).replace(/\.\w+$/, '')}-film-`; if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.startsWith(old) && /^\d+\.jpg$/.test(f.slice(old.length))) fs.rmSync(path.join(dir, f), { force: true }) }
/** Brightness facts of a picture, 0..1. */
export async function light(png) { const { data, info } = await sharp(png).resize(96, 54, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let sum = 0, dark = 0, bright = 0; const n = info.width * info.height; for (let i = 0; i < data.length; i += 3) { const l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255; sum += l; if (l < 0.03) dark++; if (l > 0.97) bright++ } return { mean: sum / n, dark: dark / n, bright: bright / n } }
/** Is there next to nothing in a picture: a wall, or open sky? */
export async function empty(png) { const d = await sharp(png).resize(64, 36, { fit: 'fill' }).greyscale().raw().toBuffer(), m = d.reduce((a, b) => a + b, 0) / d.length; return Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length) < 11 }
/** How different two pictures are, 0..1. */
export async function change(a, b) { const r = (p) => sharp(p).resize(64, 36, { fit: 'fill' }).removeAlpha().raw().toBuffer(), [x, y] = await Promise.all([r(a), r(b)]); let d = 0; for (let i = 0; i < x.length; i++) d += Math.abs(x[i] - y[i]); return d / x.length / 255 }

const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }, ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
/** Texts that can hardly be told from what is behind them. Takes the letters away for one picture to see that. An outline or shadow counts too. */
export async function faint(page, min = 2.5) {
  const list = await page.evaluate(() => window.__gecoInk(true)), png = list.length && await page.screenshot(); await page.evaluate(() => window.__gecoInk(false)); if (!list.length) return []
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true }), k = info.width / page.viewportSize().width, out = []
  for (const { t, r, c, alpha, halo } of list) {
    const x0 = Math.max(0, Math.round(r.left * k)), x1 = Math.min(info.width, Math.round(r.right * k)), y0 = Math.max(0, Math.round(r.top * k)), y1 = Math.min(info.height, Math.round(r.bottom * k)); if (x1 - x0 < 4 || y1 - y0 < 4) continue
    let n = 0; const sum = [0, 0, 0]; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * info.width + x) * 3; n++; for (let j = 0; j < 3; j++) sum[j] += data[i + j] }
    const back = sum.map((v) => v / n), ink = back.map((v, i) => v + (c[i] - v) * alpha), l = lum(ink), best = Math.max(ratio(l, lum(back)), ...halo.map((h) => ratio(l, lum(back.map((v, i) => v + (h[i] - v) * Math.min(1, (h[3] ?? 1) * alpha))))))
    if (best < min) out.push({ text: t, contrast: best })
  }
  return out
}
const lab = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }, h = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; r = f(r); g = f(g); b = f(b); const x = h((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = h(0.2126 * r + 0.7152 * g + 0.0722 * b), z = h((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)] }
/**
 * How the hero stands in the picture: { size: 0..1 of its height, stands: how far its colours are from those behind it }. The picture as it was drawn last is taken without the display, and once more without the hero.
 * 100 is black on white; under about 10 a figure is hard to find while it moves. null when there is no hero to see.
 */
export async function stand(page) {
  const h = await page.evaluate(() => window.__gecoBody()); if (!h) return null; const { width: W, height: H } = page.viewportSize(), x0 = Math.max(0, h.box.x - h.box.w / 2), y0 = Math.max(0, h.box.y), clip = { x: x0, y: y0, width: Math.min(W - x0, h.box.w), height: Math.min(H - y0, h.box.h) }; if (clip.width < 4 || clip.height < 6) return h
  await page.evaluate(() => { document.head.appendChild(Object.assign(document.createElement('style'), { id: 'geco-bare', textContent: '#geco > :not(canvas) { visibility: hidden !important }' })) }); const a = await page.screenshot({ clip }); await page.evaluate(() => window.__gecoHide(true)); const b = await page.screenshot({ clip }); await page.evaluate(() => { window.__gecoHide(false); document.getElementById('geco-bare')?.remove() })
  const raw = (p) => sharp(p).resize(24, 48, { fit: 'fill' }).removeAlpha().raw().toBuffer(), [p, q] = await Promise.all([raw(a), raw(b)]), far = []
  for (let i = 0; i < p.length; i += 3) { const [l, m, n] = lab(p[i], p[i + 1], p[i + 2]), [u, v, w] = lab(q[i], q[i + 1], q[i + 2]); far.push(Math.hypot(l - u, m - v, n - w)) }
  far.sort((x, y) => y - x); const stands = far.slice(0, far.length >> 1).reduce((s, v) => s + v, 0) / (far.length >> 1) // the better half: the box holds some of the background too
  return stands < 0.3 ? { ...h, stands: undefined } /* nothing of the hero was in the picture: hidden for a moment, or gone */ : { ...h, stands }
}
