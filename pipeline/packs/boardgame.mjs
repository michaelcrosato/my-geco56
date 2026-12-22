// KayKit Board Game Bits: dice, dominoes, pawns, coins and cards, large enough to fill a table seen from close by.
import { lower, numbered, rules } from '../lib/names.mjs'
const NAMES = [[/^building_/, 'piece_house_'], [/^coin_(\d+)_/, 'piece_coin_$1_'], [/^coin_/, 'piece_coin_blank_'], [/^container_/, 'tray_'], [/^cube_/, 'piece_cube_'], [/^D(\d+)_A$/, 'dice_d$1_white'], [/^D(\d+)_B$/, 'dice_d$1_round_white'], [/^D(\d+)_A_/, 'dice_d$1_'], [/^D(\d+)_B_/, 'dice_d$1_round_'], [/^D(\d+)_C_/, 'dice_d$1_number_'], [/^D(\d+)_/, 'dice_d$1_'], [/^domino_tile_(\d)-(\d)/, 'domino_$1_$2'], [/^flag_/, 'piece_flag_'], [/^playercard_/, 'card_hero_'], [/^card_hero_skeleton/, 'card_skeleton'], [/^playerstand/, 'card_stand'], [/^tile_(barbarian|knight|mage|rogue|skeleton)/, 'counter_$1'], [/^tile_/, 'counter_'], [/^token_/, 'piece_token_']]
export default {
  family: 'toy', credit: 'board-game-bits', files: 'kaykit/board-game-bits/**/Assets/gltf/*.gltf', tags: 'board game tabletop piece',
  rename: (b) => b === 'boardgame_bits' ? 'pieces' : b.replace(/_badge$/, ''), texture: (b) => b === 'pieces' ? { exact: true, size: 512, rough: 0.4 } : /^dice/.test(b) ? { size: 512, quality: 80, rough: 0.35 } : { size: 384, quality: 80, rough: 0.5 },
  material: (pack, name) => /metallic/.test(name) ? pack.metalPieces ??= null : null,
  model(src) { const n = lower(numbered(rules(src, NAMES))); return { name: n, col: /^dice_d6/.test(n) ? 'box' : /^dice/.test(n) ? 'hull' : /^tray/.test(n) ? 'mesh' : /^piece_(pawn|token|coin)|^counter/.test(n) ? 'cylinder' : 'box' } },
}
