// What is special in KayKit's older packs: potions, pots, bookcases, chests with a mimic, wooden platforms, party-game obstacles, sweets.
import path from 'node:path'
import { held } from '../lib/held.mjs'
import { Rays } from '../lib/mesh.mjs'
import { lower, table } from '../lib/names.mjs'
const COLOUR = { teamBlue: 'blue', teamRed: 'red', teamYellow: 'yellow' }, RARE = { common: 'iron', uncommon: 'steel', rare: 'gold' }
const D = table(`
artifact goblet_jewel chalice treasure artifact relic magic
bookA book_grey
bookB book_purple
bookC book_black
bookD book_brown
bookE book_teal
bookF book_blue
bookOpenA book_open_1
bookOpenB book_open_2
bookcase bookcase_empty
bookcaseFilled bookcase
bookcaseFilled_broken bookcase_broken
bookcaseWide bookcase_wide_empty
bookcaseWideFilled bookcase_wide
bookcaseWideFilled_broken bookcase_wide_broken
bricks bricks_pile rubble
bucket bucket_wood
cratePlatform_large crate_platform_large
cratePlatform_medium crate_platform_medium
cratePlatform_small crate_platform_small
door door_arched
door_gate door_iron_bars
lootSackA sack_loot_1
lootSackB sack_loot_2
potA pot_tall
potA_decorated pot_tall_painted
potB pot_wide
potB_decorated pot_wide_painted
potC pot_round
potC_decorated pot_round_painted
pots pots_group
skull skull_big
spellBook spellbook_floating magic
torchWall torch_wall_classic mount=wall
trapdoor trapdoor
weaponRack weapon_rack_classic
floorDecoration_shatteredBricks floor_bricks_shattered
floorDecoration_tilesLarge floor_slabs_large
floorDecoration_tilesSmall floor_slabs_small
tileSpikes pit_spikes hazard trap
tileSpikes_large pit_spikes_large hazard trap
tileSpikes_shallow pit_spikes_shallow hazard trap
`), G = table(`
ball_x x
barrierFloor grate_metal
barrierLadder ladder_metal
barrierLarge railing_tube_large
barrierMedium railing_tube_medium
barrierSmall railing_tube_small
barrierStrut frame_tube
detail_desert ground_detail_desert
detail_forest ground_detail_forest
lightning lightning_yellow_flat pickup
plantA_desert plant_desert_1
plantB_desert plant_desert_2
plantA_forest plant_forest_1
plantB_forest plant_forest_2
powerupBomb bomb_round pickup
rocksA_desert rocks_desert_1
rocksB_desert rocks_desert_2
rocksA_forest rocks_forest_1
rocksB_forest rocks_forest_2
spikeRoller spike_roller hazard obstacle rolling
star star_gold pickup collectible
target target_round
targetStand target_archery
tree_desert tree_desert_blob
tree_forest tree_forest_blob
`), H = table(`
candleBundle candles_lit_bundle
candleLarge candle_lit_large
candleSmall candle_lit_small
candyA candy_orange
candyB candy_black
candyC candy_purple
candyD candy_yellow
candyBag candy_bag
candyBucket candy_bucket
candyCorn candy_corn
cauldron cauldron_witch witch brew bubbling
jackolantern_big jackolantern_carved_large
jackolantern_small jackolantern_carved_small
lampPost lamp_post_gothic
lollipopA lollipop_purple
lollipopB lollipop_orange
pathCobbled path_cobble
pathDirt path_stones
shrine shrine_gothic
treeA_graveyard tree_twisted_1
treeB_graveyard tree_twisted_2
treeC_graveyard tree_twisted_3
treeD_graveyard tree_twisted_4
`)
/** Finds out by which sides a road or shore leaves a tile, from where its paint reaches the rim. */
const SIDES = { hex: { e: [1, 0], se: [0.5, 0.866], sw: [-0.5, 0.866], w: [-1, 0], nw: [-0.5, -0.866], ne: [0.5, -0.866] }, square: { e: [1, 0], s: [0, 1], w: [-1, 0], n: [0, -1] } }
function edges(geos, shape, paint, all) {
  const rays = new Rays(geos), top = (x, z) => { const h = rays.cast(x, 5, z, 0, -1, 0); return !!h && paint.test(geos[rays.owner[h.tri]].src.getName()) }
  return Object.entries(SIDES[shape]).filter(([, [x, z]]) => (all ? [-0.6, 0, 0.6] : [0]).every((o) => top(x * 0.97 - z * o, z * 0.97 + x * o))).map(([k]) => k).join(' ')
}
export default {
  family: 'toy', credit: 'legacy-dungeon', tags: '', colors: false,
  material: (pack, n, g) => { if (n === 'Glass') { g.col = null; return pack.glass() } if (n === 'Gold') return pack.useFlat().then(() => ({ mat: 'flat', flat: [0.84, 0.5, 0.09], finish: 'metal' })) },
  finish: (n) => /gold/i.test(n) ? 'metal' : /metal/i.test(n) ? 'satin' : /blue|red|yellow|orange|purple|glass/i.test(n) ? 'satin' : 'matte',
  async build(pack, plain) {
    const dir = (p) => `kaykit/${p}/**/*.gl*`, base = (f) => path.basename(f).replace(/(\.gltf)?\.(glb|gltf)$/, '')
    // --- dungeon
    pack.def = { ...this, credit: 'legacy-dungeon', tags: 'dungeon fantasy medieval rpg' }
    const files = new Map(pack.files(dir('legacy-dungeon')).map((f) => [base(f), f]))
    await plain(pack, { ...pack.def, files: dir('legacy-dungeon'), model(src) {
      if (D.has(src)) { const t = D.get(src), o = { ...t }; if (/^torch/.test(t.name)) Object.assign(o, { origin: 'keep', light: [0, 0.8, 0.4] }); if (/^door/.test(t.name)) o.tags = 'entrance'; if (/^pit|bookcase|weapon_rack/.test(t.name)) o.col = /^pit/.test(t.name) ? 'mesh' : 'box'; if (/^book_/.test(t.name)) o.col = 'none'; return o }
      let m = /^potion(Large|Medium|Small)_(\w+)/.exec(src); if (m) return { name: `potion_${m[1].toLowerCase()}_${m[2]}`, tags: 'pickup alchemy', col: 'none' }
      m = /^scaffold_(.+)/.exec(src); if (m) return { name: 'scaffold_wood_' + lower(m[1]).replace('corner_both', 'corner').replace('small_', 'narrow_'), role: /stairs/.test(src) ? 'stairs' : 'floor', kit: { name: 'scaffold', grid: [4, 2, 4], scheme: 'tile' }, origin: 'keep', col: 'mesh', tags: 'mine platform walkway' }
      m = /^(axe|axeDouble|dagger|hammer|sword|staff|shield|crossbow)_(common|uncommon|rare)$/.exec(src); if (m) { const n = `${{ axeDouble: 'axe_twin', sword: 'sword_loot', dagger: 'dagger_loot', shield: 'shield_loot', hammer: 'hammer_loot', axe: 'axe_loot', crossbow: 'crossbow_loot' }[m[1]] ?? m[1]}_${RARE[m[2]]}${m[1] === 'staff' ? '_gem' : ''}`.replace('staff_iron_gem', 'staff_twig').replace('staff_steel_gem', 'staff_amethyst').replace('staff_gold_gem', 'staff_ruby'); return { name: n, ...held(n, m[1] === 'crossbow' || m[1] === 'shield' ? '' : 'x'), tags: `loot ${m[2]} rarity rpg` } }
      return null
    } })
    for (const [tier, name] of Object.entries(RARE)) for (const kind of ['', '_empty', '_mimic']) { // chest and lid come as two files
      const b = files.get(`chest_${tier}${kind}`), t = files.get(`chestTop_${tier}${kind}`); if (!b || !t) continue
      const body = (await pack.load(b)).geos, top = (await pack.load(t)).geos, B = pack.box(body), T = pack.box(top), y = 0.6, z = B.lo[2] + 0.06
      const move = [B.mid[0] - T.mid[0], y + 0.16, B.mid[2] - T.mid[2]]; for (const g of top) { pack.move(g, move); if (kind === '_mimic') pack.turn(g, 'x', -32, [0, y, z]); g.part = 'lid' }
      await pack.add(kind === '_mimic' ? `mimic_chest_${name}` : `chest_${name}${kind === '_empty' ? '_skull' : ''}`, [...body, ...top], { pivots: { lid: { at: [0, y, z] } }, hinge: { part: 'lid', axis: 'x', open: -1.8 }, col: 'box', tags: kind === '_mimic' ? 'monster teeth treasure trap' : 'treasure loot' })
    }
    // --- party games
    pack.def = { ...this, credit: 'legacy-mini-game-variety', tags: 'party minigame platformer obstacle' }
    await plain(pack, { ...pack.def, files: dir('legacy-mini-game-variety'), model(src) {
      if (/^chara/.test(src)) return null; if (G.has(src)) { const t = G.get(src); return { ...t, col: /^tree/.test(t.name) ? 'trunk' : /detail|plant/.test(t.name) ? 'none' : /grate|frame/.test(t.name) ? 'mesh' : undefined, trunk: /^tree/.test(t.name) ? [0.3, 1.2] : undefined } }
      let m = /^tile(High|Large|Low|Medium|Small)_(\w+)/.exec(src); if (m) { const c = COLOUR[m[2]] ?? { desert: 'desert', forest: 'grass' }[m[2]]; return { name: `ground_${c}_${m[1].toLowerCase()}`, role: 'floor', kit: { name: 'ground', grid: [2, 0.5, 2], scheme: 'tile' }, origin: 'keep', col: 'box', tags: 'terrain tile block' } }
      m = /^tileSlope(Low|Medium)(High|Medium)[._]+(\w+)/.exec(src); if (m) { const c = COLOUR[m[3]] ?? { desert: 'desert', forest: 'grass' }[m[3]]; return { name: `ground_${c}_slope_${m[1].toLowerCase()}_${m[2].toLowerCase()}`, turn: [['y', -90]], role: 'slope', kit: { name: 'ground', grid: [2, 0.5, 2], scheme: 'tile' }, origin: 'keep', col: 'mesh', tags: 'terrain tile ramp' } }
      m = /^(blaster|slingshot|swiper|swiperDouble|swiperLong|powerupBlock)_(team\w+)/.exec(src); if (m) { const n = `${{ blaster: 'blaster_round', swiper: 'swiper', swiperDouble: 'swiper_double', swiperLong: 'swiper_long', powerupBlock: 'mystery_box', slingshot: 'slingshot' }[m[1]]}_${COLOUR[m[2]]}`, o = { name: n }; if (m[1] === 'blaster') Object.assign(o, held(n, '')); if (/swiper/i.test(m[1])) Object.assign(o, { tags: 'spinning bar obstacle hazard', part: undefined }); if (m[1] === 'slingshot') Object.assign(o, held(n, ''), { tip: undefined, tags: 'catapult weapon' }); return o }
      return null
    } })
    // --- halloween
    pack.def = { ...this, credit: 'legacy-spooktober', tags: 'halloween spooky' }
    await plain(pack, { ...pack.def, files: dir('legacy-spooktober'), model(src) {
      if (H.has(src)) { const t = H.get(src), o = { ...t }; if (/^tree/.test(t.name)) Object.assign(o, { col: 'trunk', trunk: [0.25, 1.6], tags: 'dead swamp' }); if (/^lamp_post/.test(t.name)) o.light = [0, 2.6, 0]; if (/candle/.test(t.name)) o.light = [0, 0.9, 0]; return o }
      const m = /^tile(High|Low|Medium|Small)_graveyard/.exec(src); if (m) return { name: `ground_grave_${m[1].toLowerCase()}`, role: 'floor', kit: { name: 'ground', grid: [2, 0.5, 2], scheme: 'tile' }, origin: 'keep', col: 'box', tags: 'terrain tile block' }
      return null
    } })
    // --- square and hexagon map tiles
    pack.def = { ...this, credit: 'legacy-medieval-builder', tags: 'map strategy miniature' }
    await plain(pack, { ...pack.def, files: dir('legacy-medieval-builder'), model(src) {
      if (/noSides|_empty$|^hex_forest|^hex_water/.test(src)) return null
      const land = { forest: 'grass', rock: 'rock', sand: 'sand' }; let m = /^(square|hex)_(forest|rock|sand)_detail$/.exec(src); if (m) return tile(`${m[1]}_${land[m[2]]}`)
      m = /^(square|hex)_(forest|rock|sand)_road([A-M])_detail$/.exec(src); if (m) return tile(`${m[1]}_${land[m[2]]}_road_${m[3].toLowerCase()}`, 'road')
      m = /^square_(forest|rock|sand)_water(InnerCorner|OuterCorner|Straight)$/.exec(src); if (m) return tile(`square_${land[m[1]]}_shore_${{ InnerCorner: 'inner', OuterCorner: 'outer', Straight: 'straight' }[m[2]]}`, 'water')
      m = /^hex_(rock|sand)_transition([AB])$/.exec(src); if (m) return tile(`hex_${land[m[1]]}_to_${m[2] === 'B' ? 'snow' : { rock: 'grass', sand: 'grass' }[m[1]]}`)
      if (src === 'square_water_detail') return tile('square_water')
      m = { farm_plot: 'mini_farm_field', bridge_roofed: 'mini_bridge_roofed', bridge: 'mini_bridge', mountain: 'mini_mountain_snowless', forest: 'mini_forest_dense', detail_hill: 'mini_hill_trees' }[src]; return m ? { name: m, origin: 'keep', human: 8, col: 'mesh' } : null
      function tile(name, find) {
        const hex = /^hex/.test(name), o = { name, role: 'floor', kit: { name: hex ? 'hexagon' : 'squares', grid: hex ? [2, 1, 1.732] : [2, 1, 2] }, origin: 'keep', shift: [0, -1, 0], col: 'box', tags: 'tile board terrain' }
        if (find) o.edit = (geos, own) => { own.edges = edges(geos, hex ? 'hex' : 'square', find === 'water' ? /water/i : /sand/.test(name) ? /^Brown$|BrownLight|^Mud/ : /^Beige$/, find === 'water') }
        return o
      }
    } })
  },
}
