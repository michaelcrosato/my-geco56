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
}
