// The program of a game in plain letters. esbuild writes everything that is not ASCII as \u2019 and the like, except in regular expressions and in templates that a function reads. Those few letters are enough for a browser to keep the whole program
// in two bytes a letter, which is seven megabytes more, and to read it more slowly.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', LONGER = 5 // \u2019 for one letter
/** The first number of a piece of a source map, and what comes behind it. */
const first = (s) => { let x = 0, shift = 0, i = 0; for (; ;) { const d = B64.indexOf(s[i++]); x |= (d & 31) << shift; if (!(d & 32)) return [x & 1 ? -(x >> 1) : x >> 1, s.slice(i)]; shift += 5 } }
const wrote = (n) => { let x = n < 0 ? -n << 1 | 1 : n << 1, s = ''; do { const d = x & 31; x >>>= 5; s += B64[x ? d | 32 : d] } while (x); return s }
/** Everything as ASCII. The map, as esbuild writes it, goes on pointing to the right places. */
export function plainLetters(was) {
  const { js, map } = was; if (js.includes('String.raw')) return was // it hands on what is written there, and that is no longer the same
  const at = new Map(); let row = 0, from = 0
  // A backslash of its own before such a letter means nothing, and before \u2019 it would.
  const plain = js.replace(/\\?[^\x00-\x7f]/g, (c, i) => { let own = 0; if (c.length > 1) { for (own = 1; js[i - own] === '\\';) own++; own %= 2; i++ } for (let n; (n = js.indexOf('\n', from)) >= 0 && n < i; from = n + 1) row++; if (!at.has(row)) at.set(row, []); at.get(row).push([i - from, LONGER - own]); return `${own ? '' : c.slice(0, -1)}\\u${c.charCodeAt(c.length - 1).toString(16).padStart(4, '0')}` })
  if (!at.size) return was
  const head = '"mappings": "', start = map.indexOf(head) + head.length; if (start < head.length) throw new Error('esbuild changed: its source map was not understood.')
  const out = []; let line = 0, i = start, done = 0
  for (const [row, columns] of at) {
    for (; line < row; line++) i = map.indexOf(';', i) + 1
    const end = Math.min(...[';', '"'].map((c) => map.indexOf(c, i)).filter((x) => x >= 0)); let column = 0, k = 0
    out.push(map.slice(done, i), map.slice(i, end).split(',').map((piece) => { if (!piece) return piece; const [by, rest] = first(piece); let more = 0; column += by; for (; k < columns.length && columns[k][0] < column; k++) more += columns[k][1]; return more ? wrote(by + more) + rest : piece }).join(',')); done = i = end
  }
  return { js: plain, map: out.join('') + map.slice(done) }
}
