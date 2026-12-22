// Cuts the library's fonts down to what a game needs (Latin, punctuation, arrows) and lists them in assets/catalog/type.json.
// Needs uv (https://docs.astral.sh/uv). Run: node pipeline/fonts.mjs [source folder] [assets folder]
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const ROOT = path.resolve(import.meta.dirname, '..'), SRC = path.resolve(process.argv[2] ?? path.join(ROOT, '.cache/src/misc')), OUT = path.resolve(process.argv[3] ?? path.join(ROOT, 'assets'))
// name: [folder, file, limits for variable axes, weight, words to find it by]
const FONTS = {
  alegreya: ['alegreya', 'Alegreya[wght].ttf', 'wght=400:900', '400 900', 'serif book story body text warm literary fantasy'],
  archivo: ['archivo', 'Archivo[wdth,wght].ttf', 'wdth=100 wght=400:900', '400 900', 'sans grotesque body text neutral sport'],
  archivo_wide: ['archivo', 'Archivo[wdth,wght].ttf', 'wdth=125 wght=600:900', '600 900', 'sans wide title sport racing modern bold', { family: 'Archivo Wide' }],
  archivo_italic: ['archivo', 'Archivo-Italic[wdth,wght].ttf', 'wdth=112 wght=600:900', '600 900', 'sans italic title sport racing speed', { family: 'Archivo Slant', italic: 1 }],
  baloo: ['baloo2', 'Baloo2[wght].ttf', '', '400 800', 'round friendly body text casual kids candy'],
  bangers: ['bangers', 'Bangers-Regular.ttf', '', '400', 'comic title loud hero action capitals'],
  barlow_condensed: ['barlowcondensed', 'BarlowCondensed-SemiBold.ttf', '', '600', 'sans condensed body text labels cinematic sport'],
  barlow_condensed_black: ['barlowcondensed', 'BarlowCondensed-BlackItalic.ttf', '', '900', 'sans condensed italic title sport racing', { italic: 1 }],
  big_shoulders_stencil: ['bigshouldersstencil', 'BigShouldersStencil[opsz,wght].ttf', 'opsz=72 wght=400:900', '400 900', 'stencil condensed title industrial military tech'],
  black_ops: ['blackopsone', 'BlackOpsOne-Regular.ttf', '', '400', 'stencil title military shooter'],
  bungee: ['bungee', 'Bungee-Regular.ttf', '', '400', 'title block sign arcade city'],
  caveat: ['caveat', 'Caveat[wght].ttf', '', '400 700', 'handwriting notes letter diary', { plain: 1 }],
  cinzel: ['cinzel', 'Cinzel[wght].ttf', '', '400 900', 'title roman epic cinematic fantasy capitals'],
  cormorant: ['cormorant', 'Cormorant[wght].ttf', '', '300 700', 'serif elegant thin title quiet mystery'],
  creepster: ['creepster', 'Creepster-Regular.ttf', '', '400', 'title horror halloween spooky fun'],
  fredoka: ['fredoka', 'Fredoka[wdth,wght].ttf', 'wdth=100', '300 700', 'round soft title body friendly kids casual'],
  grenze_gotisch: ['grenzegotisch', 'GrenzeGotisch[wght].ttf', 'wght=400:900', '400 900', 'title storybook medieval fantasy gothic tale'],
  inter: ['inter', 'Inter[opsz,wght].ttf', 'opsz=20 wght=400:900', '400 900', 'sans body text neutral interface'],
  jersey: ['jersey10', 'Jersey10-Regular.ttf', '', '400', 'pixel retro condensed body title', { family: 'Jersey 10' }],
  jetbrains_mono: ['jetbrainsmono', 'JetBrainsMono[wght].ttf', '', '100 800', 'monospace code terminal tech body text'],
  kanit: ['kanit', 'Kanit-Bold.ttf', '', '700', 'sans title sport modern bold'],
  kanit_italic: ['kanit', 'Kanit-BlackItalic.ttf', '', '900', 'sans italic title sport racing loud', { italic: 1 }],
  lilita: ['lilitaone', 'LilitaOne-Regular.ttf', '', '400', 'fat round title casual cartoon mobile'],
  limelight: ['limelight', 'Limelight-Regular.ttf', '', '400', 'title art deco noir cinema twenties'],
  luckiest_guy: ['luckiestguy', 'LuckiestGuy-Regular.ttf', '', '400', 'fat title cartoon capitals party'],
  medieval_sharp: ['medievalsharp', 'MedievalSharp.ttf', '', '400', 'medieval fantasy body title'],
  michroma: ['michroma', 'Michroma-Regular.ttf', '', '400', 'wide title scifi space tech'],
  monoton: ['monoton', 'Monoton-Regular.ttf', '', '400', 'title neon sign synthwave eighties disco'],
  nosifer: ['nosifer', 'Nosifer-Regular.ttf', '', '400', 'title blood horror dripping'],
  nunito: ['nunito', 'Nunito[wght].ttf', 'wght=400:900', '400 900', 'round sans body text soft calm'],
  orbitron: ['orbitron', 'Orbitron[wght].ttf', '', '400 900', 'title scifi arcade neon space'],
  outfit: ['outfit', 'Outfit[wght].ttf', '', '100 900', 'sans geometric title body clean modern'],
  oxanium: ['oxanium', 'Oxanium[wght].ttf', '', '200 800', 'body text scifi hud angular'],
  permanent_marker: ['permanentmarker', 'PermanentMarker-Regular.ttf', '', '400', 'marker handwriting title graffiti street'],
  pirata: ['pirataone', 'PirataOne-Regular.ttf', '', '400', 'title pirate gothic blackletter'],
  pixelify: ['pixelifysans', 'PixelifySans[wght].ttf', '', '400 700', 'pixel retro body text title'],
  playfair: ['playfairdisplay', 'PlayfairDisplay[wght].ttf', '', '400 900', 'serif elegant title body noir classic'],
  press_start: ['pressstart2p', 'PressStart2P-Regular.ttf', '', '400', 'pixel retro arcade title eight bit'],
  racing_sans: ['racingsansone', 'RacingSansOne-Regular.ttf', '', '400', 'title racing speed italic'],
  rajdhani: ['rajdhani', 'Rajdhani-Medium.ttf', '', '500', 'body text condensed tech neon hud'],
  rajdhani_bold: ['rajdhani', 'Rajdhani-Bold.ttf', '', '700', 'condensed tech neon hud labels'],
  reggae: ['reggaeone', 'ReggaeOne-Regular.ttf', '', '400', 'title brush manga samurai action'],
  rubik_glitch: ['rubikglitch', 'RubikGlitch-Regular.ttf', '', '400', 'title glitch broken cyberpunk horror'],
  rye: ['rye', 'Rye-Regular.ttf', '', '400', 'title western saloon wanted cowboy'],
  sancreek: ['sancreek', 'Sancreek-Regular.ttf', '', '400', 'title western circus ornate'],
  shantell: ['shantellsans', 'ShantellSans[BNCE,INFM,SPAC,wght].ttf', 'BNCE=0 INFM=0 SPAC=0', '300 800', 'handwritten marker comic craft body text', { plain: 1 }],
  special_elite: ['specialelite', 'SpecialElite-Regular.ttf', '', '400', 'typewriter horror case file letter body title'],
  tektur: ['tektur', 'Tektur[wdth,wght].ttf', 'wdth=100', '400 900', 'title tech angular robot scifi'],
  titan_one: ['titanone', 'TitanOne-Regular.ttf', '', '400', 'fat round title candy cartoon'],
  uncial_antiqua: ['uncialantiqua', 'UncialAntiqua-Regular.ttf', '', '400', 'title celtic fairy tale fantasy'],
  vt323: ['vt323', 'VT323-Regular.ttf', '', '400', 'terminal pixel monospace retro body text'],
}
const CHARS = 'U+0020-007E,U+00A0-017F,U+0192,U+0218-021B,U+02C6,U+02DA,U+02DC,U+1E9E,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+2030,U+2032,U+2033,U+2039,U+203A,U+2044,U+20AC,U+2122,U+2190-2193,U+2212,U+2605,U+2713'
// plain: without the alternate letters that handwriting fonts swap in, which double their size
const FEATURES = 'kern,liga,calt,ccmp,locl,mark,mkmk,tnum,lnum'
const uv = (tool, args) => execFileSync('uvx', ['--from', 'fonttools[woff]', 'fonttools', tool, ...args], { stdio: ['ignore', 'ignore', 'inherit'] })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'geco-fonts-')), sources = {}, assets = {}
fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'catalog'), { recursive: true })
for (const [name, [folder, file, limits, weight, tags, more = {}]] of Object.entries(FONTS)) {
  const dir = path.join(SRC, `font-${folder}`), out = path.join(OUT, 'fonts', `${name}.woff2`), info = fs.readFileSync(path.join(dir, 'METADATA.pb'), 'utf8'), field = (k) => new RegExp(`^${k}: "(.*)"`, 'm').exec(info)?.[1]
  let from = path.join(dir, file)
  if (limits) { const cut = path.join(tmp, `${name}.ttf`); uv('varLib.instancer', [from, ...limits.split(' '), '-o', cut, '-q']); from = cut }
  uv('subset', [from, `--unicodes=${CHARS}`, `--layout-features=${more.plain ? 'kern,tnum,lnum' : FEATURES}`, '--flavor=woff2', '--no-hinting', '--desubroutinize', '--name-IDs=1,2', `--output-file=${out}`])
  const family = more.family ?? field('name'), src = `font-${folder}`
  sources[src] = { name: field('name'), author: field('designer'), licence: field('license') === 'APACHE2' ? 'Apache 2.0' : 'SIL OFL 1.1', url: `https://fonts.google.com/specimen/${field('name').replace(/ /g, '+')}` }
  assets[`font:${name}`] = { f: `fonts/${name}.woff2`, t: 'woff2', b: fs.statSync(out).size, family, weight, ...(more.italic ? { italic: true } : {}), tags, src }
  console.log(name.padEnd(24), `${(assets[`font:${name}`].b / 1024).toFixed(1)} KB`)
}
fs.rmSync(tmp, { recursive: true, force: true })
fs.writeFileSync(path.join(OUT, 'catalog', 'type.json'), JSON.stringify({ sources, assets }, null, 1))
console.log(`${Object.keys(assets).length} fonts, ${Math.round(Object.values(assets).reduce((s, a) => s + a.b, 0) / 1024)} KB`)
