import { openLook } from './look.mjs'
import { strips } from './strips.mjs'
import { buildPeople } from './people.mjs'
import { OUT, WORK } from './src.mjs'
import path from 'node:path'
import fs from 'node:fs'
const S='/tmp/claude-1000/s/794481970017/scratchpad/look/'
const [who,file,list,frames='8',across='2',view='0.8',h='2.3']=process.argv.slice(2)
const meta=JSON.parse(fs.readFileSync(WORK+'/clips.json'))
const tex={}; for (const f of fs.readdirSync(OUT+'/textures/characters')) { const m=/^(hero_\w+)_(color|normal|orm)\.webp$/.exec(f); if (m) tex[`${m[1]}/${m[2]}`]={path:`${OUT}/textures/characters/${f}`,linear:m[2]!=='color'} }
const names=list==='all'?Object.keys(meta):list.split(',')
const l=await openLook()
await l.sheet({...strips(names.map(n=>({model:`${OUT}/models/characters/${who}.glb`,clip:0,clipFile:`${WORK}/clips/${n}.glb`,label:`${n} ${meta[n]?.dur}${meta[n]?.hit!==undefined?' hit '+meta[n].hit:''}${meta[n]?.speed?' '+meta[n].speed+'m/s':''}`,loop:meta[n]?.loop})),{frames:+frames,across:+across,cell:[+(process.argv[9]??120),+(process.argv[10]??160)],view:+view,h:+h}),textures:tex},S+file+'.jpg')
await l.close()
