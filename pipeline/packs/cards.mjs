// Quaternius 3D Card Kit - Fantasy: its thirty little stage sets, as pictures on thin cards that share one picture sheet.
import fs from 'node:fs'
import sharp from 'sharp'
const SRC = new URL('../../.cache/src/quaternius/3d-card-kit-fantasy/3D Card Kit - Fantasy [Standard]/Renders/', import.meta.url), W = 288, H = 403, COLS = 7, ROWS = 5, WIDE = 1.071, TALL = 1.5, THICK = 0.03, ROUND = 0.075
const NAMES = { CardBack: 'back_gold', TrenchcoatMushrooms: 'mushroom_trio', StinkTrap: 'cheese_trap', Cult: 'mountain_cult', Rebirth: 'desert_flower', BloodRing: 'blood_ring', Polinization: 'flower_bee', Belltowers: 'twin_towers', RollDice: 'dice' }
const TAGS = { Fireball: 'fire spell magic attack', Monk: 'monkey', Market: 'shop trade village', Steal: 'thief money bag gold', King: 'crown shadow', LightningWizard: 'spell magic storm', Hypnosis: 'wizard spell magic sleep', Beehive: 'bee honey', Mimic: 'chest monster', SeaMonster: 'kraken tentacle ship ocean', Coin: 'gold money luck', WaterDragon: 'sea serpent', OceanTreasure: 'chest kraken', Block: 'shield fight defend knight', Wizard: 'mage spell', Book: 'spellbook grimoire', BloodRing: 'jewel vampire', Belltowers: 'castle village', Element_Fire: 'magic', Element_Lightning: 'magic storm', Element_Air: 'magic wind', Element_Water: 'magic drop', Element_Dark: 'magic shadow void', Element_Earth: 'magic stone rock', RollDice: 'luck chance' }
export default {
  family: 'toy', credit: '3d-card-kit-fantasy', tags: 'card game deck fantasy trading collectible tabletop',
  async build(pack) {
    const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.png')).sort((a, b) => parseInt(a) - parseInt(b)), parts = []
    for (const [i, f] of files.entries()) parts.push({ input: await sharp(decodeURIComponent(new URL(encodeURIComponent(f), SRC).pathname)).flatten({ background: '#2a2a2e' }).resize(W, H).png().toBuffer(), left: (i % COLS) * (W + 4) + 2, top: Math.floor(i / COLS) * (H + 4) + 2 })
    const sw = COLS * (W + 4), sh = ROWS * (H + 4), sheet = await sharp({ create: { width: sw, height: sh, channels: 3, background: '#2a2a2e' } }).composite(parts).png().toBuffer()
    const mat = await pack.textured('fantasy', { map: sheet, size: 2048, quality: 82, rough: 0.45 })
    // the outline: a rectangle with round corners, once around
    const line = []; for (const [cx, cy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let k = 0; k <= 5; k++) { const a = (a0 + k * 18) * Math.PI / 180; line.push([cx * (WIDE / 2 - ROUND) + Math.cos(a) * ROUND, TALL / 2 + cy * (TALL / 2 - ROUND) + Math.sin(a) * ROUND, Math.cos(a), Math.sin(a)]) }
    const n = line.length, cell = (i) => (u, v) => [((i % COLS) * (W + 4) + 2 + 1.5 + u * (W - 3)) / sw, (Math.floor(i / COLS) * (H + 4) + 2 + 1.5 + v * (H - 3)) / sh], back = files.findIndex((f) => /Back/.test(f))
    const card = (i) => {
      const pos = [], nor = [], uv = [], idx = [], face = (z, nz, at, flip) => { const base = pos.length / 3; for (const [x, y] of line) { pos.push(x, y, z); nor.push(0, 0, nz); uv.push(...at(flip ? 0.5 - x / WIDE : 0.5 + x / WIDE, 1 - y / TALL)) } for (let k = 1; k < n - 1; k++) flip ? idx.push(base, base + k + 1, base + k) : idx.push(base, base + k, base + k + 1) }
      face(THICK / 2, 1, cell(i), false); face(-THICK / 2, -1, cell(back), true)
      const base = pos.length / 3, edge = cell(i)(0.012, 0.5); for (let k = 0; k <= n; k++) { const [x, y, nx, ny] = line[k % n]; for (const z of [THICK / 2, -THICK / 2]) { pos.push(x, y, z); nor.push(nx, ny, 0); uv.push(...edge) } if (k < n) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
      return { mat, pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: Float32Array.from(uv), col: null, idx: Uint32Array.from(idx), path: ['card'] }
    }
    for (const [i, f] of files.entries()) { const key = f.replace(/^\d+_|\.png$/g, ''), n = NAMES[key] ?? key.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase(); await pack.add(`card_${n}`, [card(i)], { origin: 'keep', col: 'box', tags: TAGS[key], type: 'prop' }) }
  },
}
