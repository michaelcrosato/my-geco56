// The page around a game: its head, the screen that shows while it loads, and what the game adds to both, in game({ page, loading }) and in its folder page/. Never a tag twice.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, TARGET, UsageError } from './build.mjs'
import { esbuild } from './bundle.mjs'
import { headFor } from './hub.mjs'
import { closest } from './words.mjs'

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
/** JSON that may stand inside a script. */
export const block = (v) => JSON.stringify(v).replace(/</g, '\\u003c')
const safe = (code) => code.replace(/<\/script/gi, '<\\/script'), read = (f) => fs.readFileSync(f, 'utf8'), near = (f) => path.relative(process.cwd(), f)

// ---- the head ----
const attrs = (tag) => Object.fromEntries([...tag.replace(/^<\w+/, '').matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '']))
/** What a tag says. Two that say the same cannot both stand. */
function keyOf(tag) {
  const a = attrs(/^<[^>]*>/.exec(tag)[0]), name = /^<(\w+)/.exec(tag)[1].toLowerCase()
  if (name === 'title' || name === 'base') return name
  if (name === 'meta') return 'charset' in a ? 'charset' : `meta ${(a.name ?? a.property ?? a['http-equiv'] ?? '').toLowerCase()}${a.media ? ' ' + a.media : ''}`
  if (name === 'link' && /\bicon\b|canonical|manifest/i.test(a.rel)) return `link ${/apple/i.test(a.rel) ? 'touch icon' : /icon/i.test(a.rel) ? 'icon' : a.rel.toLowerCase()}`
  if (a.id) return `#${a.id}`
}
/** Tags that mean something only once: the others, such as those of a list, may be repeated by whoever writes them. */
const ONCE = /^(title|base|charset|meta (description|viewport|theme-color|author)|link icon)$/
export class Head {
  /** Scripts that run before everything else on the page. */ first = []; warnings = []
  /** A script of a catalogue that every tag has to stand behind, and then the scripts of first too. */ client = ''
  #tags = []; #rest = []
  /** Adds tags, styles, scripts and blocks of data. A tag takes the place of one that said the same before. from: who writes them, for messages. */
  add(html, from = 'the build') {
    const bare = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<!doctype[^>]*>|<\/?(html|head)\b[^>]*>/gi, ''), found = [...bare.matchAll(/<(title|style|script|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<(?:meta|link|base)\b[^>]*>/gi)].map((m) => m[0]), left = found.reduce((s, x) => s.replace(x, ' '), bare).trim()
    if (left) throw new UsageError(`${from} holds something that is not for a head: ${left.slice(0, 80)}`, 'Only title, meta, link, style and script. What is to be seen goes into page/load.html (while the game loads) or page/end.html.')
    const own = found.map((html) => ({ html, key: keyOf(html) })).filter((x) => x.key !== 'charset'), said = new Set(own.map((x) => x.key).filter(Boolean)), old = new Map()
    for (const k of said) if (ONCE.test(k) && own.filter((x) => x.key === k).length > 1) this.warnings.push(`${from} has ${k.replace(/^(meta|link) /, '')} twice; the last one counts.`)
    for (const list of [this.#tags, this.#rest]) list.forEach((x, i) => { if (said.has(x.key)) { if (!old.has(x.key)) old.set(x.key, [list, i]); list[i] = undefined } })
    own.forEach((x, i) => {
      const list = /^<(title|meta|base|link(?![^>]*stylesheet))/i.test(x.html) ? this.#tags : this.#rest, at = old.get(x.key); if (list.some((y) => y?.html === x.html) || ONCE.test(x.key) && own.slice(i + 1).some((y) => y.key === x.key)) return
      if (at?.[0] === list) { list[at[1]] = x; old.delete(x.key) } else list.push(x)
    }); this.#tags = this.#tags.filter(Boolean); this.#rest = this.#rest.filter(Boolean); return this
  }
  /** A <meta> by its name. A list writes one for each entry, false takes it out. */
  meta(name, value, from) {
    if (value === false) { this.#tags = this.#tags.filter((x) => x.key !== `meta ${name.toLowerCase()}`); return this }
    return this.add([value].flat().map((v) => `<meta ${/^(og|article|fb):/.test(name) ? 'property' : 'name'}="${esc(name)}" content="${esc(v)}">`).join(''), from)
  }
  /** First of all what has to run first, then every tag, then data, styles and other scripts: the order that catalogues ask for. */
  toString() { const tags = this.#tags.map((x) => x.html), rest = this.#rest.map((x) => x.html); return ['<meta charset="utf-8">', ...(this.client ? [this.client, ...tags, ...this.first] : [...this.first, ...tags]), ...rest].join('\n') }
}

// ---- files beside it ----
const MIME = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', mp3: 'audio/mpeg', mp4: 'video/mp4', webm: 'video/webm' }
const picture = (f) => { const ext = path.extname(f).slice(1).toLowerCase(); if (!MIME[ext]) throw new UsageError(`${near(f)} cannot stand in a page.`, `Kinds that can: ${Object.keys(MIME).join(', ')}.`); return ext === 'svg' ? drawn(read(f)) : `data:${MIME[ext]};base64,${fs.readFileSync(f).toString('base64')}` }
/** An <svg> as an address. */
const drawn = (svg) => `data:image/svg+xml,${(/\sxmlns=/.test(svg) ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')).trim().replace(/\s+/g, ' ').replace(/"/g, "'").replace(/[%#<>{}|\\^`]/g, encodeURIComponent)}`
/** A script of the page. TypeScript and imports are put together; anything else goes in as it is, letter by letter. */
async function script(file) {
  const text = read(file); if (/\.[cm]?jsx?$/.test(file) && !/^\s*(import|export)\b/m.test(text)) return safe(text)
  const early = { name: 'early', setup(b) { b.onResolve({ filter: /^geco(\/.*)?$/ }, (a) => a.kind === 'entry-point' ? undefined : { errors: [{ text: `${near(a.importer)} runs before the engine is there, so it cannot import from '${a.path}'` }] }) } }
  try { const out = await esbuild({ entryPoints: [file], bundle: true, write: false, minify: true, format: 'iife', target: TARGET, charset: 'utf8', logLevel: 'silent', legalComments: 'none', plugins: [early] }); return safe(out.outputFiles[0].text.trim()) } catch (e) { const x = e.errors?.[0]; throw new UsageError(`${near(file)} does not build: ${x?.text ?? e.message}${x?.location ? ` (line ${x.location.line})` : ''}`, 'Correct it, or do the same in main.ts.') }
}
/** Takes scripts, styles and pictures that a piece of HTML names into it: the finished file stands alone. */
async function whole(html, file, dir, warnings) {
  const from = near(file), find = (name) => { for (const d of [path.dirname(file), dir]) { const f = path.resolve(d, decodeURI(name).replace(/[?#].*$/, '')); if (fs.existsSync(f)) return f } throw new UsageError(`${from} names ${name}, which is neither beside it nor in the game's folder.`, 'Put the file there, or correct the name.') }
  const far = (u) => { if (/^(https?:)?\/\//.test(u)) { warnings.push(`${from} loads ${u.slice(0, 80)} from the network: without one, and on sites that forbid it, that part is missing. Save the file in page/ and name it there.`); return true } return !u || /^(data|blob|about|#|\{)/i.test(u) }
  const css = (text, at) => text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (all, _q, u) => far(u) ? all : `url("${picture(at(u))}")`), jobs = []
  const out = html.replace(/<script\b([^>]*?)\ssrc=(["'])([^"']+)\2([^>]*)>\s*<\/script>/gi, (all, a, _q, u, b) => { if (far(u)) return all; jobs.push([`\u0000${jobs.length}\u0000`, script(find(u)).then((c) => `<script${(a + b).replace(/\s(type=(["'])module\2|defer|async)/gi, '')}>${c}</script>`)]); return jobs.at(-1)[0] })
    .replace(/<link\b[^>]*rel=["']?stylesheet[^>]*>/gi, (all) => { const u = attrs(all).href ?? ''; if (far(u)) return all; const f = find(u); return `<style>${css(read(f), (x) => { const g = path.resolve(path.dirname(f), x); return fs.existsSync(g) ? g : find(x) })}</style>` })
    .replace(/<(img|source|video|audio|image|link|input)\b[^>]*>/gi, (all) => all.replace(/\s(src|href|poster)=(["'])([^"']+)\2/gi, (x, k, q, u) => /^<link/i.test(all) && !/icon/i.test(all) || far(u) ? x : ` ${k}=${q}${picture(find(u))}${q}`))
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, a, text, z) => a + css(text, find) + z)
  let done = out; for (const [mark, job] of jobs) { const made = await job; done = done.replace(mark, () => made) } return done
}

// ---- how it looks ----
let painted
/** Colours and title font of the loading screen: those of the game's theme. */
async function look(config) {
  painted ??= esbuild({ stdin: { contents: "export { THEMES } from './ui/themes'; export { LOOKS } from './render/looks'", resolveDir: path.join(ROOT, 'engine'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'node20', logLevel: 'silent' }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')))
  const { THEMES, LOOKS } = await painted, own = typeof config.theme === 'object' && config.theme || { base: config.theme }, T = THEMES[own.base] ?? THEMES[LOOKS[config.look]?.ui] ?? THEMES.clean
  const is = (c) => /^#[0-9a-f]{6}$/i.test(c ?? '') && c, rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''), accent = rgb(is(own.accent) || T.accent), shade = T.shade.split(',').map(Number)
  let bar = accent; while (bar[0] * 0.3 + bar[1] * 0.59 + bar[2] * 0.11 < 130) bar = mix(bar, [255, 244, 220], 0.18)
  const edge = mix(shade, [0, 0, 0], 0.35), glow = mix(mix(shade, accent, 0.07), [255, 255, 255], 0.12); return { font: own.title ?? T.title, ink: is(own.hud) || T.hud, bar: hex(bar), edge: hex(edge), glow: hex(glow), back: `radial-gradient(120% 90% at 50% 38%,${hex(glow)},${hex(edge)} 78%)`, weight: T.weight }
}
/** The sign in the browser's tab. */
function iconOf(icon, { dir, catalog, L, title }) {
  const plate = (inside) => drawn(`<svg viewBox="0 0 64 64"><defs><radialGradient id="a" cy=".35" r=".8"><stop stop-color="${L.glow}"/><stop offset="1" stop-color="${L.edge}"/></radialGradient></defs><rect width="64" height="64" rx="14" fill="url(#a)"/>${inside}</svg>`)
  if (icon === undefined) { const f = Object.keys(MIME).map((x) => path.join(dir, 'page', `icon.${x}`)).find((x) => fs.existsSync(x)); if (f) return picture(f); const letter = [...title.replace(/^(the|an?)\s+(?=\S)/i, '')].find((c) => /[\p{L}\p{N}]/u.test(c)) ?? '•'; return plate(`<text x="32" y="47" text-anchor="middle" font-family="system-ui,sans-serif" font-size="42" font-weight="800" fill="${L.bar}">${esc(letter.toUpperCase())}</text>`) }
  if (/^\s*</.test(icon)) return drawn(icon)
  if (/\.\w+$/.test(icon)) { const f = path.join(dir, icon); if (!fs.existsSync(f)) throw new UsageError(`page.icon is ${icon}, and there is no such file in the game's folder.`, "Give a path from there, such as 'page/icon.png', the name of a library icon, or an <svg>."); return picture(f) }
  const i = Object.hasOwn(catalog.icons, icon) && catalog.icons[icon]; if (!i) throw new UsageError(`page.icon: there is no icon called "${icon}".`, `${closest(icon, Object.keys(catalog.icons)).map((n) => `Did you mean "${n}"? `).slice(0, 1).join('')}Search with: ./geco find icon ${icon.replace(/_/g, ' ')}. Or give an <svg>, or a picture such as 'page/icon.png'.`)
  const [x, y, w, h] = (i.v ?? '0 0 512 512').split(' ').map(Number), k = 40 / Math.max(w, h); return plate(`<path transform="translate(${32 - w * k / 2} ${32 - h * k / 2}) scale(${k.toFixed(5)}) translate(${-x} ${-y})" fill="${L.bar}" d="${i.d}"/>`)
}

