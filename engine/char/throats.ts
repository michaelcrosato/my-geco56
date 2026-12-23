// What realistic bodies sound like. Plain data: the pipeline reads it too, so that whoever is in a game brings these sounds along.

/** A sound of the library and how high it is played. */
export type Voice = [sound: string, pitch: number]
export interface Throat { /** Before a blow, and lower while it hunts. */ cry: Voice; hurt: Voice; die: Voice; /** Breath while it comes, if not the cry. */ breath?: Voice; /** Heard with every step. */ step?: [...Voice, volume: number]; /** Two throats, not quite together. */ two?: number }
export const THROATS: Record<string, Throat> = {
  real_gaunt: { cry: ['monster_growl_3', 0.95], hurt: ['zombie_hurt_3', 0.72], die: ['male_death_1', 0.6] },
  real_brute: { cry: ['monster_growl_3', 0.7], hurt: ['zombie_hurt_4', 0.55], die: ['male_death_1', 0.5] },
  real_wraith: { cry: ['monster_growl_3', 1.25], hurt: ['monster_growl_3', 1.7], die: ['ghost_moan', 0.9] },
  real_screamer: { cry: ['monster_scream_3', 1.1], hurt: ['female_yell', 0.75], die: ['female_scream_1', 0.7] },
  real_crawler: { cry: ['creature_growl_small', 1], hurt: ['creature_growl_small', 1.5], die: ['zombie_hurt_3', 1.15] },
  real_waif: { cry: ['creature_growl_small', 1.35], hurt: ['creature_growl_small', 1.8], die: ['creature_growl_small', 0.7] },
  real_hound: { cry: ['dog_growl_2', 0.85], hurt: ['dog_growl_2', 1.5], die: ['dog_growl_2', 0.55] },
  real_husk: { cry: ['zombie_attack_2', 0.95], hurt: ['zombie_hurt_1', 0.85], die: ['male_death_2', 0.72] },
  real_frozen: { cry: ['zombie_attack_2', 0.8], hurt: ['zombie_hurt_2', 0.72], die: ['male_death_2', 0.6] },
  real_drowned: { cry: ['zombie_attack_2', 0.7], hurt: ['zombie_hurt_4', 0.75], die: ['zombie_hurt_3', 0.6], step: ['gore_squish_1', 0.7, 0.18] },
  real_mannequin: { cry: ['wood_creak', 1.5], hurt: ['wood_creak', 2.2], die: ['wood_creak', 0.8] },
  real_stilt: { cry: ['insectoid_click', 0.62], breath: ['whisper', 0.75], hurt: ['skeleton_bones_rattle', 1.5], die: ['skeleton_bones_rattle', 0.75], step: ['knuckle_pop', 0.7, 0.4] },
  real_pall: { cry: ['wings_flap', 0.55], breath: ['ghost_moan', 0.7], hurt: ['cloth_tear', 0.7], die: ['monster_screech', 0.6], step: ['cloth_flap', 0.6, 0.25] },
  real_yoke: { cry: ['zombie_attack_2', 1.1], hurt: ['zombie_hurt_3', 1.05], die: ['male_death_1', 0.85], two: 0.76 },
}
/** People, by sex. */
export const PEOPLE: Record<string, { hurt: string[]; die: Voice }> = { m: { hurt: ['male_hurt_2', 'male_hurt_3', 'male_hurt_5'], die: ['male_death_2', 1] }, f: { hurt: ['female_yell', 'female_whimper'], die: ['female_scream_3', 0.9] } }
/** What comes out of them when they are hit. */
export const woundOf = (n: string, beast: boolean) => /frozen/.test(n) ? 'wound_ice' : /husk/.test(n) ? 'wound_ash' : /mannequin/.test(n) ? 'wound_dust' : beast ? 'wound_dark' : 'blood'
const WOUND: Record<string, string> = { wound_ice: 'ice_crack_1' }
/** Everything of the sound library that this body needs. */
export const heardFrom = (name: string, beast: boolean, sex: string): string[] => {
  const t = THROATS[name], p = PEOPLE[sex] ?? PEOPLE.m, w = WOUND[woundOf(name, beast)], own = t ? [t.cry, t.hurt, t.die, t.breath, t.step].flatMap((v) => v ? [v[0]] : []) : beast ? [] : [...p.hurt, p.die[0]]
  return [...new Set([...own, 'body_fall_1', 'body_fall_2', 'gore_squish_1', ...(w ? [w] : [])])].map((s) => 'sfx:' + s)
}
