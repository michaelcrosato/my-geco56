// The texts of a game that players read, for whoever translates them: found in its code wherever a t stands before them and in the usual places also without one, and in the parts of
// the engine it uses. The page lists them the way https://52in1.com/lib/hub/languages.md describes, with translations/de.json and others from the game's folder beside them.
// A game that never uses a t has none of this, and pays nothing for it.
import fs from 'node:fs'
import path from 'node:path'
import { UsageError } from './build.mjs'
import { esbuild } from './bundle.mjs'
import { askedOf } from './calls.mjs'
import { place } from './names.mjs'
import { block } from './page.mjs'
import { closest } from './words.mjs'

const ROOT = path.resolve(import.meta.dirname, '..'), ENGINE = path.join(ROOT, 'engine'), json = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), short = (s, n = 60) => s.length > n ? s.slice(0, n - 2) + ' …' : s, many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`
let shared, parser
/** What the page does with these lists, for the tools: the same ids, widths and test languages on both sides. */
export const tongue = () => shared ??= esbuild({ entryPoints: [path.join(ENGINE, 'core/tongue.ts')], bundle: true, write: false, format: 'esm', target: 'node20', logLevel: 'silent' }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')))
const typescript = async () => parser ??= (await import('typescript5')).default
/** The codes that languages have there. Any other is told which of these it is. */
export const LANGUAGES = 'en zh-Hans hi es-419 ar fr bn pt-BR ru id ja de ko zh-Hant ur fa ta te tr uk vi th fil sw ha am yo mr gu kn ml or pa as sd ne si ms my km lo kk uz ky tg tk ug he ku ckb az ps ig om so zu sn ny rw rn mg ak ff ht qu gn it pl ro nl el cs hu sv sr bg da fi nb sk'.split(' ')

// ---- found in the code ----
/** Where players read what stands there: options, and calls with the places of their texts. */
const SHOWN = /^(label|text|tagline|howto|note|tips?|caption|goal|hint|say|told|stamp|credits|choices|modes|levels)$/, MAYBE = /^(title|locked|off|needs|sign|intro|ending)$/ /* also names of fonts, goods or rooms: those are written small */, KEYED = /^(stats|best|facts)$/
const CALLS = { toast: [0], goal: [0], hint: [0], prompt: [0], warning: [0], standings: [0], mission: [0], banner: [0, 1], ask: [0, 1], fail: [0, 1], text: [1], popup: [1], say: [1, 2, 3, 4, 5, 6], speak: [1], limit: [1], pay: [1], use: [1] }
const spoken = (s) => /\p{L}{2}|^\p{L}$/u.test(s) && (/^[^\p{Ll}]/u.test(s) || /\s/.test(s)), bare = (s) => s.replace(/\{\w+\}|\[\w+\]|:[a-z]\w*:/gi, ' ')
/** What a short text is, by where it stands: one or two words could be anything. */
const KINDS = { title: 'a heading', tagline: 'under the name of the game', label: 'a button, or what stands beside a value', note: 'small, beside something', goal: 'what to do now', toast: 'a short message during play', banner: 'large, over the picture', hint: 'how to do something', popup: 'jumps up where something happens', prompt: 'beside a button: what it does', stats: 'a result after a round; its value stands beside it', best: 'a record; its value stands beside it', facts: 'beside a value', choices: 'one of several to choose from', items: 'one of several to choose from', picks: 'one of several to choose from', options: 'one of several to choose from', modes: 'a way to play', levels: 'the name of a level', use: 'a button: what somebody does there' }
/** What a blank is called: after what stands in it. ${s.found} is {found}, ${hero.name} is {hero}, ${Math.round(g.time)} is {time}. */
function nameOf(ts, e) {
  const of = (x) => nameOf(ts, x), plain = (s) => /^[A-Z\d_]+$/.test(s) ? s.toLowerCase() : s.replace(/^[_$]+/, '')
  if (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isAsExpression(e) || ts.isAwaitExpression(e) || ts.isPrefixUnaryExpression(e)) return of(e.expression ?? e.operand)
  if (ts.isIdentifier(e)) return plain(e.text); if (ts.isPropertyAccessExpression(e)) { const n = e.name.text; return /^(name|label|title|length|value|text|size)$/.test(n) && e.expression.kind !== ts.SyntaxKind.ThisKeyword && !ts.isCallExpression(e.expression) ? of(e.expression) : plain(n) }
  if (ts.isElementAccessExpression(e)) return of(e.expression).replace(/(\w{3,})s$/, '$1'); if (ts.isConditionalExpression(e)) return of(e.whenTrue) || of(e.whenFalse); if (ts.isBinaryExpression(e)) return of(e.left) || of(e.right); if (!ts.isCallExpression(e)) return ''
  const c = e.expression, n = ts.isPropertyAccessExpression(c) ? c.name.text : ts.isIdentifier(c) ? c.text : ''; if (/^(toFixed|toString|toUpperCase|toLowerCase|trim|join|at|find|map|filter|slice)$/.test(n)) return of(c.expression)
  return e.arguments.length && (/^(String|Number|num|clock|percent|signed|shown|esc|of)$/.test(n) || /^(Math|t|text)\./.test(c.getText())) && of(e.arguments[0]) || plain(n)
}
/** One or two words could be anything: they need a note. */
const brief = (line) => bare(typeof line === 'string' ? line : line.other).replace(/\*/g, '').trim().split(/\s+/).length < 3
/** What a text of one or two words is, from where it stands. */
function kindOf(ts, n, line) {
  if (!brief(line)) return {}; for (let p = n; p && !ts.isBlock(p) && !ts.isSourceFile(p); p = p.parent) {
    const k = ts.isPropertyAssignment(p) ? p.name === n ? p.parent.parent.name?.text : p.name.text : ts.isCallExpression(p) && p !== n && ts.isPropertyAccessExpression(p.expression) ? p.expression.name.text : undefined; if (!k || !Object.hasOwn(KINDS, k)) continue
    const over = p.parent?.parent?.parent?.parent; return k === 'label' && over && ts.isPropertyAssignment(over) && over.name.text === 'controls' ? { note: 'what a button does, also on a small round button of a phone', max: 14 } : { note: KINDS[k] }
  } return {}
}
/** A text in quotes, or undefined. */
const quoted = (ts, n) => n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : undefined
/** The forms of { one: '…', other: '…' }, or undefined. */
function formsOf(ts, n) { if (!n || !ts.isObjectLiteralExpression(n)) return; const out = {}; for (const p of n.properties) { const s = ts.isPropertyAssignment(p) ? quoted(ts, p.initializer) : undefined; if (s === undefined) return; out[p.name.text] = s } return 'other' in out ? out : undefined }
/** Remarks of the author: a comment right behind a text or right before it, or at the beginning of the table it stands in. 'max 12' in it is the room there is. */
function remark(ts, src, n) {
  const NOTE = '\\/\\*(?!\\*)((?:[^*]|\\*(?!\\/))*)\\*\\/', first = (re, s) => re.exec(s)?.[1]; let said = first(new RegExp(`^[ \\t]*${NOTE}`), src.slice(n.end, n.end + 800)) ?? first(new RegExp(`${NOTE}[ \\t]*$`), src.slice(Math.max(0, n.getStart() - 800), n.getStart()))
  for (let p = n.parent; said === undefined && p && !ts.isFunctionLike(p); p = p.parent) if (ts.isObjectLiteralExpression(p) || ts.isArrayLiteralExpression(p)) said = first(new RegExp(`^\\s*${NOTE}`), src.slice(p.getStart() + 1, p.getStart() + 800))
  let max; const note = (said ?? '').replace(/\s+/g, ' ').replace(/(^|[,;.]) ?max (\d+)(?=[,;. ]|$)/, (_, a, m) => { max = +m; return '' }).trim(); return { note, max }
}
/**
 * The texts in these files: { texts: [{ line, note, max, file, at, key, plain }], asked: [{ id, file, at }] of t('id'), faults: [{ what, fix, wrong, file, at }], names }. plain: it has no t, and needs none where it stands.
 * faults are what cannot be translated as it stands, wrong are those in which a t is used as it should not be. ours: does this module give t? In a game that is 'geco', in the engine ui/lines.
 */
export async function textsIn(files, ours) {
  const ts = await typescript(), game = !ours, texts = [], asked = [], faults = [], names = new Map(), trees = new Map(); ours ??= (m) => m === 'geco'
  const open = (f) => { if (!trees.has(f)) { const src = fs.readFileSync(f, 'utf8'); trees.set(f, { src, tree: ts.createSourceFile(f, src, ts.ScriptTarget.ES2022, true) }) } return trees.get(f) }
  const near = (f, m) => { const p = path.resolve(path.dirname(f), m); return files.find((x) => x === p || x.replace(/(\/index)?\.[tj]sx?$/, '') === p.replace(/\.[tj]s$/, '')) }
  /** Is what a file imports by this name from there the engine's own? Also through a file of the game that hands it on. */
  const given = (f, m, name, deep = 0) => {
    if (ours(m)) return true; const to = m[0] === '.' && deep < 4 && near(f, m); if (!to) return false; const all = open(to).tree.statements, imports = (i) => ts.isImportDeclaration(i) && i.importClause?.namedBindings?.elements?.some((e) => e.name.text === name) && given(to, i.moduleSpecifier.text, name, deep + 1)
    return all.some((s) => ts.isExportDeclaration(s) && (!s.exportClause || s.exportClause.elements?.some((e) => e.name.text === name)) && (s.moduleSpecifier ? given(to, s.moduleSpecifier.text, name, deep + 1) : all.some(imports)))
  }
  for (const f of files) {
    if (!/\.[tj]sx?$/.test(f)) continue; const { src, tree } = open(f), own = { t: new Set(), texts: new Set() }
    for (const s of tree.statements) if (ts.isImportDeclaration(s) && !s.importClause?.isTypeOnly) for (const e of s.importClause?.namedBindings?.elements ?? []) { const what = (e.propertyName ?? e.name).text; if (what in own && given(f, s.moduleSpecifier.text, what)) own[what].add(e.name.text) }
    if (!game && !own.t.size && !own.texts.size) continue
    const called = (n, who) => { const s = quoted(ts, n) ?? (ts.isIdentifier(n) ? n.text : ''); if (/^\p{Lu}/u.test(s) && !names.get(s)?.who) names.set(s, { file: f, at: n.getStart(), who }) }, isT = (n) => ts.isIdentifier(n) && own.t.has(n.text), had = new Set(), add = (n, line, more) => { if (had.has(n)) return; had.add(n); const r = remark(ts, src, n), own = game && !r.note ? kindOf(ts, n, line) : {}; texts.push({ line, note: r.note || own.note, max: r.max ?? own.max, file: f, at: n.getStart(), ...more }) }, fault = (n, what, fix, wrong) => { if (game && !had.has(n)) faults.push({ what, fix, wrong, file: f, at: n.getStart() }); had.add(n) }
    /** The text of a template, with its blanks by name, and what stands in them. */
    const whole = (x) => {
      const spans = x.templateSpans ?? [], used = new Map(), blank = (e) => { const own = e.getText(); if (used.has(own)) return used.get(own); const base = (nameOf(ts, e) || 'value').replace(/\W/g, '') || 'value', taken = new Set(used.values()); let name = base; for (let i = 2; taken.has(name); i++) name = base + i; used.set(own, name); return name }
      return { said: [ts.isTemplateExpression(x) ? x.head.text : x.text, ...spans.map((s) => s.literal.text)], line: (ts.isTemplateExpression(x) ? x.head.text : x.text) + spans.map((s) => `{${blank(s.expression)}}${s.literal.text}`).join(''), blanks: spans.map((s) => [blank(s.expression), s.expression, s.literal.text]) }
    }
    const template = (n) => {
      const { said, line, blanks } = whole(n.template), all = said.join('\0'), shut = /\{(\w+)\}/.exec(all), up = n.parent, p = ts.isArrayLiteralExpression(up) ? up.parent : up, first = up !== p && up.elements[0], key = ts.isPropertyAssignment(p) ? p.name.text : first && ts.isRegularExpressionLiteral(first) ? first.text.slice(1, first.text.lastIndexOf('/')) : undefined
      if (!/\p{L}/u.test(bare(line))) return; if (shut) fault(n, `t\`${short(line)}\` has {${shut[1]}} in it, which nobody fills.`, `Write \${${shut[1]}}.`, true); if (/<\/?[a-z][^>]*>/i.test(all)) fault(n, `t\`${short(line)}\` holds HTML, which would be shown letter by letter.`, 'Texts are plain: *word* stands out, [jump] is a button, :coin: an icon, \\n begins a new line. HTML goes around them: `<b>${t`Score`}</b>`.', true)
      if (ts.isBinaryExpression(up) && up.operatorToken.kind === ts.SyntaxKind.PlusToken) fault(n, `t\`${short(line)}\` is only a part of a sentence: other languages put its words in another order.`, 'Write the whole sentence behind one t, with the rest as ${…} in it.', true)
      const c = blanks.find(([name, e, after]) => { const w = /^ (\p{L}{3,})/u.exec(after)?.[1]; return w && /[^s]s$/.test(w) && !/^(was|has|this)$/.test(w) && (/\.length$/.test(e.getText()) || ts.isBinaryExpression(e) && !/['"`]/.test(e.getText()) || /^Math\./.test(e.getText()) || name.toLowerCase() === w.toLowerCase()) })
      if (c) { const w = /^ (\p{L}+)/u.exec(c[2])[1]; fault(n, `t\`${short(line)}\` counts something, and has only one form for all numbers.`, `Give it those the number asks for: t.n(${c[1].getText()}, { one: '… {count} ${w.replace(/ies$/, 'y').replace(/s$/, '')} …', other: '… {count} ${w} …' }).`) } had.delete(n); add(n, line, { key })
    }
    /** What is shown at a place, whoever chooses it: 'a', x ? 'a' : 'b', () => 'a', ['a', 'b']. */
    const shown = (n, sure = true) => {
      if (!n || !game) return; if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n)) return shown(n.expression, sure); const s = quoted(ts, n); if (s !== undefined) { if (sure ? /\p{L}/u.test(bare(s)) : spoken(s)) add(n, s, { plain: true }); return }
      if (ts.isConditionalExpression(n)) { shown(n.whenTrue, sure); shown(n.whenFalse, sure) } else if (ts.isArrayLiteralExpression(n)) n.elements.forEach((e) => shown(e, sure)); else if (ts.isArrowFunction(n) && !ts.isBlock(n.body)) shown(n.body, sure)
      else if (ts.isBinaryExpression(n)) { const k = n.operatorToken.kind; if (k === ts.SyntaxKind.PlusToken) { if (/(['"`])[^'"`]*[a-z]{2}[^'"`]* [^'"`]*\1/i.test(n.getText())) fault(n, `${short(n.getText())} is put together from pieces, and cannot be translated.`, 'Write the whole sentence behind one t: t`You have ${n} lives`.') } else if (/^(\?\?|\|\||&&)$/.test(n.operatorToken.getText())) { shown(n.left, sure); shown(n.right, sure) } }
      else if (ts.isTemplateExpression(n)) { const { said, line } = whole(n); if (/\p{L}*[aeiouy]\p{L}*/iu.test(bare(said.join(' ').replace(/<[^>]*>/g, ' ')).replace(/(^|\s)\p{L}(?=\s|$)/gu, ' '))) fault(n, `\`${short(line)}\` has no t, and can only be shown as it is.`, 'Put a t before the backtick.') }
    }
    const table = (n) => { for (const p of !n ? [] : ts.isObjectLiteralExpression(n) ? n.properties : ts.isArrayLiteralExpression(n) ? n.elements : []) { const v = ts.isPropertyAssignment(p) ? p.initializer : ts.isArrayLiteralExpression(p) ? p.elements[0] : p, line = quoted(ts, v) ?? formsOf(ts, v); if (line !== undefined) add(v, line, ts.isPropertyAssignment(p) ? { key: p.name.text } : {}) } }
    /** Entries of a list that have an id and no label are called after it: [{ id: 'red_panda' }], KINDS.map((id) => ({ id })). */
    const named = (n, note) => {
      while (ts.isAsExpression(n) || ts.isParenthesizedExpression(n)) n = n.expression; const part = (o, k) => ts.isObjectLiteralExpression(o) ? o.properties.find((p) => p.name?.text === k) : undefined, take = (s) => { if (/\p{L}/u.test(s.text)) add(s, nice(s.text), { plain: true, note }) }
      if (ts.isArrayLiteralExpression(n)) { for (const e of n.elements) { const id = part(e, 'id'); if (id && !part(e, 'label') && quoted(ts, id.initializer) !== undefined) take(id.initializer) } return }
      const make = ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'map' && ts.isIdentifier(n.expression.expression) && n.arguments[0]; if (!make || !ts.isArrowFunction(make)) return
      let one = make.body; while (ts.isParenthesizedExpression(one)) one = one.expression; const id = part(one, 'id'), x = make.parameters[0]?.name.getText(); if (!id || part(one, 'label') || (ts.isShorthandPropertyAssignment(id) ? 'id' : id.initializer?.getText()) !== x) return
      const from = n.expression.expression.text, home = tree.statements.flatMap((s) => ts.isVariableStatement(s) ? [...s.declarationList.declarations] : []).find((d) => d.name.getText() === from); let l = home?.initializer; while (l && (ts.isAsExpression(l) || ts.isParenthesizedExpression(l))) l = l.expression
      if (l && ts.isArrayLiteralExpression(l)) for (const e of l.elements) if (quoted(ts, e) !== undefined) take(e)
    }
    const visit = (n) => {
      if (ts.isTaggedTemplateExpression(n) && isT(n.tag)) template(n)
      else if (ts.isPropertyAssignment(n) && game) {
        const k = n.name.text, v = n.initializer
        // Of the table for 52in1 the game itself shows what to do and what is counted: the rest is written into the head of the page.
        if (k === 'hub' && ts.isObjectLiteralExpression(v)) { const labels = (x) => { if (ts.isTaggedTemplateExpression(x) && isT(x.tag)) template(x); else if (ts.isPropertyAssignment(x) && /^(goal|label)$/.test(x.name.text ?? '')) shown(x.initializer); ts.forEachChild(x, labels) }; labels(v); return }
        if (SHOWN.test(k ?? '') || MAYBE.test(k ?? '')) shown(v, SHOWN.test(k)); if (k === 'name') called(v)
        if (KEYED.test(k ?? '') && ts.isObjectLiteralExpression(v)) for (const p of v.properties) if (p.name?.text && spoken(p.name.text)) add(p.name, p.name.text, { plain: true }); if (k === 'words' && ts.isObjectLiteralExpression(v)) for (const p of v.properties) shown(p.initializer); if (k === 'cast' && ts.isObjectLiteralExpression(v)) for (const p of v.properties) if (p.name) called(p.name, true)
        if (/^(items|modes|levels|choices)$/.test(k ?? '')) named(v, KINDS[k])
        if (/^(options|picks)$/.test(k ?? '') && ts.isObjectLiteralExpression(v)) for (const p of v.properties) if (ts.isPropertyAssignment(p)) { if (ts.isArrayLiteralExpression(p.initializer)) { shown(p.initializer); named(p.initializer, KINDS.choices) } if (!(ts.isObjectLiteralExpression(p.initializer) && p.initializer.properties.some((q) => q.name?.text === 'label'))) add(p.name, nice(p.name.text ?? ''), { plain: true, note: k === 'picks' ? 'what every player chooses' : 'a choice in the settings' }) }
      } else if (ts.isYieldExpression(n)) shown(n.expression)
      else if (ts.isCallExpression(n)) {
        const c = n.expression, a = n.arguments; if (isT(c)) { const id = quoted(ts, a[0]); if (id !== undefined) asked.push({ id, file: f, at: n.getStart() }) } else if (ts.isIdentifier(c) && own.texts.has(c.text)) table(a[0])
        else if (ts.isPropertyAccessExpression(c)) {
          if (isT(c.expression)) { if (c.name.text === 'n') { const forms = formsOf(ts, a[1]); if (forms) add(n, forms); else fault(n, `${short(n.getText())}: the build cannot read the forms of this text.`, "Write them right there, in quotes: t.n(coins, { one: '{count} coin', other: '{count} coins' }).", true) } }
          else if (game && Object.hasOwn(CALLS, c.name.text) && c.expression.kind !== ts.SyntaxKind.ThisKeyword /* a method of the game's own */) { for (const i of CALLS[c.name.text]) shown(a[i]); if (/^(say|speak)$/.test(c.name.text) && a[0]) called(a[0], true) }
        }
      } ts.forEachChild(n, visit)
    }; visit(tree)
  } return { texts, asked, faults, names }
}
/** timeLimit is "Time limit", as the menus write it. */
const nice = (s) => { const w = s.replace(/[_-]+/g, ' ').replace(/([a-z\d])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`).trim(); return w.charAt(0).toUpperCase() + w.slice(1) }

// ---- of the engine ----
/** All texts of the engine by id, each with what brings it into a game (engine/needs/lines.json), for engine/generated/lines.json. */
export async function engineTexts() {
  const { idOf } = await tongue(), files = fs.readdirSync(ENGINE, { recursive: true }).filter((f) => f.endsWith('.ts') && !f.startsWith('generated')).sort().map((f) => path.join(ENGINE, f)), { lines: needs, notes } = json(path.join(ENGINE, 'needs/lines.json')), out = {}, missing = new Set()
  for (const x of (await textsIn(files, (m) => /(^|\/)(lines|tongue)$/.test(m))).texts) {
    const f = path.relative(ENGINE, x.file).split(path.sep).join('/').replace(/\.ts$/, ''), n = needs[f]; if (!n) { missing.add(f); continue } const by = Array.isArray(n) ? n : Object.entries(n).find(([k]) => k.split(' ').includes(x.key))?.[1] ?? n['*'] ?? ['always']; if (!by.length) continue
    const id = idOf(x.line), was = out[id] ??= { line: x.line, note: [], of: [] }, note = x.note || brief(x.line) && notes[Object.keys(notes).filter((k) => f === k || f.startsWith(k + '/')).sort((a, b) => b.length - a.length)[0]]; if (note && !was.note.includes(note)) was.note.push(note); if (x.max) was.max = Math.min(was.max ?? 99, x.max); for (const b of by.map((b) => b[0] === '=' ? x.key + b.slice(1) : b === '~' ? '~' + x.key : b)) if (b && !was.of.includes(b)) was.of.push(b)
  }
  if (missing.size) throw new Error(`${[...missing].join(', ')}: these parts of the engine have texts for players, and nobody knows which games show them.\n  Fix: write them into engine/needs/lines.json with the calls that bring them.`)
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a < b ? -1 : 1).map(([id, { note, of, ...x }]) => [id, { ...x, ...(note.length ? { note: note.join('; ') } : {}), of: of.includes('always') ? undefined : of }]))
}
/** Those a game can show. sounds: the names of what is packed. */
function ofEngine(files, words, sounds) {
  const code = files.filter((f) => /\.[tj]sx?$/.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n'), asked = askedOf(files), known = new Map()
  const brings = (b) => b.includes('&') ? b.split('&').every(brings) : b[0] === '-' ? !new RegExp(`\\b${b.slice(1)}\\s*:\\s*false\\b`).test(code) : b[0] === '.' ? words.calls.has(b) : b[0] === ':' ? new RegExp(`\\b${b.slice(1)}\\s*[:,}]`).test(code) : b[0] === '~' ? sounds.some((s) => new RegExp(b.slice(1)).test(s)) : b.startsWith('g.') ? asked.has(b.slice(2)) : b.endsWith('()') ? code.includes(b.slice(0, -1)) : words.has(b) || new RegExp(`\\b${b}\\s*:`).test(code)
  return Object.entries(json(path.join(ENGINE, 'generated/lines.json'))).filter(([, x]) => !x.of || x.of.some((b) => { if (!known.has(b)) known.set(b, brings(b)); return known.get(b) }))
}

// ---- the list ----
/** What people are called after, beside what the library has words for. */
const ROLES = /^(narrator|announcer|commentator|operator|mother|father|mum|dad|sister|brother|aunt|uncle|son|daughter|neighbou?r|stranger|sheriff|mayor|judge|commander|baker|miller|smith|\w+(keeper|man|men|woman|master|smith|maker|driver|seller))$/
/** Is a name made of ordinary words, such as Old man, Captain or The Wedding Cake? Then it is translated like any other text, and does not belong in the list of names. */
const ordinary = (name, english, common) => /\s\p{Ll}{3,}/u.test(name) || english && (/^(The|An?) /.test(name) || (name.toLowerCase().match(/[a-z]{3,}/g) ?? []).some((w) => ROLES.test(w) || common(w)))
/** Does a game care about any of this? It does as soon as it uses a t, has lines, a translation, or a place on a hub. */
export const speaks = (dir, files, config) => !!(config.lines || config.brief || config.hub) || fs.existsSync(path.join(dir, 'translations')) || files.some((f) => /\.[tj]sx?$/.test(f) && /\bimport\s*\{[^}]*\bt\b[^}]*\}\s*from\s*['"]geco['"]/.test(fs.readFileSync(f, 'utf8')))
/**
 * All that a game says, for its page: { html (its two blocks), list, more (what translators have made), faults, status (a line for each language), warnings }.
 * words: what namesIn found, with its calls; sounds: names of the sounds that are packed; catalog: the library, whose names are also a small dictionary.
 */
export async function textsOf(game, { files, config, words, sounds, catalog }) {
  let known; const icon = (n) => Object.hasOwn(catalog.icons, n), common = (w) => (known ??= new Set([...Object.keys(catalog.icons), ...catalog.map.keys()].flatMap((k) => k.split(/[^a-z]+/)))).has(w)
  const { idOf, listed, width } = await tongue(), language = config.page?.lang ?? 'en', found = await textsIn(files), warnings = [], lines = {}, notes = {}, max = {}, from = new Map(), told = typeof config.brief === 'object' ? config.brief : { text: config.brief }, names = new Set(told.names)
  const put = (id, line, { note, max: m } = {}) => { lines[id] ??= typeof line === 'string' ? listed(line, icon) : Object.fromEntries(Object.entries(line).map(([k, s]) => [k, listed(s, icon)])); if (note && !notes[id]?.includes(note)) notes[id] = notes[id] ? `${notes[id]}; ${note}` : note; if (m) max[id] = Math.min(max[id] ?? 999, m) }
  for (const [id, x] of Object.entries(config.lines ?? {})) {
    if (!/^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(id) || /^geco\./.test(id)) throw new UsageError(`game({ lines }): "${id}" cannot be the id of a text.`, `Small letters, digits and _ with dots between them, and geco. belongs to the engine: '${id.toLowerCase().replace(/^geco\./, '').replace(/[^a-z0-9_.]+/g, '_').replace(/^[._]+|[._]+$/g, '') || 'menu.start'}'.`)
    const line = typeof x === 'object' && 'text' in x ? x.text : x; if (typeof line !== 'string' && !line?.other) throw new UsageError(`game({ lines }): "${id}" has no text.`, `Write '${id}': 'The text', or its forms for a number: { one: '{count} coin', other: '{count} coins' }.`); put(id, line, typeof x === 'object' && 'text' in x ? x : {})
  }
  for (const x of found.texts) { const id = idOf(x.line); if (!from.has(id)) from.set(id, x); put(id, x.line, x) }
  for (const [name, x] of found.names) if (names.has(name) || !ordinary(name, language === 'en', common)) names.add(name); else { const id = idOf(name); if (!from.has(id)) from.set(id, x); put(id, name, { note: `${x.who ? 'who speaks' : 'a name'}; somebody's own is only spelled in other letters` }) } const mine = Object.keys(lines).length
  for (const x of found.faults) if (x.wrong) warnings.push(`${place([x.file, x.at])}: ${x.what}\n  Fix: ${x.fix}`)
  const own = path.join(game.dir, 'page'); for (const f of fs.existsSync(own) ? fs.readdirSync(own).filter((f) => f.endsWith('.html')) : []) for (const m of fs.readFileSync(path.join(own, f), 'utf8').matchAll(/\bdata-line=["']([^"']+)/g)) found.asked.push({ id: m[1], file: path.join(own, f), at: m.index })
  for (const { id, file, at } of found.asked) if (!Object.hasOwn(config.lines ?? {}, id)) { const near = closest(id, Object.keys(config.lines ?? {}))[0]; warnings.push(`${place([file, at])}: there is no text with the id '${id}'.\n  Fix: ${near ? `Did you mean '${near}'? ` : ''}Add it to game({ lines: { '${id}': '…' } }), or put the text itself behind the t: t\`…\`.`) }
  for (const [id, x] of ofEngine(files, words, sounds)) if (!Object.hasOwn(lines, id)) put('geco.' + id, x.line, x)
  for (const [id, m] of Object.entries(max)) { const w = Math.max(...Object.values(typeof lines[id] === 'string' ? [lines[id]] : lines[id]).map(width)), x = from.get(id); if (w > m && !id.startsWith('geco.')) warnings.push(`${x ? place([x.file, x.at]) + ': ' : ''}"${short(String(lines[id].other ?? lines[id]))}" is ${w} letters wide, and its note says that there is room for ${m}.`) }
  const about = told.text ?? [config.title && `A game called ${config.title}.`, config.tagline, config.page?.about].filter(Boolean).join(' ')
  const list = { version: 1, language, lines, notes, max, names: [...names], brief: about, ...(told.wordPlay ? { wordPlay: true } : {}) }, { more, status } = await translations(game, list, warnings)
  const html = `<script type="application/json" id="game-lines">${block(list)}</script>\n<script type="application/json" id="game-translations">${block(more)}</script>`
  return { html, list, more, status, mine, faults: found.faults.filter((x) => !x.wrong), warnings }
}

// ---- translations ----
const tagsIn = (s) => s.match(/\{[^{}]*\}/g) ?? []
/** Reads translations/<code>.json, keeps what can be used and says what cannot, by the rules that the page on languages gives. What is in the game's own language are the engine's words in it. */
async function translations(game, list, warnings) {
  const dir = path.join(game.dir, 'translations'), { pick, width } = await tongue(), more = {}, status = [], { lines, language, max } = list, ids = Object.keys(lines).filter((id) => !id.startsWith('dev.'))
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []) {
    const at = path.relative(process.cwd(), path.join(dir, f)), code = f.slice(0, -5), right = LANGUAGES.includes(code) ? code : /^no\b/i.test(code) ? 'nb' : pick(LANGUAGES, [code]); let own
    if (right !== undefined && right !== code || !/^[a-z]{2,3}(-\w+)*$/i.test(code)) throw new UsageError(`${at}: a translation is named after its language, and "${code}" is not one of the codes.`, right ? `Call it ${right}.json.` : `Codes are such as de.json, pt-BR.json, zh-Hans.json. All of them: ${LANGUAGES.join(' ')}`)
    try { own = json(path.join(dir, f)) } catch (e) { throw new UsageError(`${at} is not JSON: ${e.message}`, 'It looks like this: { "by": "who translated it", "lines": { "menu.start": "Empezar" } }. A quotation mark inside a text is written \\".') }
    const said = own.lines ?? own, home = code === language, kept = {}, bad = [], fewer = [], odd = [], wide = [], all = new Intl.PluralRules(code).resolvedOptions().pluralCategories, forms = ['zero', 'one', 'two', 'few', 'many', 'other'].filter((k) => all.includes(k)) /* every version of Node has an order of its own */, only = (k) => { const r = new Intl.PluralRules(code); let n = 0; for (let i = 0; i <= 200; i++) if (r.select(i) === k) n++; return k === 'zero' || n === 1 }
    for (const [id, given] of Object.entries(said)) {
      const from = lines[id]; if (from === undefined || home && !id.startsWith('geco.')) { odd.push(id); continue } if (given === '' || given === null) continue // still to be done
      const plain = typeof from === 'string', one = plain ? { '': given } : typeof given === 'string' ? { other: given } : { ...given }; if (plain && typeof given !== 'string' || !Object.values(one).every((s) => typeof s === 'string' && s) || !plain && !Object.keys(one).length) { bad.push(`${id} is not a text`); continue }
      const want = tagsIn(plain ? from : from.other).sort().join(' '), wrong = Object.entries(one).find(([k, s]) => { const has = tagsIn(s).sort().join(' '); return has !== want && !(only(k) && [...has.split(' '), '{count}'].filter(Boolean).sort().join(' ') === want) }); if (wrong) { bad.push(`${id} should have ${want || 'no tags'}, and has ${tagsIn(wrong[1]).join(' ') || 'none'}`); continue }
      if (Object.values(one).some((s) => (s.match(/\*/g)?.length ?? 0) % 2)) { bad.push(`${id} has a * without a second one`); continue }
      if (!plain) { one.other ??= Object.values(one).at(-1); const lacks = forms.filter((k) => !one[k]); if (lacks.length) { fewer.push(`${id} (${lacks.join(', ')})`); for (const k of lacks) one[k] = one.other } }
      if (max[id] && Object.values(one).some((s) => width(s) > max[id])) wide.push(`${id} (${Math.max(...Object.values(one).map(width))} of ${max[id]})`); kept[id] = plain ? given : one
    }
    const need = home ? ids.filter((id) => id.startsWith('geco.')) : ids, left = need.filter((id) => !Object.hasOwn(kept, id) && !bad.some((b) => b.startsWith(id + ' '))), name = `${at}: `, some = (l) => `${l.slice(0, 3).join(', ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}`, slug = (id) => id.replace(/\.[^.]*$/, '')
    if (bad.length) warnings.push(`${name}${many(bad.length, 'line')} cannot be used, so the game shows the original: ${some(bad)}.\n  Fix: copy every {tag} as it stands, and give plural forms where the original has them.`)
    if (odd.length) { const now = odd.map((id) => [id, left.find((x) => slug(x) === slug(id))]).filter((x) => x[1]); warnings.push(`${name}${many(odd.length, 'line')} belong${odd.length === 1 ? 's' : ''} to nothing the game says${now.length ? ` (${now.slice(0, 3).map(([a, b]) => `${a} is now ${b}`).join(', ')}: the text has been changed)` : `: ${some(odd)}`}.\n  Fix: ${now.length ? 'look whether the translation still holds, and rename it' : 'take them out'}.`) }
    if (fewer.length) warnings.push(`${name}forms that this language needs are missing: ${some(fewer)}. The form "other" stands in for them.`); if (wide.length) warnings.push(`${name}wider than there is room: ${some(wide)}.`)
    status.push({ code, by: own.by ?? '', done: need.length - left.length - bad.length, of: need.length, left }); if (home) Object.assign(lines, kept); else more[code] = { ...(own.by ? { by: own.by } : {}), ...(own.names ? { names: own.names } : {}), lines: kept }
  }
  if (language !== 'en' && !status.some((s) => s.code === language)) warnings.push(`The game is written in ${language}, and the engine's own words are English.\n  Fix: give them in translations/${language}.json: ./geco build ${game.name} --words lists them, under ids that begin with geco.`)
  return { more, status }
}
/** ./geco build --words: writes the list for whoever translates, and says in a few lines what is in it and how far each language is. */
export function wordList(b, file) {
  const x = b.texts; if (!x) return ["No text of this game has a t yet, so nothing is listed. import { game, t } from 'geco', and put a t before the backtick of what players read. See: ./geco docs words"]
  const { lines } = x.list, all = Object.keys(lines), missing = Object.fromEntries(x.status.filter((s) => s.left.length).map((s) => [s.code, s.left])), near = path.relative(process.cwd(), path.join(b.game.dir, 'translations')); fs.writeFileSync(file, JSON.stringify({ ...x.list, ...(Object.keys(missing).length ? { missing } : {}) }, null, 1) + '\n')
  return [`${path.relative(process.cwd(), file)}  ${many(all.length, 'text')}, ${x.mine} of the game and ${all.length - x.mine} of the engine, with notes for whoever translates them into ${near}/de.json and others.`, ...x.status.flatMap((s) => [`${s.code}: ${s.done === s.of ? 'complete' : `${s.done} of ${s.of}`}${s.by ? `, by ${s.by}` : ''}${s.left.length ? '. Missing:' : ''}`, ...s.left.slice(0, 25).map((id) => `  ${id}: ${JSON.stringify(lines[id])}`), ...(s.left.length > 25 ? [`  … and ${s.left.length - 25} more, under "missing" in the list`] : [])])]
}
