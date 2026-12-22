// Reads every exported interface whose name ends in Options (and GameConfig, merged from all modules) and writes
// engine/generated/schemas.ts, which check() uses at run time, and engine/generated/api.json, which ./geco docs prints.
// Run it after changing an options interface: npm run gen
import ts from 'typescript5'
import fs from 'node:fs'
import path from 'node:path'
const ROOT = path.resolve(import.meta.dirname, '..')
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'generated' ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.ts') ? [path.join(d, e.name)] : [])
const files = walk(path.join(ROOT, 'engine'))
const program = ts.createProgram(files, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, strict: true, types: [], baseUrl: ROOT, typeRoots: [] })
const ck = program.getTypeChecker(), schemas = {}, api = { options: {}, methods: [], up: {} }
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
  const s = schemas[name] = { props: {} }, doc = type.symbol ? docOf(type.symbol) : ''; api.options[name] = { doc, props: {} }
  if (type.getStringIndexType()) s.open = 1
  for (const p of type.getProperties()) {
    const d = p.valueDeclaration ?? p.declarations?.[0]; if (!d || p.name.startsWith('_')) continue
    const t = ck.getTypeOfSymbolAtLocation(p, d), text = docOf(p), o = { t: spec(t, d) }
    if (p.flags & ts.SymbolFlags.Optional) o.o = 1
    if (text) o.d = text
    s.props[p.name] = o
    api.options[name].props[p.name] = { type: ck.typeToString(t, d, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope).replace(/ \| undefined/g, '').replace(/import\("[^"]+"\)\./g, ''), optional: !!o.o, doc: text }
  }
}
/** What calls give back: every member is listed, also those whose name says it all. */
const SHAPES = new Set(['Dungeon', 'City', 'Village', 'Arena', 'Building', 'LevelRoom', 'LevelCell', 'RayHit', 'TrackSpot', 'TrackNear', 'Standing', 'Hurt', 'HelpRow', 'WorldMap', 'SkyNow'])
/** Files whose classes are nobody's business outside them. */
const INNER = /creature-(grow|mesh|draw|pose|moves|walk)|char\/(anim|merge|ik|face)|audio\/(dsp|instruments|band|recipes)|render\/(pipeline|batch)|ui\/(style|themes|letters|motes|studio)|generated/
const seenM = new Set(), owner = new Map(), twice = []
for (const sf of program.getSourceFiles()) {
  if (!files.includes(path.resolve(sf.fileName))) continue
  const visit = (n) => {
    if (ts.isInterfaceDeclaration(n) && isWanted(n.name.text) && n.parent === sf) { const at = path.relative(ROOT, sf.fileName), was = owner.get(n.name.text); if (was && was !== at) twice.push(`${n.name.text} is declared in ${was} and in ${at}`); owner.set(n.name.text, at) }
    if (ts.isInterfaceDeclaration(n) && isWanted(n.name.text)) { const sym = ck.getSymbolAtLocation(n.name); collect(ck.getDeclaredTypeOfSymbol(sym), n.name.text) }
    if (ts.isModuleDeclaration(n) && n.body) ts.forEachChild(n.body, visit)
    const open = (n.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword) || n.name?.text === 'Game' || ts.isModuleBlock(n.parent)
    if ((ts.isInterfaceDeclaration(n) || ts.isClassDeclaration(n)) && n.name && open && !isWanted(n.name.text) && !INNER.test(path.relative(ROOT, sf.fileName)) && !/^(Plugin|View|Quality|Baked|Rig|Part|Slot|Cell|Kind|Raw|Def|SkinSpec)$/.test(n.name.text)) {
      const up = n.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression.getText(sf); if (up) api.up[n.name.text] = up
      for (const m of n.members) {
        if (!m.name || ts.getCombinedModifierFlags(m) & ts.ModifierFlags.Private) continue
        const nm = m.name.getText(sf); if (nm.startsWith('_') || nm.startsWith('#')) continue
        const sym = ck.getSymbolAtLocation(m.name); if (!sym) continue; const doc = docOf(sym) || (/\/\*\*([^*]*(?:\*(?!\/)[^*]*)*)\*\/\s*(?:readonly\s+)?$/.exec(sf.text.slice(m.pos, m.getStart(sf)))?.[1] ?? '').replace(/\s+/g, ' ').trim(); if ((!doc && !(['Maker', 'Piece'].includes(n.name.text) && ts.isMethodDeclaration(m)) && !(ts.isInterfaceDeclaration(n) && SHAPES.has(n.name.text))) || /@internal/.test(m.getFullText(sf).split('*/')[0])) continue
        const key = `${n.name.text}.${nm}`; if (seenM.has(key)) continue; seenM.add(key)
        const sig = ts.isMethodDeclaration(m) || ts.isMethodSignature(m) ? `${nm}(${m.parameters.map((p) => p.name.getText(sf) + (p.questionToken || p.initializer ? '?' : '') + (p.type ? ': ' + p.type.getText(sf) : p.initializer ? '' : '')).join(', ')})${m.type ? ': ' + m.type.getText(sf) : ''}` : `${nm}${m.type ? ': ' + m.type.getText(sf) : ''}`
        api.methods.push({ on: n.name.text, name: nm, sig: sig.replace(/\s+/g, ' '), doc, file: path.relative(ROOT, sf.fileName) })
      }
    }
  }
  ts.forEachChild(sf, visit)
}
if (twice.length) { console.error(`Two parts of the engine use the same option name, so one would be checked with the other's rules:\n  ${twice.join('\n  ')}\n  Fix: rename one of each pair.`); process.exit(1) }
const sorted = Object.fromEntries(Object.entries(schemas).sort(([a], [b]) => a < b ? -1 : 1))
const text = `// Written by tools/gen-schemas.mjs from the option interfaces. Do not edit: run npm run gen.\nexport const SCHEMAS: Record<string, any> = ${JSON.stringify(sorted)}\n`
const out = path.join(ROOT, 'engine/generated/schemas.ts'), apiOut = path.join(ROOT, 'engine/generated/api.json'), apiText = JSON.stringify({ up: api.up, options: Object.fromEntries(Object.entries(api.options).sort(([a], [b]) => a < b ? -1 : 1)), methods: api.methods.sort((a, b) => a.on === b.on ? (a.name < b.name ? -1 : 1) : a.on < b.on ? -1 : 1) }, null, 1)
if (process.argv.includes('--check')) { const same = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text && fs.existsSync(apiOut) && fs.readFileSync(apiOut, 'utf8') === apiText; if (!same) { console.error('engine/generated is out of date.\n  Fix: npm run gen'); process.exit(1) } console.log('generated files are up to date') }
else { fs.writeFileSync(out, text); fs.writeFileSync(apiOut, apiText); console.log(`${Object.keys(sorted).length} option types, ${api.methods.length} documented members`) }
