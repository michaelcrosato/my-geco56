// Which sound a name stands for, and how each kind of sound behaves. The build reads ALSO too (pipeline/audio.mjs writes engine/needs/audio.json from it).
import type { Bus } from './mixer'

/** Other words for a sound. The word on the left plays the sound on the right, from the library when it is packed, else synthesised. */
export const ALSO: Record<string, string> = {
  click: 'ui_ok', select: 'ui_ok', confirm: 'ui_ok', ok: 'ui_ok', ui_click: 'ui_ok', ui_select: 'ui_ok', ui_confirm: 'ui_ok', button: 'ui_ok', hover: 'ui_move', ui_hover: 'ui_move', ui_soft: 'ui_move', cancel: 'ui_back', back: 'ui_back', ui_cancel: 'ui_back', error: 'ui_error', wrong: 'ui_error', denied: 'ui_error', ui_wrong: 'ui_error', open: 'ui_open', ui_toggle: 'switch', type: 'ui_type', typing: 'ui_type', page: 'ui_open',
  step: 'footstep_dirt', footstep: 'footstep_dirt', footsteps: 'footstep_dirt', footstep_mud: 'footstep_water', footstep_rock: 'footstep_stone', footstep_concrete: 'footstep_stone', footstep_tile: 'footstep_stone', footstep_road: 'footstep_stone', footstep_path: 'footstep_gravel', footstep_ice: 'footstep_snow', footstep_leaves: 'footstep_grass',
  death: 'die', dead: 'die', enemy_die: 'die', enemy_death: 'die', player_hurt: 'hurt', damage: 'hurt', ouch: 'hurt', enemy_hurt: 'hit', punch: 'hit', kick: 'hit', hit_flesh: 'hit', hit_hurt: 'hit', smash: 'hit_heavy', slam: 'hit_heavy', hit_big: 'hit_heavy', hit_crit: 'hit_heavy', crit: 'hit_heavy', hit_blunt: 'hit_heavy', stomp: 'hit_heavy',
  slash: 'swing', sword: 'swing', sword_swing: 'swing', attack: 'swing', swoosh: 'swing', swish: 'swing', swing_light: 'swing', sword_hit: 'hit_metal', clash: 'parry', sword_clash: 'parry', shield_block: 'block', roll: 'dash', dodge: 'dash', throw: 'whoosh',
  shoot: 'shot', gun: 'shot', gunshot: 'shot', pistol: 'shot', shot_pistol: 'shot', rifle: 'shot_rifle', shotgun: 'shot_shotgun', sniper: 'shot_rifle', shot_sniper: 'shot_rifle', machinegun: 'shot_rifle', fire_gun: 'shot', silencer: 'shot_silenced', empty_click: 'empty', dry_fire: 'empty', zap: 'laser', blaster: 'laser', railgun: 'laser_big', beam: 'laser_big', missile: 'rocket', launch: 'rocket',
  explode: 'explosion', boom: 'explosion', bomb: 'explosion', blast: 'explosion_small', explosion_huge: 'explosion_big', electricity: 'lightning', shock: 'lightning', spark: 'lightning', spell: 'magic', magic_cast: 'magic', cast: 'magic', freeze: 'ice', warp: 'teleport', portal: 'teleport', buff: 'heal', debuff: 'curse', poison: 'curse', burn: 'fireball',
  collect: 'pickup', item: 'pickup', grab: 'pickup', money: 'coin', gold: 'coin', cash: 'coin', diamond: 'gem', crystal: 'gem', upgrade: 'powerup', bonus: 'powerup', power_up: 'powerup', power_down: 'powerdown', level_up: 'levelup', health: 'heal', build: 'impact_wood', place: 'impact_wood', sell: 'coin',
  victory: 'win', fanfare: 'win', success: 'checkpoint', complete: 'win', win_round: 'win', game_over: 'lose', gameover: 'lose', defeat: 'lose', fail: 'lose', start: 'go', count: 'countdown', secret: 'gem', discovery: 'levelup', wave: 'horn', wave_start: 'horn',
  door: 'door_open', door_wood: 'door_open', door_metal: 'door_tech', door_slide: 'door_tech', gate: 'door_open', chest_open: 'chest', lock: 'unlock', key: 'unlock', lever: 'switch', bounce_soft: 'bounce', boing: 'bounce', spring: 'bounce', bump: 'impact_soft', thud: 'impact_soft', fall: 'land', break: 'break_wood', shatter: 'break_glass', glass: 'break_glass', crumble: 'break_stone', crate: 'break_wood',
  water: 'splash', drop: 'drip', nitro: 'boost', turbo: 'boost', drift: 'skid', brake: 'skid', tyre: 'skid', screech: 'skid', honk: 'horn', crash: 'impact_metal', car_crash: 'impact_metal', monster: 'growl', zombie: 'moan', scream: 'roar', bird: 'chirp', crowd: 'cheer', clap: 'applause', heartbeat_loop: 'heartbeat', radar: 'sonar', warning: 'alarm', buzzer: 'ui_error', notification: 'beep', message: 'beep', eat: 'crunch', bite: 'crunch', drink: 'bubbles',
}

