import { openLook } from './look.mjs'
import { strips } from './strips.mjs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
const Q='/home/micha/dev/my-geco56/.cache/src/quaternius/', S='/tmp/claude-1000/s/794481970017/scratchpad/look/'
const U1=Q+'universal-animation-library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb', U2=Q+'universal-animation-library-2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb'
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
const l = await openLook()
try {
  for (const [f,n] of [[U1,'ual1'],[U2,'ual2']]) {
    const names=(await io.read(f)).getRoot().listAnimations().map(a=>a.getName())
    console.log(n, names.join(' '))
    await l.sheet({ ...strips(names.map(c=>({ model:f, clip:c })), { view: 0.9, h: 2.3 }) }, S+n+'.jpg')
  }
} finally { await l.close() }
