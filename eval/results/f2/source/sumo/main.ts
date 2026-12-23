import { game, THREE, type Creature, type Game, type Player } from 'geco'
import { ANIMALS, HATS, ITEMS, SKILL } from './data'
import { bot } from './bots'
import { Brawl } from './brawl'
import { dojo } from './dojo'
import { ISLES, type Isle } from './islands'
import { models } from './models'
import { scenery } from './scenery'

const beaten = (save: any, h: (typeof HATS)[number]) => h.kos && (save.kos ?? 0) < h.kos ? `Knock ${h.kos - (save.kos ?? 0)} more off` : h.wins && (save.wins ?? 0) < h.wins ? `Win ${h.wins - (save.wins ?? 0)} more ${h.wins - (save.wins ?? 0) > 1 ? 'matches' : 'match'}` : false
const TEAMS = ['Red', 'Blue']

/** Real faces for the cards of the lobby, taken once behind the title. */
const FACES = ANIMALS.map((a) => ({ id: a.id, label: a.name, text: a.text, icon: 'paw', stats: { Weight: (a.weight - 0.6) / 0.8, Speed: (a.speed - 4) / 2.5, Jump: (a.jump - 0.8) / 1.7 } }))
const WORN = HATS.map((h) => ({ id: h.id, label: h.label, icon: 'crown', locked: (save: any) => beaten(save, h) }))
function portraits(g: Game) {
  const items = (g as any).ui?.shell?.o?.picks?.animal?.items as { image?: string }[] | undefined; if (!g.demo || !items || items[0].image) return
  ANIMALS.forEach((a, i) => { items[i].image = g.portrait(a.look, { view: 'face', expression: 'joy', size: 256, turn: 0.2, background: '#ffe9bd' }) })
}

/** What the referee calls at the start of a round. */
const CALL: Record<string, (g: Game) => void> = {
  meadow: (g) => void g.speak('Hoot', 'Mochi Meadow! Mind the edge.'),
  drum: (g) => void g.speak('Hoot', 'The Thunder Drum! Jump the boom!'),
  pond: (g) => void g.speak('Hoot', 'Slip Pond! Thin ice, thick bellies.'),
  susan: (g) => void g.speak('Hoot', 'Lazy Susan! Dinner is served.'),
  whale: (g) => void g.speak('Hoot', 'Grandpa Whale! Do not wake him.'),
}

