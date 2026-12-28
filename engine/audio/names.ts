// Which sound a name stands for, and how each kind of sound behaves. The build reads ALSO too (pipeline/audio.mjs writes engine/needs/audio.json from it).
import type { Bus } from './mixer'

/** Other words for a sound. The word on the left plays the sound on the right, from the library when it is packed, else synthesised. */
export const ALSO: Record<string, string> = {
  click: 'ui_ok', select: 'ui_ok', confirm: 'ui_ok', ok: 'ui_ok', ui_click: 'ui_ok', ui_select: 'ui_ok', ui_confirm: 'ui_ok', button: 'ui_ok', hover: 'ui_move', ui_hover: 'ui_move', ui_soft: 'ui_move', cancel: 'ui_back', back: 'ui_back', ui_cancel: 'ui_back', error: 'ui_error', wrong: 'ui_error', denied: 'ui_error', ui_wrong: 'ui_error', open: 'ui_open', ui_toggle: 'switch', type: 'ui_type', typing: 'ui_type', page: 'ui_open',
  step: 'footstep_dirt', footstep: 'footstep_dirt', footsteps: 'footstep_dirt', footstep_rock: 'footstep_stone', footstep_concrete: 'footstep_stone', footstep_tile: 'footstep_stone', footstep_road: 'footstep_stone', footstep_boards: 'footstep_wood', footstep_packed: 'footstep_sand', footstep_piste: 'footstep_snow', footstep_path: 'footstep_gravel', footstep_ice: 'footstep_snow', footstep_leaves: 'footstep_grass', footstep_mud: 'footstep_water',
  death: 'die', dead: 'die', enemy_die: 'die', enemy_death: 'die', player_hurt: 'hurt', damage: 'hurt', ouch: 'hurt', enemy_hurt: 'hit', punch: 'hit', kick: 'hit', hit_flesh: 'hit', hit_hurt: 'hit', smash: 'hit_heavy', slam: 'hit_heavy', hit_big: 'hit_heavy', hit_crit: 'hit_heavy', crit: 'hit_heavy', hit_blunt: 'hit_heavy', stomp: 'hit_heavy',
  slash: 'swing', sword: 'swing', sword_swing: 'swing', attack: 'swing', swoosh: 'swing', swish: 'swing', swing_light: 'swing', sword_hit: 'hit_metal', shield_hit: 'block', clash: 'parry', sword_clash: 'parry', shield_block: 'block', roll: 'dash', dodge: 'dash', throw: 'whoosh',
  shoot: 'shot', gun: 'shot', gunshot: 'shot', pistol: 'shot', shot_pistol: 'shot', rifle: 'shot_rifle', shotgun: 'shot_shotgun', sniper: 'shot_rifle', shot_sniper: 'shot_rifle', machinegun: 'shot_rifle', revolver: 'shot', smg: 'shot_rifle', shot_smg: 'shot_rifle', shot_revolver: 'shot', launcher: 'rocket', crossbow: 'bow', arrow: 'bow', fire_gun: 'shot', draw_gun: 'reload', gun_reload: 'reload', gun_empty: 'empty', flamethrower: 'flame', silencer: 'shot_silenced', empty_click: 'empty', dry_fire: 'empty', zap: 'laser', blaster: 'laser', railgun: 'laser_big', beam: 'laser_big', missile: 'rocket', launch: 'rocket',
  explode: 'explosion', boom: 'explosion', bomb: 'explosion', blast: 'explosion_small', explosion_huge: 'explosion_big', electricity: 'lightning', shock: 'lightning', spark: 'lightning', spell: 'magic', magic_cast: 'magic', cast: 'magic', freeze: 'ice', warp: 'teleport', portal: 'teleport', respawn: 'teleport', use: 'switch', interact: 'switch', buff: 'heal', debuff: 'curse', poison: 'curse', burn: 'fireball',
  collect: 'pickup', item: 'pickup', grab: 'pickup', money: 'coin', gold: 'coin', cash: 'coin', diamond: 'gem', crystal: 'gem', upgrade: 'powerup', bonus: 'powerup', power_up: 'powerup', power_down: 'powerdown', level_up: 'levelup', health: 'heal', build: 'impact_wood', place: 'impact_wood', sell: 'coin',
  victory: 'win', fanfare: 'win', success: 'checkpoint', complete: 'win', win_round: 'win', game_over: 'lose', gameover: 'lose', defeat: 'lose', fail: 'lose', start: 'go', count: 'countdown', secret: 'gem', discovery: 'levelup', wave: 'horn', wave_start: 'horn',
  door: 'door_open', door_wood: 'door_open', door_metal: 'door_tech', door_slide: 'door_tech', gate: 'door_open', chest_open: 'chest', lock: 'unlock', key: 'unlock', lever: 'switch', bounce_soft: 'bounce', boing: 'bounce', spring: 'bounce', bump: 'impact_soft', thud: 'impact_soft', fall: 'land', break: 'break_wood', shatter: 'break_glass', glass: 'break_glass', crumble: 'break_stone', crate: 'break_wood',
  campfire: 'fire', bonfire: 'fire', fireplace: 'fire', torch: 'fire', lava: 'fire', waterfall: 'river', stream: 'river', fountain: 'river', brook: 'river', sea: 'ocean', waves: 'ocean', beach: 'ocean', storm: 'rain', blizzard: 'wind', night: 'crickets', engine_hum: 'hum', machine: 'hum', generator: 'hum',
  water: 'splash', drop: 'drip', nitro: 'boost', turbo: 'boost', drift: 'skid', brake: 'skid', tyre: 'skid', screech: 'skid', honk: 'horn', crash: 'impact_metal', car_crash: 'impact_metal', monster: 'growl', zombie: 'moan', scream: 'roar', bird: 'chirp', crowd: 'cheer', clap: 'applause', radar: 'sonar', warning: 'alarm', buzzer: 'ui_error', notification: 'beep', message: 'beep', eat: 'crunch', bite: 'crunch', drink: 'bubbles',
}

