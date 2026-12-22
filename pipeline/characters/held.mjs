// node held.mjs out.jpg "who:move:seconds:place=model*scale+place=model:view,view;…" [cols] [w] [h] [zoom]    things in hands and on bodies, to check the places
// places: right left gun long bow shield head face back chest hips hip_l hip_r
import fs from 'node:fs'
import { openLook } from './look.mjs'
import { textures } from './sheet.mjs'
import { OUT, ROOT } from './src.mjs'
const [out, spec, cols = 8, w = 230, h = 260, zoom = 1] = process.argv.slice(2), files = fs.readdirSync(OUT + '/catalog').map((f) => JSON.parse(fs.readFileSync(`${OUT}/catalog/${f}`))), all = Object.assign({}, ...files.map((f) => f.assets)), rigs = Object.assign({}, ...files.map((f) => f.rigs ?? {})), l = await openLook()
const cells = spec.split(';').flatMap((s) => {
  const [n, clip, t, items, views] = s.split(':'), v = all['model:' + n], own = v.clips?.includes(clip), it = items.split('+').filter(Boolean).map((x) => { const [place, m] = x.split('='), [name, sc] = m.split('*'), md = all['model:' + name], so = v.sockets?.[place]; if (!md || !so) { console.log(md ? `${n} has no place ${place}` : `no model ${name}`); return null } return { bone: so.bone, pos: so.pos, rot: so.rot, model: `${OUT}/${md.f}`, scale: +(sc ?? 1) / (v.stride ?? 1) } }).filter(Boolean)
  return views.split(',').map((view, i) => ({ model: `${OUT}/${v.f}`, label: i ? undefined : `${n} ${clip}`, view: +view, h: v.tall * 1.25 / zoom, at: [0, v.tall * 0.5, 0.1], clip: own ? clip : 0, clipFile: own ? undefined : `${OUT}/clips/${v.rig}/${rigs[v.rig].moves[clip] ?? clip}.glb`, t: +t, items: it, pitch: 0.12 }))
})
const info = await l.sheet({ cols: +cols, cell: [+w, +h], textures: textures(), cells }, `${ROOT}/.cache/sheets/${out}`); if (info.length) console.log(info); await l.close()