function play(g: Game, params: any) {
  const M = models(g), B = new Brawl(g, M), around = scenery(g, M), k = SKILL[String(g.option('difficulty'))] ?? 0.55, teams = (params?.teams ?? g.option('teams')) === 'pairs' && g.players.length > 3
  const pickd = String(params?.island ?? g.option('island') ?? 'tour'), one = ISLES.find((i) => i.id === pickd), rest = ISLES.slice(1), order: Isle[] = one ? [one] : g.demo ? [ISLES[0]] : [ISLES[0], ...rest.map((i) => [g.rng.next(), i] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])]
  let lost = 0 /* rounds people lost in a row: the computer eases off */, isle = order[0]; portraits(g); g.sky(isle.sky); g.music(isle.music as any)
  g.players.forEach((p, i) => { bot(g, B, p, k * (i % 3 === 2 ? 0.85 : 1)) })
  const spare = ANIMALS.map((a) => a.id).filter((id) => !g.players.some((p) => p.data.animal === id)); for (let i = spare.length - 1; i > 0; i--) { const j = g.int(0, i); [spare[i], spare[j]] = [spare[j], spare[i]] }
  const kind = new Map<Player, string>(); for (const p of g.players) { const id = p.data.animal ?? spare.pop()!; kind.set(p, id); if (p.bot && !g.demo && !p.data.animal) p.name = ANIMALS.find((a) => a.id === id)!.name }
  const shut = HATS.filter((h) => beaten(g.save, h)).map((h) => h.id), anchor = g.add(new THREE.Group(), { pos: [0, 0, 0], body: 'none' })
  const m = g.match({
    to: Number(g.option('rounds') ?? 3), seconds: 45, arena: { at: [0, -1.8, 0], r: 8.8, drop: 1.6 } /* floors that lean dip well below their middle */, gentle: false, ...(teams ? { team: (p: Player) => TEAMS[p.index % 2] } : {}),
    label: (n) => { const i = order[(n - 1) % order.length]; return [i.name, i.tip] },
    round(n) {
      B.island?.end(); B.clear(); isle = order[(n - 1) % order.length]; if (n > 1) { g.flash('#ffffff', 1, 0.7); if (order.length > 1) { g.sky(isle.sky); g.music(isle.music as any) } }
      B.island = isle.build(g, M, B); B.food = 1
      m.place(B.island.spots, (p, at) => B.spawn(p, at as [number, number], kind.get(p), { hat: p.bot ? 'none' : p.data.hat, color: teams ? ['#ff4b3e', '#2f8bff'][p.index % 2] : p.color }))
      const now = isle.id; if (!g.demo) g.after(0.5, () => CALL[now](g))
      B.mercy = k > 0.8 ? 0 : Math.max(k < 0.4 ? 0.7 : 0, 1 - 0.35 * ((g.session.rounds ?? 0) - lost)); g.session.rounds = (g.session.rounds ?? 0) + 1; if (B.mercy > 0.6) for (const f of B.list) if (f.p && !f.p.bot) f.spare = 1
      const at = B.island.look ?? [0, 0]; anchor.pos.set(at[0], 0, at[1]); g.camera.follow([...g.players.map((p) => p.entity!), anchor], { mode: 'group', pitch: 0.82, zoom: [17, 36], lag: 3.4 })
    },
    late: () => { B.island?.late(); B.food = 1.6; void g.speak('Hoot', 'Sudden death!') },
  })
  B.running = () => m.running
  g.update((dt) => { m.arena.at.y = 0 /* the ring of fire stands on the floor itself */; if (m.running) B.island?.step(dt, m.time); else if (m.time > 0) B.island?.step(dt * 0.35, m.time) ; g.music.mood(m.running ? Math.min(1, 0.35 + m.time / 70 + (m.left.length === 2 ? 0.25 : 0)) : 0.25) })
  g.on('out', (p: Player, by?: Player) => { around.cheer(); if (m.left.length === 2 && g.players.length > 2 && !g.demo) void g.speak('Hoot', 'Final two!'); g.sfx('crowd_cheer', { volume: 0.5 }); const f = by && B.of(by); if (!by) return; B.score(by).kos++; if (!by.bot && !g.demo) g.save.kos = (g.save.kos ?? 0) + 1; if (f?.c.alive && m.running) { B.fatten(f, 1); g.hud.popup(f.c, 'Knock-off!', { color: by.color, crit: true }) } })
  g.on('roundover', (w?: Player) => { around.cheer(true); lost = w && !w.bot ? 0 : Math.min(3, lost + 0.7) })
  g.on('matchover', (w: Player) => { g.sfx('crowd_cheer', { volume: 0.9 }); if (!g.demo) void g.speak('Hoot', 'We have a champion!'); if (w && !w.bot && !g.demo) g.save.wins = (g.save.wins ?? 0) + 1; if (!g.demo) { const fresh = HATS.filter((h) => shut.includes(h.id) && !beaten(g.save, h)); fresh.forEach((h, i) => g.after(2.5 + i * 1.6, () => { g.hud.toast(`New hat: ${h.label}`, { icon: 'crown', kind: 'good' }); g.sfx('unlock') })) } const c = w?.entity as Creature | undefined; if (c?.alive) c.wear('crown') })
  if (!g.demo && !g.save.trained && g.players.some((p) => !p.bot)) { let shoves = 0; g.on('blow', (_who: any, by: any) => { if (by && by.player && !by.player.bot) shoves++ }); const over = () => m.n > 1 || !m.running; g.after(5, () => g.hud.hint('Hold [bump], let go to send them flying', { done: () => shoves > 1 || over() })); g.after(16, () => { if (!over()) g.hud.hint('[jump] then [bump]: belly flop', { done: over }) }) }
  g.state.match = m; g.state.brawl = B
  /** Tests let the computer play for the person, too. */ g.state.auto = (skill = 0.55) => { const p = g.players[0]; if (skill !== 0.55) bot(g, B, p, skill); g.update((dt) => { if (!p.bot) p.think?.(p, dt) }) }
}

