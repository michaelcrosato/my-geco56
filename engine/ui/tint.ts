// A game's own accent and paper colours, carried into every shade a theme is made of. Works in OKLCH, where equal steps look equal.
import type { Theme } from './themes'

type RGB = [number, number, number]
/** Lightness 0..1, chroma, hue in degrees. */
interface Lch { l: number; c: number; h: number }
/** Shades in a theme's css that belong to one of its colours, where the hue alone does not tell. Hex, or r,g,b for the ones with alpha. */
export interface Tones {
  /** Shades of the accent. Those of its own hue are found without being named. */ accent?: string
  /** What is lit where a theme lights things in a colour of its own. The first is the one that becomes the accent. */ focus?: string
  /** The colours that go with the accent, and keep their distance from it. The first is what white text stands on. */ second?: string
  /** Shades of panels. Backgrounds as good as equal to the paper are found without being named. */ paper?: string
  /** Fine lines. */ line?: string
  /** Shades that stay as they are, whatever they look like. */ keep?: string
  /** What --g-tex shows is made of paper. */ texture?: boolean
}

const lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, unlin = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
export const rgbOf = (c: string): RGB => { if (c[0] !== '#') return c.match(/[\d.]+/g)!.slice(0, 3).map(Number) as RGB; const h = c.length < 6 ? c.slice(1, 4).replace(/./g, '$&$&') : c.slice(1, 7), n = parseInt(h, 16); return [n >> 16, n >> 8 & 255, n & 255] }
export const hex = (c: RGB) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
function toLch([R, G, B]: RGB): Lch {
  const r = lin(R), g = lin(G), b = lin(B), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(x, y), h: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 }
}
function raw({ l: L, c, h }: Lch): RGB {
  const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [unlin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), unlin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), unlin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]
}
/** The nearest colour a screen can show: it gives up strength, not hue. */
function toRgb(x: Lch): RGB { const y = { ...x, l: Math.min(1, Math.max(0, x.l)) }; for (let i = 0; i < 24; i++) { const c = raw(y); if (c.every((v) => v > -0.8 && v < 255.8)) return c; y.c *= 0.9 } return raw({ ...y, c: 0 }) }
/** Where a hue is strongest: yellow when it is light, blue when it is dark. */
const peaks = new Map<number, Lch>()
function peak(hue: number): Lch { const h = Math.round(hue + 360) % 360; let p = peaks.get(h); if (!p) { p = { l: 0.6, c: 0, h }; for (let l = 0.3; l < 0.98; l += 0.02) { let c = 0; while (c < 0.4 && raw({ l, c: c + 0.01, h }).every((v) => v > -1 && v < 256)) c += 0.01; if (c > p.c) p = { l, c, h } } peaks.set(h, p) } return p }
/** Turns a colour to another hue, as light and as strong as that hue can be compared with its own. */
function turned(x: Lch, by: number): RGB { const a = peak(x.h), b = peak(x.h + by), l = x.l < a.l ? x.l / a.l * b.l : 1 - (1 - x.l) / (1 - a.l) * (1 - b.l); return toRgb({ l: l * 0.8 + x.l * 0.2, c: x.c / a.c * b.c, h: x.h + by }) }
const apart = (a: number, b: number) => ((a - b + 540) % 360) - 180

const lum = (c: string) => { const [r, g, b] = rgbOf(c); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) }
/** How well one colour is read on another, from 1 to 21. 4.5 is good for text, 3 for big things. */
export const contrast = (a: string, b: string) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return x > y ? x / y : y / x }
/** The same hue, made lighter or darker until it can be read on a background. */
export function legible(c: string, on: string, least = 4.5): string { if (contrast(c, on) >= least) return c; const x = toLch(rgbOf(c)), up = lum(on) < 0.2; for (let i = 0; i < 40; i++) { x.l += up ? 0.02 : -0.02; const v = hex(toRgb(x)); if (contrast(v, on) >= least) return v } return up ? '#ffffff' : '#111111' }

/** One colour's shades, moved to another colour: they keep how much lighter, darker and stronger they are. */
function family(from: string, to: string, soft = false) {
  const a = toLch(rgbOf(from)), b = toLch(rgbOf(to)), grey = b.c < 0.025
  return (c: RGB): RGB => {
    const x = toLch(c), up = x.l - a.l, l = up >= 0 ? b.l + (soft ? Math.min((1 - b.l) * up / (1 - a.l + 1e-3), up * 2.5) : (1 - b.l) * up / (1 - a.l + 1e-3)) : b.l * x.l / (a.l || 1)
    const k = a.c < 0.03 ? b.c + Math.max(0, x.c - a.c) * 0.6 : x.c / a.c * b.c, turn = a.c < 0.03 || x.c < 0.02 || grey ? 0 : Math.max(-22, Math.min(22, apart(x.h, a.h) * 0.6))
    return toRgb({ l, c: Math.min(grey ? 0.02 : 0.3, k), h: b.h + turn })
  }
}