/** Library sounds that serve for the engine's own names, best first. They are used when the build has them. */
export const LIBRARY: Record<string, string[]> = {
  swing: ['sword_swing', 'whoosh_fast'], swing_heavy: ['whoosh_heavy'], dash: ['whoosh_fast'], whoosh: ['whoosh_medium'], bounce: ['boing'], land: ['land_soft'], skid: ['tyre_skid'], hit: ['hit_punch'], hit_heavy: ['hit_big'], hit_metal: ['sword_hit'], parry: ['sword_clash'], block: ['shield_block'], hurt: ['grunt'], die: ['scream'], crunch: ['bite'],
  impact_wood: ['wood_hit'], impact_metal: ['metal_hit'], impact_stone: ['stone_hit'], impact_soft: ['thud'], break_glass: ['glass_break'], break_wood: ['wood_break'], break_stone: ['rock_break'], shot: ['shot_pistol'], reload: ['gun_reload'], empty: ['gun_empty'], shell: ['shell_drop'],
  door_open: ['door_open_wood'], door_close: ['door_close_wood'], door_tech: ['door_scifi'], chest: ['chest_open'], unlock: ['lock_open'], switch: ['switch_click'], clank: ['metal_clang'], horn: ['car_horn'], siren: ['siren_police'], drip: ['water_drip'], splash: ['splash_big'], bubbles: ['bubble'], growl: ['monster_growl'], roar: ['monster_roar'], moan: ['zombie_moan'], chirp: ['bird_chirp'], cheer: ['crowd_cheer'], applause: ['crowd_applause'], magic: ['magic_cast'],
}
/** Places that borrow the recorded ambience of another. */
export const PLACE_LIKE: Record<string, string> = {
  autumn: 'pinewood', cherry: 'forest_spring', farmland: 'meadow', savanna: 'cicadas', island: 'beach', canyon: 'desert', wasteland: 'sandstorm', snow: 'snow_wind', blizzard: 'snow_wind', volcano: 'lava', graveyard: 'night', dungeon: 'cave', crypt: 'cave_wind', mine: 'cave', sewer: 'cave', lab: 'facility', crickets: 'night', river: 'stream', wind: 'wind_trees', village: 'market', crowd: 'stadium',
}
export interface Traits { bus?: Bus; vary?: number; priority?: number; limit?: number; range?: number; duck?: number; gap?: number }
/** How sounds behave, by the start of their name. The first that fits counts. */
const TRAITS: [RegExp, Traits][] = [
  [/^ui_|^(beep|blip|tick|countdown)/, { bus: 'ui', vary: 0, priority: 8, limit: 3 }],
  [/^(win|lose|levelup|fanfare|jingle)/, { bus: 'ui', vary: 0, priority: 9, limit: 2, duck: 0.75 }],
  [/^(go|lap|checkpoint|powerup|powerdown|chest|heal)/, { vary: 0, priority: 7, limit: 3, duck: 0.25 }],
  [/^(coin|gem|pickup)/, { vary: 0.05, priority: 5, limit: 6, gap: 0.04 }],
  [/^(footstep|shell|tick)/, { vary: 0.7, priority: 1, limit: 6, range: 26 }],
  [/^(land|jump|dash|swing|whoosh)/, { vary: 0.5, priority: 3, limit: 5, range: 32 }],
  [/^explosion_big|^thunder/, { vary: 0.25, priority: 8, limit: 4, range: 260, duck: 0.3 }],
  [/^(explosion|rocket|laser_big|roar)/, { vary: 0.35, priority: 7, limit: 6, range: 160 }],
  [/^(shot|laser|plasma)/, { vary: 0.2, priority: 5, limit: 9, range: 120, gap: 0.03 }],
  [/^(hit|parry|block|break|hurt|die|impact|clank)/, { vary: 0.5, priority: 5, limit: 7, range: 50 }],
  [/^(rain|wind|fire|river|ocean|hum|crickets)/, { vary: 0, priority: 4, limit: 6, range: 26 }],
  [/^(alarm|siren|horn|bell|gong)/, { vary: 0.05, priority: 6, limit: 4, range: 120 }],
]
export const traitsOf = (name: string): Traits => TRAITS.find(([re]) => re.test(name))?.[1] ?? {}

const SURFACES: [RegExp, string][] = [
  [/snow|frost|ice|icy/, 'snow'], [/sand|beach|dune|desert/, 'sand'], [/water|puddle|swamp|mud|shallow/, 'water'], [/gravel|pebble|path|rubble|cobble/, 'gravel'], [/grass|meadow|lawn|leaf|leaves|moss|hay|bush|plant/, 'grass'],
  [/wood|plank|crate|barrel|bridge|deck|table|chair|board|log|parquet|floor_house|cabin/, 'wood'], [/metal|iron|steel|grate|hull|panel|pipe|tin|copper|gold|silver|chrome|car|robot|mech/, 'metal'], [/carpet|rug|cloth|fabric|wool|bed|pillow|cushion|felt/, 'carpet'],
  [/stone|rock|brick|concrete|marble|tile|asphalt|road|pavement|slate|granite|cave|dungeon|castle|ruin|temple|crypt|cliff|street/, 'stone'], [/dirt|soil|earth|ground|clay|farm|field/, 'dirt'], [/glass|crystal|gem|diamond/, 'glass'],
]
/** What something is made of, judging by its name: 'grass', 'wood', 'stone', 'metal', 'sand', 'snow', 'water', 'gravel', 'dirt', 'carpet', 'glass'. */
export function surfaceFrom(words: string): string | undefined { const w = words.toLowerCase(); return SURFACES.find(([re]) => re.test(w))?.[1] }
