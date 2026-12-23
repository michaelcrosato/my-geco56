import { game, type Built, type Game } from 'geco'
import { HERO, KINGDOMS, TOWERS, TRAIN, type Kingdom } from './data'
import { workshop } from './models'
import { purses, towers } from './towers'
import { bramble, type Bramble } from './hero'
import { bosses, cat, cold, footwork, locks, railway, tune, type Rail } from './twists'
import { CSS, dock } from './dock'

game({
  title: 'Little Kingdoms', tagline: 'Three toy kingdoms. One attic. A great many mice.', look: 'diorama',
  theme: { base: 'craft', accent: '#ffc53d', css: CSS },
  controls: { pointer: true, confirm: true, cancel: true, hero: { label: 'Dame Bramble', icon: 'viking_helmet', key: 'B', pad: 'x', touch: false }, train: { label: 'Signal the train', icon: 'train_simple', key: 'T', pad: 'lb', touch: false }, wave: { label: 'Next wave', icon: 'flag', key: 'N', pad: 'y', touch: false }, fast: { label: 'Faster', icon: 'fast_forward', key: 'F', pad: 'rb', touch: false } } as any,
  cast: { Grandpa: { voice: 'george', pace: 0.95 }, 'Dame Bramble': { voice: 'emma', pace: 1.1 } },
  music: { title: 'magic_garden' } as any,
  menu: {
    levels: KINGDOMS.map((k) => ({ id: k.id, label: k.label, text: k.text, image: `card_${k.id}`, facts: { Waves: String(k.waves.length) } })), inOrder: true,
    options: { difficulty: { label: 'Difficulty', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' } } as any,
    howto: [
      { title: 'Build', icon: 'tower', text: 'Choose a *stone ring*, then a tower. It shoots by itself.' },
      { title: 'Two paths', icon: 'split_arrows', text: 'Raise a tower to II. Then it takes *one of two paths*, for good.' },
      { title: 'Dame Bramble', icon: 'viking_helmet', text: 'Aim her at a crowd. She *lands hard* and holds the road for a while.' },
      { title: 'Right tool', icon: 'shield', text: '*Arrows, magic, frost* reach fliers. *Magic and fire* go through armour. *Blasts* suit crowds.' },
      { title: 'Coins', icon: 'coin', text: 'Call a wave *early* and the seconds left are paid. Selling gives back 70 %.' },
      { title: 'Each kingdom', icon: 'map', text: 'The Vale has a *train you signal*. In Duneglass *storms move the road*. In Frostholm the cold freezes towers *without a fire nearby*.' }] as any,
    words: { levels: 'Choose a kingdom', lost: 'Overrun!' },
    credits: 'Little Kingdoms was built, painted and tested by Claude.',
  },
  play(g, p) { siege(g, KINGDOMS.find((k) => k.id === p.level) ?? KINGDOMS[0], p) },
})

function siege(g: Game, K: Kingdom, tune0: any = {}) {
  { const e = g.fx.recipe('embers') as any; e.loop = false; e.seconds = 0.4; g.fx.define('embers', e) } // a burst of sparks, not a fire that never ends
  g.state.gold = K.gold + (g.option('difficulty') === 'Easy' ? 50 : 0)
  const board = g.board({ biome: K.biome, size: [26, 16], paths: K.paths, plots: K.plots, water: K.water, name: K.label, ...(K.sights ? { sights: K.sights } : {}), free: [...(K.signal ? [[K.signal[0], K.signal[1], 1.2] as [number, number, number]] : []), ...(K.free ?? [])] })
  const shop = workshop(g), T = towers(g, shop); g.on('build', (b: Built) => { b.scale.setScalar(1.14) }); const foes = Object.fromEntries(Object.entries((FOES_OF(K)))), most = { n: 0 }
  const [a, z] = [tune0.a ?? K.hard[0], tune0.z ?? K.hard[1]], N = K.waves.length, waves = K.waves.map((w, i) => ({ ...w, hp: (w.hp ?? 1) * (a + (z - a) * i / (N - 1)) }))
  const S = g.siege({ foes, lives: K.lives, waves, calm: 18, gate: false, onWin: () => won(), streaks: ['', 'Rampage', 'Avalanche', 'Unstoppable'] })
  most.n = g.state.lives; (g as any).lk = { K, T, S, most }
  // The foes come out of a mouse hole in the skirting board; choosing it calls the next wave.
  const holes = S.roads.map((r, i) => { const at = r.at((S as any).from[i]), h = shop.hole().put({ pos: [at.pos.x, at.pos.y, at.pos.z], rot: Math.atan2(at.dir.x, at.dir.z), tag: 'gate', body: 'none' } as any) as any; h.data.radius = 1.15; h.data.$run = () => { S.call() }; h.data.$can = () => S.ready; return h }); (S as any).gates = holes
  if (S.keep) { const c = shop.cheese().copy(); c.position.set(0, 0, 1.35); c.rotation.y = 0.5; c.scale.setScalar(0.85); S.keep._ob.add(c) }
  const rail: Rail | undefined = K.rail && railway(g, S, K, shop); if (K.storms) S.storm({ waves: K.storms, look: 'sand', title: 'Sandstorm!', text: 'The road is blown to another place.' })
  if (g.demo) { g.after(0.4, () => { for (const [i, b] of [...T.B.built].entries()) { b.ready = true; if (b.stage < 2) T.B.upgrade(b, undefined, true); b.ready = true; const two = T.branches(b); if (two.length && i % 3 !== 2) T.branch(b, two[i % 2], true) } }); return }
  const L = locks(g, shop), H = bramble(g, S, T.B, shop), chill = K.snaps ? cold(g, S, T, L) : undefined; footwork(g, S, H); purses(g, T, S); bosses(g, S, T, L, K, chill?.snap); const C = cat(g, S, K, shop); Object.assign((g as any).lk, { H, L, rail, chill, C })
  if (chill) g.on('wave', (n: number) => { if (K.snaps!.includes(n)) g.after(7, () => chill.snap()) })
  if (K.id === 'frost') { const p = g.render.pipeline.post as any; p.exposure = (p.exposure ?? 1) * 1.34; lanterns(g) }
  tune(g, K); g.ambience(K.id === 'vale' ? 'meadow' : K.id === 'dunes' ? 'desert' : 'tundra')
  dock(g, H, rail); lessons(g, K, H, rail, T)
  g.update(() => { const i = g.input; if (i.pressed('hero' as any)) H.aim(g.player); if (rail && i.pressed('train' as any)) rail.now(); if (i.pressed('wave' as any)) S.call(); if (i.pressed('fast' as any) && !H.aiming) g.speed = g.speed > 1 ? 1 : 2 })
  if (!g.session['told_' + K.id]) { g.session['told_' + K.id] = 1; g.after(1.2, () => g.say('Grandpa', K.intro, { seconds: 6 } as any)) }

  const sum = () => { const best = [...T.B.built].filter((b) => b.gun).sort((a, b) => b.gun!.total - a.gun!.total)[0]; return { Hearts: `${g.state.lives} / ${most.n}`, Beaten: S.beaten, ...(best ? { 'Best tower': best.name } : {}), ...(S.fray.best > 2 ? { 'Longest row': S.fray.best } : {}) } as Record<string, string | number> }
  const won = async () => { const part = g.state.lives / most.n; if (K.id === 'frost') { g.fx('confetti', [0, 3, 0], { scale: 2 }); await g.say('Grandpa', 'Well done. Now they can all sleep. And so can I.', { seconds: 4.5 } as any) } g.win({ text: K.won, stars: part >= 0.9 ? 3 : part >= 0.5 ? 2 : 1, stats: sum() }) }
  S.o.onLose = () => { const k = 'lost_' + K.id, n = g.save[k] = (g.save[k] ?? 0) + 1; g.lose({ text: `${K.lost} ${(S as any).advice()}${n > 1 && g.option('difficulty') !== 'Easy' ? ' Settings has an easier difficulty.' : ''}`, stats: { Wave: `${S.n} / ${S.waves.length}`, ...sum() } }) }
  void board
}
import { FOES } from './data'
/** By night the towers glow a little, as if somebody were at home. */
function lanterns(g: Game) {
  const lit = new Map<any, any>(), ours = new Set<any>()
  const glow = (from: any) => {
    const m = from.clone(), before = from.onBeforeCompile, key = from.customProgramCacheKey; ours.add(m)
    m.onBeforeCompile = (s: any, r: any) => { before?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.2, 0.17, 0.14 );') }
    m.customProgramCacheKey = () => `${key?.call(from) ?? ''}/home`; return m
  }
  g.on('build', (b: Built) => { b.body3?.traverse((o: any) => { if (!o.isMesh || Array.isArray(o.material) || !o.material.isMeshStandardMaterial || ours.has(o.material)) return; if (!lit.has(o.material)) lit.set(o.material, glow(o.material)); o.material = lit.get(o.material) }) })
}
/** Only those who come here, so that nothing is grown for nobody. */
const FOES_OF = (K: Kingdom) => { const names = new Set(K.waves.flatMap((w) => w.foes.split(',').map((s) => s.trim().replace(/^\d+\s*/, '')))); for (const n of [...names]) { const s = FOES[n]?.splits; if (s) names.add(s[0]) } if (names.has('baron') || names.has('king')) names.add('mouse'); if (names.has('scarab') || names.has('king')) names.add('beetle'); return Object.fromEntries([...names].map((n) => [n, FOES[n]])) }

/** One lesson at a time, when it is of use, and only until it was done once. */
function lessons(g: Game, K: Kingdom, H: Bramble, rail: Rail | undefined, T: ReturnType<typeof towers>) {
  const save = g.save, touch = () => g.ui.touch, once = (key: string, text: string, done: () => boolean) => { if (save[key]) return; void g.hud.hint(text, { done } as any).then(() => { if (done()) save[key] = 1 }) }
  let flung = false, sent = false; g.on('hero', () => { flung = true; save.l_hero = 1 }); g.on('signal', () => { sent = true; save.l_train = 1 }); let up = false, split = false; g.on('build', (b: Built) => { if (b.stage === 2) up = true; if (b.stage > 2) split = true })
  g.on('wave', (n: number) => { if (n === 1) g.after(9, () => once('l_hero', touch() ? 'Tap *Dame Bramble*, then slide to a crowd and let go' : '[hero] and aim: fling *Dame Bramble* at a crowd', () => flung)); if (n === 2 && rail) g.after(5, () => once('l_train', touch() ? 'Tap the *train* when mice are on the rails' : '[train] when mice are on the rails', () => sent)) })
  g.on('wave_clear', (n: number) => { if (n === 1) g.after(1.5, () => once('l_up', touch() ? 'Tap a tower to *upgrade* it' : 'Choose a tower to *upgrade* it', () => up)); if (n >= 3) g.after(1.5, () => { if (T.B.built.some((b) => T.branches(b).length)) once('l_fork', 'A tower at II can take *one of two paths*', () => split) }) }); void K; void H
}
void HERO; void TOWERS; void TRAIN
