import { readRig, readTake, retarget, writeTake, io } from './rig.mjs'
import fs from 'node:fs'
import zlib from 'node:zlib'
const Q='/home/micha/dev/my-geco56/.cache/src/quaternius/', M='/home/micha/dev/my-geco56/.cache/src/misc/mesh2motion/human/', S='/tmp/claude-1000/s/794481970017/scratchpad/m2m/'
const U1=Q+'universal-animation-library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'
const low=(n)=>n==='Head'?'head':n; const uni = await readRig(U1,'universal',{drop:/leaf/,rename:low}), m2m = await readRig(M+'skeleton.glb','m2m',{drop:/leaf/})
console.log(uni.bones.length, m2m.bones.length)
const same = Object.fromEntries(uni.bones.map(b=>[b.name,b.name]))
let tot=0, z=0; const t0=Date.now()
for (const f of fs.readdirSync(M+'animations')) {
  const t = await readTake(M+'animations/'+f, undefined, m2m, { name: f.replace('.glb','') })
  const extra=[...t.tcol.keys()].filter(k=>k!=='pelvis')
  const u = retarget(t, m2m, uni, { map: same, hips: ['pelvis','pelvis'] })
  const r = await writeTake(u, uni, S+f); tot+=r.bytes; z+=zlib.gzipSync(fs.readFileSync(S+f),{level:9}).length
  if (extra.length) console.log(f, 'extra pos', extra.join(' '))
}
console.log(tot/1024|0, 'KB', z/1024|0, 'KB gz', Date.now()-t0,'ms')
