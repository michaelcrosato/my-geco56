// Big lettering for titles: breaks a title into lines as a logo designer would, fits it to the space, and stacks layers of the same letters
// (outline, depth, fill, shine) so every theme can paint its own style with plain CSS. Words whose letters join, or are built of parts, stay whole.
import { capitals } from './lines'
export interface LetterOptions {
  /** Stacked copies of the text, back to front. */ layers: number
  /** Font as CSS writes it, with a size of 100px: "800 100px 'Outfit'". */ font: string
  /** Extra space between letters, in ems. */ track?: number
  /** Distance between lines, in ems. */ lead?: number
  /** 'fill' makes every line equally wide, as on a poster. */ lines?: 'fill' | 'even'
  /** Most lines. */ rows?: number
  /** Draws words such as "of" and "the" smaller. */ small?: boolean
  /** Bends the first line upwards, in ems at its ends. */ arc?: number
  /** Turns each letter a little, in degrees. */ jitter?: number
  upper?: boolean
  /** Sizes are multiples of this many pixels, for pixel fonts. */ snap?: number
  /** left: where a line begins, which is on the right for Arabic and Hebrew. */ align?: 'center' | 'left'
}
const SMALL = new Set(['of', 'the', 'and', 'a', 'an', 'to', 'in', 'on', 'for', 'vs', '&', 'at', 'by', 'or', 'de', 'la', 'le', 'du', 'der', 'die', 'das', 'und', 'von'])
const small = (w: Word) => SMALL.has(w.text.toLowerCase())
let ctx: CanvasRenderingContext2D | null = null
const widths = new Map<string, number>()
function width(font: string, s: string) {
  const k = font + s; let w = widths.get(k)
  if (w === undefined) { ctx ??= document.createElement('canvas').getContext('2d')!; ctx.font = font; w = ctx.measureText(s).width / 100; widths.set(k, w) }
  return w
}
/** A letter that cannot stand alone: anything but Latin, Greek, Cyrillic and the characters of China, Japan and Korea. */ const WHOLE = /[^\P{L}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
/** As tall as they are wide, from below the line to above the capitals. */ const SQUARE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
/** Written without spaces between words. */ const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u, FROM_RIGHT = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u
const cut = (s: string, granularity: 'word' | 'grapheme') => Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity }).segment(s)].map((x) => x.segment) : [...s]
/** A word, and whether a space stands before it. */ interface Word { text: string; gap: boolean }
/** Where a text may be broken: at its spaces, or between words that have none. Punctuation stays with the word before it. */
function wordsOf(text: string): Word[] {
  const out: Word[] = []; for (const w of text.trim().split(/\s+/)) if (!DENSE.test(w)) out.push({ text: w, gap: true }); else cut(w, 'word').forEach((s, i) => { if (i && !/[\p{L}\p{N}]/u.test(s)) out[out.length - 1].text += s; else out.push({ text: s, gap: !i }) }); return out
}
interface Glyph { c: string; x: number; w: number; size: number }
interface Line { glyphs: Glyph[]; w: number }
function setLine(words: Word[], o: LetterOptions): Line {
  const glyphs: Glyph[] = [], gap = Math.max(0.27, width(o.font, ' ') * 0.95); let x = 0
  words.forEach((word, n) => {
    const size = o.small && words.length > 1 && small(word) ? 0.56 : 1, whole = WHOLE.test(word.text), text = whole ? [word.text] : cut(word.text, 'grapheme'), track = whole || DENSE.test(word.text) ? 0 : o.track ?? 0
    if (n && word.gap) x += gap + track
    text.forEach((c, i) => {
      if (i) x += (width(o.font, text[i - 1] + c) - width(o.font, text[i - 1]) - width(o.font, c)) * size
      const w = width(o.font, c) * size; glyphs.push({ c, x, w, size }); x += w + (i < text.length - 1 ? track : 0)
    })
  })
  if (words.some((w) => FROM_RIGHT.test(w.text))) for (const g of glyphs) g.x = x - g.x - g.w
  return { glyphs, w: Math.max(0.1, x) }
}
/** Every way to split n words into k lines. */
function* splits(n: number, k: number, from = 0): Generator<number[]> { if (k === 1) { yield [n]; return } for (let i = from + 1; i <= n - k + 1; i++) for (const rest of splits(n, k - 1, i)) yield [i, ...rest] }

