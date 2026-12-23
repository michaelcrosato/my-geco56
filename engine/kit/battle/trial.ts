// Tries battles out without pictures: a careful and a careless commander play them many times over, so that one knows what is too easy or too hard.
import { commander, foeThinks } from './mind'
import { makeBattle, type BattleRulesOptions } from './setup'

export interface Trial { name: string; /** Share of the tries that were won, 0..1. */ won: number; stars: number; turns: number; /** Heroes who fell, on average. */ fell: number; /** Why it was lost, most often. */ why: string }
/** Plays one battle to its end. star: whether the extra aim was reached. */
export function tryOnce(o: BattleRulesOptions, careless: boolean, luck: number) { const r = makeBattle(o); r.S.rng = (r.S.rng + luck * 7919) >>> 0; if (!o.map && careless === undefined) r.S.seed += luck; while (!r.S.over && r.S.turn < 40) { for (let k = 0; k < 60; k++) { const a = commander(r, careless); if (!a || r.act(a) === false) break } r.ev = []; if (!r.S.over) r.finish(foeThinks); r.ev = [] } return r.S }
export function tryOut(name: string, o: BattleRulesOptions, careless: boolean, star: (S: ReturnType<typeof tryOnce>) => boolean, runs = 8): Trial {
  let won = 0, stars = 0, turns = 0, fell = 0; const why = new Map<string, number>(); for (let n = 0; n < runs; n++) { const S = tryOnce(o, careless, n + 1); turns += S.turn; fell += S.fallen; if (S.over === 'won') { won++; stars += 1 + (S.fallen ? 0 : 1) + (star(S) ? 1 : 0) } else { const w = S.over ? S.why : 'It does not end.'; why.set(w, (why.get(w) ?? 0) + 1) } }
  return { name, won: won / runs, stars: stars / Math.max(1, won), turns: turns / runs, fell: fell / runs, why: [...why].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '' }
}
