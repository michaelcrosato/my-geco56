// Every class name of the engine begins with ui- or geco-, so that no rule of ours hits the HTML of a game, and none of theirs hits ours.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript5'
import { ROOT } from '../tools/build.mjs'

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? e.name === 'generated' ? [] : walk(path.join(d, e.name)) : e.name.endsWith('.ts') && !e.name.endsWith('.d.ts') ? [path.join(d, e.name)] : [])
const OURS = /^(ui|geco)-/

test('class names of the engine all begin with ui- or geco-, in styles, in markup and in code', () => {
  const bad = []
  for (const file of walk(path.join(ROOT, 'engine'))) {
    const text = fs.readFileSync(file, 'utf8'); if (/engine.(world|fx|gpu|audio)./.test(file) || !/engine.(ui|input)./.test(file) && !/classList|className|class="|'style'/.test(text)) continue // shaders look much like style sheets
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true), at = (n) => `${path.relative(ROOT, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`
    const words = (n, s) => { for (const c of s.split(/\s+/)) if (c && !OURS.test(c) && !c.includes('\u0001')) bad.push(`${at(n)} ${c}`) }
    const visit = (n) => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) {
        const s = ts.isTemplateExpression(n) ? [n.head, ...n.templateSpans.map((x) => x.literal)].map((x) => x.text).join('\u0001') : n.text
        // A style sheet: what stands before each { is a selector.
        if (/[.#][\w-]+[^{};]*\{[^{}]*:[^{}]*\}/.test(s) && !/\b[gt]\.\w+|=>|Example:|Fix:/.test(s)) for (const [, sel] of s.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{};]+)\{[^{}]*/g)) if (!/^\s*@/.test(sel)) for (const [, c] of sel.matchAll(/\.([a-zA-Z][\w-]*)/g)) if (!OURS.test(c)) bad.push(`${at(n)} .${c}`)
        for (const [, c] of s.matchAll(/class="([^"]*)"/g)) words(n, c.replace(/[\w-]*\u0001[\w-]*/g, ' '))
      }
      // A selector given to querySelector, or to a short name for it.
      if (ts.isCallExpression(n)) for (const a of n.arguments) if (ts.isStringLiteral(a) && /^(:scope>)?\.[a-z][\w-]*([\s>.,:()\w-]*)$/i.test(a.text) && !/\.\./.test(a.text)) for (const [, c] of a.text.matchAll(/\.([a-z][\w-]*)/gi)) if (!OURS.test(c)) bad.push(`${at(a)} '${a.text}'`)
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.expression.getText().endsWith('classList')) for (const a of n.arguments) if (ts.isStringLiteral(a)) words(a, a.text)
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left) && n.left.name.text === 'className' && ts.isStringLiteral(n.right)) words(n.right, n.right.text)
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  assert.deepEqual([...new Set(bad)], [], 'give them the prefix ui-')
})

test('no kit styles what others wear: each of its rules names a class that is found nowhere else in the engine', () => {
  const wears = new Map(), sheets = [], home = (f) => { const [top, kit, more] = path.relative(path.join(ROOT, 'engine'), f).split(path.sep); return more ? `${top}/${kit}/` : `${top}/${kit}` }
  for (const file of walk(path.join(ROOT, 'engine'))) {
    const text = fs.readFileSync(file, 'utf8'); if (!/\b(ui|geco)-/.test(text)) continue; const wear = (s) => { for (const c of s.split(/\s+/)) if (OURS.test(c) && !c.includes('\u0001')) wears.set(c, (wears.get(c) ?? new Set()).add(home(file))) }
    const visit = (n) => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) {
        const s = ts.isTemplateExpression(n) ? [n.head, ...n.templateSpans.map((x) => x.literal)].map((x) => x.text).join('\u0001') : n.text
        for (const [, c] of s.matchAll(/class="([^"]*)"/g)) wear(c); if (/^[\w\s\u0001-]+$/.test(s) && !(ts.isCallExpression(n.parent) && n.parent.expression.getText() === 'styles')) wear(s)
        if (/engine.(kit|net)./.test(file) && /[.#][\w-]+[^{};]*\{[^{}]*:[^{}]*\}/.test(s) && !/=>|Example:|Fix:/.test(s)) sheets.push([file, s.replace(/\/\*[^]*?\*\//g, '')])
      }
      ts.forEachChild(n, visit)
    }
    visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true))
  }
  // What two parts show together on purpose: the menu with its cards and their headings, papers, the moments of a race.
  const shared = /^\.ui-(cards?|hubwait|paper|rc)\b|^\.ui-short \.ui-hubwait\b|^\.geco-blows\b/
  const bad = []; for (const [file, css] of sheets) for (const [, all] of css.matchAll(/([^{};]+)\{[^{}]*/g)) if (!/^\s*@/.test(all)) for (const sel of all.split(/,(?![^(]*\))/)) {
    const names = [...sel.matchAll(/\.((?:ui|geco)-[\w-]+)/g)].map(([, c]) => c); if (names.length && !shared.test(sel.trim()) && !names.some((c) => [...(wears.get(c) ?? [])].every((h) => h === home(file)))) bad.push(`${path.relative(ROOT, file)}: ${sel.trim()}, worn in ${[...new Set(names.flatMap((c) => [...wears.get(c)]))].filter((h) => h !== home(file)).join(' ')}`)
  }
  assert.ok(sheets.length > 15, `${sheets.length} style sheets`); assert.deepEqual([...new Set(bad)], [], 'begin them with a class of your own')
})
