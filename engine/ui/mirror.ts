// The styles of the interface for every language: mirrored where one writes from right to left, and without spaces between letters that must not stand apart. The styles themselves are written for left to right.
// What shows where something is in the world, or lies under a thumb, stays as it is: rules between /*world*/ and /*page*/ are left alone.
import { apart, t } from './lines'

const SIDES: Record<string, string> = { left: 'right', right: 'left', '--l': '--r', '--r': '--l', '--sl': '--sr', '--sr': '--sl' }
const sides = (s: string) => s.replace(/(^|[^\w-]|-(?!-))(left|right|--s?[lr])(?![\w])/g, (_, a, x) => a + SIDES[x])
/** Cuts at a character, but not within brackets or quotes. */
function split(s: string, at: RegExp): string[] {
  const out: string[] = []; let deep = 0, quote = '', from = 0
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (quote) { if (c === quote) quote = '' } else if (c === '"' || c === "'") quote = c; else if (c === '(') deep++; else if (c === ')') deep--; else if (!deep && at.test(c)) { out.push(s.slice(from, i)); from = i + 1 } } out.push(s.slice(from)); return out
}
const words = (s: string) => split(s.trim(), /\s/).filter(Boolean)
const minus = (x: string) => /^-?[\d.]+[a-z%]*$/i.test(x) ? parseFloat(x) === 0 ? x : x[0] === '-' ? x.slice(1) : '-' + x : `calc(-1*(${x}))`
/** How far it is from the other side. */
const across = (x: string) => /^[\d.]+%$/.test(x) ? `${+(100 - parseFloat(x)).toFixed(3)}%` : x === '0' ? '100%' : /left|right|center|top|bottom/.test(x) ? x : `calc(100% - (${x}))`
/** What stands in the brackets of a function, wherever it occurs in a value. */
function inside(value: string, name: string, change: (args: string) => string): string {
  let out = '', i = 0; for (;;) {
    const at = value.indexOf(name + '(', i); if (at < 0) return out + value.slice(i); let deep = 1, j = at + name.length + 1; while (j < value.length && deep) { if (value[j] === '(') deep++; else if (value[j] === ')') deep--; j++ }
    out += value.slice(i, at) + name + '(' + change(value.slice(at + name.length + 1, j - 1)) + ')'; i = j
  }
}
const CORNERS = (l: string[]) => l.length === 1 ? l : l.length === 2 ? [l[1], l[0]] : l.length === 3 ? [l[1], l[0], l[1], l[2]] : [l[1], l[0], l[3], l[2]]
/** One declaration for the other direction. */
function turned(prop: string, value: string): string {
  const name = prop.trim(), end = / *!important$/.exec(value)?.[0] ?? '', own = end ? value.slice(0, -end.length) : value; let v = /url\(/.test(own) ? own : sides(own)
  if (/^(margin|padding|inset|border-(width|color|style)|scroll-(margin|padding))$/.test(name)) { const l = words(v); if (l.length === 4) v = `${l[0]} ${l[3]} ${l[2]} ${l[1]}` }
  else if (name === 'border-radius') v = split(v, /\//).map((x) => CORNERS(words(x)).join(' ')).join('/')
  else if (/^(transform-origin|perspective-origin|(-webkit-)?(background|mask|object)-position)$/.test(name)) v = split(v, /,/).map((x) => { const l = words(x); return [across(l[0]), ...l.slice(1)].join(' ') }).join(',')
  else if (name === 'direction') v = v === 'ltr' ? 'rtl' : 'ltr' /* said by every part that hangs beside the interface and not in it */
  if (/translate|rotate|skewX/.test(v)) { v = inside(v, 'translateX', minus); for (const f of ['translate', 'translate3d']) v = inside(v, f, (a) => { const l = split(a, /,/); return [minus(l[0].trim()), ...l.slice(1)].join(',') }); for (const f of ['rotate', 'skewX']) v = inside(v, f, minus) }
  if (/gradient/.test(v)) { v = v.replace(/(linear-gradient\()\s*(-?[\d.]+)deg/g, (_, a, deg) => `${a}${+(-deg).toFixed(2)}deg`); v = v.replace(/( at )(-?[\d.]+%|0)(?= )/g, (_, a, x) => a + across(x)) }
  if (/polygon\(/.test(v)) v = inside(v, 'polygon', (a) => split(a, /,/).map((p) => { const l = words(p); return l.length === 2 ? `${across(l[0])} ${l[1]}` : p }).join(',')); return `${sides(prop)}:${v}${end}`
}
/** Goes through a stylesheet, declaration by declaration. */
function each(css: string, change: (prop: string, value: string) => string): string {
  let out = '', from = 0, deep = 0, quote = ''; for (let i = 0; i < css.length; i++) {
    const c = css[i]; if (quote) { if (c === quote) quote = ''; continue } if (c === '/' && css[i + 1] === '*') { i = css.indexOf('*/', i + 2) + 1; if (i < 1) break; continue }
    if (c === '"' || c === "'") quote = c; else if (c === '(') deep++; else if (c === ')') deep--; else if (deep) continue
    else if (c === '{') { out += css.slice(from, i + 1); from = i + 1 } else if (c === ';' || c === '}') { const s = css.slice(from, i), at = s.indexOf(':'); out += (at > 0 ? /^\s*(\/\*[^]*?\*\/\s*)*/.exec(s)![0] + change(s.slice(0, at).replace(/\/\*[^]*?\*\//g, '').trim(), s.slice(at + 1).trim()) : s) + c; from = i + 1 }
  } return out + css.slice(from)
}
export const mirrored = (css: string) => css.split('/*world*/').map((s, i) => { const at = i ? s.indexOf('/*page*/') : 0, end = i && at < 0 ? s.length : at; return s.slice(0, end) + each(s.slice(end), turned) }).join('')
/** Styles as the player's language needs them. */
export function directed(css: string): string {
  if (t.rtl) css = mirrored(css); return apart() ? css : each(css, (k, v) => k === 'letter-spacing' ? 'letter-spacing:normal' : k === 'font-style' && v === 'italic' ? 'font-style:normal' : `${k}:${v}`)
}
const sheets = new Map<string, { el: HTMLStyleElement; css: string }>()
/** The styles of a part of the engine, written into the page once and again when the language changes. */
export function styles(id: string, css: string, into: Element = document.head) { if (sheets.has(id)) return; const el = document.createElement('style'); el.id = id; el.textContent = directed(css); into.append(el); sheets.set(id, { el, css }) }
export function restyle() { for (const s of sheets.values()) s.el.textContent = directed(s.css) }
