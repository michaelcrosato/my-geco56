// Finds the lines of dialogue in a game's code: what is said, and by which voice. The code is not run. It is read the way a person reads it:
// a name stands for what was put into it, a loop for each thing in its list, a function for whatever its callers pass. A value can therefore
// have several alternatives; each comes with a "world" that remembers the choices made on the way, so that a speaker and a text taken from
// the same row of a table stay together. What cannot be known like this is left alone, or mentioned.
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript5'

const K = ts.SyntaxKind, ANY = { any: true }, MOST = 600, /** Looked at for one line, then it is given up. */ ENOUGH = 300000
class Obj { constructor(node, scope) { this.node = node; this.scope = scope } }
class Arr { constructor(parts) { this.parts = parts } }
class Fn { constructor(node, scope) { this.node = node; this.scope = scope } }
/** Somebody or something in the world, with the options it was made with. */
class Who { constructor(model, opts, scope) { this.model = model; this.opts = opts; this.scope = scope } }
class Mod { constructor(file) { this.file = file } }
/** What tune() gives back: of a list only the first value counts, tables in it are groups. */
class Tuned { constructor(table) { this.table = table } }
/** Calls of the game that give or do something else than make a thing. */
const LOOK = /^(find|all|near|nearest|count|pick|shuffle|say|speak|ask|menu|wait|until|tween|option|int|range|chance|after|every|update|frame|on|emit|go|win|lose|use|music|sfx|fx|cutscene|onEnd|shake|flash|camera|sky)$/
const TEXTS = ['text', 'say', 'line', 'lines', 'spoken'], NAMES = ['who', 'by', 'name', 'speaker', 'from', 'actor', 'character']
const isFn = (n) => ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n) || ts.isGetAccessor(n) || ts.isSetAccessor(n)
const bare = (n) => { while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression?.(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression?.(n) || ts.isAwaitExpression(n)) n = n.expression; return n }
const put = (world, key, value) => ({ key, value, up: world }), got = (world, key) => { for (let w = world; w; w = w.up) if (w.key === key) return w }
/** Is this what makes a text translatable, t`…`? A game may have imported it by another name. What is spoken is recorded in the language of the source. */
const isT = (r, n) => { n = bare(n); if (!ts.isIdentifier(n)) return false; const d = r.find(n); return d ? ts.isImportSpecifier(d) && (d.propertyName ?? d.name).text === 't' && !r.file(d.getSourceFile().fileName, d.parent.parent.parent.moduleSpecifier.text) : n.text === 't' }
/** A value in a text, as t writes it: 12,500. */
const written = (v) => typeof v === 'number' ? new Intl.NumberFormat('en').format(v) : String(v)
/** Is this the game itself: g, x.g, this.g? */
const isGame = (n) => { n = bare(n); return ts.isIdentifier(n) ? /^(g|gg|game)$/.test(n.text) : ts.isPropertyAccessExpression(n) && /^(g|game)$/.test(n.name.text) }
const nameOf = (n) => !n ? undefined : ts.isIdentifier(n) || ts.isStringLiteralLike(n) || ts.isNumericLiteral(n) || ts.isPrivateIdentifier(n) ? n.text : undefined

class Reader {
  constructor(files) {
    this.files = new Map(); this.locals = new Map(); this.sets = new Map(); this.fields = new Map(); this.calls = new Map(); this.methods = new Map(); this.passed = new Map(); this.ids = new Map(); this.byTag = new Map(); this.objects = []; this.arrays = []; this.says = []; this.made = []; this.busy = new Set(); /** Objects that are being asked for one of their values. */ this.asked = new Set(); this.steps = 0; this.frame = 0; this.depth = 0
    for (const f of files) { const code = f.code ?? fs.readFileSync(f.path, 'utf8'), json = f.path.endsWith('.json'); this.files.set(f.path, ts.createSourceFile(f.path, json ? `export default ${code}` : code, ts.ScriptTarget.ES2022, true, json ? ts.ScriptKind.TS : undefined)) }
    for (const s of this.files.values()) this.declare(s); for (const s of this.files.values()) this.index(s)
  }
  id(n) { let i = this.ids.get(n); if (!i) this.ids.set(n, i = this.ids.size + 1); return i }
  where(n) { const s = n.getSourceFile(), { line } = s.getLineAndCharacterOfPosition(n.getStart()); return { file: s.fileName, line: line + 1 } }