/** Builds the lettering at the largest size that fits. Returns the element, its size, and the type size of its largest line. */
export function lettering(text: string, maxW: number, maxH: number, o: LetterOptions) {
  text = text.replace(/[\u2060\u2066-\u2069]/g, ''); const said = o.upper ? capitals(text) : text, words = wordsOf(said).slice(0, 14), lead = Math.max(o.lead ?? 0.95, WHOLE.test(said) ? 1.25 : SQUARE.test(said) ? 1.14 : /\p{M}/u.test(said.normalize('NFD')) ? 1.08 : 0) /* marks above and below need room */, fill = o.lines !== 'even'
  let best: { lines: Line[]; sizes: number[]; score: number; h: number } | null = null
  for (let k = 1; k <= Math.min(words.length, o.rows ?? 3); k++) for (const ends of splits(words.length, k)) {
    const lines = ends.map((end, i) => setLine(words.slice(i ? ends[i - 1] : 0, end), o)), longest = Math.max(...lines.map((l) => l.w)), base = maxW / longest
    // Short lines may grow until they are as wide as the longest one, within reason.
    let sizes = lines.map((l) => fill ? Math.min(maxW / l.w, base * 1.75) : base)
    const last = lines[k - 1].glyphs.some((q) => /[gjpqyQ,ç]/.test(q.c) || WHOLE.test(q.c) || SQUARE.test(q.c)) ? 0.16 : 0, tall = sizes.reduce((s, v) => s + v * lead, 0) + (o.arc ?? 0) * sizes[0] + last * sizes[k - 1], shrink = Math.min(1, maxH / tall); sizes = sizes.map((s) => { const v = s * shrink; return o.snap ? Math.max(o.snap, Math.floor(v / o.snap) * o.snap) : v })
    // Prefer big letters, even lines and fewer of them; never leave a short joining word alone on a line.
    const least = Math.min(...sizes), widest = Math.max(...lines.map((l, i) => l.w * sizes[i])), even = lines.reduce((s, l, i) => s + l.w * sizes[i] / widest, 0) / k
    const lonely = ends.some((end, i) => end - (i ? ends[i - 1] : 0) === 1 && small(words[end - 1])) || (k > 1 && ends.slice(0, -1).some((end) => small(words[end - 1]) && !o.small)) ? 0.7 : 1
    const score = Math.sqrt(least * Math.max(...sizes)) * (0.55 + 0.45 * even) * lonely * (1 - 0.04 * (k - 1))
    if (!best || score > best.score) best = { lines, sizes, score, h: tall * shrink }
  }
  const { lines, sizes, h } = best!, w = Math.max(...lines.map((l, i) => l.w * sizes[i])), el = document.createElement('div'); el.className = 'ui-tl'; el.setAttribute('role', 'heading'); el.setAttribute('aria-label', text); el.dataset.off = ''
  let html = '', n = 0; const total = lines.reduce((s, l) => s + l.glyphs.length, 0)
  lines.forEach((line, li) => {
    const lw = line.w; html += `<div class="ui-ln" style="font-size:${sizes[li].toFixed(1)}px;width:${lw.toFixed(3)}em;height:${lead}em;--l:${li}">`
    line.glyphs.forEach((gl) => {
      const p = lw > 0 ? (gl.x + gl.w / 2) / lw * 2 - 1 : 0, arc = li === 0 ? (o.arc ?? 0) : li === lines.length - 1 && lines.length > 1 ? -(o.arc ?? 0) * 0.5 : 0
      // Each letter sits on the curve and leans along it.
      const y = arc * (p * p - 0.4), lean = Math.atan2(4 * arc * p, lw) * 57.3, wob = o.jitter ? Math.sin(n * 12.9898 + 4.1) * o.jitter : 0
      const turn = lean + wob, move = `${y ? `translateY(${y.toFixed(3)}em) ` : ''}${turn ? `rotate(${turn.toFixed(2)}deg)` : ''}`
      html += `<span class="ui-ch" data-layer style="left:${(gl.x / 1).toFixed(3)}em;--i:${n};--p:${p.toFixed(2)};--c:${n % 6}${move ? `;transform:${move}` : ''}"><i${gl.size !== 1 ? ` style="font-size:${gl.size}em;top:${o.upper ? -0.27 : -0.14}em"` : ''}>${gl.c.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</i></span>`; n++
    })
    html += '</div>'
  })
  for (let l = 0; l < o.layers; l++) { const layer = document.createElement('div'); layer.className = `ui-l ui-l${l}`; layer.setAttribute('aria-hidden', 'true'); layer.innerHTML = html; el.appendChild(layer) }
  el.style.setProperty('--n', String(total)); el.style.setProperty('--fs', `${Math.max(...sizes).toFixed(1)}px`); el.style.width = `${Math.ceil(w)}px`; el.style.height = `${Math.ceil(h)}px`; if (o.align === 'left') el.classList.add('ui-tl-left')
  return { el, w, h, size: Math.max(...sizes), lines: lines.length }
}
/** Splits "Hollowmere: The Last Lamplighter" into a main title and a second line. */
export function splitTitle(t: string): [string, string] { const m = /^(.{2,}?)(?:\s*:\s+|\s*：\s*|\s+[–—-]\s+)(.{2,})$/.exec(t); return m ? [m[1], m[2]] : [t, ''] }
