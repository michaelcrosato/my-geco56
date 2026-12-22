import { openLook } from './look.mjs'
const Q='/home/micha/dev/my-geco56/.cache/src/quaternius/', S='/tmp/claude-1000/s/794481970017/scratchpad/look/'
const B=Q+'universal-base-characters/Universal Base Characters[Standard]/Base Characters/Godot - UE/', H=Q+'universal-base-characters/Universal Base Characters[Standard]/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/', P=Q+'modular-character-outfits-fantasy/Modular Character Outfits - Fantasy[Standard]/Legacy/Exports/glTF (Godot-Unreal)/'
const l = await openLook()
try {
  const col={MI_Hair_1:'#5a3418', MI_Hair_2:'#8a4a1c'}, off=['normalMap'], off2=['normalMap','roughnessMap','metalnessMap','aoMap']
  const c=[]
  for (const o of [undefined,off,off2]) c.push({ model:[B+'Superhero_Male_FullBody.gltf',H+'Hair_SimpleParted.gltf'], at:[0,1.68,0.05], h:0.34, view:0.5, colors:col, off:o, label:'male '+(o??'all') }, { model:[B+'Superhero_Female_FullBody.gltf',H+'Hair_Buns.gltf'], at:[0,1.64,0.05], h:0.34, view:0.5, colors:col, off:o, label:'female '+(o??'all') }, {model:P+'Outfits/Male_Ranger.gltf', at:[0,1.25,0], h:0.8, view:0.5, off:o, label:'ranger '+(o??'all')}, {model:P+'Outfits/Male_Peasant.gltf', at:[0,1.15,0], h:0.8, view:0.5, off:o, label:'peasant '+(o??'all')})
  await l.sheet({ cols: 4, cell: [500, 480], cells: c }, S+'maps.jpg')
} finally { await l.close() }
