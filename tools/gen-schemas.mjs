// Reads every exported interface whose name ends in Options (and GameConfig, merged from all modules) and writes
// engine/generated/schemas.ts, which check() uses at run time, and engine/generated/api.json, which ./geco docs prints; and engine/generated/lines.json,
// the texts of the engine that players read (lines.mjs). Run it after changing an options interface or such a text: npm run gen
import ts from 'typescript5'
import fs from 'node:fs'
import path from 'node:path'
import { engineTexts } from './lines.mjs'
const ROOT = path.resolve(import.meta.dirname, '..')
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'generated' ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.ts') ? [path.join(d, e.name)] : [])
const files = walk(path.join(ROOT, 'engine'))
const program = ts.createProgram(files, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, strict: true, types: [], baseUrl: ROOT, typeRoots: [] })
const ck = program.getTypeChecker(), schemas = {}, api = { classes: {}, options: {}, types: {}, exports: {} }, owner = new Map(), twice = [], wanted = new Map()
const FLAGS = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope
const clean = (t) => t.replace(/import\("[^"]+"\)\./g, '').replace(/ \| undefined/g, '').replace(/"([^"']*)"/g, "'$1'").replace(/\s+/g, ' ').trim()
const isWanted = (n) => /(Options|Opts|Item)$/.test(n) || n === "GameConfig" || n === "PostSettings"
const docOf = (sym) => ts.displayPartsToString(sym.getDocumentationComment(ck)).replace(/\s+/g, ' ').trim()

function spec(type, node, depth = 0) {
  const f = type.flags
  if (f & ts.TypeFlags.Any || f & ts.TypeFlags.Unknown) return 'any'
  if (type.isUnion()) {
    const lits = [], rest = []
    for (const t of type.types) { if (t.flags & ts.TypeFlags.Undefined) continue; if (t.isStringLiteral() || t.isNumberLiteral()) lits.push(t.value); else if (t.flags & ts.TypeFlags.BooleanLiteral) lits.push(ck.typeToString(t) === 'true'); else rest.push(t) }
    if (lits.includes(true) && lits.includes(false)) { lits.splice(lits.indexOf(true), 1); lits.splice(lits.indexOf(false), 1); rest.push('boolean') }
    const out = [...new Set(rest.map((t) => t === 'boolean' ? 'boolean' : JSON.stringify(spec(t, node, depth + 1))))].map((x) => x === 'boolean' ? x : JSON.parse(x)); if (lits.length) out.unshift({ lit: lits })
    return out.length === 1 ? out[0] : out.some((x) => x === 'any') ? 'any' : { any: out }
  }
  if (type.isStringLiteral() || type.isNumberLiteral()) return { lit: [type.value] }
  if (f & ts.TypeFlags.StringLike || f & ts.TypeFlags.TemplateLiteral) return 'string'
  if (f & ts.TypeFlags.NumberLike) return 'number'
  if (f & ts.TypeFlags.BooleanLike) return 'boolean'
  if (f & ts.TypeFlags.Null) return 'null'
  if (type.getCallSignatures().length) return 'function'
  if (ck.isArrayType(type) || ck.isTupleType(type)) { const a = ck.getTypeArguments(type); const s = { arr: depth < 3 && a.length ? spec(a[0], node, depth + 1) : 'any' }; if (ck.isTupleType(type) && a.length && !type.target.hasRestElement && type.target.minLength === a.length && a.every((x) => x === a[0])) s.n = a.length; return s }
  // (string & {}) and similar open unions
  if (type.isIntersection()) return type.types.some((t) => t.flags & ts.TypeFlags.String) ? 'string' : type.types.some((t) => t.flags & ts.TypeFlags.Number) ? 'number' : 'object'
  const name = type.aliasSymbol?.name ?? type.symbol?.name
  if (name && isWanted(name)) { collect(type, name); return { ref: name } }
  return 'object'
}
function collect(type, name) {
  if (schemas[name]) return
  const s = schemas[name] = { props: {} }, doc = type.symbol ? docOf(type.symbol) : ''; api.options[name] = { doc, props: {} }; wanted.set(name, type)
  if (type.getStringIndexType()) s.open = 1
  for (const p of type.getProperties()) {
    const d = p.valueDeclaration ?? p.declarations?.[0]; if (!d || p.name.startsWith('_')) continue
    const t = ck.getTypeOfSymbolAtLocation(p, d), text = docOf(p), o = { t: spec(t, d) }
    if (p.flags & ts.SymbolFlags.Optional) o.o = 1
    if (text) o.d = text
    s.props[p.name] = o
    api.options[name].props[p.name] = { type: shorter(clean(ck.typeToString(t, d, FLAGS)), d.type), optional: !!o.o, doc: text }; const from = d.parent?.name?.text; if (from && from !== name && isWanted(from)) api.options[name].props[p.name].from = from
  }
}
// ---- What ./geco docs prints: every class, option list and type a game can reach from g, and nothing else.
/** The first type of a name keeps it; another one of the same name is written out wherever it is used. */
const kept = new Map()
const aliasOf = (n) => { let s = ck.getSymbolAtLocation(n.typeName); if (s && s.flags & ts.SymbolFlags.Alias) s = ck.getAliasedSymbol(s); return s?.flags & ts.SymbolFlags.TypeAlias ? s : undefined }
const wordsOf = (sym) => { const d = sym.declarations[0], type = ck.getDeclaredTypeOfSymbol(sym); return clean(type.isUnion() && type.types.every((t) => t.isStringLiteral() || t.isNumberLiteral()) ? type.types.map((t) => JSON.stringify(t.value)).join(' | ') : /keyof typeof|\[number\]/.test(d.type.getText()) ? ck.typeToString(type, d, FLAGS | ts.TypeFormatFlags.InTypeAlias) : d.type.getText()) }
let swapped = false
function written(node) {
  swapped = false; let out = clean(node.getText()); const visit = (n) => { if (ts.isTypeReferenceNode(n)) { const s = aliasOf(n); if (s && mine(s.declarations?.[0])) { if (!kept.has(s.name)) kept.set(s.name, s); else if (kept.get(s.name) !== s) swapped = true, out = out.replace(new RegExp(`\\b${s.name}\\b`), () => wordsOf(s)) } } ts.forEachChild(n, visit) }; visit(node); return out
}
const shorter = (said, node) => { const w = node && written(node); return w && (swapped || w.length < said.length) ? w : said }
/** Parts of the engine a game may hold in its hand but never works with: no page, no list of members. */
const INNER = /generated|char\/(creature-|anim|merge|ik|face|controller)|audio\/(dsp|instruments|band|recipes|compose|styles|names|lines|aside|makers|thread)|render\/(batch|halos)|ui\/(style|themes|letters|motes|studio|shell|talk)|net\/(?!net)|input\/(?!input|pointer|glyphs|pads)|fx\/(atlas|particles|screen|ghosts|recipe)|world\/(sky|track|ground|flora|horizon|bake|patch|ripples|terrain|plants|landmarks)\/|world\/(ground|flora|horizon|bake|patch|ripples|plants|landmarks|species|crowd)\.|world\/level\/(mesh|pieces|shell|ribs|lattice|glow|light|panels|pool|surface|plans|dress|town|styles)|kit\/garage|kit\/race\/(driver|hud)|ai\/(solids|show|fight|sense)/
const NEVER = new Set(['GecoError', 'Full', 'Goo', 'Hop', 'Take', 'Def', 'Mark', 'Link', 'KindDef', 'Emitter', 'Heard', 'Graph', 'Bank', 'Mixer', 'ModelData', 'GroundSource', 'Patch', 'Report', 'Sitter'])
const mine = (d) => d && files.includes(path.resolve(d.getSourceFile().fileName))
const at = (d) => path.relative(ROOT, d.getSourceFile().fileName)
const inner = (d) => d.name?.text !== 'LevelLamp' /* games dim the lamps of a level themselves */ && INNER.test(at(d).replace(/^engine\//, ''))
const seen = new Set(), queue = []
/** Notes what a named type stands for. */
function alias(sym) {
  const d = sym.declarations?.[0]; if (!mine(d) || NEVER.has(sym.name) || !ts.isTypeAliasDeclaration(d) || d.typeParameters || api.types[sym.name] || isWanted(sym.name)) return
  if (!kept.has(sym.name)) kept.set(sym.name, sym); if (kept.get(sym.name) !== sym) return
  api.types[sym.name] = { is: wordsOf(sym), doc: docOf(sym) }; named(d.type)
}
/** Notes every type that is named in a piece of source. */
function named(node) { if (!node) return; const visit = (n) => { if (ts.isTypeReferenceNode(n)) { const s = aliasOf(n); if (s) alias(s) } ts.forEachChild(n, visit) }; visit(node) }
/** Follows a type to everything of the engine that is named in it. */
function reach(type, depth = 0) {
  if (!type || depth > 6) return
  if (type.aliasSymbol) alias(type.aliasSymbol)
  if (type.isUnionOrIntersection()) { for (const t of type.types) reach(t, depth + 1); return }
  for (const s of type.getCallSignatures()) { for (const p of s.parameters) if (p.valueDeclaration) reach(ck.getTypeOfSymbolAtLocation(p, p.valueDeclaration), depth + 1); reach(s.getReturnType(), depth + 1) }
  for (const t of type.aliasTypeArguments ?? []) reach(t, depth + 1)
  if (type.flags & ts.TypeFlags.Object && type.objectFlags & ts.ObjectFlags.Reference) for (const t of ck.getTypeArguments(type)) reach(t, depth + 1)
  const d = type.symbol?.declarations?.find((x) => ts.isClassDeclaration(x) || ts.isInterfaceDeclaration(x)); if (!mine(d)) return
  if (isWanted(type.symbol.name)) { collect(type, type.symbol.name); return }
  if (!seen.has(type.symbol)) { seen.add(type.symbol); queue.push([type, type.symbol, d]) }
}
const nameOf = (type, node) => clean(ck.typeToString(type, node, FLAGS))
function signature(m, nm, type) {
  const f = ts.isMethodDeclaration(m) || ts.isMethodSignature(m) || ts.isCallSignatureDeclaration(m); if (!f && !ts.isGetAccessor(m)) return `${nm}: ${m.type ? written(m.type) : nameOf(type, m)}`
  if (!f) return `${nm}: ${m.type ? written(m.type) : nameOf(type, m)}`
  const s = ck.getSignatureFromDeclaration(m), back = m.type ? written(m.type) : s ? nameOf(s.getReturnType(), m) : 'void'
  return `${nm}(${m.parameters.map((p) => `${p.dotDotDotToken ? '...' : ''}${clean(p.name.getText())}${p.questionToken || p.initializer ? '?' : ''}: ${p.type ? written(p.type) : nameOf(ck.getTypeAtLocation(p), p)}`).join(', ')})${back === 'void' ? '' : ': ' + back}`
}
const oldDoc = (m) => { const sf = m.getSourceFile(); return (/\/\*\*([^*]*(?:\*(?!\/)[^*]*)*)\*\/\s*(?:readonly\s+)?$/.exec(sf.text.slice(m.pos, m.getStart(sf)))?.[1] ?? '').replace(/\s+/g, ' ').trim() }
function describe(type, sym, d) {
  if (inner(d) || NEVER.has(sym.name)) return
  const declared = ck.getDeclaredTypeOfSymbol(sym), base = declared.getBaseTypes?.()?.[0], up = base?.symbol, over = new Set(base ? base.getProperties().map((p) => p.name) : [])
  if (api.classes[sym.name]) { if (api.classes[sym.name].file !== at(d)) clash.push(`${sym.name}: ${api.classes[sym.name].file}, ${at(d)}`); return }
  const c = api.classes[sym.name] = { file: at(d), doc: docOf(sym), members: [] }; if (up && mine(up.declarations?.[0])) { c.up = up.name; reach(base) }
  for (const p of declared.getProperties()) {
    const m = p.valueDeclaration ?? p.declarations?.[0]; if (!m || !mine(m) || p.name.startsWith('_') || p.name.startsWith('#') || ts.isConstructorDeclaration(m)) continue
    if (ts.getCombinedModifierFlags(m) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected | ts.ModifierFlags.Static)) continue
    if (/@internal/.test(m.getSourceFile().text.slice(m.pos, m.getStart()))) continue
    const doc = docOf(p) || p.declarations.map(oldDoc).find(Boolean) || '', t = ck.getTypeOfSymbolAtLocation(p, m); if (over.has(p.name) && !(doc && m.parent === d)) continue
    if (!doc && (p.name === 'g' || t.symbol?.declarations?.some((x) => mine(x) && ts.isClassDeclaration(x) && inner(x)))) continue
    const over2 = p.declarations.filter((x) => (ts.isMethodDeclaration(x) || ts.isMethodSignature(x)) && !x.body), kind = over2.length ? undefined : t.symbol?.declarations?.find((x) => mine(x) && ts.isInterfaceDeclaration(x)), calls = kind?.members.filter(ts.isCallSignatureDeclaration) ?? [], ways = calls.length ? calls : over2.length > 1 || over2.length && m.body ? over2 : [m]
    // What is called and also has parts of its own, g.guide(van) and g.guide.now: its calls as those of a method, and where the parts are listed.
    c.members.push({ name: p.name, sig: ways.map((x) => signature(x, p.name, t)).join('  or  '), doc, ...(calls.length ? { more: kind.name.text } : {}), ...(sym.name === 'Game' ? { file: at(m) } : {}) })
    if (doc || ts.isInterfaceDeclaration(d) || sym.name === 'Game') { reach(t); for (const x of p.declarations) if (mine(x)) { named(x.type); x.parameters?.forEach((q) => named(q.type)) } }
  }
  c.members.sort((a, b) => a.name < b.name ? -1 : 1)
}
const clash = []
for (const sf of program.getSourceFiles()) {
  if (!files.includes(path.resolve(sf.fileName))) continue
  const visit = (n) => {
    if (ts.isInterfaceDeclaration(n) && isWanted(n.name.text) && n.parent === sf) { const at = path.relative(ROOT, sf.fileName), was = owner.get(n.name.text); if (was && was !== at) twice.push(`${n.name.text} is declared in ${was} and in ${at}`); owner.set(n.name.text, at) }
    if (ts.isInterfaceDeclaration(n) && isWanted(n.name.text)) { const sym = ck.getSymbolAtLocation(n.name); collect(ck.getDeclaredTypeOfSymbol(sym), n.name.text) }
    if (ts.isModuleDeclaration(n) && n.body) ts.forEachChild(n.body, visit)
  }
  ts.forEachChild(sf, visit)
}
const source = (f) => program.getSourceFile(path.join(ROOT, f)), index = ck.getExportsOfModule(ck.getSymbolAtLocation(source('engine/index.ts')))
for (const [f, names] of [['engine/game.ts', ['Game', 'GameConfig', 'Plugin']], ['engine/test.d.ts', ['Pilot']], ['engine/render/pipeline.ts', ['Pipeline', 'Quality']]]) for (const s of ck.getExportsOfModule(ck.getSymbolAtLocation(source(f)))) if (names.includes(s.name)) reach(ck.getDeclaredTypeOfSymbol(s))
for (const s of index) { const r = s.flags & ts.SymbolFlags.Alias ? ck.getAliasedSymbol(s) : s; if (r.flags & (ts.SymbolFlags.Class | ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias)) reach(ck.getDeclaredTypeOfSymbol(r)) }
for (const o of Object.keys(schemas)) { const d = [...program.getSourceFiles()].length && wanted.get(o); if (d) for (const p of d.getProperties()) { const v = p.valueDeclaration ?? p.declarations?.[0]; if (v) { reach(ck.getTypeOfSymbolAtLocation(p, v)); named(v.type) } } }
while (queue.length) describe(...queue.shift())
// Members without a comment whose type is a part nobody can look up say nothing to a game.
const own = new Set(files.flatMap((f) => source(path.relative(ROOT, f)).statements.filter((n) => ts.isClassDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)).map((n) => n.name?.text))), told = (n) => n in api.classes || n in api.options || n in api.types
for (const c of Object.values(api.classes)) c.members = c.members.filter((m) => m.doc || ![...m.sig.matchAll(/\b[A-Z]\w*\b/g)].some(([n]) => own.has(n) && !told(n)))
// What a game can import besides types: import { vec, clamp } from 'geco'
for (const s of index) { const r = s.flags & ts.SymbolFlags.Alias ? ck.getAliasedSymbol(s) : s, d = r.valueDeclaration; if (!mine(d) || !(ts.isFunctionDeclaration(d) || ts.isVariableDeclaration(d)) || /Plugin$/.test(s.name)) continue; api.exports[s.name] = { sig: ts.isFunctionDeclaration(d) ? signatureOf(d, s.name) : `${s.name}: ${nameOf(ck.getTypeOfSymbolAtLocation(r, d), d).slice(0, 200)}`, doc: docOf(r) } }
function signatureOf(d, name) { const s = ck.getSignatureFromDeclaration(d); return `${name}(${d.parameters.map((p) => `${clean(p.name.getText())}${p.questionToken || p.initializer ? '?' : ''}: ${p.type ? written(p.type) : nameOf(ck.getTypeAtLocation(p), p)}`).join(', ')}): ${d.type ? written(d.type) : nameOf(s.getReturnType(), d)}` }
// Lists of options of inner parts that nothing a game can reach takes: PutOptions belongs to the walls of a level, not to model.put().
{ const used = JSON.stringify([api.classes, api.types, api.exports, Object.entries(api.options).map(([n, o]) => Object.values(o.props).map((p) => `${p.type} ${p.from === n ? '' : p.from ?? ''}`))]); const given = new Set(index.map((x) => x.name)); for (const [n, at] of owner) if (!given.has(n) && INNER.test(at.replace(/^engine\//, '')) && !new RegExp(`\\b${n}\\b`).test(used)) delete api.options[n] }
if (process.env.GECO_GEN_DEBUG) console.error('same names:', clash)
if (twice.length) { console.error(`Two parts of the engine use the same option name, so one would be checked with the other's rules:\n  ${twice.join('\n  ')}\n  Fix: rename one of each pair.`); process.exit(1) }
const sorted = Object.fromEntries(Object.entries(schemas).sort(([a], [b]) => a < b ? -1 : 1))
// Every game reads the first text when it starts. What an option is for is said only when one is wrong: that text waits until then. r: this is an angle.
const quoted = (x) => `'${JSON.stringify(x).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`, why = {}, bare = Object.fromEntries(Object.entries(sorted).map(([n, { props, ...x }]) => [n, { ...x, props: Object.fromEntries(Object.entries(props).map(([k, { d, ...p }]) => { if (d) (why[n] ??= {})[k] = d; return [k, d && /\bradians\b(?! per)/.test(d) ? { ...p, r: 1 } : p] })) }]))
const text = `// Written by tools/gen-schemas.mjs from the option interfaces. Do not edit: run npm run gen.\nexport const SCHEMAS: Record<string, any> = /* @__PURE__ */ JSON.parse(${quoted(bare)})\nlet why: Record<string, Record<string, string>> | undefined\n/** What an option is for. */\nexport const told = (type: string, key: string): string | undefined => (why ??= JSON.parse(${quoted(why)}) as NonNullable<typeof why>)[type]?.[key]\n`
const byName = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1)), says = await engineTexts().catch((e) => { console.error(e.message); process.exit(1) })
const made = Object.entries({ 'schemas.ts': text, 'api.json': JSON.stringify({ classes: byName(api.classes), options: byName(api.options), types: byName(api.types), exports: byName(api.exports) }, null, 1), 'lines.json': `{\n${Object.entries(says).map(([id, x]) => `${JSON.stringify(id)}: ${JSON.stringify(x)}`).join(',\n')}\n}\n` }).map(([f, t]) => [path.join(ROOT, 'engine/generated', f), t])
if (process.argv.includes('--check')) { if (made.some(([f, t]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== t)) { console.error('engine/generated is out of date.\n  Fix: npm run gen'); process.exit(1) } console.log('generated files are up to date') }
else { for (const [f, t] of made) fs.writeFileSync(f, t); console.log(`${Object.keys(sorted).length} option types, ${Object.keys(api.classes).length} classes, ${Object.keys(api.types).length} types, ${Object.keys(says).length} texts for players`) }
