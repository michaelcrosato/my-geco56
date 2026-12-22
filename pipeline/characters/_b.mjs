import { MOVES } from './moves-universal.mjs'
import { buildMove } from './clips.mjs'
import { UNI } from './src.mjs'
import { Quaternion, Vector3 } from 'three'
const f=(v)=>v.toArray().map(x=>x.toFixed(2)).join(',')
for (const [n,t0] of [['aim',0],['shoot',0.03],['rifle_aim',0],['rifle_walk',0],['rifle_idle',0],['rifle_run',0],['bow_aim',0],['bow_draw',1.3],['block',0],['idle_alert',0],['idle',0],['walk',0.3],['idle_torch',0],['idle_lantern',0],['idle_spear',0],['attack',0.27],['attack2',0.27],['heavy',0.57],['stab',0.33],['carry',0]]) {
  const {take}=await buildMove(MOVES.find(m=>m[0]===n)), p=UNI.pose(take,Math.round(t0*30))
  const out=[n.padEnd(13)]
  for (const s of ['r','l']) { const h=UNI.index.get('hand_'+s), rest=UNI.bones[h].wq, d=p.wq[h].clone().multiply(rest.clone().invert()), o=s==='l'?1:-1
    out.push(s.toUpperCase()+' pos '+f(p.wp[h])+' knuckles '+f(new Vector3(o,0,0).applyQuaternion(d))+' thumb '+f(new Vector3(0,0,1).applyQuaternion(d))+' palm '+f(new Vector3(0,-1,0).applyQuaternion(d)))
    const i2=UNI.index.get('middle_02_'+s), di=p.wq[i2].clone().multiply(UNI.bones[i2].wq.clone().invert()); out.push('curl '+(p.wq[h].clone().multiply(rest.clone().invert()).angleTo(di)*57.3).toFixed(0)) }
  console.log(out.join(' | '))
}
