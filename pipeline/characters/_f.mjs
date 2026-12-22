import { buildPeople } from './people.mjs'
import { writePerson, fitRig } from './cast.mjs'
import { hex } from './paint.mjs'
import { openLook } from './look.mjs'
import { OUT, WORK } from './src.mjs'
import { BODY } from './people.mjs'
import { FACES, faceTake, faceRig, landmarks, MOUTH } from './face.mjs'
import { writeTake } from './rig.mjs'
import path from 'node:path'
const { P, tex, means } = await buildPeople(()=>{})
const def=(c={})=>(set)=>({...means[/body/.test(set)?'people':set], ...(means[set]??{}), skin:means.people.skin, hair:hex('#4a2c17'), ...Object.fromEntries(Object.entries(c).map(([k,v])=>[k,hex(v)]))})
const cast=[{name:'t_face_m',sex:'m',parts:['head','eyes','brows','hair_parted','beard','peasant_top'],rgb:def()},{name:'t_face_m2',sex:'m',parts:['head','eyes','brows','peasant_top'],rgb:def(),eyes:'blue'},{name:'t_face_f',sex:'f',parts:['head','eyes','brows','hair_long','peasant_top'],rgb:def({hair:'#8a3a1a'}),eyes:'green'}]
for (const r of cast) await writePerson({P},means,r,{lods:[99999]})
const rest=faceRig(fitRig(BODY.m),landmarks(P['m.eyes'].geo,MOUTH.m)); for (const n of Object.keys(FACES)) { const r=await writeTake(faceTake(n,rest),rest,`${WORK}/clips/face_${n}.glb`); console.log(n,r.bytes) }
const textures=Object.fromEntries(Object.entries(tex).map(([k,v])=>[k,{path:path.join(OUT,v.f),linear:v.linear}]))
const l=await openLook(), at=process.argv[2]==='all'?{calm:[0,.8],talk:[.5,.9],smile:[0],joy:[.2],stern:[0],rage:[.1],effort:[.5],shout:[.35],pain:[.3],shock:[0],sad:[0],cry:[.1],laugh:[.05],asleep:[0],dazed:[.3],dead:[0],die:[1.4]}:{calm:[0,.8],talk:[.5],joy:[.2],shout:[.35],sad:[0]}, cells=[]
for (const r of cast) for (const [n,ts] of Object.entries(at)) for (const t of ts) cells.push({model:`${OUT}/models/characters/${r.name}.glb`,clip:0,clipFile:`${WORK}/clips/face_${n}.glb`,t,label:n+' '+t,h:process.argv[2]==='all'?0.27:0.21,at:[0,r.sex==='m'?1.665:1.625,0.05],view:0.3})
await l.sheet({cols:process.argv[2]==='all'?19:6,cell:process.argv[2]==='all'?[150,170]:[400,420],textures,cells},'/tmp/claude-1000/s/794481970017/scratchpad/look/faces.jpg')
await l.close()
