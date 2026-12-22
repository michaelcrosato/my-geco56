// Small helpers for turning source names into library names.
/** 'Door_A' → 'door_1': letters that number variants become numbers. */
export const numbered = (n) => n.replace(/_([A-Q])(?=_|$)/g, (_, k) => '_' + (k.charCodeAt(0) - 64))
export const lower = (n) => n.replace(/([a-z])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase()
/** Applies [pattern, replacement] rules in order. */
export const rules = (n, list) => { for (const [a, b] of list) n = n.replace(a, b); return n }
/** Wheels get the same names on every vehicle: front/back, left/right (left is +X). */
export function wheel(node) { const m = /wheel.*?(front|rear|back).*?(left|right)|wheel.*?(left|right).*?(front|rear|back)|wheel.*?(front|rear|back)/i.exec(node); if (!m) return null; const f = (m[1] ?? m[4] ?? m[5]).toLowerCase() === 'front' ? 'f' : 'b', s = (m[2] ?? m[3])?.toLowerCase(); return s ? `wheel_${f}${s === 'left' ? 'l' : 'r'}` : `wheel_${f === 'f' ? 'front' : 'back'}` }
/** A table in text: one model per line, 'Source  new_name  words that become tags; key=value'. */
export function table(text) {
  const out = new Map()
  for (const line of text.split('\n')) { const t = line.replace(/#.*/, '').trim(); if (!t) continue; const [src, name, ...rest] = t.split(/\s+/), o = { name }, tags = []; for (const w of rest) { const i = w.indexOf('='); if (i > 0) { const v = w.slice(i + 1); o[w.slice(0, i)] = v === 'false' ? false : v === 'true' ? true : /^-?[\d.]+$/.test(v) ? +v : v } else tags.push(w) } if (tags.length) o.tags = tags.join(' '); out.set(src, o) }
  return out
}
