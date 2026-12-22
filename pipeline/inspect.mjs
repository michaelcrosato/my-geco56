// lists meshes, joints, clips, materials and bounds of glb/gltf files


import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const full = process.argv.includes('--full')
for (const f of process.argv.slice(2).filter(a=>!a.startsWith('--'))) {
  try {
    const d = await io.read(f), r = d.getRoot(), sc = r.getDefaultScene() ?? r.listScenes()[0]
    const b = getBounds(sc); let tris = 0
    for (const m of r.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount())/3
    const size = b.max.map((v,i)=>+(v-b.min[i]).toFixed(2))
    console.log(`\n${f.split('/').slice(-2).join('/')} size ${size} min ${b.min.map(v=>+v.toFixed(2))} tris ${tris|0} mats ${r.listMaterials().map(m=>m.getName()).join(',')} tex ${r.listTextures().map(t=>(t.getName()||t.getURI())+':'+t.getSize()?.join('x')+':'+(t.getImage()?.byteLength>>10)+'k').join(',')}`)
    const skins = r.listSkins(); if (skins.length) console.log(' skins', skins.length, 'joints', skins[0].listJoints().length, full ? skins[0].listJoints().map(j=>j.getName()).join(' ') : '')
    console.log(' nodes', r.listNodes().filter(n=>n.getMesh()).map(n=>n.getName()).slice(0,40).join(' '))
    const an = r.listAnimations(); if (an.length) console.log(' clips', an.length, an.map(a=>a.getName()+':'+Math.max(...a.listSamplers().map(s=>{const i=s.getInput(); return i.getElement(i.getCount()-1,[])[0]})).toFixed(2)).join(' '))
  } catch (e) { console.log(f, 'ERR', e.message) }
}
