// Three arenas for one to four people and computer players: a cake that gives way under every step, a music box whose arms sweep round, an ice floe under fire.
// The match mends the floor for every round, says who or what sent somebody home and gives those who are out a cloud. Computer players know what holds and what is coming.
import { game, t, type Floor, type FloorOptions, type PerilKind, type PerilOptions, type SkyTime } from 'geco'

const KINDS = ['panda', 'pig', 'penguin', 'frog'] as const
/** The last danger of each joins in when an arena comes round for the second time. */
const ARENAS: { name: string; text: string; time: SkyTime; floor: FloorOptions; dangers: [PerilKind, PerilOptions?][] }[] = [
  { name: t`The Wedding Cake`, text: 'Every step takes a bite', time: 'afternoon', floor: { at: [0, 13, 0], r: 7.5, style: 'cake', pieces: 1.7, layers: 3, gap: 4.4, crumble: { after: 1.1 } }, dangers: [['spinner', { starts: 4 }]] },
  { name: t`The Music Box`, text: 'Jump over the arms: [jump]', time: 'night', floor: { at: [0, 5, 0], r: 9, shape: 'slices', pieces: 2.3, spin: 0.22, crumble: { every: 4 } }, dangers: [['sweeper', { arms: 2, speed: 0.8, high: 2.8, flips: 11 }], ['laser', { starts: 15 }]] },
  { name: t`The Last Floe`, text: 'It tips, and it cracks', time: 'dawn', floor: { at: [0, 4, 0], r: 9, style: 'ice', pieces: 1.9, grip: 0.45, lean: 0.1, crumble: { wear: 7 } }, dangers: [['cannon', { rot: 2.4, starts: 4 }], ['hammer', { starts: 12 }], ['fan', { rot: -1.2, starts: 6 }]] },
]

game({
  title: 'Crumble', tagline: 'Four friends, one cake', look: 'candy',
  brief: 'A cheerful party game for all ages. Four animals shove each other off floors that fall apart: a wedding cake, a music box, an ice floe. Short words, as a friend beside you on the sofa would say them.',
  controls: { dash: { label: 'Shove', touch: 'big' }, jump: true },
  players: { min: 1, max: 4, bots: true, online: true },
  page: { about: 'Up to four animals shove each other off arenas that fall apart under them. The last one standing takes the round.', icon: 'cake', color: '#e0709a' },
  hub: { genre: 'Action', tags: 'arcade, party, physics', goal: 'Win three rounds: stay on while the others fall', play: ['shared-world versus 2-4', 'parallel', 'same-screen versus 2-4'], label: 'rounds', minutes: 4, model: 'Claude Opus 5.6', effort: 'high', harness: 'Claude Code' },
  menu: { picks: { animal: { label: 'Animal', items: KINDS.map((id) => ({ id, model: id })) } }, howto: '[dash] into the others to shove them off. Hold it first, and they fly. [jump] over whatever comes along the floor. Whoever is out blows from a cloud.' },
  challenges: [
    { id: 'one-off', verb: 'hit', seconds: 15, goal: 'Shove somebody off the cake', bots: 3, score: (g) => g.state.match.knocks(g.player), tip: '[dash] into them near the edge' },
    { id: 'stay-on', verb: 'balance', kind: 'hold', seconds: 8, goal: 'Stay on the cake', bots: 3 },
    { id: 'duel', verb: 'survive', seconds: 45, goal: 'Win a duel: stay on the cake longer', bots: 1 },
    { id: 'together', verb: 'defeat', seconds: 45, goal: 'Both of you: get the others off the cake', players: 2, bots: 2, target: 2, label: 'off', score: (g) => g.players.filter((p) => p.bot && !p.entity?.alive).length },
  ],
  play(g) {
    g.sky({ time: 'afternoon' }); g.water({ level: 0 }); g.music({ style: 'funk' })
    // Rocks all round: whoever lands on one is just as out as in the water.
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + 0.3, r = 19 + (i % 3) * 4; g.cylinder({ pos: [Math.sin(a) * r, 0.4 + (i % 3) * 0.9, Math.cos(a) * r], r: 1.8 + (i % 2) * 0.9, h: 5, mat: ['#8fd3c8', '#ffb3c7', '#c9b6ff'][i % 3] }) }
    const lamp = g.light({ pos: [0, 15, 0], toward: [0, 5, 0], cone: 1.3, power: 3, range: 30, color: '#ffe6bd' })
    let floor: Floor
    void g.prepare(() => { for (const a of ARENAS) { g.floor(a.floor); for (const [kind, o] of a.dangers) g.hazard(kind, o) } }) // the next arena appears in the middle of the match, and nobody waits for it
    const match = g.state.match = g.match({
      to: g.challenge && !g.challenge.round ? 1 : 3, seconds: 50, label: (n) => { const a = ARENAS[(n - 1) % 3]; return [a.name, a.text] },
      round(n, m) {
        const a = ARENAS[(n - 1) % 3], d = a.floor.r! * 0.45; for (const e of [...g.all('floor'), ...g.all('hazard'), ...g.all('pickup')]) e.remove()
        g.sky.set({ time: a.time }, 1.5); lamp.enabled = a.time === 'night'; floor = g.floor(a.floor); const y = floor.pos.y; for (const [kind, o] of n > 3 ? a.dangers : a.dangers.slice(0, -1)) g.hazard(kind, o)
        m.place([[-d, y, -d], [d, y, d], [d, y, -d], [-d, y, d]], (p, at) => {
          if (p.bot) g.bot(p, 'brawler', { skill: 0.35 + n * 0.1 })
          const who = g.creature((p.data.animal as typeof KINDS[number]) ?? KINDS[p.index % 4], { pos: at, scale: 1.7, physics: 'ball', mass: 60, control: p, camera: false })
          g.abilities(who, { dash: { every: 0.65, charge: 0.6, pace: 0.8, ahead: true, run: (_at, power) => { who.dash({ speed: who.speed * (2.3 + 1.2 * power) }); if (power > 0.3) g.shove(who, { power, lunge: 0 }) } } }); return who
        })
        g.camera.follow(g.players.map((p) => p.entity!), { mode: 'group' })
      },
    })
    // Now and then a sweet lands where the floor will hold. Whoever eats it grows: hard to shove for a while, but heavy on thin ground.
    g.every(8, () => { if (match.running) g.pickup({ shape: 'heart', scale: 1.5, pos: floor.random(), life: 7, get: (who) => { who.power(t`Big` /* for some seconds the animal is larger and heavier */, { seconds: 6, icon: 'heart', color: '#ff7fa8', start: (who) => who.resize(who.height * 1.5), end: (who) => who.alive && who.resize(who.height / 1.5) }) } }) })
  },
})