/** A theme with the game's own colours in place of its own. from is the theme as it is, own what the game changed. */
export function recolour(from: Theme, own: Partial<Theme>): Theme {
  const alpha = /^rgba/.test(from.paper) ? +from.paper.match(/[\d.]+/g)![3] : 1, paper = own.paper, plain = hex(rgbOf(paper ?? from.paper)), accent = own.accent, t: Theme = { ...from, ...own }
  if (accent && !own.accentInk) t.accentInk = contrast('#ffffff', accent) >= 3.3 ? '#ffffff' : hex(toRgb({ ...toLch(rgbOf(accent)), l: 0.2, c: 0.03 }))
  if (!paper && !accent) return t
  const toPaper = paper ? family(from.paper, plain, true) : null, toAccent = accent ? family(from.accent, accent) : null, focus = from.tones?.focus?.split(' ') ?? [], toFocus = accent && focus.length ? family(hex(rgbOf(focus[0])), accent) : null, A = toLch(rgbOf(from.accent)), N = toLch(rgbOf(accent ?? from.accent)), P = toLch(rgbOf(from.paper)), Q = toLch(rgbOf(plain)), turn = accent && A.c > 0.03 && N.c > 0.03 ? apart(N.h, A.h) : 0
  if (paper) {
    if (alpha < 1 && paper[0] === '#') t.paper = `rgba(${rgbOf(paper).join(',')},${alpha})`
    if (!own.ink && contrast(from.ink, plain) < 5.5) t.ink = hex(toRgb(Q.l > 0.6 ? { l: 0.24, c: Math.min(0.045, Q.c + 0.02), h: Q.h } : { l: 0.95, c: Math.min(0.025, Q.c), h: Q.h }))
    t.stage = hex(toPaper!(rgbOf(from.stage)))
  }
  // What the picture is darkened with takes the hue of the paper, and stays as dark as it was.
  const dusk = (c: RGB): RGB => { if (!paper) return c; const x = toLch(c), h = Q.c > 0.012 ? Q.h : N.h; return toRgb({ l: x.l, c: Math.min(x.c, Q.c * 0.8 + 0.012, 0.06), h }) }
  t.shade = dusk(rgbOf(from.shade)).map(Math.round).join(',')
  const back = Q.l > 0.6 ? 0.62 : 0.5; t.line = hex(toRgb({ l: Q.l + (N.l - Q.l) * back, c: N.c * 0.6, h: N.h }))
  const list = (s = '') => new Set(s.split(/\s+/).filter(Boolean).map((x) => hex(rgbOf(x)))), T = from.tones ?? {}, named = { focus: list(T.focus), accent: list(T.accent), second: list(T.second), paper: list(T.paper), line: list(T.line), keep: list(T.keep) }, toLine = family(from.line, t.line)
  const near = (a: Lch, b: Lch, by: number) => Math.hypot(a.l - b.l, a.c - b.c) < by && (Math.min(a.c, b.c) < 0.02 || Math.abs(apart(a.h, b.h)) < 25)
  const move = (c: RGB, prop: string, letters: boolean): RGB => {
    const k = hex(c), x = toLch(c); if (named.keep.has(k)) return c
    if (named.paper.has(k)) return toPaper ? toPaper(c) : c
    if (named.focus.has(k)) return toFocus ? toFocus(c) : c
    if (named.line.has(k)) return toLine(c)
    if (named.second.has(k)) return turn ? turned(x, turn) : c
    if (named.accent.has(k) || (A.c > 0.05 && x.c > 0.05 && Math.abs(apart(x.h, A.h)) < 14)) {
      if (!toAccent) return c; const n = toAccent(c); if (!letters) return n
      // Lettering lies over the picture: it takes the hue, and stays as light as it was made.
      const y = toLch(n); return toRgb({ ...y, l: y.l * 0.25 + x.l * 0.75, c: Math.max(y.c, x.c * 0.8) })
    }
    if (!letters && P.l > 0.5 && /^background/.test(prop) && near(x, P, 0.03)) return toPaper ? toPaper(c) : c
    return x.l < 0.34 ? dusk(c) : c
  }
  const swap = (s: string, prop = '', letters = false) => s.replace(/(#|%23)([\da-f]{6}|[\da-f]{3})\b|rgba\((\d+),(\d+),(\d+)/gi, (all, sign, h, r, g, b) => { const c: RGB = h ? rgbOf('#' + h) : [+r, +g, +b], n = move(c, prop, letters); return n === c ? all : h ? sign + hex(n).slice(1) : `rgba(${n.map((v) => Math.round(Math.min(255, Math.max(0, v)))).join(',')}` })
  t.css = () => from.css(from).replace(/([^{}]*)\{([^{}]*)\}/g, (_, sel, body) => `${sel}{${body.split(';').map((d: string) => swap(d, d.slice(0, d.indexOf(':')).trim(), /\.tl\b/.test(sel))).join(';')}}`)
  if (turn && T.second && contrast('#ffffff', hex(turned(toLch(rgbOf(T.second.split(' ')[0])), turn))) < 2.4) t.secondInk = hex(toRgb({ l: 0.27, c: 0.07, h: N.h + 180 }))
  t.lift = swap(from.lift); t.party = from.party.map((c) => swap(c)); if (accent) t.party[0] = accent; if (from.motes) t.motes = { ...from.motes, color: from.motes.color.map((c) => swap(c)) }
  if (toPaper && T.texture) t.texture = (c, size) => { from.texture!(c, size); const d = c.getImageData(0, 0, size, size), seen = new Map<number, RGB>(); for (let i = 0; i < d.data.length; i += 4) { const k = d.data[i] >> 1 << 14 | d.data[i + 1] >> 1 << 7 | d.data[i + 2] >> 1; let v = seen.get(k); if (!v) seen.set(k, v = toPaper([d.data[i], d.data[i + 1], d.data[i + 2]])); d.data[i] = v[0]; d.data[i + 1] = v[1]; d.data[i + 2] = v[2] } c.putImageData(d, 0, 0) }
  return t
}
