import { MOVES } from './moves-universal.mjs'
import { buildMove } from './clips.mjs'
import { writeTake } from './rig.mjs'
import { UNI, WORK } from './src.mjs'
import fs from 'node:fs'
import zlib from 'node:zlib'
const T=Date.now(), only=process.argv.slice(2); let raw=0,gz=0; const all={}
for (const m of MOVES) { if (only.length&&!only.includes(m[0])) continue; try { const {take,meta}=await buildMove(m); const f=`${WORK}/clips/${m[0]}.glb`; const r=await writeTake(take,UNI,f); raw+=r.bytes; gz+=zlib.gzipSync(fs.readFileSync(f),{level:9}).length; all[m[0]]=meta; const {tags,...s}=meta; console.log(m[0].padEnd(16),(r.bytes/1024).toFixed(0).padStart(4)+'K',JSON.stringify(s)) } catch(e) { console.log(m[0],'ERR',e.stack.split('\n').slice(0,3).join(' ')) } }
console.log(MOVES.length,(raw/1024).toFixed(0)+'K',(gz/1024).toFixed(0)+'K gz',Date.now()-T,'ms'); fs.writeFileSync(`${WORK}/clips.json`,JSON.stringify(all))
