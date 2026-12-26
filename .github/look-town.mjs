// For a while only: what it is about small shapes that costs so much with four samples a pixel.
const town = (R, f) => { const l = []; R.g.scene.traverse((o) => { if (o.name === 'town' && o.material) l.push([o, f(o)]) }); return () => { for (const [, b] of l) b?.() } }
const both = (a, b) => (R, Q) => { const x = a(R, Q), y = b(R, Q); return () => { x?.(); y?.() } }
export default {
  'town: houses': String((R) => { const l = []; R.g.scene.traverse((o) => { if (o.name === 'town' && o.visible) { o.visible = false; l.push(o) } }); return () => { for (const o of l) o.visible = true } }),
  'houses: coarser shapes': '(R, Q) => { Q.rough = [5, 5] }',
  'houses: much coarser shapes': '(R, Q) => { Q.rough = [20, 20] }',
  'houses: no colour': '(R) => { const l = new Set(); R.g.scene.traverse((o) => { if (o.name === "town" && o.material) l.add(o.material) }); for (const m of l) { m.colorWrite = false; m.needsUpdate = true } return () => { for (const m of l) { m.colorWrite = true; m.needsUpdate = true } } }',
  'houses: no colour, one sample': '(R, Q) => { Q.msaa = 0; const l = new Set(); R.g.scene.traverse((o) => { if (o.name === "town" && o.material) l.add(o.material) }); for (const m of l) { m.colorWrite = false; m.needsUpdate = true } return () => { for (const m of l) { m.colorWrite = true; m.needsUpdate = true } } }',
  'houses: smooth faces only': '(R) => { const l = new Set(); R.g.scene.traverse((o) => { if (o.name === "town" && o.material) l.add(o.material) }); for (const m of l) { m.side = 2; m.needsUpdate = true } return () => { for (const m of l) { m.side = 0; m.needsUpdate = true } } }',
  'houses: drawn, but not in the maps of the sun': '(R) => { const l = []; R.g.scene.traverse((o) => { if (o.name === "town" && o.castShadow) { o.castShadow = false; l.push(o) } }); return () => { for (const o of l) o.castShadow = true } }',
}
