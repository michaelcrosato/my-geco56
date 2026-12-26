import { game, t, THREE, type Place, type Player } from 'geco'
import { bank, T } from './bank'
import { arena, shelf, GOLD } from './stage'

const THIEVES = ['raccoon', 'mouse', 'fox', 'monkey'] as const
const SPOTS: Place[] = [[-4.5, -4], [4.5, 4], [4.5, -4], [-4.5, 4]]
const SKILL: Record<string, number> = { Sleepy: 0.2, Sly: 0.55, Ruthless: 0.95 }

game({
  title: 'Piggy Boom', tagline: 'Everybody wants it. Nobody keeps it.', look: 'candy', theme: { base: 'candy', accent: GOLD },
  controls: ['dash', 'jump'], players: { max: 4, bots: true, online: true },
  menu: {
    picks: { thief: { label: t`Thief`, items: THIEVES.map((id) => ({ id, model: id })) } },
    options: { rivals: ['Sly', 'Sleepy', 'Ruthless'] },
    howto: t`The bomb jumps to whoever touches its carrier. While it is *gold* it pays. When it turns *red*, get rid of it!`,
  },
  page: { about: 'Four thieves, one piggy bank, and a bomb that pays whoever carries it, until it blows. A party game for one to four players on one screen.', icon: 'piggy_bank', color: '#3b2358' },
  loading: { tips: [t`*Gold*: grab it. *Red*: get rid of it.`, t`Whoever blows up drops half of their coins.`, t`The pig throws the next bomb to the poorest thief.`] },
  hub: {
    genre: 'Action', tags: 'arcade, party, comedy', goal: 'Have the most gold when the clock stops', minutes: 5,
    play: ['same-screen versus 2-4', 'shared-world versus 2-4'], model: 'Claude Opus 5.6', effort: 'high', harness: 'Claude Code',
  },
  challenges: [
    { id: 'pass-it-on', verb: 'survive', seconds: 8, goal: t`Pass the red bomb on`, tip: t`Run into a thief`, bots: 3, params: { drill: 'red' }, score: (g) => g.state.bank.passed(g.player), target: 1, label: t`passed` },
    { id: 'gold-rush', verb: 'collect', kind: 'most', seconds: 45, goal: t`Take all the gold you can`, tip: t`Carry the bomb while it is gold`, bots: 3, params: { drill: 'gold' }, score: (g) => g.state.bank.gold(g.player), target: 12, label: t`coins` },
    { id: 'cool-paws', verb: 'dodge', kind: 'hold', seconds: 40, goal: t`Never hold it when it blows`, tip: t`[jump] over the needle`, bots: 3, params: { drill: 'cool', stage: 3 }, lost: (g) => g.state.bank.burnt(g.player) > 0 },
  ],
  attract: [
    { name: 'gold', params: { stage: 1 }, skip: 5, seconds: 9, shots: ['play', 'side'], caption: t`While it is *gold*, it pays` },
    { name: 'the hunt turns', params: { stage: 2 }, skip: 11, seconds: 10, caption: t`When it is *red*, run` },
    { name: 'the needle', params: { stage: 3 }, skip: 13, seconds: 10, shots: ['play', 'low'] },
  ],
  dev: { 'Turn the bomb red': (g) => g.state.bank.redden(), 'Boom': (g) => g.state.bank.boom() },
  *play(g, { stage = 0, drill = '' }) {
    const s = g.state; s.hunted = drill === 'cool' ? g.players[0] : undefined      // whom everybody wants to give the red one
    yield t`Dusting the shelf`
    const pig = shelf(g), snout = g.box({ pos: [0, 2.4, 9.4], size: 0.2, body: 'none' }); snout.visible = false      // the view keeps the pig's face in the picture
    yield t`Waking the pig`
    let now = arena(g, stage || 1)
    yield t`Lighting the fuse`
    const rules = s.bank = bank(g, pig, () => now)
    s.auto = (p: Player, skill = drill === 'cool' ? 0.3 : SKILL[g.option('rivals') ?? 'Sly']) => g.bot(p, 'brawler', { skill, wants: rules.mind })
    g.music({ style: 'jazz' }); g.update(() => g.music.mood(rules.bombs.some((b) => b.red) ? 1 : 0.35))

    g.match({
      to: 2, seconds: drill ? 999 : T.win.seconds, points: drill ? undefined : T.win.coins, still: false, arena: true,
      label: (n) => [[t`The Biscuit Tin`, t`Touch the carrier: the bomb is yours`], [t`The Saucer`, t`It tips to the heavy side`], [t`The Record`, t`Mind the needle`]][((stage || n) - 1) % 3] as [string, string],
      round(n, m) {
        const want = ((stage || n) - 1) % 3 + 1; if (now.n !== want) { now.remove(); now = arena(g, want) }
        rules.begin(m)
        m.place(SPOTS, (p, at) => {
          const c = g.creature(p.data.thief ?? THIEVES[p.index], { pos: at, tall: 1.7, control: p, camera: false, speed: T.run, jump: T.jump, hat: 'beanie', colors: { hat: p.color } })
          if (p.bot) s.auto(p); return c
        })
        g.camera.follow([...g.players.map((p) => p.entity!), snout], { mode: 'group', pitch: 0.56 })
        if (drill) { const b = rules.drop(new THREE.Vector3(), true); if (drill !== 'gold') { rules.give(b, g.players[drill === 'red' ? 0 : 1]); rules.redden() } }
      },
    })
  },
})