  // ---- names ----
  local(home, name, decl) { let m = this.locals.get(home); if (!m) this.locals.set(home, m = new Map()); if (!m.has(name)) m.set(name, decl) }
  declare(node) {
    const home = (n, fnOnly) => { for (let p = n.parent; p; p = p.parent) if (ts.isSourceFile(p) || isFn(p) || !fnOnly && (ts.isBlock(p) || ts.isCaseBlock(p) || ts.isForStatement(p) || ts.isForOfStatement(p) || ts.isForInStatement(p) || ts.isCatchClause(p) || ts.isModuleBlock(p))) return p }
    const pattern = (n, at) => { for (const e of n.elements) if (ts.isBindingElement(e)) { if (ts.isIdentifier(e.name)) this.local(at, e.name.text, e); else pattern(e.name, at) } }
    const visit = (n) => {
      if (ts.isVariableDeclaration(n)) { const at = home(n, ts.isVariableDeclarationList(n.parent) && !(n.parent.flags & ts.NodeFlags.BlockScoped)); if (ts.isIdentifier(n.name)) this.local(at, n.name.text, n); else pattern(n.name, at) }
      else if (ts.isParameter(n)) { if (ts.isIdentifier(n.name)) this.local(n.parent, n.name.text, n); else pattern(n.name, n.parent) }
      else if ((ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n) || ts.isEnumDeclaration(n)) && n.name) this.local(home(n), n.name.text, n)
      else if (ts.isFunctionExpression(n) && n.name) this.local(n, n.name.text, n)
      else if (ts.isImportSpecifier(n) || ts.isNamespaceImport(n) || ts.isImportClause(n) && n.name) this.local(n.getSourceFile(), n.name.text, n)
      ts.forEachChild(n, visit)
    }; visit(node)
  }
  find(ident) { for (let p = ident; p; p = p.parent) { const d = this.locals.get(p)?.get(ident.text); if (d) return d } }
  index(node) {
    const add = (map, key, v) => { const l = map.get(key); if (l) l.push(v); else map.set(key, [v]) }
    const visit = (n) => {
      if (ts.isObjectLiteralExpression(n)) this.objects.push(n); else if (ts.isArrayLiteralExpression(n)) this.arrays.push(n)
      else if (ts.isBinaryExpression(n) && n.operatorToken.kind >= K.FirstAssignment && n.operatorToken.kind <= K.LastAssignment) {
        const to = bare(n.left), plain = n.operatorToken.kind === K.EqualsToken || n.operatorToken.kind === K.QuestionQuestionEqualsToken || n.operatorToken.kind === K.BarBarEqualsToken
        if (ts.isIdentifier(to)) { const d = this.find(to); if (d) add(this.sets, d, plain ? n.right : null) } else if (ts.isPropertyAccessExpression(to)) add(this.fields, to.getText().replace(/[?!]/g, ''), plain ? n.right : null)
      } else if ((ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) && (n.operator === K.PlusPlusToken || n.operator === K.MinusMinusToken)) { const to = bare(n.operand); if (ts.isIdentifier(to)) { const d = this.find(to); if (d) add(this.sets, d, null) } else add(this.fields, to.getText().replace(/[?!]/g, ''), null) }
      else if (ts.isCallExpression(n)) {
        const c = bare(n.expression)
        if (ts.isIdentifier(c)) { const f = this.fnOf(this.find(c)); if (f) add(this.calls, f, n) } else if (ts.isPropertyAccessExpression(c)) { add(this.methods, c.name.text, n); if (/^(say|speak|ask|voice)$/.test(c.name.text)) this.says.push(n); if (isGame(c.expression) || c.name.text === 'put') this.made.push(n) }
        n.arguments.forEach((a, i) => { const x = bare(a), f = ts.isIdentifier(x) ? this.fnOf(this.find(x)) : undefined; if (f) add(this.passed, f, { call: n, i }) })
      }
      ts.forEachChild(n, visit)
    }; visit(node)
  }
  /** The function a name stands for, also one from another file. */
  fnOf(d, deep = 0) {
    if (!d || deep > 4) return; if (isFn(d)) return d
    if (ts.isImportSpecifier(d) || ts.isImportClause(d)) { let i = d; while (!ts.isImportDeclaration(i)) i = i.parent; const f = this.file(d.getSourceFile().fileName, i.moduleSpecifier.text), s = f && this.files.get(f), own = (d.propertyName ?? d.name).text; if (!s) return; if (ts.isImportClause(d)) { const e = s.statements.find((x) => ts.isExportAssignment(x)); return e && isFn(bare(e.expression)) ? bare(e.expression) : e && ts.isIdentifier(bare(e.expression)) ? this.fnOf(this.locals.get(s)?.get(bare(e.expression).text), deep + 1) : undefined } return this.fnOf(this.locals.get(s)?.get(own), deep + 1) } if (ts.isVariableDeclaration(d) && d.initializer) { const i = bare(d.initializer); if (isFn(i)) return i }
  }
  file(from, spec) { const base = path.resolve(path.dirname(from), spec); for (const e of ['', '.ts', '.tsx', '.js', '.mjs', '.json', '/index.ts', '/index.js']) if (this.files.has(base + e)) return base + e; const js = base.replace(/\.m?js$/, '.ts'); if (this.files.has(js)) return js }
  /** What a file exports under a name. */
  exported(file, name, scope, world, deep = 0) {
    const s = this.files.get(file); if (!s || deep > 6) return [[ANY, world]]
    for (const st of s.statements) {
      if (ts.isExportAssignment(st) && name === 'default') return this.ev(st.expression, null, world)
      if (ts.isExportDeclaration(st)) { const from = st.moduleSpecifier && this.file(file, st.moduleSpecifier.text); if (st.exportClause && ts.isNamedExports(st.exportClause)) { for (const e of st.exportClause.elements) if (e.name.text === name) { const own = (e.propertyName ?? e.name).text; if (from) return this.exported(from, own, scope, world, deep + 1); const d = this.locals.get(s)?.get(own); return d ? this.declared(d, null, world) : [[ANY, world]] } } else if (from) { const r = this.exported(from, name, scope, world, deep + 1); if (r.some(([v]) => v !== ANY)) return r } }
    }
    const d = this.locals.get(s)?.get(name); return d ? this.declared(d, null, world) : [[ANY, world]]
  }

  // ---- values ----
  /** What a declaration can stand for. */
  declared(d, scope, world) {
    let fn = d.parent; while (fn && !isFn(fn)) fn = fn.parent
    let frame = 0; for (let s = scope; s; s = s.up) if (s.fn === fn) { frame = s.id; break }
    const key = `${frame}|${this.id(d)}`, was = got(world, key); if (was) return [[was.value, world]]
    if (this.busy.has(key) || this.depth > 60) return [[ANY, world]]
    const keep = (alts) => alts.map(([v, w]) => [v, put(w, key, v)])
    this.busy.add(key); this.depth++
    try {
      if (isFn(d)) return [[new Fn(d, scope), world]]
      if (ts.isImportSpecifier(d) || ts.isImportClause(d) || ts.isNamespaceImport(d)) { let i = d; while (!ts.isImportDeclaration(i)) i = i.parent; const f = this.file(d.getSourceFile().fileName, i.moduleSpecifier.text); if (!f) return [[ANY, world]]; return keep(ts.isNamespaceImport(d) ? [[new Mod(f), world]] : this.exported(f, ts.isImportClause(d) ? 'default' : (d.propertyName ?? d.name).text, null, world)) }
      if (ts.isBindingElement(d)) {
        const pat = d.parent; if (d.dotDotDotToken) return [[ANY, world]]
        return keep(this.declared(pat.parent, scope, world).flatMap(([v, w]) => {
          const alts = v === ANY || v == null ? [[ANY, w]] : ts.isObjectBindingPattern(pat) ? this.prop(v, nameOf(d.propertyName ?? d.name), w) : this.item(v, pat.elements.indexOf(d), w)
          return alts.flatMap(([x, y]) => x === undefined && d.initializer ? this.ev(d.initializer, scope, y) : [[x, y]])
        }))
      }
      if (ts.isParameter(d)) return keep(this.param(d, scope, world, frame))
      if (ts.isVariableDeclaration(d)) {
        const loop = d.parent?.parent
        if (loop && ts.isForOfStatement(loop) && loop.initializer === d.parent) return keep(this.ev(loop.expression, scope, world).flatMap(([l, w]) => this.items(l, w)))
        if (loop && ts.isForInStatement(loop) && loop.initializer === d.parent) return keep(this.ev(loop.expression, scope, world).flatMap(([l, w]) => l instanceof Obj ? this.keys(l, w).map((k) => [k, w]) : [[ANY, w]]))
        const sets = this.sets.get(d) ?? [], first = d.initializer ? this.ev(d.initializer, scope, world) : sets.length ? [] : [[ANY, world]]
        if (loop && ts.isForStatement(loop)) return first.length === 1 ? this.counted(loop, d, first[0][0], scope, world, key) : [[ANY, world]]
        if (sets.includes(null)) return [[ANY, world]]
        return keep([...first, ...sets.flatMap((n) => this.ev(n, scope, world))].filter(([v], i, l) => !(v == null && l.length > 1)))
      }
      return [[ANY, world]]
    } finally { this.busy.delete(key); this.depth-- }
  }
  /** for (let i = 1; i <= 10; i++): every number, if both ends are known and it is short. */
  counted(loop, d, from, scope, world, key) {
    const c = loop.condition && bare(loop.condition), step = loop.incrementor && bare(loop.incrementor); if (typeof from !== 'number' || !c || !ts.isBinaryExpression(c) || !step || !(ts.isPostfixUnaryExpression(step) || ts.isPrefixUnaryExpression(step))) return [[ANY, world]]
    const [end] = this.ev(c.right, scope, world), op = c.operatorToken.kind, up = step.operator === K.PlusPlusToken; if (!end || typeof end[0] !== 'number') return [[ANY, world]]
    const out = []; for (let i = from; out.length < 60; i += up ? 1 : -1) { if (op === K.LessThanToken ? i >= end[0] : op === K.LessThanEqualsToken ? i > end[0] : op === K.GreaterThanToken ? i <= end[0] : op === K.GreaterThanEqualsToken ? i < end[0] : true) return out; out.push([i, put(world, key, i)]) } return [[ANY, world]]
  }
  /** What the callers of a function pass. The same caller for all parameters. */
  param(d, scope, world, frame) {
    const f = d.parent, i = f.parameters.indexOf(d), fallback = (w) => d.initializer ? this.ev(d.initializer, scope, w) : [[frame ? undefined : ANY, w]]
    if (frame || d.dotDotDotToken) return d.dotDotDotToken ? [[ANY, world]] : fallback(world)
    const key = 'from|' + this.id(f), was = got(world, key), sites = was ? [was.value] : this.sites(f); if (!sites.length) return [[ANY, world]]
    return sites.flatMap((site) => { const w = was ? world : put(world, key, site); return this.passes(site, i, w).flatMap(([v, y]) => v === undefined ? fallback(y) : [[v, y]]) }).slice(0, MOST)
  }
  sites(f) {
    const out = (this.calls.get(f) ?? []).map((call) => ({ call })); for (const p of this.passed.get(f) ?? []) out.push({ call: p.call, back: p.i })
    let p = f.parent; while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p))) p = p.parent
    if (p && ts.isCallExpression(p) && p.expression !== f) out.push({ call: p, back: p.arguments.findIndex((a) => bare(a) === f) })
    const name = ts.isMethodDeclaration(f) ? nameOf(f.name) : p && ts.isPropertyAssignment(p) ? nameOf(p.name) : p && ts.isPropertyDeclaration(p) ? nameOf(p.name) : undefined
    if (name) for (const call of this.methods.get(name) ?? []) if (!isGame(call.expression.expression)) out.push({ call }); return out.slice(0, 200)
  }
  /** The value a caller gives as its i-th argument, or an engine or list method gives to a callback. */
  passes({ call, back }, i, world) {
    if (back === undefined) { let k = 0; for (const a of call.arguments) { if (ts.isSpreadElement(a)) return this.ev(a.expression, null, world).flatMap(([l, w]) => this.item(l, i - k, w)); if (k++ === i) return this.ev(a, null, world) } return [[undefined, world]] }
    const c = bare(call.expression); if (!ts.isPropertyAccessExpression(c)) return [[ANY, world]]; const m = c.name.text
    if (/^(forEach|map|flatMap|filter|find|some|every|findLast)$/.test(m)) return i === 0 ? this.ev(c.expression, null, world).flatMap(([l, w]) => this.items(l, w)) : [[ANY, world]]
    if (m === 'on' && isGame(c.expression)) { const tag = call.arguments[i + 1]; if (tag && i + 1 < back) return this.ev(tag, null, world).flatMap(([t, w]) => typeof t === 'string' ? this.tagged(t, w) : [[t, w]]) }
    return [[ANY, world]]
  }
  /** Everybody who was made with a tag. Worked out once; what a loop chose for each of them joins the world that asks. */
  tagged(tag, world) {
    let l = this.byTag.get(tag); if (!l) { this.byTag.set(tag, l = []); const all = []; for (const n of this.makers()) for (const [v, w] of this.ev(n, null, null)) if (v instanceof Who && this.tags(v, w).includes(tag)) all.push([v, w]); this.byTag.set(tag, l = all.slice(0, MOST)) }
    return l.length ? l.map(([v, w]) => { let out = world; for (let x = w; x; x = x.up) if (!got(out, x.key)) out = put(out, x.key, x.value); return [v, out] }) : [[ANY, world]]
  }
  /** Calls that put something into the world. */
  makers() { return this.made.filter((n) => !LOOK.test(bare(n.expression).name.text)) }
  tags(who, world) { if (!who.opts) return []; return this.prop(who.opts, 'tag', world).flatMap(([t, w]) => t instanceof Arr ? this.items(t, w).map(([x]) => x) : [t]).filter((t) => typeof t === 'string') }

  /** { ...o } can be asked for a value that o takes from itself: the second time nobody knows. */
  once(o, what, or, fn) { const key = `${this.id(o.node)}|${o.scope?.id ?? 0}|${what}`; if (this.asked.has(key)) return or; this.asked.add(key); try { return fn() } finally { this.asked.delete(key) } }
  keys(o, world) { if (this.depth > 70) return []; if (o instanceof Arr) return this.items(o, world).map((_, i) => i); return this.once(o, 'keys', [], () => o.node.properties.flatMap((p) => ts.isSpreadAssignment(p) ? this.ev(p.expression, o.scope, world).flatMap(([x, w]) => x instanceof Obj ? this.keys(x, w) : []) : nameOf(p.name) ?? [])) }
  /** The value of a property, undefined if it has none. */
  prop(o, name, world) {
    if (o === ANY || o == null) return [[ANY, world]]
    if (o instanceof Mod) return this.exported(o.file, name, null, world); if (o instanceof Tuned) return this.prop(o.table, name, world).flatMap(([v, w]) => v instanceof Arr ? this.item(v, 0, w) : [[v instanceof Obj ? new Tuned(v) : v, w]])
    if (o instanceof Who) return name === 'name' ? this.named(o, world).map((n) => [n ?? ANY, world]) : name === 'data' && o.opts ? this.prop(o.opts, 'data', world) : [[ANY, world]]
    if (o instanceof Arr || typeof o === 'string') { if (name === 'length') return o instanceof Arr ? [[o.parts.some((p) => p.node && ts.isSpreadElement(p.node)) ? ANY : o.parts.length, world]] : [[o.length, world]]; return /^\d+$/.test(name) ? this.item(o, +name, world) : [[ANY, world]] }
    return o instanceof Obj ? this.once(o, name, [[ANY, world]], () => this.own(o, name, world)) : [[ANY, world]]
  }
  own(o, name, world) {
    for (let i = o.node.properties.length - 1; i >= 0; i--) {
      const p = o.node.properties[i]
      if (ts.isSpreadAssignment(p)) { const r = this.ev(p.expression, o.scope, world).flatMap(([x, w]) => this.prop(x, name, w)); if (r.some(([v]) => v !== undefined && v !== ANY)) return r; continue }
      const own = p.name && ts.isComputedPropertyName(p.name) ? this.ev(p.name.expression, o.scope, world)[0]?.[0] : nameOf(p.name); if (String(own) !== String(name)) continue
      return ts.isPropertyAssignment(p) ? this.ev(p.initializer, o.scope, world) : ts.isShorthandPropertyAssignment(p) ? this.ident(p.name, o.scope, world) : ts.isMethodDeclaration(p) ? [[new Fn(p, o.scope), world]] : [[ANY, world]]
    }
    return [[undefined, world]]
  }
  part(p, world) {
    if ('value' in p) return [[p.value, world]]; if (this.depth > 70) return []
    this.depth += 3; try { return !p.node ? p.make(world) : ts.isSpreadElement(p.node) ? this.ev(p.node.expression, p.scope, world).flatMap(([l, w]) => l instanceof Arr ? this.items(l, w) : []) : ts.isOmittedExpression(p.node) ? [[undefined, world]] : this.ev(p.node, p.scope, world) } finally { this.depth -= 3 }
  }
  items(l, world) { return l instanceof Arr ? l.parts.flatMap((p) => this.part(p, world)).slice(0, MOST) : [[ANY, world]] }
  item(l, i, world) { if (!(l instanceof Arr)) return [[ANY, world]]; const at = i < 0 ? l.parts.length + i : i; if (l.parts.slice(0, at + 1).some((p) => p.node && ts.isSpreadElement(p.node))) { const all = this.items(l, world); return all[at] ? [all[at]] : [[undefined, world]] } return l.parts[at] ? this.part(l.parts[at], world) : [[undefined, world]] }
  /** A choice that only the running game makes is remembered under the words it is written with. */
  choice(n, scope) { n = bare(n); let r = n; while (ts.isPropertyAccessExpression(r) || ts.isElementAccessExpression(r) || ts.isCallExpression(r)) r = bare(r.expression); const d = ts.isIdentifier(r) ? this.find(r) : undefined; return `pick|${d ? this.id(d) : 0}|${n.getText().replace(/[?!]/g, '')}` }

  ident(n, scope, world) { if (n.text === 'undefined') return [[undefined, world]]; const picked = got(world, this.choice(n, scope)); if (picked) return [[picked.value, world]]; const d = this.find(n); return d ? this.declared(d, scope, world) : [[ANY, world]] }
  /** Everything an expression can be: a list of [value, world]. */
  ev(node, scope, world) {
    if (++this.steps > ENOUGH || this.depth > 70) return [[ANY, world]]
    this.depth++; try { const out = this.see(bare(node), scope, world); return out.length > MOST ? out.slice(0, MOST) : out } finally { this.depth-- }
  }
  see(n, scope, world) {
    switch (n.kind) {
      case K.StringLiteral: case K.NoSubstitutionTemplateLiteral: return [[n.text, world]]
      case K.NumericLiteral: return [[Number(n.text), world]]
      case K.TrueKeyword: return [[true, world]]; case K.FalseKeyword: return [[false, world]]; case K.NullKeyword: return [[null, world]]
      case K.ObjectLiteralExpression: return [[new Obj(n, scope), world]]
      case K.ArrayLiteralExpression: return [[new Arr(n.elements.map((e) => ({ node: e, scope }))), world]]
      case K.ArrowFunction: case K.FunctionExpression: return [[new Fn(n, scope), world]]
      case K.Identifier: return this.ident(n, scope, world)
      case K.TaggedTemplateExpression: return isT(this, n.tag) ? this.ev(n.template, scope, world) : [[ANY, world]]
      case K.TemplateExpression: { let alts = [[n.head.text, world]]; for (const s of n.templateSpans) alts = alts.flatMap(([t, w]) => this.ev(s.expression, scope, w).map(([v, y]) => [t === ANY || v !== null && typeof v === 'object' ? ANY : t + (ts.isTaggedTemplateExpression(n.parent) ? written(v) : String(v)) + s.literal.text, y])).slice(0, MOST); return alts }
      case K.ConditionalExpression: { const key = this.choice(n.condition, scope), was = got(world, key), pick = (c, w) => this.ev(c ? n.whenTrue : n.whenFalse, scope, w); if (was) return pick(was.value, world); return this.ev(n.condition, scope, world).flatMap(([c, w]) => c === ANY ? [true, false].flatMap((b) => pick(b, put(w, key, b))) : pick(c, w)) }
      case K.PrefixUnaryExpression: return this.ev(n.operand, scope, world).map(([v, w]) => [v === ANY ? ANY : n.operator === K.ExclamationToken ? !v : n.operator === K.MinusToken && typeof v === 'number' ? -v : n.operator === K.PlusToken ? +v : ANY, w])
      case K.BinaryExpression: return this.binary(n, scope, world)
      case K.PropertyAccessExpression: case K.ElementAccessExpression: return this.member(n, scope, world)
      case K.CallExpression: return this.call(n, scope, world)
      default: return [[ANY, world]]
    }
  }
  binary(n, scope, world) {
    const op = n.operatorToken.kind, L = () => this.ev(n.left, scope, world), R = (w) => this.ev(n.right, scope, w)
    if (op === K.BarBarToken || op === K.QuestionQuestionToken) return L().flatMap(([v, w]) => v === ANY ? ((l) => l.length ? l : [[ANY, w]])(R(w).filter(([x]) => x !== ANY)) : (op === K.BarBarToken ? v : v != null) ? [[v, w]] : R(w))
    if (op === K.AmpersandAmpersandToken) return L().flatMap(([v, w]) => v === ANY || v ? R(w) : [[v, w]])
    if (op === K.CommaToken || op === K.EqualsToken) return R(world)
    return L().flatMap(([a, w]) => R(w).map(([b, y]) => {
      if (a === ANY || b === ANY || a && typeof a === 'object' || b && typeof b === 'object') return [ANY, y]
      switch (op) { case K.PlusToken: return [a + b, y]; case K.MinusToken: return [a - b, y]; case K.AsteriskToken: return [a * b, y]; case K.SlashToken: return [a / b, y]; case K.PercentToken: return [a % b, y]; case K.EqualsEqualsEqualsToken: case K.EqualsEqualsToken: return [a === b, y]; case K.ExclamationEqualsEqualsToken: case K.ExclamationEqualsToken: return [a !== b, y]; case K.LessThanToken: return [a < b, y]; case K.GreaterThanToken: return [a > b, y]; case K.LessThanEqualsToken: return [a <= b, y]; case K.GreaterThanEqualsToken: return [a >= b, y] } return [ANY, y]
    }))
  }
  member(n, scope, world) {
    const picked = got(world, this.choice(n, scope)); if (picked) return [[picked.value, world]]
    const by = ts.isElementAccessExpression(n) ? n.argumentExpression : undefined
    if (bare(n.expression).kind === K.ThisKeyword && !by) return this.field(n, scope, world)
    return this.ev(n.expression, scope, world).flatMap(([o, w]) => {
      if (o === ANY || o == null) { const sets = by ? undefined : this.fields.get(n.getText().replace(/[?!]/g, '')); return sets && !sets.includes(null) ? sets.flatMap((s) => this.ev(s, null, w)) : [[ANY, w]] }
      if (!by) return this.prop(o, n.name.text, w)
      return this.ev(by, scope, w).flatMap(([k, y]) => {
        if (k !== ANY) return typeof k === 'number' && o instanceof Arr ? this.item(o, k, y) : this.prop(o, String(k), y)
        if (!(o instanceof Obj || o instanceof Arr)) return [[ANY, y]]
        const key = this.choice(by, scope); return this.keys(o, y).flatMap((name) => { const z = put(y, key, name); return o instanceof Arr ? this.item(o, name, z) : this.prop(o, name, z) })
      })
    })
  }
  /** this.lines in a class: what it was declared with, or set to. */
  field(n, scope, world) {
    let c = n; while (c && !ts.isClassLike(c)) c = c.parent; const name = n.name.text, own = c?.members.find((m) => ts.isPropertyDeclaration(m) && nameOf(m.name) === name), sets = this.fields.get('this.' + name) ?? []
    const all = [own?.initializer, ...sets].filter((x) => x !== undefined); if (!all.length || all.includes(null)) return [[ANY, world]]; return all.flatMap((x) => this.ev(x, null, world))
  }
  call(n, scope, world) {
    const c = bare(n.expression), args = n.arguments, first = () => args[0] ? this.ev(args[0], scope, world) : [[undefined, world]]
    if (isT(this, c)) return this.line(args, scope, world); if (ts.isPropertyAccessExpression(c) && isT(this, c.expression)) return c.name.text === 'n' ? this.forms(args[1], args[0], args[2], scope, world) : [[ANY, world]]
    if (ts.isIdentifier(c)) { const d = this.find(c); if (c.text === 'tune' && (!d || ts.isImportSpecifier(d))) return first().map(([v, w]) => [v instanceof Obj ? new Tuned(v) : ANY, w]); if (/^(String|Number|structuredClone)$/.test(c.text) && !d) return first().map(([v, w]) => [v === ANY || v && typeof v === 'object' ? v === ANY || c.text !== 'structuredClone' ? ANY : v : c.text === 'String' ? String(v) : c.text === 'Number' ? Number(v) : v, w]); return this.ident(c, scope, world).flatMap(([f, w]) => f instanceof Fn ? this.invoke(f, args, scope, w) : [[ANY, w]]) }
    if (!ts.isPropertyAccessExpression(c)) return [[ANY, world]]
    const m = c.name.text, on = bare(c.expression)
    if (isGame(on)) {
      if (m === 'pick') return first().flatMap(([l, w]) => { const key = this.choice(n, scope); void key; return this.items(l, w) }); if (m === 'shuffle') return first()
      if (/^(find|all|near|nearest)$/.test(m)) { const t = args[m === 'near' ? 2 : m === 'nearest' ? 1 : 0]; return t ? this.ev(t, scope, world).flatMap(([tag, w]) => { const who = typeof tag === 'string' ? this.tagged(tag, w) : [[ANY, w]]; return /^(all|near)$/.test(m) ? [[new Arr([{ make: () => who }]), w]] : who }) : [[ANY, world]] }
      if (LOOK.test(m)) return [[ANY, world]]
      const o = [...args].reverse().find((a) => ts.isObjectLiteralExpression(bare(a)) || ts.isIdentifier(bare(a)) || ts.isPropertyAccessExpression(bare(a)) || ts.isCallExpression(bare(a))); if (!o) return [[new Who(nameOf(args[0] && bare(args[0])), undefined, scope), world]]
      return this.ev(o, scope, world).flatMap(([v, w]) => (args[0] && args[0] !== o ? this.ev(args[0], scope, w) : [[undefined, w]]).map(([model, y]) => [new Who(typeof model === 'string' ? model : undefined, v instanceof Obj ? v : undefined, scope), y]))
    }
    if (m === 'put' && args[0]) return first().map(([v, w]) => [new Who(undefined, v instanceof Obj ? v : undefined, scope), w])
    if (ts.isIdentifier(on) && !this.find(on)) {
      if (on.text === 'Object') return first().map(([o, w]) => { if (!(o instanceof Obj)) return [m === 'freeze' || m === 'assign' ? o : ANY, w]; const keys = () => this.keys(o, w); return [m === 'keys' ? new Arr(keys().map((value) => ({ value }))) : m === 'values' ? new Arr(keys().map((k) => ({ make: (y) => this.prop(o, k, y) }))) : m === 'entries' ? new Arr(keys().map((k) => ({ value: new Arr([{ value: k }, { make: (y) => this.prop(o, k, y) }]) }))) : m === 'freeze' || m === 'assign' ? o : ANY, w] })
      if (on.text === 'Array' && m === 'from') return first().flatMap(([o, w]) => { const each = args[1] && bare(args[1]); if (o instanceof Obj) return this.prop(o, 'length', w).map(([k, y]) => [typeof k === 'number' && k < 100 ? new Arr(Array.from({ length: k }, (_, i) => each && isFn(each) ? { make: (z) => this.enter(new Fn(each, scope), [undefined, i], z) } : { value: undefined })) : ANY, y]); return [[o, w]] })
      if (on.text === 'Math') return args.length === 1 ? first().map(([v, w]) => [typeof v === 'number' && typeof Math[m] === 'function' ? Math[m](v) : ANY, w]) : [[ANY, world]]
    }
    return this.ev(on, scope, world).flatMap(([o, w]) => this.method(o, m, args, scope, w, n))
  }
  /** t('guard.greet', { player }): a text of game({ lines }), with its blanks filled. */
  line(args, scope, world) {
    const id = args[0] && this.ev(args[0], scope, world)[0]?.[0]; if (typeof id !== 'string') return [[ANY, world]]; const all = this.objects.flatMap((o) => o.properties.filter((p) => ts.isPropertyAssignment(p) && nameOf(p.name) === 'lines' && ts.isCallExpression(o.parent) && o.parent.expression.getText() === 'game')), found = all.flatMap((p) => this.ev(p.initializer, null, world)).flatMap(([o, w]) => this.prop(o, id, w))
    return found.flatMap(([v, w]) => v instanceof Obj && v.node.properties.some((p) => nameOf(p.name) === 'text') ? this.prop(v, 'text', w) : [[v, w]]).flatMap(([v, w]) => v instanceof Obj ? this.forms(v.node, undefined, args[1], scope, w) : typeof v === 'string' ? this.filled(v, args[1], scope, w) : [[ANY, w]])
  }
  /** t.n(coins, { one, other }): every form that the number may ask for, or the one that it does if it is known. */
  forms(n, count, values, scope, world) {
    return (count ? this.ev(count, scope, world) : values ? this.ev(values, scope, world).flatMap(([o, w]) => this.prop(o, 'count', w)) : [[ANY, world]]).flatMap(([c, w]) => this.ev(n, scope, w).flatMap(([o, y]) => !(o instanceof Obj) ? [[ANY, y]] : this.keys(o, y).filter((k) => typeof c !== 'number' || k === (c === 0 && this.keys(o, y).includes('zero') ? 'zero' : new Intl.PluralRules('en').select(c))).flatMap((k) => this.prop(o, k, y)).flatMap(([s, z]) => typeof s === 'string' ? this.filled(s, values, scope, z, typeof c === 'number' ? c : undefined) : [[ANY, z]])))
  }
  /** Puts values into the {blanks} of a text. One that only the running game knows leaves the whole text open. */
  filled(text, values, scope, world, count) {
    let alts = [[text, world]]; for (const [tag, k] of text.matchAll(/\{(\w+)\}/g)) alts = alts.flatMap(([s, w]) => (k === 'count' && count !== undefined ? [[count, w]] : values ? this.ev(values, scope, w).flatMap(([o, y]) => this.prop(o, k, y)) : [[ANY, w]]).map(([v, y]) => [s === ANY || v === ANY || v === undefined || typeof v === 'object' ? ANY : s.replace(tag, () => written(v)), y])).slice(0, MOST); return alts
  }
  method(o, m, args, scope, world, n) {
    const arg = (i, w = world) => args[i] ? this.ev(args[i], scope, w) : [[undefined, w]]
    if (o instanceof Who) return [[o, world]]
    if (o instanceof Arr) {
      if (/^(find|findLast|pop|shift)$/.test(m)) return this.items(o, world); if (m === 'at') return arg(0).flatMap(([i, w]) => typeof i === 'number' ? this.item(o, i, w) : this.items(o, w))
      if (/^(filter|slice|reverse|sort|toSorted|toReversed|splice|values|flat)$/.test(m)) return m === 'flat' ? [[new Arr(o.parts.map((p) => ({ make: (w) => this.part(p, w).flatMap(([v, y]) => v instanceof Arr ? this.items(v, y) : [[v, y]]) }))), world]] : [[o, world]]
      if (m === 'concat') return [[new Arr([...o.parts, ...args.map((a) => ({ make: (w) => this.ev(a, scope, w).flatMap(([v, y]) => v instanceof Arr ? this.items(v, y) : [[v, y]]) }))]), world]]
      if (m === 'map' || m === 'flatMap') return arg(0).map(([f, w]) => [f instanceof Fn ? new Arr(o.parts.map((p, i) => ({ make: (y) => this.part(p, y).flatMap(([v, z]) => this.enter(f, [v, i], z)).flatMap(([v, z]) => m === 'flatMap' && v instanceof Arr ? this.items(v, z) : [[v, z]]) }))) : ANY, w])
      if (m === 'join') return arg(0).map(([sep, w]) => { const l = o.parts.map((p) => this.part(p, w)); return [l.every((a) => a.length === 1 && (typeof a[0][0] === 'string' || typeof a[0][0] === 'number')) ? l.map((a) => a[0][0]).join(sep ?? ',') : ANY, w] })
      if (m === 'entries') return [[new Arr(o.parts.map((p, i) => ({ value: new Arr([{ value: i }, p]) }))), world]]
      return [[ANY, world]]
    }
    if (typeof o === 'string') {
      if (!/^(toUpperCase|toLowerCase|trim|trimEnd|trimStart|replace|replaceAll|slice|substring|repeat|padStart|padEnd|concat|charAt|at|split)$/.test(m)) return [[ANY, world]]
      const own = args.map((a) => { const x = bare(a); if (x.kind === K.RegularExpressionLiteral) { const [, src, flags] = /^\/(.*)\/(\w*)$/s.exec(x.text); try { return new RegExp(src, flags) } catch { return ANY } } const v = this.ev(a, scope, world); return v.length === 1 ? v[0][0] : ANY })
      if (own.some((v) => v === ANY || v instanceof Fn || v instanceof Obj)) return [[ANY, world]]; try { const r = o[m](...own); return [[Array.isArray(r) ? new Arr(r.map((value) => ({ value }))) : r, world]] } catch { return [[ANY, world]] }
    }
    if (o instanceof Obj || o instanceof Mod) return this.prop(o, m, world).flatMap(([f, w]) => f instanceof Fn ? this.invoke(f, args, scope, w) : [[ANY, w]])
    if (bare(n.expression).expression?.kind === K.ThisKeyword) { let c = n; while (c && !ts.isClassLike(c)) c = c.parent; const f = c?.members.find((x) => ts.isMethodDeclaration(x) && nameOf(x.name) === m); if (f) return this.invoke(new Fn(f, null), args, scope, world) }
    return [[ANY, world]]
  }
  invoke(f, args, scope, world) { let alts = [[[], world]]; for (const [i, a] of [...args].entries()) if (i < f.node.parameters.length) alts = alts.flatMap(([l, w]) => (ts.isSpreadElement(a) ? [[ANY, w]] : this.ev(a, scope, w)).map(([v, y]) => [[...l, v], y])).slice(0, 60); return alts.flatMap(([l, w]) => this.enter(f, l, w)) }
  /** Runs through a function in mind: everything it can return for these arguments. */
  enter(f, values, world) {
    if (this.depth > 40) return [[ANY, world]]; const id = ++this.frame, scope = { fn: f.node, id, up: f.scope }; let w = world
    f.node.parameters.forEach((p, i) => { if (values[i] !== undefined) w = put(w, `${id}|${this.id(p)}`, values[i]) })
    const b = f.node.body; if (!b) return [[ANY, w]]; if (!ts.isBlock(b)) return this.ev(b, scope, w)
    const out = [], visit = (n) => { if (isFn(n)) return; if (ts.isReturnStatement(n)) out.push(n.expression); ts.forEachChild(n, visit) }; ts.forEachChild(b, visit); return out.length ? out.flatMap((e) => e ? this.ev(e, scope, w) : [[undefined, w]]) : [[undefined, w]]
  }

  // ---- speakers ----
  /** The names somebody may go by. */
  named(who, world) { const own = who.opts ? this.prop(who.opts, 'name', world).map(([v]) => v) : [undefined]; return own.map((n) => n === undefined ? who.model : n === ANY ? undefined : n) }
}

