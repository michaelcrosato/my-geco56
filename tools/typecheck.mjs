// Type-checks one game against the engine and tells only what the game's author can mend: mistakes in its own files, also those outside its folder, each with the way it goes right.
import fs from 'node:fs'
import path from 'node:path'
import { API, flattenDiagnosticMessage, isStringLiteralType, isUnionType, SignatureKind, SymbolFlags } from 'typescript/async'
import { isBinaryExpression, isCallExpression, isFunctionLike, isIdentifier, isNewExpression, isObjectLiteralExpression, isPropertyAccessExpression, isPropertyAssignment, isVariableDeclaration } from 'typescript/ast'
import { ROOT } from './build.mjs'
import { answer, lacking, spelt, whole } from './instead.mjs'
import { closest } from './words.mjs'
const ENGINE = path.join(ROOT, 'engine') + path.sep, same = (f) => f.split(/[\\/]/).join('/').toLowerCase(), engines = (f) => same(f).startsWith(same(ENGINE))
let lists
/** Is this type of the engine a list of words, as CreatureKind is 'cat' | 'dog' | …? */
const isWords = (t) => (lists ??= new Set(Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'generated', 'api.json'), 'utf8')).types).filter(([, v]) => /^\s*'/.test(v.is)).map(([k]) => k))).has(t) || /^["']/.test(t)
/**
 * What TypeScript refuses and the engine takes. A table says { kind: 'cat', at: [3, 4] }; TypeScript remembers of it that there was some text and some numbers, not which words and how many.
 * The engine looks at both when the game runs and names what is wrong. Whoever had to cast here would hide the real mistakes as well.
 */
