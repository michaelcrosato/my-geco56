// Everybody ready to fight: abilities, twelve heroes, fourteen foes and four bosses, each in four casts, and how they think.
import { fail, suggest } from '../../core/errors'
import type { Ability, AbilityOptions, BattleState, FighterOptions, BattleKind } from './rules'
import { STATES, THINGS } from './things'
import { type Forms, say, t, texts } from '../../ui/lines'

export const ABILITIES: Record<string, AbilityOptions> = { /* what a fighter can do, below a small picture, max 16 */
  // heroes
  sword: { label: t`Sword`, icon: 'sword', damage: 3, move: 'attack' },
  bash: { label: t`Shield bash`, icon: 'shield_bash', damage: 1, push: 2, wait: 2, move: 'block', close: true },
  wall: { label: t`Shield wall`, icon: 'shield', reach: 0, shape: 'around', size: 1, at: 'self', shield: 2, self: 'guard', wait: 3, move: 'block' },
  bow: { label: t`Bow`, icon: 'bow_arrow', reach: [2, 6], damage: 3, hit: 90, move: 'bow_shoot', shot: 'arrow' },
  pin: { label: t`Pinning shot`, icon: 'trap', reach: [2, 6], damage: 2, hit: 100, state: { root: 1, mark: 1 }, wait: 3, move: 'bow_shoot', shot: 'arrow' },
  watch: { label: t`Watch`, icon: 'eye', reach: 0, watch: 2, wait: 2, move: 'guard' },
  dagger: { label: t`Dagger`, icon: 'dagger', damage: 3, flank: 2, move: 'stab' },
  hook: { label: t`Hook`, icon: 'hook', reach: [2, 4], pull: 3, damage: 1, wait: 2, move: 'throw', shot: 'none' },
  vault: { label: t`Vault`, icon: 'jump', reach: 3, leap: true, at: 'free', free: true, wait: 3, move: 'jump' },
  spark: { label: t`Fire bolt`, icon: 'flame', reach: 5, damage: 2, element: 'fire', move: 'cast', shot: 'orb', color: '#ff8a3c' },
  fireball: { label: t`Fireball`, icon: 'fireball', reach: 5, shape: 'blast', size: 1, damage: 3, element: 'fire', over: true, state: { burn: 2 }, wait: 3, move: 'cast_big', shot: 'orb', fx: 'explosion', color: '#ff7a2e', close: true },
  frost: { label: t`Frost breath`, icon: 'snowflake', shape: 'cone', size: 3, damage: 1, element: 'ice', state: { freeze: 1 }, wait: 4, move: 'cast_big', fx: 'frost', color: '#8fdcff' },
  mace: { label: t`Mace`, icon: 'hammer', damage: 2, element: 'holy', move: 'attack' },
  mend: { label: t`Mend`, icon: 'heal', reach: 4, heal: 4, cure: true, wait: 2, move: 'cast', fx: 'heal', color: '#7dffa0' },
  ward: { label: t`Ward`, icon: 'shield', reach: 4, shield: 3, wait: 3, move: 'cast', fx: 'holy', color: '#ffe9a0' },
  revive: { label: t`Call back`, icon: 'star', reach: 2, raise: 5, uses: 1, move: 'cast_big', fx: 'levelup', color: '#ffe066', close: true },
  hammer: { label: t`Hammer`, icon: 'hammer', damage: 3, breaks: 3, move: 'heavy' },
  barricade: { label: t`Barricade`, icon: 'wall', reach: 2, put: 'fence', wait: 2, move: 'interact' },
  turret: { label: t`Turret`, icon: 'turret', reach: 2, summon: 'turret', uses: 1, move: 'hammer' },
  turretshot: { label: t`Bolt`, icon: 'crosshair', reach: [1, 5], damage: 2, hit: 85, shot: 'bolt' },
  spear: { label: t`Spear`, icon: 'spear', shape: 'line', size: 2, reach: 2, damage: 3, move: 'stab', shot: 'none' },
  hound: { label: t`Whistle`, icon: 'wolf_head', reach: 2, summon: 'hound', uses: 1, move: 'wave' },
  quarry: { label: t`Mark the quarry`, icon: 'target', reach: 7, state: { mark: 2 }, free: true, wait: 2, move: 'point', shot: 'none' },
  fist: { label: t`Fists`, icon: 'fist', damage: 2, push: 1, move: 'punch' },
  flykick: { label: t`Flying kick`, icon: 'kick', reach: [2, 4], dash: true, damage: 2, push: 2, wait: 2, move: 'kick', close: true },
  palm: { label: t`Still palm`, icon: 'hand', damage: 1, state: { stun: 1 }, wait: 3, move: 'punch' },
  hex: { label: t`Hex`, icon: 'skull', reach: 4, damage: 1, element: 'poison', state: { poison: 3 }, move: 'cast', shot: 'orb', color: '#a7e04a' },
  trade: { label: t`Trade places`, icon: 'swap', reach: 5, swap: true, at: 'any', wait: 2, move: 'cast', shot: 'none', fx: 'teleport', color: '#c58cff' },
  lull: { label: t`Lullaby`, icon: 'moon', reach: 4, shape: 'blast', size: 1, over: true, state: { sleep: 2 }, wait: 4, move: 'cast_big', shot: 'none', fx: 'debuff', color: '#b9a5ff' },
  chord: { label: t`Sharp chord`, icon: 'music', reach: 3, damage: 1, push: 1, element: 'wind', move: 'cast', shot: 'orb', color: '#ffd36a' },
  anthem: { label: t`Anthem`, icon: 'trumpet', reach: 0, at: 'self', shape: 'around', size: 2, state: { strong: 2 }, self: 'strong', wait: 3, move: 'cheer', fx: 'buff', color: '#ffc24a' },
  encore: { label: t`Encore`, icon: 'restart', reach: 3, again: true, wait: 3, move: 'cast', fx: 'buff', color: '#ffe066' },
  axe: { label: t`Axe`, icon: 'axe', damage: 4, hit: 85, move: 'heavy' },
  whirl: { label: t`Whirl`, icon: 'whirlwind', reach: 0, shape: 'around', size: 1, damage: 3, wait: 2, move: 'spin', close: true },
  crash: { label: t`Crash down`, icon: 'boot_stomp', reach: [2, 4], leap: true, shape: 'around', size: 1, damage: 2, push: 1, wait: 3, move: 'jump_attack', fx: 'slam', close: true },
  jolt: { label: t`Chain lightning`, icon: 'lightning', reach: 5, shape: 'chain', size: 2, damage: 2, element: 'shock', move: 'cast', shot: 'beam', color: '#8fd0ff' },
  gust: { label: t`Gust`, icon: 'wind', shape: 'cone', size: 3, push: 2, element: 'wind', wait: 2, move: 'cast_big', fx: 'wind', color: '#dff4ff' },
  blink: { label: t`Blink`, icon: 'teleport', reach: 5, leap: true, at: 'free', over: true, free: true, wait: 3, move: 'cast', fx: 'teleport', color: '#8fd0ff' },
  smoke: { label: t`Smoke`, icon: 'cloud', reach: 4, shape: 'blast', size: 1, at: 'any', over: true, lay: 'smoke', wait: 3, move: 'throw', shot: 'bomb' },
  bomb: { label: t`Bomb`, icon: 'bomb', reach: 4, shape: 'blast', size: 1, over: true, damage: 2, push: 1, wait: 3, move: 'throw', shot: 'bomb', fx: 'explosion_small' },
  // foes
  cleaver: { label: t`Cleaver`, icon: 'axe', damage: 3, hit: 80, move: 'attack' },
  shortbow: { label: t`Bow`, icon: 'bow_arrow', reach: [2, 6], damage: 3, hit: 75, move: 'bow_shoot', shot: 'arrow' },
  bite: { label: t`Bite`, icon: 'bite', damage: 2, flank: 1, move: 'attack' },
  trample: { label: t`Charge`, icon: 'horn', shape: 'line', size: 6, reach: 6, damage: 4, push: 1, warn: true, wild: true, wait: 1, move: 'dash_attack', shot: 'none', fx: 'slam' },
  shove: { label: t`Shove`, icon: 'fist', damage: 2, push: 1, move: 'punch' },
  torch: { label: t`Torch`, icon: 'torch', reach: 4, damage: 1, element: 'fire', lay: 'fire', at: 'any', over: true, state: { burn: 2 }, move: 'throw', shot: 'bomb', color: '#ff8a3c' },
  pike: { label: t`Pike`, icon: 'spear', damage: 3, hit: 85, move: 'stab' },
  drumstick: { label: t`Drumstick`, icon: 'drum', damage: 1, hit: 80, move: 'attack' },
  salve: { label: t`Salve`, icon: 'heal', reach: 4, heal: 3, move: 'cast', fx: 'heal', color: '#9dff6a' },
  bones: { label: t`Raise bones`, icon: 'skull', reach: 3, summon: 'minion', wait: 3, move: 'summon', fx: 'summon', color: '#a7e04a' },
  darkbolt: { label: t`Dark bolt`, icon: 'magic_swirl', reach: 4, damage: 1, element: 'dark', move: 'cast', shot: 'orb', color: '#a76bff' },
  blowup: { label: t`Blow up`, icon: 'bomb', reach: 0, at: 'self', shape: 'around', size: 1, damage: 4, wild: true, self: 'mark', move: 'jump', fx: 'explosion' },
  bang: { label: t`Bang`, icon: 'bomb', shape: 'blast', size: 1, damage: 3, element: 'fire', fx: 'explosion' },
  deadeye: { label: t`Dead eye`, icon: 'crosshair', reach: [2, 9], damage: 4, warn: true, wait: 1, move: 'bow_shoot', shot: 'beam', color: '#ff5a4a' },
  grab: { label: t`Snatch`, icon: 'grab', reach: [2, 4], pull: 3, damage: 1, move: 'throw', shot: 'none' },
  web: { label: t`Net`, icon: 'web', reach: 4, state: { root: 1 }, damage: 1, wait: 2, move: 'throw', shot: 'stone' },
  smash: { label: t`Smash`, icon: 'fist', reach: 2, shape: 'blast', size: 1, over: true, damage: 4, breaks: 4, warn: true, wild: true, move: 'heavy', shot: 'none', fx: 'slam' },
  // bosses
  sweep: { label: t`Great sweep`, icon: 'axe', shape: 'cone', size: 2, damage: 4, push: 1, warn: true, wait: 1, move: 'spin', shot: 'none', fx: 'slam', close: true },
  rally: { label: t`To me!`, icon: 'trumpet', reach: 2, summon: 'raider', wait: 3, move: 'roar' },
  claw: { label: t`Claw`, icon: 'claw', damage: 3, push: 1, move: 'attack' },
  firebreath: { label: t`Fire breath`, icon: 'fire_breath', shape: 'cone', size: 4, damage: 3, element: 'fire', lay: 'fire', warn: true, wait: 2, move: 'roar', shot: 'none', fx: 'flamethrower', close: true },
  wingbeat: { label: t`Wing beat`, icon: 'wind', reach: 0, at: 'self', shape: 'around', size: 2, damage: 1, push: 2, wait: 3, move: 'attack', fx: 'wind' },
  lance: { label: t`Lance of light`, icon: 'laser', shape: 'line', size: 9, reach: 9, damage: 5, breaks: 5, warn: true, wait: 1, move: 'cast_big', shot: 'beam', color: '#ff4a6a', close: true },
  stomp: { label: t`Stomp`, icon: 'boot_stomp', reach: 0, at: 'self', shape: 'around', size: 1, damage: 2, push: 2, wait: 2, move: 'heavy', fx: 'slam' },
  winter: { label: t`Dead winter`, icon: 'snowflake', reach: 6, shape: 'blast', size: 1.5, over: true, damage: 2, element: 'ice', state: { slow: 2 }, lay: 'ice', warn: true, wait: 2, move: 'cast_big', shot: 'none', fx: 'frost', color: '#8fdcff', close: true },
  legion: { label: t`Get up!`, icon: 'skull', reach: 4, summon: 'minion', wait: 2, move: 'summon', fx: 'summon', color: '#8fdcff' },
}
type Look = Pick<FighterOptions, 'title' | 'model' | 'hold' | 'tall' | 'color' | 'icon'>
const L = (title: string, model: string, hold?: any, more: Partial<Look> = {}): Look => ({ title, model, hold, ...more })
export type BattleWorld = 'fantasy' | 'modern' | 'space' | 'animals'
export const FIGHTERS: Record<string, FighterOptions & { side: 'hero' | 'foe' | 'boss' | 'other' }> = {
  knight: { side: 'hero', icon: 'shield', hp: 10, moves: 4, armour: 1, answers: true, abilities: ['sword', 'bash', 'wall'] },
  archer: { side: 'hero', icon: 'bow_arrow', hp: 7, moves: 4, answers: true, abilities: ['bow', 'pin', 'watch'] },
  rogue: { side: 'hero', icon: 'dagger', hp: 7, moves: 6, answers: true, abilities: ['dagger', 'hook', 'vault'] },
  mage: { side: 'hero', icon: 'fireball', hp: 6, moves: 4, abilities: ['spark', 'fireball', 'frost'] },
  priest: { side: 'hero', icon: 'heal', hp: 7, moves: 4, answers: true, abilities: ['mace', 'mend', 'ward', 'revive'] },
  engineer: { side: 'hero', icon: 'wrench', hp: 9, moves: 3, answers: true, abilities: ['hammer', 'barricade', 'turret'] },
  hunter: { side: 'hero', icon: 'spear', hp: 8, moves: 5, answers: true, abilities: ['spear', 'hound', 'quarry'] },
  monk: { side: 'hero', icon: 'fist', hp: 9, moves: 5, answers: true, abilities: ['fist', 'flykick', 'palm'] },
  witch: { side: 'hero', icon: 'moon', hp: 6, moves: 4, abilities: ['hex', 'trade', 'lull'] },
  bard: { side: 'hero', icon: 'music', hp: 7, moves: 5, abilities: ['chord', 'anthem', 'encore'] },
  berserker: { side: 'hero', icon: 'axe', hp: 11, moves: 4, answers: true, abilities: ['axe', 'whirl', 'crash'] },
  stormcaller: { side: 'hero', icon: 'lightning', hp: 6, moves: 4, abilities: ['jolt', 'gust', 'blink'] },
  raider: { side: 'foe', icon: 'axe', hp: 5, moves: 4, answers: true, abilities: ['cleaver'], habit: 'brawler', speed: 6 },
  bowman: { side: 'foe', icon: 'bow_arrow', hp: 4, moves: 3, abilities: ['shortbow'], habit: 'marksman', speed: 4 },
  wolf: { side: 'foe', icon: 'wolf_head', hp: 4, moves: 6, abilities: ['bite'], habit: 'pack', speed: 9 },
  brute: { side: 'foe', icon: 'horn', hp: 9, moves: 3, heavy: 1, tall: 2.4, abilities: ['shove', 'trample'], habit: 'charger', speed: 2 },
  burner: { side: 'foe', icon: 'torch', hp: 4, moves: 4, abilities: ['torch'], bursts: 'bang', resists: ['fire'], habit: 'burner', speed: 5 },
  shieldman: { side: 'foe', icon: 'shield', hp: 6, moves: 3, front: 2, answers: true, abilities: ['pike'], habit: 'guardian', speed: 3 },
  drummer: { side: 'foe', icon: 'drum', hp: 4, moves: 3, abilities: ['drumstick'], aura: { r: 5, moves: 1, power: 1 }, habit: 'drummer', speed: 8 },
  shaman: { side: 'foe', icon: 'heal', hp: 5, moves: 4, abilities: ['darkbolt', 'salve'], habit: 'healer', speed: 1 },
  necromancer: { side: 'foe', icon: 'skull', hp: 6, moves: 3, abilities: ['darkbolt', 'bones'], habit: 'raiser', speed: 1, weak: ['holy'] },
  bomber: { side: 'foe', icon: 'bomb', hp: 3, moves: 5, abilities: ['blowup'], bursts: 'bang', habit: 'bomber', speed: 7 },
  sniper: { side: 'foe', icon: 'crosshair', hp: 4, moves: 3, abilities: ['deadeye'], habit: 'sniper', speed: 2 },
  thief: { side: 'foe', icon: 'run', hp: 6, moves: 4, abilities: ['cleaver'], habit: 'runner', speed: 9 },
  trapper: { side: 'foe', icon: 'web', hp: 5, moves: 4, abilities: ['grab', 'web'], habit: 'trickster', speed: 5 },
  golem: { side: 'foe', icon: 'fist', hp: 10, moves: 2, armour: 1, heavy: 2, tall: 2.5, weak: ['shock'], resists: ['fire', 'poison'], abilities: ['smash'], habit: 'brawler', speed: 1 },
  warlord: { side: 'boss', boss: true, icon: 'crown', hp: 24, moves: 4, armour: 1, heavy: 1, answers: true, tall: 2.5, abilities: ['cleaver', 'sweep', 'rally'], rage: ['crash'], habit: 'boss', speed: 5 },
  dragon: { side: 'boss', boss: true, icon: 'dragon', hp: 28, moves: 4, armour: 1, heavy: 9, tall: 1.75, resists: ['fire'], weak: ['ice'], abilities: ['claw', 'firebreath'], rage: ['wingbeat'], habit: 'boss', speed: 5 },
  titan: { side: 'boss', boss: true, icon: 'robot', hp: 28, moves: 3, armour: 2, heavy: 9, tall: 3, weak: ['shock'], resists: ['poison'], abilities: ['shove', 'lance'], rage: ['stomp'], habit: 'boss', speed: 3 },
  lich: { side: 'boss', boss: true, icon: 'skull', hp: 22, moves: 3, tall: 2.4, weak: ['holy', 'fire'], resists: ['ice', 'dark'], abilities: ['darkbolt', 'winter', 'legion'], rage: ['trade'], habit: 'boss', speed: 4 },
  minion: { side: 'other', icon: 'skull', hp: 2, moves: 4, abilities: ['bite'], habit: 'brawler', speed: 3, weak: ['holy'] },
  hound: { side: 'other', icon: 'wolf_head', hp: 5, moves: 6, abilities: ['bite'], habit: 'hunter', speed: 9 },
  turret: { side: 'other', icon: 'turret', hp: 4, moves: 0, heavy: 9, abilities: ['turretshot'], habit: 'marksman' },
  villager: { side: 'other', icon: 'user', hp: 4, moves: 4, abilities: [], guest: true },
}
const knife = 'toy_dagger_loot_iron', gun = 'rifle_1', ray = 'rifle_scifi_1', side = 'pistol_1', zap = 'pistol_scifi_1'
/** What they look like in each cast. */
export const CASTS: Record<BattleWorld, Record<string, Look>> = { /* what a fighter is, max 18 */
  fantasy: {
    knight: L(t`Knight`, 'toy_knight', { right: 'toy_sword_knight', left: 'toy_shield_heater' }), archer: L(t`Archer`, 'toy_ranger_f', { left: 'toy_bow_long' }), rogue: L(t`Rogue`, 'toy_rogue_hooded', { right: 'toy_dagger_curved' }), mage: L(t`Fire mage`, 'toy_mage_fire', { right: 'toy_staff_ruby' }), priest: L(t`Priest`, 'toy_druid', { right: 'toy_staff_druid' }), engineer: L(t`Engineer`, 'toy_blacksmith', { right: 'toy_hammer_war' }),
    hunter: L(t`Hunter`, 'toy_ranger', { right: 'toy_spear' }), monk: L(t`Monk`, 'toy_barbarian'), witch: L(t`Witch`, 'toy_witch', { right: 'toy_wand_crystal' }), bard: L(t`Bard`, 'toy_merchant', { left: 'toy_spellbook' }), berserker: L(t`Berserker`, 'toy_viking', { right: 'toy_axe_great' }), stormcaller: L(t`Stormcaller`, 'toy_wizard', { right: 'toy_staff_crystal' }),
    raider: L(t`Raider`, 'toy_bandit', { right: 'toy_axe_double' }), bowman: L(t`Bowman`, 'toy_ninja', { left: 'toy_bow_short' }), wolf: L(t`Wolf`, 'creature:wolf', undefined, { tall: 1.15, color: '#565b6b' }), brute: L(t`Brute`, 'toy_brute'), burner: L(t`Burner`, 'toy_pumpkin', { right: 'toy_torch_lit' }), shieldman: L(t`Shieldman`, 'toy_knight_black', { right: 'toy_spear', left: 'toy_shield_spiked' }), drummer: L(t`Drummer`, 'toy_farmer', undefined, { color: '#9a5a3a' }),
    shaman: L(t`Shaman`, 'toy_elder', { right: 'toy_staff_skull' }), necromancer: L(t`Necromancer`, 'toy_skeleton_mage', { right: 'toy_staff_amethyst' }), bomber: L(t`Bomber`, 'toy_zombie', { left: 'toy_torch_hand' }), sniper: L(t`Crossbowman`, 'toy_guard', { right: 'toy_crossbow_heavy' }), thief: L(t`Thief`, 'toy_rogue', { right: 'toy_dagger_leaf' }), trapper: L(t`Trapper`, 'toy_skeleton_rogue', { right: 'toy_dagger_leaf' }), golem: L(t`Golem`, 'toy_golem'),
    warlord: L(t`Warlord`, 'toy_bone_giant', { right: 'toy_axe_great' }), dragon: L(t`Dragon`, 'dragon'), titan: L(t`Iron titan`, 'toy_robot_large'), lich: L(t`Lich king`, 'toy_skeleton_king', { right: 'toy_staff_skull' }), minion: L(t`Bones`, 'toy_skeleton_minion', { right: 'toy_sword_bone' }), hound: L(t`Hound`, 'creature:dog', undefined, { tall: 1 }), turret: L(t`Turret`, 'model:turret'), villager: L(t`Villager`, 'toy_villager_f'),
  },
  modern: {
    knight: L(t`Breacher`, 'swat', { right: side, left: 'toy_shield_square' }), archer: L(t`Rifleman`, 'soldier_f', { right: gun }), rogue: L(t`Agent`, 'agent_f', { right: 'toy_knife_tool' }), mage: L(t`Grenadier`, 'soldier_m', { right: 'shotgun_1' }), priest: L(t`Medic`, 'doctor_f', { right: side }), engineer: L(t`Mechanic`, 'mechanic_f', { right: 'toy_hammer_tool' }),
    hunter: L(t`Dog handler`, 'survivor_f', { right: 'toy_spear' }), monk: L(t`Boxer`, 'boxer'), witch: L(t`Hacker`, 'hacker_f', { right: side }), bard: L(t`Officer`, 'police_m', { right: side }), berserker: L(t`Demolisher`, 'worker_m', { right: 'toy_hammer_war' }), stormcaller: L(t`Scientist`, 'scientist_m', { right: zap }),
    raider: L(t`Thug`, 'bandit_m', { right: 'toy_axe_hand' }), bowman: L(t`Gunman`, 'bandit_f', { right: side }), wolf: L(t`Guard dog`, 'creature:dog', undefined, { tall: 1.05, color: '#4a3a30' }), brute: L(t`Bruiser`, 'bandit_chief'), burner: L(t`Arsonist`, 'hunter_m', { right: 'toy_torch_lit' }), shieldman: L(t`Riot guard`, 'guard_m_1', { right: 'toy_spear', left: 'toy_shield_square' }), drummer: L(t`Captain`, 'pilot_m', { right: side }),
    shaman: L(t`Field doctor`, 'detective', { right: side }), necromancer: L(t`Virologist`, 'villain', { right: zap }), bomber: L(t`Bomber`, 'zombie_m'), sniper: L(t`Sniper`, 'assassin_f', { right: 'sniper_1' }), thief: L(t`Courier`, 'teen_m', { right: 'toy_knife_tool' }), trapper: L(t`Snatcher`, 'ninja', { right: 'toy_axe_hand' }), golem: L(t`Riot walker`, 'toy_robot_large'),
    warlord: L(t`Warlord`, 'bandit_chief', { right: 'toy_axe_great' }), dragon: L(t`Kaiju`, 'trex'), titan: L(t`Siege walker`, 'toy_robot_large'), lich: L(t`The Director`, 'villain', { right: zap }), minion: L(t`Infected`, 'zombie_f'), hound: L(t`Good dog`, 'creature:dog', undefined, { tall: 1 }), turret: L(t`Turret`, 'model:turret'), villager: L(t`Civilian`, 'casual_f_1'),
  },
  space: {
    knight: L(t`Marine`, 'space_marine', { right: zap, left: 'toy_shield_square' }), archer: L(t`Ranger`, 'space_pilot', { right: ray }), rogue: L(t`Infiltrator`, 'toon_cyber_kid', { right: 'toy_knife_tool' }), mage: L(t`Pyro`, 'toon_astronaut', { right: zap }), priest: L(t`Medic`, 'toon_robot_cat'), engineer: L(t`Technician`, 'astronaut', { right: 'toy_hammer_tool' }),
    hunter: L(t`Lancer`, 'toon_space_girl', { right: 'toy_spear_arena' }), monk: L(t`Brawler`, 'toon_mech_orange'), witch: L(t`Psion`, 'toon_alien_teen'), bard: L(t`Commander`, 'cyborg', { right: zap }), berserker: L(t`Breaker`, 'toy_robot_yellow', { right: 'toy_hammer_war' }), stormcaller: L(t`Voltmage`, 'toy_robot_blue'),
    raider: L(t`Drone`, 'toy_robot_red', { right: 'toy_axe_hand' }), bowman: L(t`Blaster`, 'toy_robot_dark', { right: zap }), wolf: L(t`Skitter`, 'spider', undefined, { tall: 0.9 }), brute: L(t`Loader`, 'toy_robot_large'), burner: L(t`Burner`, 'toy_robot_yellow', { right: 'toy_torch_lit' }), shieldman: L(t`Bulwark`, 'toy_robot_green', { right: 'toy_spear_arena', left: 'toy_shield_square' }), drummer: L(t`Relay`, 'toon_robot'),
    shaman: L(t`Mender`, 'toon_robot_green'), necromancer: L(t`Assembler`, 'toon_robot_skeleton'), bomber: L(t`Spore`, 'toon_alien_grey', undefined, { color: '#ff9a4a' }), sniper: L(t`Longshot`, 'cyborg', { right: 'sniper_scifi_1' }), thief: L(t`Data thief`, 'toon_alien_teen'), trapper: L(t`Grey`, 'toon_alien_grey'), golem: L(t`Hauler`, 'toy_golem'),
    warlord: L(t`Overseer`, 'toon_ray_boss'), dragon: L(t`Void drake`, 'dragon', undefined, { color: '#6a4adf' }), titan: L(t`Titan`, 'toy_robot_large', undefined, { color: '#c23a4a' }), lich: L(t`Hive mind`, 'toon_eye_wizard'), minion: L(t`Scrap`, 'toon_robot_skeleton'), hound: L(t`Rover`, 'creature:robot', undefined, { tall: 1 }), turret: L(t`Turret`, 'model:turret'), villager: L(t`Scientist`, 'scientist_m'),
  },
  animals: {
    knight: L(t`Turtle guard`, 'toon_turtle', { right: 'toy_sword_short', left: 'toy_shield_round' }), archer: L(t`Falcon`, 'toon_falcon', { left: 'toy_bow_long' }), rogue: L(t`Fox`, 'toon_fox', { right: knife }), mage: L(t`Axolotl mage`, 'toon_axolotl_wizard', { right: 'toy_staff_ruby' }), priest: L(t`Moon rabbit`, 'toon_bunny_wizard', { right: 'toy_staff_druid' }), engineer: L(t`Squirrel smith`, 'toon_squirrel', { right: 'toy_hammer_war' }),
    hunter: L(t`Wolf hunter`, 'toon_wolf_boy', { right: 'toy_spear' }), monk: L(t`Hare monk`, 'toon_bunny'), witch: L(t`Frog witch`, 'toon_frog_girl', { right: 'toy_wand_crystal' }), bard: L(t`Penguin bard`, 'toon_penguin'), berserker: L(t`Tiger`, 'toon_tiger', { right: 'toy_axe_great' }), stormcaller: L(t`Moth mage`, 'toon_moth'),
    raider: L(t`Jackal`, 'toon_jackal', { right: 'toy_axe_hand' }), bowman: L(t`Crow`, 'toon_crow_rogue', { left: 'toy_bow_short' }), wolf: L(t`Boar`, 'creature:pig', undefined, { tall: 1, color: '#6b4a3a' }), brute: L(t`Ram`, 'toon_ram', undefined, { tall: 2.2 }), burner: L(t`Possum`, 'toon_possum_monster', { right: 'toy_torch_lit' }), shieldman: L(t`Lobster`, 'toon_lobster_captain', { right: 'toy_spear', left: 'toy_shield_spiked' }), drummer: L(t`Goat drummer`, 'toon_goat_ghost'),
    shaman: L(t`Bat shaman`, 'toon_bat', { right: 'toy_staff_skull' }), necromancer: L(t`Vulture`, 'toon_nightmare', { right: 'toy_staff_amethyst' }), bomber: L(t`Shark`, 'toon_shark'), sniper: L(t`Snake`, 'toon_snake_cowboy', { right: 'toy_crossbow_heavy' }), thief: L(t`Cat burglar`, 'toon_cat_pirate', { right: knife }), trapper: L(t`Snatcher`, 'toon_cat_eye'), golem: L(t`Yeti`, 'toon_yeti'),
    warlord: L(t`Pig lord`, 'toon_pig_lord', { right: 'toy_axe_great' }), dragon: L(t`Dragon`, 'dragon'), titan: L(t`Great ape`, 'kaiju'), lich: L(t`Old crow`, 'toon_skeleton', { right: 'toy_staff_skull' }), minion: L(t`Rat`, 'creature:mouse', undefined, { tall: 0.8 }), hound: L(t`Pup`, 'creature:fox', undefined, { tall: 0.95 }), turret: L(t`Turret`, 'model:turret'), villager: L(t`Fawn`, 'toon_fawn'),
  },
}
export interface Habit { text: string; /** Whom it goes for. */ pick: 'near' | 'weak' | 'bare' | 'strong' | 'goal' | 'none'; /** Distance it likes. */ keep: number; /** How much it minds standing in the open. */ care: number; /** Loves to throw people about. */ tricks?: number; /** Waits until somebody is this near. */ wakes?: number; /** Does not mind its friends. */ blind?: boolean; flees?: boolean; things?: boolean }
export const HABITS: Record<string, Habit> = { /* how a foe behaves */
  brawler: { text: t`Runs at whoever is *nearest*.`, pick: 'near', keep: 1, care: 0 },
  hunter: { text: t`Hunts whoever has the *fewest hearts*.`, pick: 'weak', keep: 1, care: 0.1 },
  marksman: { text: t`Shoots whoever has the *least cover*. Helpless with somebody beside it.`, pick: 'bare', keep: 4, care: 0.6 },
  charger: { text: t`Marks a lane, then charges down it *without looking*. Step aside.`, pick: 'near', keep: 3, care: 0, blind: true },
  burner: { text: t`Sets fire to *what you hide behind*. Bursts when it falls.`, pick: 'bare', keep: 3, care: 0.2, things: true },
  guardian: { text: t`Holds its post until somebody is *four squares* away. Strike it from the side.`, pick: 'near', keep: 1, care: 0, wakes: 4 },
  drummer: { text: t`Keeps away. Near it all others walk *further* and hit *harder*.`, pick: 'none', keep: 6, care: 0.8, flees: true },
  healer: { text: t`Mends its friends and stays *behind them*.`, pick: 'near', keep: 5, care: 0.8, flees: true },
  raiser: { text: t`Raises the dead *every third turn*. Go for it first.`, pick: 'near', keep: 5, care: 0.8, flees: true },
  bomber: { text: t`Runs into the *thickest crowd* and blows up. Friends or not.`, pick: 'near', keep: 0, care: 0, blind: true },
  sniper: { text: t`Aims for a turn, then *never misses that square*. Leave it.`, pick: 'strong', keep: 6, care: 0.5 },
  runner: { text: t`Wants *past you*, to where you came from. If it gets there, a star is lost.`, pick: 'goal', keep: 1, care: 0 },
  trickster: { text: t`Pulls you *out of cover*, into fire and over edges.`, pick: 'near', keep: 3, care: 0.3, tricks: 1 },
  pack: { text: t`Goes for the *weakest*, never alone. Fears fire.`, pick: 'weak', keep: 1, care: 0 },
  boss: { text: t`Marks the ground first, then strikes *there*.`, pick: 'near', keep: 1, care: 0, tricks: 0.5 },
}