/** The voice settings written in a value: 'nova', { voice: 'nova', as: 'radio', pace: 0.9, pitch: 1.1 }, or that as the voice of an option. */
function specs(r, v, world, what = 'voice', deep = 0) {
  if (typeof v === 'string') return [[{ voice: v }, world]]; if (v === false) return [[false, world]]; if (!(v instanceof Obj)) return [[v === undefined || v === null ? undefined : ANY, world]]
  const own = (k, w) => r.prop(v, k, w).flatMap(([x, y]) => x instanceof Obj && deep < 2 ? specs(r, x, y, 'voice', deep + 1) : [[x === undefined ? {} : typeof x === 'string' ? { voice: x } : x === false ? false : ANY, y]])
  let alts = own(what, world); if (what === 'kind' && alts.every(([s]) => s && s !== ANY && !s.voice)) alts = own('voice', world)
  for (const k of ['as', 'pace', 'pitch']) alts = alts.flatMap(([s, w]) => s === ANY || !s ? [[s, w]] : r.prop(v, k, w).map(([x, y]) => [x === undefined ? s : x === ANY ? { ...s, odd: k } : { ...s, [k]: x }, y])); return alts
}
/**
 * Every line of a game that a recorded voice speaks.
 * files: [{ path, code? }]. people: the names of the recorded voices. kinds: the babbling ones.
 * Gives { lines: [{ text, voice, as, pace, pitch, at }], notes: [{ kind, at, … }] }.
 */
