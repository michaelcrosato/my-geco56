// node beasts.mjs out [regex] [frames] [cell w] [cell h] [cols]     film strips of every move of creatures
import { openLook } from './look.mjs'
import { textures, catalog } from './sheet.mjs'
import { OUT, ROOT } from './src.mjs'
const [out, re = '.', frames = 4, cw = 90, ch = 80, cols = 24, view = 0.75] = process.argv.slice(2), c = catalog(), cat = c.assets, l = await openLook(), tx = textures(), R = new RegExp(re)
const cells = []; for (const [k, v] of Object.entries(cat)) { if (!k.startsWith('model:') || v.type !== 'creature' || !R.test(k)) continue; const seen = new Set(), own = !!v.clips, names = own ? v.clips : Object.keys(c.rigs[v.rig].moves); let first = true
  for (const n of names) { const clip = own ? n : c.rigs[v.rig].moves[n], m = own ? v.moves[n] : cat[`clip:${v.rig}/${clip}`], id = own ? JSON.stringify(m) : clip; if (seen.has(id)) continue; seen.add(id); const big = Math.max(v.size[1] * 1.15, Math.max(v.size[2], v.size[0]) * 0.95); for (let f = 0; f < frames; f++) cells.push({ model: `${OUT}/${v.f}`, label: f ? undefined : (first ? k.slice(6).replace('low_', '') + ' ' : '') + n, view: +view, clip: own ? n : 0, clipFile: own ? undefined : `${OUT}/clips/${v.rig}/${clip}.glb`, t: m.dur * (m.loop ? f / frames : f / (frames - 1)) * 0.999, h: big, at: [0, (v.water ? 0 : v.size[1] * 0.45), 0] }); first = false } }
const per = +cols * Math.floor(2000 / +ch); for (let i = 0; i * per < cells.length; i++) { await l.sheet({ cols: +cols, cell: [+cw, +ch], textures: tx, cells: cells.slice(i * per, i * per + per) }, `${ROOT}/.cache/sheets/${out}_${i + 1}.jpg`); console.log(`${out}_${i + 1}.jpg`) }
await l.close()
