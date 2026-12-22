// node zoom.mjs out.jpg "name:y:height:view[:clip:time];…" [cols] [w] [h]    close looks at finished characters
import { openLook } from './look.mjs'
import { textures, catalog } from './sheet.mjs'
import { OUT, ROOT } from './src.mjs'
const [out, spec, cols = 4, w = 480, h = 480, lod] = process.argv.slice(2), cat = catalog().assets, l = await openLook()
const info = await l.sheet({ cols: +cols, cell: [+w, +h], textures: textures(), cells: spec.split(';').map((s) => { const [n, y, hh, view, clip, t] = s.split(':'), v = cat['model:' + n], own = v.clips?.includes(clip); return { model: `${OUT}/${v.f}`, at: [0, +y, 0], h: +hh, view: +view, label: s, clip: clip ? own ? clip : 0 : undefined, clipFile: clip && !own ? `${OUT}/clips/${v.rig}/${clip}.glb` : undefined, t: +(t ?? 0), lod: lod ? +lod : undefined } }) }, out.startsWith('/') ? out : `${ROOT}/.cache/sheets/${out}`)
if (info.length) console.log(info); await l.close()
