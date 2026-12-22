import { MOVES } from './moves-universal.mjs'
import { buildMove } from './clips.mjs'
import { UNI, OUT, WORK, F } from './src.mjs'
import { fitRig } from './cast.mjs'
import { BODY } from './people.mjs'
import { sockets } from './sockets.mjs'
import { openLook } from './look.mjs'
import fs from 'node:fs'
const turn=async (n,t,b)=>{ const {take}=await buildMove(MOVES.find(m=>m[0]===n)), p=UNI.pose(take,Math.round(t*30)), i=UNI.index.get(b); return p.wq[i].clone().multiply(UNI.bones[i].wq.clone().invert()) }
const poses={gun:await turn('aim',0,'hand_r'),long:await turn('rifle_aim',0,'hand_r'),bow:await turn('bow_aim',0,'hand_l')}
const rig=fitRig(BODY.m), S=sockets(rig,poses), by=Object.fromEntries(S.map(s=>[s.name,s]))
const M=OUT+'/models/', cat=JSON.parse(fs.readFileSync(OUT+'/catalog/models-toy.json')).assets, X=F.quaternius+'scifi-essentials-kit/glTF/'
const it=(sock,name,scale=0.5)=>{const s=by[sock]; return {bone:s.bone,pos:s.p,rot:s.q,model:name.startsWith('/')?name:OUT+'/'+cat['model:'+name].f,scale,axes:0.25, fix:name.startsWith(X)?[0,0,-1,0, 0,1,0,0, 1,0,0,0, 0,0,0,1]:undefined}}
const tex={}; for (const f of fs.readdirSync(OUT+'/textures/characters')) { const m=/^(hero_\w+)_(color|normal|orm)\.webp$/.exec(f); if (m) tex[`${m[1]}/${m[2]}`]={path:`${OUT}/textures/characters/${f}`,linear:m[2]!=='color'} }
for (const [k,v] of Object.entries(cat)) if (k.startsWith('texture:')) tex[k.slice(8)]={path:OUT+'/'+v.f,linear:v.linear}
const row=(clip,t,items,views=['front',0.8,'side','left'],o={})=>views.map((view,i)=>({model:`${OUT}/models/characters/t_vill_m.glb`,clip:0,clipFile:`${WORK}/clips/${clip}.glb`,t,items,view,label:i?undefined:`${clip} ${t}`,h:2.1,...o}))
const top={pitch:1.3}
import { toyTake, toyToUni } from './clips.mjs'
import { writeTake } from './rig.mjs'
for (const [n,c] of [['k_aim','Ranged_Bow_Aiming_Idle'],['k_draw','Ranged_Bow_Draw'],['k_rel','Ranged_Bow_Release'],['k_idle','Ranged_Bow_Idle'],['k_2h','Ranged_2H_Aiming'],['k_2hs','Ranged_2H_Shoot'],['k_2hr','Ranged_2H_Reload'],['k_rifle','Running_HoldingRifle'],['k_bowrun','Running_HoldingBow'],['k_sl','Running_Strafe_Left'],['k_sr','Running_Strafe_Right'],['k_1h','Ranged_1H_Aiming']]) { const t=toyToUni(await toyTake(c)); await writeTake(t,UNI,`${WORK}/clips/${n}.glb`) }
const l=await openLook()
await l.sheet({cols:8,cell:[240,270],textures:tex,cells:[
 ...row('aim',0.5,[it('hold_gun',X+'Gun_Pistol.gltf',1)]),...row('rifle_aim',0.5,[it('hold_long',X+'Gun_Rifle.gltf',1)]),
 ...row('rifle_idle',0.5,[it('hold_long',X+'Gun_Rifle.gltf',1)]),...row('rifle_run',0.3,[it('hold_long',X+'Gun_Rifle.gltf',1)]),
 ...row('k_aim',0.5,[]),...row('k_draw',0.5,[]),...row('k_draw',1.0,[]),...row('k_rel',0.5,[]),
 ...row('k_2h',0.5,[]),...row('k_rifle',0.3,[]),...row('k_sl',0.2,[]),...row('k_sl',0.5,[]),...row('k_sr',0.2,[]),...row('k_sr',0.5,[]),
 ...row('rifle_aim',0.5,[it('hold_long',X+'Gun_Rifle.gltf',1)],[0,0.8],top),...row('k_aim',0.5,[],[0,0.8],top),...row('k_2h',0.5,[],[0,0.8],top),
]},'/tmp/claude-1000/s/794481970017/scratchpad/look/sock.jpg')
await l.close()
