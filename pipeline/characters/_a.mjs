import { UNI, F, UO, low, WORK } from './src.mjs'
import { readParts, Geo, writeCharacter } from './geo.mjs'
import { readRig } from './rig.mjs'
import sharp from 'sharp'
import fs from 'node:fs'
import { openLook } from './look.mjs'
const lin = Float32Array.from({length:256},(_,i)=>{const a=i/255; return a<=.04045?a/12.92:((a+.055)/1.055)**2.4})
const N=1024
const pal=[[230,60,60],[60,200,80],[70,110,240],[240,200,50],[200,80,220],[60,220,220],[250,140,40],[150,150,150],[255,180,200],[120,70,30],[0,100,100],[255,255,255]].map(c=>c.map(v=>lin[v]))
const cells=[]
for (const kind of ['Ranger','Peasant']) {
  const img=[]; for (const s of ['','_2','_3']) img.push(await sharp(`${UO}Textures/${kind}/T_${kind}${s}_BaseColor.png`).removeAlpha().resize(N,N,{kernel:'mitchell'}).raw().toBuffer())
  const all=[]
  for (const g of ['Male','Female']) for (const p of await readParts(F.outfit(`${g}_${kind}`), UNI, {rename:low})) if (p.mat===`MI_${kind}`) all.push({...p,g})
  const feats=[], area=[], where=[]
  for (const p of all) { const {uv,idx}=p.geo; for (let t=0;t<idx.length;t+=3) { const a=[0,1,2].map(k=>[uv[idx[t+k]*2],uv[idx[t+k]*2+1]]), s=new Float64Array(9); let n=0
    for (const [u,v] of [[1/3,1/3],[.6,.2],[.2,.6],[.2,.2],[.45,.1],[.1,.45],[.45,.45]]) { const w=1-u-v, x=Math.min(N-1,Math.max(0,((a[0][0]*w+a[1][0]*u+a[2][0]*v)*N)|0)), y=Math.min(N-1,Math.max(0,((a[0][1]*w+a[1][1]*u+a[2][1]*v)*N)|0)), o=(y*N+x)*3; for (let i=0;i<3;i++) for (let c=0;c<3;c++) s[i*3+c]+=lin[img[i][o+c]]; n++ }
    const l=[...s].map(v=>Math.log(v/n+.004)), lu=[0,1,2].map(i=>(l[i*3]+l[i*3+1]+l[i*3+2])/3); feats.push([...l.map((v,i)=>v-lu[(i/3)|0]),(lu[1]-lu[0])*.8,(lu[2]-lu[0])*.8]); area.push(Math.abs((a[1][0]-a[0][0])*(a[2][1]-a[0][1])-(a[2][0]-a[0][0])*(a[1][1]-a[0][1]))+1e-7); where.push([p,t/3,s.map(v=>v/n)]) } }
  // weighted k-means, seeded by farthest points
  const K=10, d2=(a,b)=>a.reduce((s,v,i)=>s+(v-b[i])**2,0); let C=[feats[0]]; const near=feats.map(f=>d2(f,C[0])); while(C.length<K){ let bi=0,bv=-1; near.forEach((v,i)=>{const q=v*Math.min(1,area[i]*4e4); if(q>bv){bv=q;bi=i}}); C.push(feats[bi]); feats.forEach((f,i)=>{near[i]=Math.min(near[i],d2(f,feats[bi]))}) }
  let lab=new Array(feats.length).fill(0)
  for (let it=0;it<30;it++) { lab=feats.map(f=>{let b=0,bv=1e9; C.forEach((c,i)=>{const v=d2(f,c); if(v<bv){bv=v;b=i}}); return b}); const S=C.map(()=>[new Float64Array(11),0]); feats.forEach((f,i)=>{const s=S[lab[i]]; s[1]+=area[i]; f.forEach((v,c)=>s[0][c]+=v*area[i])}); C=C.map((c,i)=>S[i][1]?[...S[i][0]].map(v=>v/S[i][1]):c) }
  C.forEach((c,i)=>{ const sel=lab.map((l,k)=>l===i?k:-1).filter(k=>k>=0), A=sel.reduce((s,k)=>s+area[k],0), m=new Float64Array(9); for(const k of sel) where[k][2].forEach((v,c)=>m[c]+=v*area[k]/A); console.log(kind,i,'tris',sel.length,'area',(A*50).toFixed(1)+'%', [0,1,2].map(j=>'('+[...m.slice(j*3,j*3+3)].map(v=>v.toFixed(3)).join(',')+')').join(' '), 'feat', c.map(v=>v.toFixed(2)).join(',')) })
  // islands with mixed labels
  { let k0=0; for (const p of all) { const gr=p.geo.groups(), H=Array.from({length:gr.count},()=>({})); for (let t=0;t<p.geo.tris;t++) { const h=H[gr.of[t]]; h[lab[k0+t]]=(h[lab[k0+t]]??0)+area[k0+t]; h.n=(h.n??0)+1; for(let q=0;q<3;q++){const v=p.geo.idx[t*3+q]; h.y0=Math.min(h.y0??9,p.geo.pos[v*3+1]); h.y1=Math.max(h.y1??-9,p.geo.pos[v*3+1]); h.z=(h.z??0)+p.geo.pos[v*3+2]/3} } k0+=p.geo.tris
    H.forEach((h,i)=>{ const e=Object.entries(h).filter(([k])=>/^\d/.test(k)).sort((a,b)=>b[1]-a[1]), A=e.reduce((s,x)=>s+x[1],0); if (e.length>1&&e[0][1]/A<.97&&A>2e-4) console.log(p.g,p.name,'island',i,'tris',h.n,'y',h.y0.toFixed(2),h.y1.toFixed(2),'z',(h.z/h.n).toFixed(2),e.map(([k,v])=>k+':'+(v/A*100).toFixed(0)+'%').join(' ')) }) } }
  // show
  let k=0
  for (const p of all) { const g=p.geo, big=g.pick(g.idx), out=new Geo(); void big; const n=g.idx.length; out.n=n; for (const key of ['pos','nrm','uv','jnt','wgt','reg','col']) { const s=g[key].length/g.n; out[key]=new g[key].constructor(n*s); for (let i=0;i<n;i++) for (let c=0;c<s;c++) out[key][i*s+c]=g[key][g.idx[i]*s+c] } out.idx=Uint32Array.from({length:n},(_,i)=>i); for (let t=0;t<n/3;t++,k++) for (let q=0;q<3;q++) out.col.set(pal[lab[k]],(t*3+q)*3); p.show=out }
  for (const g of ['Male','Female']) { const f=`${WORK}/clus_${kind}_${g}.glb`; const rig=await readRig(F.outfit(`${g}_${kind}`),'x',{drop:/leaf/,rename:low}); await writeCharacter(f,{rig,name:'x',levels:[{name:'x',prims:all.filter(p=>p.g===g).map((p,i)=>({mat:'m',geo:p.show}))}],mats:{m:{rough:1}}}); cells.push({model:f,label:kind+g,view:'front'},{model:f,view:'back'}) }
}
const l=await openLook(); await l.sheet({cols:4,cell:[480,560],env:1,sun:1,all:{h:1.95,at:[0,.95,0]},cells},'/tmp/claude-1000/s/794481970017/scratchpad/look/regions.jpg'); await l.close()