export function toldLater(text) {
  const end = text.trim().split('\n').at(-1).trim(); if (/^Target requires \d+ element\(s\) but source may have fewer\.$/.test(end)) return true
  const m = /^(?:Type|Argument of type) 'string' is not assignable to (?:type|parameter of type) '(.+)'\.$/.exec(end); return !!m && m[1].split('|').some((t) => isWords(t.trim().replace(/\[\]$/, '')))
}
/** TypeScript's words for a wrong option or a wrong word, in ours. A call with several forms tells of the last one only what matters. */
const plainly = (text) => text.replace(/^No overload matches this call\.\s+The last overload gave the following error\.\s+/, '').replace(/^(?:Type .*\n\s*)?Object literal may only specify known properties, (?:and|but) '(\w+)' does not exist in type '([^']+)'\.?/, '"$1" is no option here ($2).').replace(/^Type '"([^"]*)"' is not assignable to type '([A-Z]\w+)'\.$/, '"$1" is no $2.')
/** The words a type is made of: 'natural' | 'storybook' | … */
const wordsOf = async (t) => !t ? [] : isStringLiteralType(t) ? [t.value] : isUnionType(t) ? (await t.getTypes()).filter(isStringLiteralType).map((x) => x.value) : []
/** What the checker knows of the place itself: the words there are, what an option is, how the call goes. */
async function advice(c, sf, d) {
  const text = (n) => sf.text.slice(n.pos, n.end).trim(), way = []; const down = (n) => { if (n.pos <= d.pos && d.pos < n.end) { way.unshift(n); n.forEachChild(down) } }; down(sf); const [here] = way; if (!here) return
  const ours = async (n) => { let s = await c.getSymbolAtLocation(n); if (s && isIdentifier(n) && s.flags & SymbolFlags.Alias) s = await c.getAliasedSymbol(s) /* imported by its name */; return s?.declarations.some((h) => engines(h.path)) ? s : undefined }, doc = async (s) => s ? whole(await c.getDocumentationCommentOfSymbol(s)) : ''
  // A value that does not fit is told at the name it is given to.
  const holder = [2322, 2345, 2559, 2739, 2740, 2741, 2769].includes(d.code) && way.slice(0, 4).find((n) => isPropertyAssignment(n) || isVariableDeclaration(n) || isBinaryExpression(n)), value = !holder ? here : isBinaryExpression(holder) ? holder.right : holder.initializer
  if (value) { const words = await wordsOf(await c.getContextualType(value).catch(() => undefined)); if (words.length > 1 && !words.includes(text(value).replace(/^['"`]|['"`]$/g, ''))) { const near = closest(text(value).replace(/^['"`]|['"`]$/g, ''), words); return `${near.length ? `Did you mean ${near.map((w) => `'${w}'`).join(' or ')}? ` : ''}There are: ${words.slice(0, 60).join(', ')}${words.length > 60 ? ` and ${words.length - 60} more` : ''}.` } }
  if (d.code !== 2345 && holder && isPropertyAssignment(holder) && isObjectLiteralExpression(way[way.indexOf(holder) + 1])) {
    const t = await c.getContextualType(way[way.indexOf(holder) + 1]).catch(() => undefined), s = t && await c.getPropertyOfType(t, text(holder.name)), told = await doc(s); if (told && s.declarations.some((h) => engines(h.path))) return `${text(holder.name)}: ${told}`
  }
  // What goes into the call, without what comes out; of several forms all, if they are few.
  const goesIn = (t) => { let i = t.indexOf('('), k = i, n = 0; do { n += t[k] === '(' ? 1 : t[k] === ')' ? -1 : 0; k++ } while (n && k < t.length); return t.slice(i, k) }
  const form = async (n, sig, s) => { const all = await c.getSignaturesOfType(await c.getTypeOfSymbol(s), SignatureKind.Call), l = []; for (const x of all.length > 1 && all.length < 4 ? all : [sig]) l.push(`${text(n)}${spelt(goesIn(await c.signatureToString(x)))}`); return `${l.join('\n       or ')}. ${await doc(s)}` }, member = way.find((n) => isPropertyAccessExpression(n))
  if (d.code === 2540 || d.code === 2349) { const s = member && await ours(member); if (s) return `${text(member)} is ${d.code === 2349 ? 'a value and no call' : 'changed in place'}: ${spelt(await c.typeToString(await c.getTypeOfSymbol(s)))}. ${await doc(s)}` }
  if (d.code === 2540 && member) return `It is changed in place: ${text(member)}.set(…).`
  // hero.speed.set(3): a plain value. g.sfx.play('jump') and g.level = 2: it is a call itself.
  const plain = d.code === 2339 && /on type '(number|string|boolean)'/.exec(d.text)?.[1], held = plain && isPropertyAccessExpression(member?.expression) && await ours(member.expression); if (held) { const told = await doc(held), name = text(member.expression); return `${name} is a ${plain}${told ? `: ${told}` : `: ${name} = …`}` }
  const call = d.code === 2339 ? member?.expression : d.code === 2322 && isBinaryExpression(holder ?? here) ? (holder ?? here).left : undefined; if (call && isPropertyAccessExpression(call)) { const s = await ours(call), [sig] = s ? await c.getSignaturesOfType(await c.getTypeOfSymbol(s), SignatureKind.Call) : []; if (sig) return `It is a call: ${await form(call, sig, s)}` }
  if (![2322, 2345, 2353, 2554, 2555, 2559, 2739, 2740, 2741, 2769].includes(d.code)) return
  // Up to the call it is in, but not out of a function that was handed to one.
  for (const n of way) { if (isFunctionLike(n) && n.pos + /^\s*/.exec(sf.text.slice(n.pos, n.end))[0].length !== d.pos) return; if (!isCallExpression(n) && !isNewExpression(n)) continue
    const s = isNewExpression(n) ? undefined : await ours(n.expression); return s && form(n.expression, await c.getResolvedSignature(n), s) }
}
let options
/** TypeScript stops at the first wrong name of a list of options, and a wrong word hides the names: here are all of the same call, said as it says them. */
async function others(c, sf, d) {
  options ??= JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'generated', 'api.json'), 'utf8')).options
  const way = [], out = []; const down = (n) => { if (n.pos <= d.pos && d.pos < n.end) { way.unshift(n); n.forEachChild(down) } }; down(sf); let top; for (const n of way) if (isObjectLiteralExpression(n)) top = n; else if (isFunctionLike(n) || isCallExpression(n) && top) break
  const walk = async (n) => {
    if (isFunctionLike(n) || isCallExpression(n)) return; const deeper = []; n.forEachChild((x) => { deeper.push(x) })
    if (isObjectLiteralExpression(n)) { const t = await c.getContextualType(n).catch(() => undefined), all = !t ? [] : isUnionType(t) ? await t.getTypes() : [t], list = (await Promise.all(all.map(async (x) => (await x.getSymbol?.())?.name))).find((x) => x in options); if (list) for (const p of n.properties) { const name = p.name && isIdentifier(p.name) && p.name.text; if (name && !(name in options[list].props)) out.push({ name, list, pos: p.name.end - name.length }) } }
    for (const x of deeper) await walk(x)
  }; if (top) await walk(top)
  return out.map(({ name, list, pos }) => { const before = sf.text.slice(0, pos).split('\n'), line = before.length - 1; return { fileName: d.fileName, code: 2353, pos, said: `Object literal may only specify known properties, and '${name}' does not exist in type '${list}'.`, startPosition: { line, character: before[line].length }, sourceLines: [{ text: sf.text.split('\n')[line] }] } })
}
export async function typecheck(game) {
  const dir = path.join(ROOT, '.cache', 'tsc'), cfg = path.join(dir, `${game.name}-${process.pid}.json`), lib = (p) => [path.join(ROOT, p)]; fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(cfg, JSON.stringify({ extends: path.join(ROOT, 'tsconfig.json'), compilerOptions: { strictNullChecks: false, noImplicitAny: false, checkJs: false, paths: { geco: lib('engine/index.ts'), 'geco/test': lib('engine/test.d.ts'), 'geco/*': lib('engine/*'), three: lib('node_modules/@types/three'), 'three/addons/*': lib('node_modules/@types/three/examples/jsm/*'), 'three/*': lib('node_modules/@types/three/*') }, typeRoots: [] }, include: [path.join(game.dir, '**/*.ts')], exclude: [path.join(game.dir, 'dist')] }))
  const api = new API({ cwd: ROOT }); try {
    const { options, fileNames } = await api.parseConfigFile(cfg), p = await api.createProgram(fileNames, options), files = (await p.getSourceFileNames()).filter((f) => !engines(f) && !same(f).includes('/node_modules/')), c = p.getProject().checker, told = new Map()
    const found = [...await p.getSyntacticDiagnostics(files), ...await p.getSemanticDiagnostics(files)].filter((d) => d.fileName && d.category === 1).sort((a, b) => a.fileName.localeCompare(b.fileName) || a.pos - b.pos)
    for (const d of [...found]) if ([2322, 2345, 2353, 2559, 2561, 2769, 2820].includes(d.code)) for (const x of await others(c, await p.getSourceFile(d.fileName), d).catch(() => [])) if (!found.some((y) => y.fileName === x.fileName && y.pos === x.pos)) found.push(x)
    for (const d of found.sort((a, b) => a.fileName.localeCompare(b.fileName) || a.pos - b.pos)) {
      let text = d.said ?? flattenDiagnosticMessage(d, '\n   '); if (toldLater(text)) continue; const { line, character } = d.startPosition, row = (d.sourceLines[0]?.text ?? '').trimEnd(), src = row.trim(), far = character - (row.length - row.trimStart().length), from = far < 120 ? 0 : far - 50 /* a long line is shown where it is wrong */
      const ours = answer(text, src) ?? await advice(c, await p.getSourceFile(d.fileName), d).catch(() => undefined) ?? lacking(text); if (ours) text = text.replace(/ Did you mean( to write)? '\w+'\?$/, '') /* it knows neither the other list nor other people's words */; text = plainly(text)
      // The same mistake in several places is told once.
      const file = path.relative(process.cwd(), d.fileName), what = `${text.length > 420 ? text.slice(0, 420) + ' …' : text}${ours ? `\n  Fix: ${ours}` : ''}`, one = told.get(file + what), at = `${line + 1}:${character + 1}`; if (one) one.at.push(at); else told.set(file + what, { file, at: [at], rest: `  ${what}\n    ${from ? '… ' : ''}${src.slice(from, from + 160)}` })
    } return [...told.values()].map((x) => `${x.file}:${x.at.slice(0, 8).join(', ')}${x.at.length > 8 ? ' …' : ''}${x.rest}`)
  } finally { fs.rmSync(cfg, { force: true }); await api.close() }
}