/** Library sounds that serve for the engine's own names, best first. They are used when the build has them. */
export const LIBRARY: Record<string, string[]> = {
  pickup: ['pickup_item_common'], gem: ['pickup_gem'], powerup: ['pickup_powerup'], levelup: ['jingle_level_up'], heal: ['magic_heal'], win: ['win_fanfare'], lose: ['jingle_game_over'],
  swing: ['sword_swing'], swing_heavy: ['whoosh_heavy'], whoosh: ['swoosh'], bounce: ['cartoon_boing'], skid: ['tyre_skid'], skid_loop: ['tyre_skid_loop'], hit: ['hit_punch'], hit_heavy: ['impact_heavy_hard'], hit_metal: ['sword_clash'], parry: ['sword_clash'], block: ['sword_hit_shield'], hurt: ['player_hurt'], die: ['enemy_die'], splat: ['gore_squish'], crunch: ['eat_bite'],
  impact_wood: ['wood_hit'], impact_metal: ['metal_drop'], impact_soft: ['thud_desk'], break_glass: ['glass_break'], break_wood: ['wood_break'], break_stone: ['mining_dig_stone'],
  shot: ['shot_pistol'], smg: ['shot_smg'], revolver: ['shot_revolver'], sniper: ['shot_sniper'], bow: ['bow_shoot'], flame: ['flamethrower'], draw_gun: ['pistol_slide_rack'], reload: ['gun_reload'], empty: ['gun_empty'], shell: ['shell_casing_drop'], laser: ['laser_shot'], laser_big: ['plasma_cannon_blast'], plasma: ['blaster_shot'], rocket: ['rocket_small_launch'], magic: ['magic_cast'], fireball: ['magic_fire_cast'], ice: ['ice_freeze'], lightning: ['magic_lightning'], shield: ['magic_shield_up'], curse: ['magic_dark_curse'],
  door_tech: ['scifi_door'], chest: ['chest_open'], unlock: ['door_unlock_open'], switch: ['switch_lever'], clank: ['metal_clang'], bell: ['church_bell'], gong: ['gong_hit'], horn: ['car_horn'], alarm: ['alarm_loop'], siren: ['siren_wail_us_loop'], siren_loop: ['siren_wail_us_loop'], heartbeat_loop: ['heartbeat_60bpm_loop'], fire: ['fire_loop', 'campfire'], fire_loop: ['campfire'], river_loop: ['river'], rain_loop: ['rain_light'], wind_loop: ['wind'], hum_loop: ['air_conditioner_hum_loop'], splash: ['splash_big'], drip: ['water_drip'], growl: ['monster_growl'], roar: ['monster_roar'], moan: ['zombie'], squeak: ['rat_squeak'], chirp: ['bird_chirp'], cheer: ['crowd_cheer'],
}
/** Places that borrow the recorded ambience of another. */
export const PLACE_LIKE: Record<string, string> = {
  pinewood: 'forest', autumn: 'wind_reeds', birds: 'birds_dawn', cherry: 'birds_dawn', farmland: 'meadow', mushroom: 'forest', island: 'beach', canyon: 'desert', wasteland: 'desert', graveyard: 'night', volcano: 'lava', crystal: 'cave', alien: 'scifi_hall', moon: 'spaceship_interior', space: 'spaceship_interior', rain: 'rain_light', stream: 'river', mine: 'cave', temple: 'cave', castle: 'dungeon', sewer: 'culvert_gurgle', house: 'fireplace', station: 'facility', scifi: 'scifi_hall', warehouse: 'fan', office: 'server_room', hospital: 'control_room', stadium: 'crowd', school: 'children_play', harbour: 'harbour_creak', ship: 'ship_creak', sea: 'ocean', hell: 'fire', battlefield: 'war',
}
export interface Traits { bus?: Bus; vary?: number; priority?: number; limit?: number; range?: number; duck?: number; gap?: number; /** Seconds it lasts when nobody asked for a loop. */ once?: number }
/** How sounds behave, by the start of their name. The first that fits counts. */
const TRAITS: [RegExp, Traits][] = [
  [/^ui_|^(beep|blip|tick|countdown)/, { bus: 'ui', vary: 0, priority: 8, limit: 3 }],
  [/^(win|lose|levelup|fanfare|jingle)/, { bus: 'ui', vary: 0, priority: 9, limit: 2, duck: 0.75 }],
  [/^(go|lap|checkpoint|powerup|powerdown|chest|heal)/, { vary: 0, priority: 7, limit: 3, duck: 0.25 }],
  [/^(coin|gem|pickup)/, { vary: 0.05, priority: 5, limit: 6, gap: 0.04 }],
  [/^(footstep|shell|tick)/, { vary: 0.7, priority: 1, limit: 6, range: 26 }],
  [/^(land|jump|dash|swing|whoosh|flip|leap|soar|dive|skim|tumble|whirl)/, { vary: 0.5, priority: 3, limit: 5, range: 32 }],
  [/^explosion_big|^thunder/, { vary: 0.25, priority: 8, limit: 4, range: 260, duck: 0.3 }],
  [/^(explosion|rocket|laser_big|roar)/, { vary: 0.35, priority: 7, limit: 6, range: 160 }],
  [/^flame/, { vary: 0.3, priority: 5, limit: 4, range: 60, gap: 0.22 }],
  [/^(shot|burst|laser|plasma|blaster)|^(pistol|revolver|rifle|smg|shotgun|sniper|launcher|bow|crossbow)$/, { vary: 0.2, priority: 5, limit: 9, range: 120, gap: 0.03 }],
  [/^(hit|parry|block|break|hurt|die|impact|clank)/, { vary: 0.5, priority: 5, limit: 7, range: 50 }],
  [/^fire$/, { vary: 0, priority: 4, limit: 6, range: 26, once: 3 }], [/^skid/, { vary: 0.3, priority: 4, limit: 6, range: 45, once: 0.9 }],
  [/^(rain|wind|fire|river|ocean|hum|crickets)/, { vary: 0, priority: 4, limit: 6, range: 26 }],
  [/^(alarm|siren)/, { vary: 0, priority: 6, limit: 4, range: 120, once: 4 }], [/^(horn|bell|gong)/, { vary: 0.05, priority: 6, limit: 4, range: 120 }],
]
export const traitsOf = (name: string): Traits => TRAITS.find(([re]) => re.test(name))?.[1] ?? {}

