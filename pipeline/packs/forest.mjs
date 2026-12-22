// KayKit Forest Nature Pack: round, smooth trees, bushes, stones and grass.
import { rules } from '../lib/names.mjs'
const TREE = { 1: 'round', 2: 'cube', 3: 'flat', 4: 'pine' }, BUSH = { 1: 'round', 2: 'cube', 3: 'flat', 4: 'cone' }, ROCK = { 1: 'column', 2: 'block', 3: 'round' }, num = (k) => k.charCodeAt(0) - 64
export default {
  family: 'toy', credit: 'forest-nature', files: 'kaykit/forest-nature/**/Assets/gltf/*.gltf', tags: 'nature forest outdoor',
  rename: () => 'forest', texture: () => ({ exact: true, size: 512, rough: 0.75 }), origin: 'keep',
  model(src) {
    if (/_Mesh$|Singlesided/i.test(src)) return null
    let m = /^Tree_Bare_(\d)_([A-Z])/.exec(src); if (m) return { name: `tree_bare_${(m[1] - 1) * 3 + num(m[2])}`, col: 'trunk', trunk, tags: 'tree dead winter' }
    m = /^Tree_(\d)_([A-Z])/.exec(src); if (m) return { name: `tree_${TREE[m[1]]}_${num(m[2])}`, col: 'trunk', trunk, sway: true }
    m = /^Bush_(\d)_([A-Z])/.exec(src); if (m) return { name: `bush_${BUSH[m[1]]}_${num(m[2])}`, col: 'none', sway: 0.25 }
    m = /^Rock_(\d)_([A-Z])/.exec(src); if (m) return { name: `rock_${ROCK[m[1]]}_${num(m[2])}`, col: m[1] === '3' ? 'hull' : 'mesh' }
    m = /^Grass_(\d)_([A-Z])/.exec(src); if (m) return { name: `grass_${m[1] === '1' ? 'leafy' : 'blade'}_${num(m[2])}`, col: 'none', double: false, sway: true }
    void rules; return null
  },
}
/** Radius of the trunk and the height below the crown, from the widest part at knee to chest height. */
export function trunk(list, b) {
  const h = b.size[1], near = []; for (const g of list) for (let i = 0; i < g.pos.length; i += 3) { const y = g.pos[i + 1]; if (y > h * 0.06 && y < h * 0.22) near.push(Math.hypot(g.pos[i], g.pos[i + 2])) }
  near.sort((x, y) => x - y); const r = near.length ? near[Math.floor(near.length * 0.6)] : h * 0.05; return [+Math.min(r, h * 0.12).toFixed(2), +(h * 0.55).toFixed(2)]
}