const HARM = texts({ one: '*{harm}* damage', line: '*{harm}* damage to all in a line of {size}', cone: '*{harm}* damage to all in a cone', blast: '*{harm}* damage to all round the spot', around: '*{harm}* damage to all around', chain: { one: '*{harm}* damage to up to {count} foe, from one to the next', other: '*{harm}* damage to up to {count} foes, from one to the next' } })
const TOUCH: Record<string, string | Forms> = texts({ line: 'Touches everybody in a line of {size}', cone: 'Touches everybody in a cone', blast: 'Touches everybody round the spot', around: 'Touches everybody around', chain: { one: 'Touches up to {count} foe, from one to the next', other: 'Touches up to {count} foes, from one to the next' } })
const LEAVES: Record<string, string> = texts({ fire: 'Leaves *fire*', smoke: 'Leaves *smoke*', ice: 'Leaves *ice*', oil: 'Leaves *oil*', water: 'Leaves *water*' })
/** What an ability does, from its parts: each is a sentence of its own, so that every language can say it. */
export function describe(a: Ability, kinds: Record<string, BattleKind> = {}): string {
  const l: string[] = [], size = a.shape === 'chain' ? a.size + 1 : a.size
  if (a.warn) l.push(t`Lands *next turn*` /* a blow that is announced */); if (a.leap) l.push(t.n(a.max, { one: 'Jumps up to {count} square', other: 'Jumps up to {count} squares' })); if (a.dash) l.push(t`Runs in a straight line`)
  if (a.damage) l.push(say(HARM[a.shape], { harm: a.damage, size, count: size })); else if (TOUCH[a.shape] && !a.watch && !a.lay && (a.states.length || a.push || a.heal || a.shield)) l.push(say(TOUCH[a.shape], { size, count: size })); if (a.flank) l.push(t`+${a.flank} from two sides` /* more damage */)
  if (a.push) l.push(t.n(a.push, { one: 'Throws back *{count} square*', other: 'Throws back *{count} squares*' })); if (a.pull) l.push(t`Drags the target *close*`); if (a.swap) l.push(t`Trades places`); if (a.heal) l.push(t`Heals *${a.heal}*`); if (a.shield) l.push(t`A shield of *${a.shield}*`); if (a.cure) l.push(t`Ends burns and poison`); if (a.raise) l.push(t`Gets a fallen friend up with ${a.raise}` /* so many hearts */)
  if (a.summon) l.push(t`Calls: *${kinds[a.summon]?.title ?? a.summon}*` /* a fighter comes to help */); if (a.put) l.push(t`Puts up: *${THINGS[a.put]?.name ?? a.put}*` /* a wall, a barrel */); if (a.lay) l.push(say(LEAVES[a.lay])); for (const [k, n] of a.states) l.push(t.n(n, { one: '*{state}*', other: '*{state}* for {count} turns' }, { state: STATES[k].name })); if (a.watch) l.push(t.n(a.watch, { one: 'Shoots at the first who comes into sight', other: 'Shoots at the first {count} who come into sight' })); if (a.again) l.push(t`A friend may act *once more*`); if (a.breaks) l.push(t`Breaks things`); if (a.free) l.push(t`Costs no action`)
  return l.map((x) => `${x}.`).join(' ')
}