const SURFACES: [RegExp, string][] = [
  [/snow|frost|ice|icy/, 'snow'], [/sand|beach|dune|desert/, 'sand'], [/mud|bog/, 'mud'], [/water|puddle|swamp|shallow/, 'water'], [/leaf|leaves|autumn/, 'leaves'], [/gravel|pebble|path|rubble|cobble/, 'gravel'], [/grass|meadow|lawn|moss|hay|bush|plant/, 'grass'],
  [/wood|plank|crate|barrel|bridge|deck|table|chair|board|log|parquet|floor_house|cabin/, 'wood'], [/metal|iron|steel|grate|hull|panel|pipe|tin|copper|gold|silver|chrome|car|robot|mech/, 'metal'], [/carpet|rug|cloth|fabric|wool|bed|pillow|cushion|felt/, 'carpet'],
  [/stone|rock|brick|concrete|marble|tile|asphalt|road|pavement|slate|granite|cave|dungeon|castle|ruin|temple|crypt|cliff|street/, 'stone'], [/dirt|soil|earth|ground|clay|farm|field/, 'dirt'], [/glass|crystal|gem|diamond/, 'glass'],
]
/** What something is made of, judging by its name: 'grass', 'wood', 'stone', 'metal', 'sand', 'snow', 'water', 'gravel', 'dirt', 'carpet', 'glass'. */
export function surfaceFrom(words: string): string | undefined { const w = words.toLowerCase(); return SURFACES.find(([re]) => re.test(w))?.[1] }