// ---- the page ----
const PARTS = ['head.html', 'load.html', 'end.html']
const programs = {}
/** The program of the loading screen, and the styles of the page. lists: the page lists its texts, so that the screen may be in another language too; without them it is a third smaller. */
const engine = (lists) => programs[lists] ??= Promise.all(['ts', 'css'].map((x) => esbuild({ entryPoints: [path.join(ROOT, `engine/core/first.${x}`)], bundle: true, write: false, minify: true, format: 'iife', target: TARGET, charset: 'utf8', logLevel: 'silent', define: { LINES: String(lists) } }).then((r) => safe(r.outputFiles[0].text.trim()))))
/**
 * Everything of the page but the game: { head, load (the element in #geco, with its program behind it), end, title, L, warnings }. bytes(n) has to be told how large all is that the game needs to begin.
 * config: what the game gives to game(), as far as it is known: title, theme, look, page, loading. raw: the same with its functions; uses: what of a DualSense it reads by itself.
 * texts: the blocks with its lines and their translations, where it has any (lines.mjs).
 */
export async function pageOf({ dir, name }, config, catalog, { texts = '', raw = config, uses = [] } = {}) {
  const warnings = [], P = config.page ?? {}, S = config.loading ?? {}, at = path.join(dir, 'page'), files = fs.existsSync(at) ? fs.readdirSync(at) : [], title = String(config.title ?? name), L = await look(config), [code, css] = await engine(!!texts), head = new Head(), hub = await headFor(raw, uses)
  for (const f of files) if (/\.html?$/i.test(f) && !PARTS.includes(f)) warnings.push(`page/${f} is not used. The names are ${PARTS.join(', ')} and first.js.${closest(f, PARTS)[0] ? ` Did you mean ${closest(f, PARTS)[0]}?` : ''}`)
  const part = async (f) => files.includes(f) ? whole(read(path.join(at, f)), path.join(at, f), dir, warnings) : ''
  if (P.color !== undefined && !/^#[0-9a-f]{6}$/i.test(P.color)) throw new UsageError(`page.color is "${P.color}".`, 'Write it as #rrggbb, for example #1f6f8b.')
  if (P.lang !== undefined && !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(P.lang)) throw new UsageError(`page.lang is "${P.lang}".`, "Use the code of a language: 'en', 'de', 'pt-BR'.")
  head.add(`<title>${esc(title)}</title><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><meta name="theme-color" content="${P.color ?? L.edge}"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`)
  if (P.about) head.meta('description', P.about); head.add(`<link rel="icon" href="${iconOf(config.hub?.icon ?? P.icon, { dir, catalog, L, title })}">`)
  if (hub) { head.add(`<title>${esc(hub.title)}</title>`); for (const [k, v] of hub.tags) head.meta(k, v); if (hub.first) { head.client = `<script>${safe(hub.first)}</script>`; head.first.push(`<script>${safe(hub.join)}</script>`) } warnings.push(...hub.warnings) }
  for (const [k, v] of Object.entries(P.meta ?? {})) head.meta(k, v, 'page.meta')
  head.add(`<style>:root{--load-ink:${L.ink};--load-bar:${L.bar};--load-edge:${L.edge};--load-back:${L.back};--load-weight:${L.weight}}${css}${S.css ? '\n' + S.css : ''}</style>`)
  for (const f of files.filter((f) => /^first\.[cm]?[jt]s$/.test(f))) head.first.push(`<script>${await script(path.join(at, f))}</script>`)
  head.add(texts).add(await part('head.html'), 'page/head.html')
  const own = await part('load.html'), logo = S.logo && (/^\s*</.test(S.logo) ? S.logo : `<img alt="" src="${picture(fs.existsSync(path.join(dir, S.logo)) ? path.join(dir, S.logo) : (() => { throw new UsageError(`loading.logo is ${S.logo}, and there is no such file in the game's folder.`, "Give a path from there, such as 'page/logo.png', or an <svg>.") })())}">`)
  if (own && S.logo) warnings.push('loading.logo is not shown, because page/load.html takes the place of the whole screen.'); if (own && !/data-load|geco-loading|--load\b/.test(own)) warnings.push('page/load.html does not show how far the game is. Give an element data-load="bar" (it grows from nothing to its full width), "words", "more", "percent" or "step", or listen for geco-loading on #geco.')
  const screen = own || `<main>${logo ? `<div class="geco-logo" role="img" aria-label="${esc(title)}">${logo}</div>` : `<h1 data-load="title">${esc(title)}</h1>`}
<div class="geco-load-bar" role="progressbar" aria-label="${esc(title)}" aria-valuemin="0" aria-valuemax="100"><b data-load="bar"></b></div>
<div class="geco-load-now"><span data-load="step" aria-hidden="true"></span><span><span data-load="words" role="status"></span> <small data-load="more" aria-hidden="true"></small></span><span data-load="percent" aria-hidden="true"></span></div>
<p class="geco-load-note" data-load="note" role="status"></p></main><footer data-load="tip"></footer>`
  const load = (bytes) => `<div id="geco-load"${own ? '' : ' class="geco-first"'} data-font="${esc(L.font)}">${screen}</div></div>\n<script>window.__gecoLoad=${block({ title, bytes, words: S.words, tips: S.tips })};${code}</script>`
  warnings.push(...head.warnings); return { head, load, end: await part('end.html'), lang: P.lang ?? 'en', title, L, hub, warnings }
}
/** For a page to run: which texts in an element leave the window, or stand on others. */
export const untidy = (sel) => {
  const all = [], bad = new Set()
  for (const e of document.querySelectorAll(`${sel}, ${sel} *`)) for (const n of e.childNodes) {
    if (n.nodeType !== 3 || !n.data.trim() || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) if (b.width > 1) all.push({ n, b, text: `"${n.data.trim().slice(0, 60)}"` })
  }
  all.forEach(({ n, b, text }, i) => {
    if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) bad.add(`the text ${text} leaves the window`)
    for (const o of all.slice(i + 1)) if (o.n !== n && Math.min(b.right, o.b.right) - Math.max(b.left, o.b.left) > 2 && Math.min(b.bottom, o.b.bottom) - Math.max(b.top, o.b.top) > 0.3 * Math.min(b.height, o.b.height)) bad.add(`the texts ${text} and ${o.text} stand on each other`)
  }); return [...bad]
}
/** Pictures of the loading screen, halfway through the file, for ./geco tour; bad: what is wrong with its texts. */
export async function loadingShots(b, devices, query = '') {
  const { DEVICES, browser, patience } = await import('./browser.mjs'), { pathToFileURL } = await import('node:url'), out = []
  for (const device of devices) {
    const d = DEVICES[device], ctx = await (await browser()).newContext({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: d.dpr ?? 1, hasTouch: !!d.touch, isMobile: !!d.touch, userAgent: d.ua })
    try {
      const page = await ctx.newPage(); page.setDefaultTimeout(await patience(60000)); await page.addInitScript(() => { window.__GECO_TOOL = { still: true } }); await page.goto(pathToFileURL(b.file).href + query, { waitUntil: 'load' })
      await page.evaluate(async () => { const el = document.getElementById('geco-load'), k = `font:${el?.dataset.font}`, m = JSON.parse(document.getElementById('geco-manifest').textContent)[k], s = document.querySelector(`template[data-asset="${k}"]`); if (m && s) { const f = new FontFace(m.family ?? el.dataset.font, Uint8Array.from(atob(s.content.textContent), (c) => c.charCodeAt(0)), { weight: m.weight ?? '400' }); document.fonts.add(await f.load()); __gecoLoad.font(f.family) } await new Promise((r) => setTimeout(r, 700)) })
      out.push({ png: await page.screenshot(), label: `${devices.length > 1 ? device + ' ' : ''}loading`, bad: await page.evaluate(untidy, '#geco-load') })
    } finally { await ctx.close() }
  } return out
}
