// A small tower defence on two living boards: six towers with three stages, eight foes and a king. Everything not said here is the engine's default.
import { game, type Game } from 'geco'

const LEVELS = [
  {
    id: 'thistle', label: 'Thistledown', image: 'card_thistle', board: {
      biome: 'meadow', size: [26, 16], water: [[[-14, 7], [-10, 1], [-1, 0], [4.5, 5], [6, 9]]],
      paths: [[[14, -4.6], [7, -4.2], [4, 0], [7, 4], [1, 5], [-3, 1], [-2, -4], [-7, -5], [-9, 0], [-14, 2.4]]],
      plots: [[7.2, -1.4], [2.4, -3], [0.5, 3], [-0.6, -1.6], [-5, -2], [-5.6, 2.2], [9.8, 4], [-11.2, -2], [-2.9, 4.6]],
    },
    gold: 150, waves: ['7 grunt', '6 grunt, 5 runner', '16 swarm', { foes: '8 bat, 4 grunt', text: 'Bats: cannons cannot reach them.', hp: 1.2 }, { foes: '6 shell, 9 runner', hp: 1.3 }, { foes: '3 healer, 13 grunt', hp: 1.4 }, { foes: '3 brute, 9 bat, 6 runner', hp: 1.5 }, { foes: '8 grunt, 1 warlord', title: 'King Grumble', text: 'He wants the castle back.', hp: 1.5 }],
  },
  {
    id: 'frostgate', label: 'Frostgate', image: 'card_frost', board: {
      biome: 'snow', size: [26, 16], water: [{ at: [0.4, 4.6], r: 2.2 }], sights: ['village', 'woodcutters', 'mine', 'camp'],
      paths: [[[14, 5.2], [8, 5], [5, 1.4], [0, -0.6], [-5, 1.6], [-9, 0.4], [-14, 0.2]], [[14, -5], [8, -5.4], [3, -4], [0, -0.6], [-5, 1.6], [-9, 0.4], [-14, 0.2]]],
      plots: [[7.8, 1.6], [4.8, -1.4], [2.4, 1.8], [-1.6, -3], [-2.4, 2.4], [-5, -1.2], [-7.4, 3], [-9, -2.4], [6, -7], [5.6, 6.8]],
    },
    gold: 220, waves: ['8 grunt', '10 runner', '20 swarm, 4 grunt', { foes: '5 shell, 5 ghost', hp: 1.15 }, { foes: '10 bat, 6 runner', hp: 1.3 }, { foes: '6 slime, 3 healer', hp: 1.4 }, { foes: '4 brute, 8 ghost', hp: 2 }, { foes: '6 shell, 12 bat', hp: 2.6 }, { foes: '3 brute, 3 healer, 12 runner', hp: 3.5 }, { foes: '14 grunt, 1 warlord', title: 'King Grumble', text: 'He brought a warmer coat.', hp: 3.2 }],
  },
] as const

game({
  title: 'Thistledown: The Little Siege', tagline: 'Six towers. One small king with large plans.', look: 'diorama',
  controls: { pointer: true, confirm: true, cancel: true, speed: { label: 'Fast' }, star: { label: 'Star', icon: 'meteor', key: 'q' } },
  music: { play: { style: 'folk' } },
  menu: {
    levels: LEVELS.map((l) => ({ id: l.id, label: l.label, image: l.image, facts: { Waves: String(l.waves.length) } })), inOrder: true, options: { difficulty: ['Easy', 'Normal', 'Hard'] },
    howto: 'Choose a stone ring, then a tower. Arrows and magic reach fliers, cannons do not. Magic goes through armour. Chill them, then blow them up: it hurts more. Take over a tower and aim it yourself for a while. Call a wave early and the seconds left are paid in coins. The bell freezes everybody on the road for a moment; hold [star], aim and let go, and one falls from the sky.',
  },
  challenges: [
    { id: 'three-towers', verb: 'build', seconds: 15, goal: 'Build three towers', target: 3, label: 'towers', score: (g) => g.builders[0].built.length },
    { id: 'first-waves', verb: 'defend', seconds: 150, goal: 'Hold out the first two waves', params: { level: 'thistle', waves: 2 } },
    { id: 'king', verb: 'defeat', size: 'long', goal: 'Stop King Grumble at the castle', params: { level: 'thistle' } },
  ],
  play(g, { level, waves }) { siege(g, LEVELS.find((l) => l.id === level) ?? LEVELS[0], waves) },
})

function siege(g: Game, l: (typeof LEVELS)[number], most?: number) {
  g.state.gold = l.gold
  g.board(structuredClone(l.board) as any)
  g.builder({ kinds: { archer: {}, cannon: {}, mage: {}, frost: {}, ballista: {}, tesla: {} } })
  const s = g.siege({
    lives: 15, waves: l.waves.slice(0, most),
    foes: { grunt: {}, runner: {}, swarm: {}, bat: {}, shell: {}, healer: {}, brute: {}, ghost: {}, slime: {}, warlord: { label: 'King Grumble' } },
    power: { label: 'Ring the frost bell', icon: 'bell', every: 45, run: (s) => { for (const f of s.foes) { f.afflict('freeze', { seconds: 2.2 }); f.hurt(8, { kind: 'frost' }) } } },
  })
  // A star falls a moment after it was called: the mark goes ahead of whoever is on the move.
  g.abilities(g.player, { star: { every: 24, aim: { size: 2.1, lead: 0.7 }, run: async (at) => {
    g.decal('target', at, { size: 4.2, seconds: 0.8, color: '#ffc34d' }); const star = g.fx('fireball', [at.x + 5, at.y + 15, at.z - 4], { scale: 1.5 }); await g.tween(star.pos, { x: at.x, y: at.y, z: at.z }, 0.7, { ease: 'in' }); star.stop(); g.explode(at, { r: 2.1, push: 0, fx: 'explosion' })
    for (const f of s.foes) if (f.dist(at) < 2.4) { f.hurt(40, { kind: 'fire' }); if (f.alive) f.afflict('burn', { seconds: 3 }) }
  } } })
  s.ride(); if (l.id === 'thistle') s.train({ every: 38 }); else { s.storm({ waves: 5 }); s.giant({ waves: [4, 8], look: 'claw', label: 'The frost troll wants a tower' }) }
}
