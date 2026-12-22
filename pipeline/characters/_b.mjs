import { toyTake, toyToUni, FEET } from './clips.mjs'
import { UNI } from './src.mjs'
import { groundSpeed } from './measure.mjs'
const f=(v)=>v.toArray().map(x=>x.toFixed(2)).join(',')
for (const [c,ts] of [['Ranged_Bow_Aiming_Idle',[0]],['Ranged_Bow_Draw',[0,.2,.4,.6,.8,1,1.3]],['Ranged_Bow_Release',[0,.05,.1,.2,.4,.7,1.3]],['Ranged_Bow_Idle',[0]]]) { const t=toyToUni(await toyTake(c)); for (const s of ts) { const p=UNI.pose(t,Math.min(t.n-1,Math.round(s*30))), P=(b)=>p.wp[UNI.index.get(b)]; const d=P('hand_l').clone().sub(P('hand_r')); console.log(c,s,'L',f(P('hand_l')),'R',f(P('hand_r')),'yaw',(Math.atan2(d.x,d.z)*57.3).toFixed(0),'len',d.length().toFixed(2),'head',f(P('head')),'pelvis',f(P('pelvis'))) } }
for (const c of ['Running_Strafe_Left','Running_Strafe_Right','Running_A','Walking_A','Walking_Backwards']) { const t=toyToUni(await toyTake(c)); console.log(c,t.dur,groundSpeed(t,UNI,FEET).map(v=>v.toFixed(2))) }
