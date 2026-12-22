// Puts several pictures on one labelled sheet, so that an agent can judge a whole run with a single look.
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
/** shots: [{ png, label }]. Returns the file written. */
// A picture costs its reader width x height / 750 tokens, about 2,000 for a sheet: less than most text output, so do not shrink sheets further. --large gives more.
const LARGE = process.argv.includes('--large')
export async function sheet(shots, file, { width = LARGE ? 1536 : shots.length <= 2 ? 1000 : shots.length <= 6 ? 1160 : 1320, columns } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  if (shots.length === 1) { const m = await sharp(shots[0].png).metadata(), k = Math.min(1, (LARGE ? 1280 : 900) / m.width, (LARGE ? 1280 : 800) / m.height); await sharp(shots[0].png).resize(Math.round(m.width * k)).jpeg({ quality: 88 }).toFile(file); return file }
  const metas = await Promise.all(shots.map((s) => sharp(s.png).metadata())), items = shots.map((s, i) => ({ ...s, a: metas[i].width / metas[i].height })), rows = [], comp = []; let y = 0
  // Rows of equal height that fill the width, so wide and tall screens sit side by side.
  if (columns) for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns))
  else { const want = items.length <= 4 ? 3.4 : items.length <= 9 ? 5.2 : 6.9; let row = [], sum = 0; for (const it of items) { if (row.length && sum + it.a / 2 > want) { rows.push(row); row = []; sum = 0 } row.push(it); sum += it.a } if (row.length) rows.push(row) }
  const full = Math.max(...rows.map((r) => r.reduce((t, i) => t + i.a, 0)))
  const strip = 21 // the label stands above its picture, so it hides nothing
  for (const row of rows) {
    const sum = row.reduce((t, i) => t + i.a, 0), h = Math.round(Math.min(width / sum, width / full * 1.25)); let x = 0
    for (const s of row) {
      const w = Math.floor(h * s.a), left = x, top = y; x += w; comp.push((async () => ({ input: await sharp(s.png).resize(w - 4, h - 4, { fit: 'fill' }).toBuffer(), left: left + 2, top: top + strip }))())
      const t = esc(s.label ?? '').slice(0, Math.max(3, Math.floor((w - 6) / 7.4))); if (t) comp.push({ input: Buffer.from(`<svg width="${w}" height="${strip}"><text x="4" y="15" font-family="sans-serif" font-size="13" font-weight="600" fill="#e9edf5">${t}</text></svg>`), left, top })
    }
    y += h + strip - 2
  }
  await sharp({ create: { width, height: y, channels: 3, background: '#16181d' } }).composite(await Promise.all(comp)).jpeg({ quality: 84 }).toFile(file); return file
}
/** Brightness facts of a picture, 0..1. */
export async function light(png) { const { data, info } = await sharp(png).resize(96, 54, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let sum = 0, dark = 0, bright = 0; const n = info.width * info.height; for (let i = 0; i < data.length; i += 3) { const l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255; sum += l; if (l < 0.03) dark++; if (l > 0.97) bright++ } return { mean: sum / n, dark: dark / n, bright: bright / n } }
/** How different two pictures are, 0..1. */
export async function change(a, b) { const r = (p) => sharp(p).resize(64, 36, { fit: 'fill' }).removeAlpha().raw().toBuffer(), [x, y] = await Promise.all([r(a), r(b)]); let d = 0; for (let i = 0; i < x.length; i++) d += Math.abs(x[i] - y[i]); return d / x.length / 255 }