/** Stops with a hint when a name is not in a table. */
export const known = (name: string, table: object, what: string) => { if (!Object.prototype.hasOwnProperty.call(table, name)) fail(`A battle has no ${what} "${name}".`, suggest(name, Object.keys(table))) }
const FRIENDLY: (keyof AbilityOptions)[] = ['heal', 'shield', 'cure', 'again'], states = (v?: AbilityOptions['state']): [BattleState, number][] => (!v ? [] : typeof v === 'string' ? [[v, 1]] : Object.entries(v) as any)
/** Fills an ability out: ranges, whom it is for, words. */
export function makeAbility(id: string, all: Record<string, AbilityOptions>): Ability {
  let o = all[id], depth = 0; if (!o.like && ABILITIES[id] && o !== ABILITIES[id]) o = { ...ABILITIES[id], ...o }; while (o.like && depth++ < 5) { const base = o.like === id ? ABILITIES[id] : all[o.like]; if (!base) fail(`The ability "${id}" is like "${o.like}", which does not exist.`, suggest(o.like, Object.keys(all))); o = { ...base, ...o, like: base.like } }
  const r = o.reach ?? (o.shape === 'line' || o.shape === 'cone' ? o.size ?? 3 : 1), [min, max] = Array.isArray(r) ? r : [r > 0 ? 1 : 0, r], kind = FRIENDLY.some((k) => o[k])
  for (const [k] of [...states(o.state), ...states(o.self)]) if (!STATES[k]) fail(`The ability "${id}" leaves the state "${k}", which does not exist.`, suggest(k, Object.keys(STATES))); if (o.put && !THINGS[o.put]) fail(`The ability "${id}" puts up "${o.put}", which does not exist.`, suggest(o.put, Object.keys(THINGS)))
  const a: Ability = { ...o, id, label: o.label ?? id[0].toUpperCase() + id.slice(1).replace(/_/g, ' '), icon: o.icon ?? (o.heal ? 'heal' : o.element === 'fire' ? 'fire' : max > 1 ? 'crosshair' : 'sword'), min, max, shape: o.shape ?? 'one', size: o.size ?? (o.shape === 'line' ? max : o.shape === 'cone' ? 3 : o.shape === 'chain' ? 2 : 1), at: o.at ?? (max === 0 ? 'self' : o.raise ? 'fallen' : o.summon || o.put || (o.leap && !o.damage) ? 'free' : kind ? 'friend' : o.leap || o.lay && !o.damage ? 'any' : 'foe'), states: states(o.state), mine: states(o.self) }
  if (o.leap && o.damage) a.at = 'free'; return a
}
/** Resolves a fighter: whom it is like, what it looks like in this cast. */
export function makeKind(id: string, own: Record<string, FighterOptions>, cast: BattleWorld): BattleKind {
  let o: FighterOptions = own[id] ?? FIGHTERS[id]; if (!o) known(id, { ...FIGHTERS, ...own }, 'fighter'); if (own[id] && !o.like && FIGHTERS[id]) o = { ...o, like: id }; const looks = CASTS[cast]; let base = own[id] ? '' : id, depth = 0
  while (o.like && depth++ < 5) { const like: string = o.like; if (own[like] && like !== id) o = { ...own[like], ...o, like: own[like].like }; else { base = like; known(like, FIGHTERS, 'fighter'); o = { ...FIGHTERS[like], ...looks[like], ...o, like: undefined } } }
  if (base === id) o = { ...o, ...looks[id], tall: looks[id]?.tall ?? o.tall }; const title = o.title ?? (base ? looks[base]?.title : undefined) ?? id[0].toUpperCase() + id.slice(1)
  if (!o.hp || !(o.hp > 0)) fail(`The fighter "${id}" has no health.`, `Give it hp, or start from a ready one: ${id}: { like: 'knight', … }.`); if (o.habit && !HABITS[o.habit]) fail(`The fighter "${id}" has the habit "${o.habit}", which does not exist.`, suggest(o.habit, Object.keys(HABITS)))
  return { tall: undefined, icon: 'user', ...o, title, hp: o.hp, moves: o.moves ?? 4, abilities: o.abilities ?? ['sword'], model: o.model ?? 'toy_knight' } as BattleKind
}
