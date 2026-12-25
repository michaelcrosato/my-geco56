// For a while only: what the pieces of a level's light cost.
export default {
  'rooms: half the steps': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.more.value.x; U.more.value.x = x / 2; return () => { U.more.value.x = x } },
  'rooms: only two lamps': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.much.value.z; U.much.value.z = Math.min(x, 2); return () => { U.much.value.z = x } },
  'rooms: people': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.more.value.y; U.more.value.y = 0; return () => { U.more.value.y = x } },
  'rooms: lamps': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.much.value.z; U.much.value.z = 0; return () => { U.much.value.z = x } },
  'rooms: their shadows': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.more.value.x; U.more.value.x = 0; return () => { U.more.value.x = x } },
  'rooms: age': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.wear.value.x, y = U.wear.value.y; U.wear.value.x = U.wear.value.y = 0; return () => { U.wear.value.x = x; U.wear.value.y = y } },
  'rooms: all light of theirs': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.softLo.value.x; U.softLo.value.x = 1e6; return () => { U.softLo.value.x = x } },
  'materials: looked at from the side (anisotropy)': (R) => { const all = []; R.g.scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k]) all.push(m[k]) }); const was = all.map((t) => [t, t.anisotropy]); for (const t of all) { t.anisotropy = 1 } return () => { for (const [t, a] of was) t.anisotropy = a } },
  'rooms: the plan in half floats': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const was = U.planMap.value, d = was.image.data, h = new Uint16Array(d.length), f = new Float32Array(1), n = new Int32Array(f.buffer); for (let k = 0; k < d.length; k++) { f[0] = d[k]; const x = n[0], s = x >> 16 & 0x8000, e = (x >> 23 & 255) - 112; h[k] = e <= 0 ? s : e > 30 ? s | 0x7bff : s | e << 10 | x >> 13 & 0x3ff } const t = new was.constructor(h, was.image.width, was.image.height, was.format, 1016); for (const k of ['magFilter', 'minFilter', 'wrapS', 'wrapT']) t[k] = was[k]; t.needsUpdate = true; U.planMap.value = t; return () => { U.planMap.value = was; t.dispose() } },
  'rooms: four steps': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.more.value.x; U.more.value.x = 4; return () => { U.more.value.x = x } },
  'rooms: one lamp': (R) => { const U = R.gpu.common?.uniforms; if (!U) return; const x = U.much.value.z; U.much.value.z = Math.min(x, 1); return () => { U.much.value.z = x } },
  'whatever is farther than 60 metres': (R) => { const c = R.rigs[0].three, far = c.far; c.far = 60; c.updateProjectionMatrix(); return () => { c.far = far; c.updateProjectionMatrix() } },
  'whatever is farther than 25 metres': (R) => { const c = R.rigs[0].three, far = c.far; c.far = 25; c.updateProjectionMatrix(); return () => { c.far = far; c.updateProjectionMatrix() } },
  'people': (R) => { const l = []; R.g.scene.traverse((o) => { if (o.isSkinnedMesh && o.visible) { o.visible = false; l.push(o) } }); return () => { for (const o of l) o.visible = true } }
}
