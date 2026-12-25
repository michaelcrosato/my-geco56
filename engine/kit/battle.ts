// Battles in turns: tactics on a field, campaigns of them, party battles, and turns for any other game.
import type { Game, Plugin } from '../game'
import { Battle, openBattle, type BattleOptions } from './battle/fight'
import { makeBattle, type BattleRulesOptions } from './battle/setup'
import type { BattleRules } from './battle/rules'
import { openCampaign, type Campaign, type CampaignOptions } from './battle/campaign'
import { openEncounter, type Encounter, type EncounterOptions } from './battle/encounter'
import { tryOnce } from './battle/trial'
import { openTurns, type Turns, type TurnsOptions } from './battle/turns'
import { t } from '../ui/lines'

export { Battle } from './battle/fight'
export type { BattleOptions, BattleResult } from './battle/fight'
export { BattleRules } from './battle/rules'
export type { AbilityOptions, Aim, BattleData, BattleElement, BattleEvent, BattleShape, BattleState, FighterOptions, BattleOdds, BattleOrder, BattleUnit } from './battle/rules'
export type { BattleHero, BattleRulesOptions, BattleStar, BattleWave } from './battle/setup'
export type { BattlePlace } from './battle/field'
export type { BattleWorld } from './battle/roster'
export { commander, foeThinks } from './battle/mind'
export { Campaign } from './battle/campaign'
export type { CampaignItem, CampaignMission, CampaignOptions, CampaignReward, CampaignRun } from './battle/campaign'
export { Encounter } from './battle/encounter'
export type { EncounterItem, EncounterOptions, EncounterResult } from './battle/encounter'
export { Turns } from './battle/turns'
export type { ThinkOptions, TurnsOptions } from './battle/turns'

declare module '../game' {
  interface Game {
    /** A battle in turns on a field of squares, with everything that belongs to it: g.battle({ place: 'pass', heroes: ['knight', 'archer', 'mage'], foes: '3 raider, 1 brute' }). It ends the round itself. */
    battle(o?: BattleOptions): Battle
    /** Many battles on a road with forks: a camp with talk, wounds, points to learn, things to wear, new fighters, a last stand. Saves itself. One call is the whole scene. */
    campaign(o: CampaignOptions): Campaign
    /** A party battle for role-playing games, seen from the side or over the shoulder: const r = await g.encounter({ heroes: ['knight', 'mage'], foes: '2 wolf, 1 shaman', onEnd: (r) => … }).done. */
    encounter(o: EncounterOptions): Encounter
    /** Turns for board, card and chess-like games: moves, taking back, saving and a computer player: g.turns({ state, moves: (s, side) => […], play: (s, move, side) => { … } }). */
    turns<S = any, M = any>(o: TurnsOptions<S, M>): Turns<S, M>
    /** The rules of a battle without pictures, for tests and computer players: const r = g.battleRules({ foes: '3 raider' }); r.act({ id, to, use, at }); r.finish(foeThinks). */
    battleRules(o?: BattleRulesOptions): BattleRules
    /** @internal for the pilot */ battles: Battle[]; /** @internal */ encounters: Encounter[]; /** @internal */ campaigns: Campaign[]; /** @internal for tests */ trialOnce: typeof tryOnce
  }
}
/** The controls a battle needs, for game({ controls: battleControls() }). Add your own: battleControls({ map: true }). */
export function battleControls(more: Record<string, any> = {}): any {
  const key = (label: string, key: string, pad: string | string[], icon?: string) => ({ label, key, pad, touch: false, ...(icon ? { icon } : {}) })
  return { pointer: true, confirm: { touch: false }, cancel: { touch: false }, next: key(t`Next fighter` /* a control, max 16 */, 'Tab', 'rb'), skill: key(t`Next ability` /* a control, max 16 */, 'R', 'x', 'sword'), undo: key(t`Take back` /* a control, max 16 */, 'Z', 'lb', 'undo'), endturn: key(t`End turn` /* a control, max 16 */, 'E', 'y', 'hourglass'), turnview: key(t`Turn the view` /* a control, max 16 */, 'C', 'rt', 'rotate'), speed: key(t`Faster` /* a control, max 16 */, 'F', 'lt'), danger: key(t`Show danger` /* a control, max 16 */, 'T', 'select', 'warning'), ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`use${n}`, key(t`Ability ${n}` /* a control */, `${n}`, [])])), ...more }
}
export const battlePlugin: Plugin = {
  name: 'battle', order: 4,
  install(g) {
    g.battles = []; g.battle = (o = {}) => { const b = openBattle(g, o); g.battles.push(b); return b }
    g.trialOnce = tryOnce; g.campaigns = []; g.campaign = (o) => { const c = openCampaign(g, o); g.campaigns.push(c); return c }; g.encounter = (o) => { const e = openEncounter(g, o); g.encounters.push(e); return e }; g.turns = (o: any) => openTurns(g, o) as any; g.encounters = []
    g.battleRules = (o = {}) => makeBattle(o)
  },
  sceneStart(g) { g.battles.length = g.encounters.length = g.campaigns.length = 0 },
}