game({
  title: 'Sumo Skies', tagline: 'Eat. Grow. Tip the island.', look: 'candy',
  theme: { base: 'candy', accent: '#ef4630', paper: '#fff6e6', ink: '#3b2145', title: 'reggae', css: `
.tl .ch,.tl .ch:nth-child(5n+3),.tl .ch:nth-child(5n+5){--h:#ff6a4a;--k:#d92516}.tl .ch:nth-child(5n+2),.tl .ch:nth-child(5n+4){--h:#ffd65a;--k:#f59a12}
.tl .l0 i{color:#2a1a4a;-webkit-text-stroke-color:#2a1a4a;text-shadow:0 .09em 0 #1a0f33,0 .16em .18em rgba(20,10,60,.5)}
.tl .l1 i{color:#fff6e0;-webkit-text-stroke-color:#fff6e0}
.ui-home .ui-scrim{background:radial-gradient(ellipse 90% 60% at 50% 26%,rgba(30,40,110,.22),transparent 75%),linear-gradient(0deg,rgba(26,24,80,.5),transparent 42%)}
.ui-home .ui-tagline{background:#2a1a4a;color:#ffe6b0}
.ui-btn:not(.main):not(.on){background:linear-gradient(180deg,#6f86e8,#4457c4 52%,#33419f);box-shadow:inset 0 3u 0 rgba(255,255,255,.4),inset 0 -5u 0 rgba(10,10,60,.28),0 5u 0 #232c74,0 10u 16u rgba(15,15,60,.35)}
.h-goal{font-size:23t;background:rgba(42,26,74,.82)!important;border-radius:99u;padding:8u 24u 9u 16u;margin:0;max-width:none}@media (orientation:portrait){.h-goal{font-size:18t;max-width:74vw!important}}.short .h-goal{max-width:46vw;font-size:19t}.h-goal b{color:#ffd65a}.h-goal .ic{color:#ffd65a}
.h-html:has([data-who]),.h-html .chip{color:#fff}.h-html:has(.chip){background:rgba(34,22,66,.8)!important}
.ui-lobby .pic.stage img,.ui-lobby .pic img{width:100%;height:100%;object-fit:cover;object-position:50% 42%}
.ui-panel{box-shadow:0 0 0 7u #ef4630,0 0 0 12u #fff6e0,0 24u 60u rgba(20,10,60,.5)}` },
  controls: { bump: { label: 'Shove', icon: 'fist', key: ['KeyJ', 'mouse0'], pad: ['x', 'rt'], touch: 'big' }, jump: { touch: 'small' }, dash: { touch: 'small' } },
  players: { max: 4, bots: true, online: true },
  menu: {
    modes: [{ id: 'match', label: 'Play', text: 'Last one standing takes the round.', icon: 'trophy' }, { id: 'dojo', label: 'Dojo', text: 'Learn every move in two minutes.', icon: 'katana', scene: 'dojo', alone: true, note: (s) => s.trained ? '' : 'Start here' }],
    options: {
      island: { label: 'Islands', icon: 'island', choices: [{ id: 'tour', label: 'Grand tour' }, ...ISLES.map((i) => ({ id: i.id, label: i.name }))] },
      rounds: { label: 'Rounds to win', icon: 'trophy', choices: ['2', '3', '5'], value: '3' },
      difficulty: { label: 'Computer skill', icon: 'robot', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' },
      teams: { label: 'Teams', icon: 'team', choices: [{ id: 'solo', label: 'Solo' }, { id: 'pairs', label: '2 vs 2' }] },
    },
    picks: {
      animal: { label: 'Choose your wrestler', items: FACES },
      hat: { label: 'And a hat', same: true, items: WORN },
    },
    howto: ['Knock everybody else off the island. The last one standing takes the round.', 'Hold [bump] to wind up, let go to strike. In the air it is a belly flop.', '[dash] bumps people, and brings you back from the edge.', { title: 'Weight', icon: 'dumpling_bao', text: 'Dumplings and knock-offs make you *heavier*: harder to push, stronger, slower. A full shove knocks a dumpling out again.' }, { title: 'The islands feel it', icon: 'island', text: 'Heavy bellies tip the drum, crack the ice and roll the whale.' }, ...Object.values(ITEMS).slice(1).map((i) => ({ title: i.label, icon: i.icon, text: i.tip }))],
  },
  cast: { Hoot: { voice: 'george', pace: 1.1 } },
  assets: ['footstep_*', 'crowd_cheer_*'],
  scenes: { play, dojo },
})
