import { F } from './src.mjs'
import { readRig, readTake } from './rig.mjs'
import { groundSpeed, seam } from './measure.mjs'
const A=F.kaykit+'character-animations/KayKit_Character_Animations_1.1/', un=(n)=>n.replace(/\.([lr])$/,'_$1')
const med=await readRig(F.kaykit+'adventurers/KayKit_Adventurers_2.0_FREE/Characters/gltf/Knight.glb','toy',{rename:un}), big=await readRig(A+'Mannequin Character/characters/Mannequin_Large.glb','toy_large',{rename:un})
for (const r of [med,big]) for (const b of r.bones) console.log(r.name,b.name.padEnd(12),'<',(b.parent??'-').padEnd(11),b.wp.toArray().map(v=>v.toFixed(3)).join(', ').padEnd(24),'q',b.wq.toArray().map(v=>v.toFixed(2)).join(','))
