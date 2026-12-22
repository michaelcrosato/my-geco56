import { openLook } from './look.mjs'
import { strips } from './strips.mjs'
import fs from 'node:fs'
const Q='/home/micha/dev/my-geco56/.cache/src/quaternius/', S='/tmp/claude-1000/s/794481970017/scratchpad/look/', C='/tmp/claude-1000/s/794481970017/scratchpad/m2m/'
const U1=Q+'universal-animation-library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'
const rigs=JSON.parse(fs.readFileSync('/home/micha/dev/my-geco56/.cache/src/misc/_meta/mesh2motion-rigs.json')).human.clips.filter(c=>!c.tags.includes('quaternius')&&!c.rootMotion)
console.log(rigs.length)
const l = await openLook()
try {
  const per=45
  for (let i=0;i*per<rigs.length;i++) await l.sheet(strips(rigs.slice(i*per,i*per+per).map(c=>({ model:U1, clip:0, clipFile:C+c.file.split('/').pop(), label:c.name+' '+c.dur.toFixed(2) })), { view: 0.9, h: 2.3 }), S+'m2m'+i+'.jpg')
} finally { await l.close() }