export function findLines(files, people, kinds = []) {
  const r = new Reader(files), lines = new Map(), notes = [], cast = new Map(), literal = new Set(), known = new Set(people), babble = new Set(kinds), spoke = new Set(); let lost = 0
  for (const s of r.files.values()) { const visit = (n) => { if (ts.isStringLiteralLike(n)) literal.add(n.text); ts.forEachChild(n, visit) }; visit(s) }
  const note = (kind, node, more = {}) => { const at = r.where(node); if (!notes.some((n) => n.kind === kind && n.name === more.name && n.at.file === at.file && n.at.line === at.line)) notes.push({ kind, at, ...more }) }
  const add = (spec, text, node) => {
    if (!spec || spec === ANY || !spec.voice || typeof text !== 'string' || !/[\p{L}\p{N}]/u.test(text)) return
    if (babble.has(spec.voice)) return; if (!known.has(spec.voice)) return note('voice', node, { name: spec.voice })
    const line = { text: text.trim(), voice: spec.voice, as: spec.as, pace: spec.pace, pitch: spec.pitch }, key = JSON.stringify(line); if (!lines.has(key)) lines.set(key, { ...line, at: r.where(node) })
  }
  /** Texts of a value: one, or all of a list. 'Wave {1-10}' stands for ten. */
  const texts = (v, w) => typeof v === 'string' ? spread(v) : v instanceof Arr ? r.items(v, w).flatMap(([x, y]) => typeof x === 'string' ? spread(x) : x instanceof Obj ? TEXTS.flatMap((k) => r.prop(x, k, y).flatMap(([z]) => typeof z === 'string' ? spread(z) : [])) : []) : []

  // The cast: names and their voices, given to game(), at once or by way of a name, with or without a type behind it.
  const describes = (o) => { let p = o.parent; while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression?.(p) || ts.isTypeAssertionExpression?.(p))) p = p.parent; return ts.isCallExpression(p) ? /^game$/.test(p.expression.getText()) : o.properties.some((q) => /^(title|play|scenes)$/.test(nameOf(q.name) ?? '')) }
  for (const o of r.objects) for (const p of o.properties) if (ts.isPropertyAssignment(p) && nameOf(p.name) === 'cast' && describes(o)) for (const [c, w] of r.ev(p.initializer, null, null)) if (c instanceof Obj) for (const name of r.keys(c, w)) for (const [v, y] of r.prop(c, name, w)) for (const [s] of specs(r, v, y)) if (s && s !== ANY) { cast.set(name, s); if (s.voice && !known.has(s.voice) && !babble.has(s.voice)) note('voice', p, { name: s.voice }) }
  const inCast = (who, w) => { if (typeof who === 'string') { const n = who || 'narrator'; if (cast.has(n)) { spoke.add(n); return [cast.get(n)] } return [undefined] } const names = r.named(who, w), all = [...names, who.model, ...r.tags(who, w)]; for (const n of all) if (typeof n === 'string' && cast.has(n)) { spoke.add(n); return [cast.get(n)] } return [names.includes(undefined) && who.opts && !who.model ? undefined : undefined] }
  /** Who speaks with which voice: the one named in the call, the speaker's own, or the one the cast gives. */
  const voiceOf = (who, opts, w, what) => {
    const say = opts instanceof Obj ? specs(r, opts, w, what) : [[opts === ANY ? { odd: 'options' } : {}, w]]
    return say.flatMap(([s, y]) => {
      if (s === false || s === ANY || s.voice && !cast.has(s.voice)) return [[s, y]]
      if (s.voice) { spoke.add(s.voice); return [[{ ...cast.get(s.voice), ...s, voice: cast.get(s.voice).voice }, y]] }
      if (who === ANY) return [[ANY, y]]
      const own = who instanceof Who && who.opts ? r.prop(who.opts, 'voice', y).flatMap(([v, z]) => v === undefined ? [[undefined, z]] : specs(r, v, z)) : [[undefined, y]]
      return own.flatMap(([b, z]) => (b === undefined ? typeof who === 'string' || who instanceof Who ? inCast(who, z) : [undefined] : [typeof b === 'object' && cast.has(b.voice) ? cast.get(b.voice) : b]).map((x) => [x && x !== ANY ? { ...x, ...Object.fromEntries(Object.entries(s).filter(([, q]) => q !== undefined)) } : x, z]))
    })
  }
  const everyone = () => { const all = new Map(); for (const s of cast.values()) all.set(JSON.stringify(s), s); for (const n of r.makers()) for (const [v, w] of r.ev(n, null, null)) if (v instanceof Who && v.opts) for (const [x, y] of r.prop(v.opts, 'voice', w)) for (const [s] of specs(r, x, y)) if (s && s !== ANY && s.voice) all.set(JSON.stringify(s), s); return [...all.values()].filter((s) => known.has(s.voice)) }
  const strangers = [], nameFor = (who, w) => typeof who === 'string' ? who : who instanceof Who ? r.named(who, w).find((n) => typeof n === 'string') : undefined
  const heard = (n, who, text, opts, world, what) => {
    for (const [s, w] of voiceOf(who, opts, world, what)) {
      const said = opts instanceof Obj ? r.prop(opts, 'spoken', w).filter(([v]) => v !== undefined) : []; let all = said.length ? said : text(w)
      // Five tales with twenty names in them would be a hundred recordings: that is a text made while running.
      const mixed = new Set(all.filter(([t]) => typeof t === 'string' && !literal.has(t)).map(([t]) => t)); if (mixed.size > 24) { all = all.filter(([t]) => !mixed.has(t)); lost++; if (s && s !== ANY && s.voice) note('made', n, { code: dynamic(r, n, what) ?? '', spec: s, who: nameFor(who, w), many: mixed.size }) }
      for (const [t, y] of all) if (s === ANY) { if (typeof t === 'string') strangers.push([n, t]) } else if (s && s.voice && !babble.has(s.voice)) { if (typeof t === 'string') { if (s.odd) { lost++; note('odd', n, { name: s.odd }) } else add(s, t, n) } else if (t === ANY) { lost++; const x = dynamic(r, n, what); if (x) note('made', n, { code: x, spec: s, who: nameFor(who, y) }) } }
    }
  }
  for (const [i, n] of r.says.entries()) {
    if (i && r.steps > ENOUGH) note('deep', r.says[i - 1]); r.steps = 0; const c = bare(n.expression), m = c.name.text, on = c.expression, args = [...n.arguments], spreadAt = args.findIndex(ts.isSpreadElement), arg = (i) => (w) => { if (spreadAt >= 0 && i >= spreadAt) return r.ev(args[spreadAt].expression, null, w).flatMap(([l, y]) => l instanceof Arr ? r.item(l, i - spreadAt, y) : [[ANY, y]]); return args[i] ? r.ev(args[i], null, w) : [[undefined, w]] }
    if (m === 'voice') { if (!/(^|\.)audio$/.test(on.getText().replace(/[?!]/g, ''))) continue; for (const [o, w] of arg(1)(null)) heard(n, '', arg(0), o, w, 'kind'); continue }
    if (m === 'ask') { if (args.length < 2) continue; for (const [o, w] of arg(2)(null)) if (o instanceof Obj) for (const [who, y] of r.prop(o, 'who', w)) if (who !== undefined) heard(n, who, arg(0), o, y); continue }
    const self = isGame(on) ? [] : r.ev(on, null, null).filter(([v]) => v instanceof Who)
    if (self.length) { for (const [who, w] of self) for (const [o, y] of arg(1)(w)) heard(n, who, arg(0), o, y); continue }
    if (args.length < 2 && spreadAt < 0) continue
    for (const [who, w] of arg(0)(null)) for (const [o, y] of arg(2)(w)) heard(n, who === null || who === undefined ? '' : who, arg(1), o, y)
  }
  if (r.steps > ENOUGH) note('deep', r.says.at(-1))
  // Tables: a row that has a voice and a text, or a name from the cast and a text. What a fighter calls out stands one step deeper: barks: { go: ['I see him.'] }.
  for (const o of r.objects) {
    const names = o.properties.map((p) => nameOf(p.name)), has = TEXTS.filter((k) => names.includes(k)), barks = names.includes('barks'); if (!has.length && !barks) continue; r.steps = 0; const v = new Obj(o, null)
    const by = names.includes('voice') ? specs(r, v, null) : cast.size ? NAMES.filter((k) => names.includes(k)).slice(0, 1).flatMap((k) => r.prop(v, k, null)).flatMap(([who, w]) => typeof who === 'string' && cast.has(who) ? (spoke.add(who), [[cast.get(who), w]]) : []) : []
    for (const [s0, w] of by) { const s = s0 && s0 !== ANY && cast.has(s0.voice) ? cast.get(s0.voice) : s0; if (!s || s === ANY || !s.voice || s.odd) continue; for (const k of has) for (const [t, y] of r.prop(v, k, w)) for (const x of texts(t, y)) add(s, x, o)
      if (barks) for (const [b, y] of r.prop(v, 'barks', w)) if (b instanceof Obj) for (const k of r.keys(b, y)) for (const [t, z] of r.prop(b, k, y)) for (const x of texts(t, z)) add(s, x, o) }
  }
  if (cast.size) for (const a of r.arrays) if (a.elements.length > 1 && ts.isStringLiteralLike(a.elements[0]) && cast.has(a.elements[0].text)) for (const [t] of r.ev(a.elements[1], null, null)) if (typeof t === 'string' && !cast.has(t) && /\s|[.!?…]$/.test(t)) { spoke.add(a.elements[0].text); add(cast.get(a.elements[0].text), t, a) }
  // Somebody who cannot be told from the code: with few voices about, each of them says it.
  if (strangers.length) { const all = everyone(); for (const [n, t] of strangers) if (all.length && all.length < 4) for (const s of all) add(s, t, n); else if (all.length) note('who', n, { text: t }) }
  if (!lost && !strangers.length) for (const [name, s] of cast) if (!spoke.has(name) && !babble.has(s.voice) && ![...lines.values()].some((l) => l.voice === s.voice && l.as === s.as)) notes.push({ kind: 'silent', name, at: null, known: [...cast.keys()] })
  return { lines: [...lines.values()], notes }
}
/** 'Wave {1-10}' and '{Red|Blue} team wins' stand for all they can become. */
export function spread(text) {
  const m = /\{([^{}]*)\}/.exec(text); if (!m) return [text]; const n = /^\s*(\d+)\s*(?:-|–|\.\.\.?)\s*(\d+)\s*$/.exec(m[1]), list = n ? Array.from({ length: Math.min(200, Math.max(0, +n[2] - +n[1] + 1)) }, (_, i) => String(+n[1] + i)) : m[1].includes('|') ? m[1].split('|') : undefined
  return list ? list.flatMap((x) => spread(text.slice(0, m.index) + x + text.slice(m.index + m[0].length))).slice(0, 400) : [text]
}
/** The piece of code that puts a text together while the game runs, if that is what it does. */
function dynamic(r, call, what) {
  const i = what === 'kind' || bare(call.expression).name.text === 'ask' ? 0 : call.arguments.length === 1 ? 0 : 1; let n = call.arguments[i] && bare(call.arguments[i]); if (!n) return
  if (ts.isIdentifier(n)) { const d = r.find(n); if (d && ts.isVariableDeclaration(d) && d.initializer) n = bare(d.initializer) }
  const mixes = (x) => ts.isTaggedTemplateExpression(x) ? mixes(x.template) : ts.isTemplateExpression(x) || ts.isBinaryExpression(x) && x.operatorToken.kind === K.PlusToken || ts.isConditionalExpression(x) && (mixes(bare(x.whenTrue)) || mixes(bare(x.whenFalse))); return mixes(n) ? n.getText().replace(/\s+/g, ' ') : undefined
}
