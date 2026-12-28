// A small tower defence on four living boards: from four towers to nine, each with two paths, eleven foes and two bosses. Everything not said here is the engine's default.
import { game, type Game, type FoeOptions, type SiegeWaveOptions } from 'geco'

type Wave = string | SiegeWaveOptions
interface Map { id: string; label: string; image: string; board: Parameters<Game['board']>[0]; gold: number; kinds: string[]; waves: Wave[]; foes?: Record<string, FoeOptions> }
const LEVELS: Map[] = [
  {
    id: 'thistle', label: 'Thistledown', image: 'card_thistle', board: {
      biome: 'meadow', size: [26, 16], water: [[[-14, 7], [-10, 1], [-1, 0], [4.5, 5], [6, 9]]],
      paths: [[[14, -4.6], [7, -4.2], [4, 0], [7, 4], [1, 5], [-3, 1], [-2, -4], [-7, -5], [-9, 0], [-14, 2.4]]],
      plots: [[7.2, -1.4], [2.4, -3], [0.5, 3], [-0.6, -1.6], [-5, -2], [-5.6, 2.2], [9.8, 4], [-11.2, -2], [-2.9, 4.6]],
    },
    gold: 150, kinds: ['archer', 'cannon', 'mage', 'frost'],
    waves: ['7 grunt', '8 grunt, 5 runner', { foes: '20 swarm', hp: 2 }, { foes: '10 bat, 6 grunt', text: 'Bats: cannons cannot reach them.', hp: 1.95 }, { foes: '7 shell, 9 runner', hp: 1.8 }, { foes: '5 healer, 16 grunt', hp: 2.65 }, { foes: '5 brute, 12 bat, 6 runner', hp: 3.35 }, { foes: '12 grunt, 1 warlord', title: 'King Grumble', text: 'He wants the castle back.', hp: 3.3 }],
    foes: { warlord: { label: 'King Grumble', harm: 6 } },
  },
  {
    id: 'frostgate', label: 'Frostgate', image: 'card_frost', board: {
      biome: 'snow', size: [26, 16], water: [{ at: [0.4, 4.6], r: 2.2 }], sights: ['village', 'woodcutters', 'mine', 'camp'],
      paths: [[[14, 5.2], [8, 5], [5, 1.4], [0, -0.6], [-5, 1.6], [-9, 0.4], [-14, 0.2]], [[14, -5], [8, -5.4], [3, -4], [0, -0.6], [-5, 1.6], [-9, 0.4], [-14, 0.2]]],
      plots: [[7.8, 1.6], [4.8, -1.4], [2.4, 1.8], [-1.6, -3], [-2.4, 2.4], [-5, -1.2], [-7.4, 3], [-9, -2.4], [6, -7], [5.6, 6.8]],
    },
    gold: 220, kinds: ['archer', 'cannon', 'mage', 'frost', 'ballista', 'tesla'],
    waves: [{ foes: '7 grunt', road: 0 }, { foes: '7 runner', road: 1, text: 'They take the other road.' }, '16 swarm', '3 shell, 4 ghost', { foes: '12 bat, 8 runner', hp: 1.4 }, '8 slime, 3 healer', { foes: '5 brute, 10 ghost', hp: 1.5 }, { foes: '10 shell, 14 bat', hp: 1.5 }, { foes: '6 brute, 4 healer, 14 runner', hp: 2.5 }, { foes: '16 grunt, 4 shell, 1 warlord', title: 'King Grumble', text: 'He brought a warmer coat.', hp: 3.6 }],
    foes: { warlord: { label: 'King Grumble', phases: [{ at: 0.65, title: 'To me!', calls: '5 grunt' }, { at: 0.35, title: 'Such a frost!', text: 'He breathes on your towers.', holds: [3, 'ice'] }] } },
  },
  {
    id: 'amberwell', label: 'Amberwell', image: 'card_amber', board: {
      biome: 'desert', size: [26, 16], sights: ['caravan', 'pyramid', 'bones', 'market'],
      paths: [[[14, 5], [9, 5.2], [6.4, 2], [8, -2.4], [4.6, -5.4], [0.4, -4.4], [0, 0], [2.6, 4.2], [-2.4, 5.8], [-5.6, 2.6], [-4.4, -2.4], [-8, -5], [-14, -4]]],
      plots: [[8.8, 2], [5, -2.4], [2.6, -2], [3.2, 1.4], [-0.4, 3], [-2.4, -0.4], [-2.2, -4.6], [-7, -1.8], [-8, 1.6], [10.8, -2.8], [0, -7]],
    },
    gold: 240, kinds: ['archer', 'cannon', 'mage', 'frost', 'ballista', 'tesla', 'fire', 'banner'],
    waves: ['12 grunt', { foes: '12 runner, 8 grunt', hp: 1.7 }, { foes: '30 swarm, 8 shell', hp: 1.95 }, { foes: '18 bat, 8 shell', hp: 2.3 }, { foes: '12 slime, 14 runner', hp: 2.85 }, { foes: '12 brute, 5 healer', hp: 2.55 }, { foes: '20 ghost, 18 shell', hp: 4.4 }, { foes: '28 bat, 16 brute', hp: 5.5 }, { foes: '20 brute, 36 swarm, 8 healer', hp: 6.05 }, { foes: '20 bat, 1 drake, 20 shell', title: 'The Thirst', text: 'A dragon who has not drunk for a hundred years.', hp: 8.25 }],
    foes: { drake: { label: 'The Thirst' } },
  },
  {
    id: 'cinder', label: 'Cinderhold', image: 'card_cinder', board: {
      biome: 'volcano', size: [28, 17], sights: ['volcano', 'mine', 'skull'],
      paths: [[[15, 5.4], [9.6, 5], [7, 1.8], [2.8, 2.6], [0.6, 6], [-3.6, 5.4], [-4.6, 1], [-9, -0.6], [-15, -0.4]], [[15, -4.8], [10, -5.4], [7, -2.4], [3, -2], [0.8, -5.8], [-3.4, -5.4], [-4.6, 1], [-9, -0.6], [-15, -0.4]]],
      plots: [[9.8, 2.2], [9.6, -2], [4.8, 0.2], [4.8, 5], [4.4, -5], [0.6, 2.8], [0.6, -2.2], [-1.8, 0.2], [-1.6, 3.2], [-7, -3.2], [-7, 2.4], [-1.6, -3]],
    },
    gold: 330, kinds: ['archer', 'cannon', 'mage', 'frost', 'ballista', 'tesla', 'mortar', 'fire', 'banner'],
    waves: ['7 grunt', '7 runner, 8 swarm', '5 shell, 4 grunt', { foes: '16 bat', hp: 1.1 }, { foes: '8 brute, 5 healer', hp: 1.1 }, { foes: '14 bat, 1 drake', title: 'The Thirst', text: 'She followed the water.', hp: 1.8 }, { foes: '16 slime, 16 runner', hp: 2 }, { foes: '20 ghost, 16 shell', hp: 3.6 }, { foes: '16 brute, 30 swarm', hp: 4.2 }, { foes: '26 bat, 8 healer, 18 shell', hp: 5.2 }, { foes: '16 grunt, 1 warlord, 12 brute', title: 'King Grumble', text: 'This time he brought everybody.', hp: 9 }],
    foes: { drake: { label: 'The Thirst' }, warlord: { label: 'King Grumble', phases: [{ at: 0.75, title: 'To me!', calls: '6 runner' }, { at: 0.5, title: 'He hides behind his shield', text: 'Magic and fire still reach him.', armour: 0.9, seconds: 7 }, { at: 0.25, title: 'Now he runs', speed: 2, heals: 0.08 }] } },
  },
]

game({
  title: 'Thistledown: The Little Siege', tagline: 'Nine towers. One small king with large plans.', look: 'diorama',
  controls: { pointer: true, confirm: true, cancel: true, speed: { label: 'Fast' }, star: { label: 'Star', icon: 'meteor', key: 'q' } },
  music: { play: { style: 'folk' } },
  menu: {
    levels: LEVELS.map((l) => ({ id: l.id, label: l.label, image: l.image, facts: { Waves: String(l.waves.length) } })), inOrder: true, options: { difficulty: ['Easy', 'Normal', 'Hard'] },
    howto: 'Choose a stone ring, then a tower. Arrows and magic reach fliers, cannons do not. Magic goes through armour. Chill them, then blow them up: it hurts more. With its third stage a tower takes one of two paths, for good. Call a wave early and the seconds left are paid in coins. The bell freezes everybody on the road for a moment; hold [star], aim and let go, and one falls from the sky.',
  },
  challenges: [
    { id: 'three-towers', verb: 'build', seconds: 15, goal: 'Build three towers', target: 3, label: 'towers', score: (g) => g.builders[0].built.length },
    { id: 'first-waves', verb: 'defend', seconds: 150, goal: 'Hold out the first two waves', params: { level: 'thistle', waves: 2 } },
    { id: 'king', verb: 'defeat', size: 'long', goal: 'Stop King Grumble at the castle', params: { level: 'thistle' } },
  ],
  play(g, { level, waves }) { siege(g, LEVELS.find((l) => l.id === level) ?? LEVELS[0], waves) },
})

function siege(g: Game, l: Map, most?: number) {
  g.state.gold = l.gold; g.board(structuredClone(l.board)); g.builder({ kinds: Object.fromEntries(l.kinds.map((k) => [k, {}])) })
  const dry = l.id === 'amberwell', s = g.siege({
    lives: 15, waves: l.waves.slice(0, most), foes: { grunt: {}, runner: {}, swarm: {}, bat: {}, shell: {}, healer: {}, brute: {}, ghost: {}, slime: {}, warlord: { label: 'King Grumble' }, drake: {}, ...l.foes }, ...(dry ? { keep: well(g), gate: arch(g) } : {}),
    power: { label: 'Ring the frost bell', icon: 'bell', every: 45, run: (s) => { for (const f of s.foes) { f.afflict('freeze', { seconds: 2.2 }); f.hurt(8, { kind: 'frost' }) } } },
  })
  // A star falls a moment after it was called: the mark goes ahead of whoever is on the move.
  g.abilities(g.player, { star: { every: 24, aim: { size: 2.1, lead: 0.7 }, run: async (at) => {
    g.decal('target', at, { size: 4.2, seconds: 0.8, color: '#ffc34d' }); const star = g.fx('fireball', [at.x + 5, at.y + 15, at.z - 4], { scale: 1.5 }); await g.tween(star.pos, { x: at.x, y: at.y, z: at.z }, 0.7, { ease: 'in' }); star.stop(); g.explode(at, { r: 2.1, push: 0, fx: 'explosion' })
    for (const f of s.foes) if (f.dist(at) < 2.4) { f.hurt(40, { kind: 'fire' }); if (f.alive) f.afflict('burn', { seconds: 3 }) }
  } } })
  s.ride(); if (l.id === 'thistle') s.train({ every: 38 }); else if (l.id === 'frostgate') { s.storm({ waves: 5 }); s.giant({ waves: [4, 8], look: 'claw', label: 'The frost troll wants a tower' }) } else if (dry) s.train({ look: 'herd', every: 44 }); else s.giant({ waves: [5, 10], look: 'tentacle', label: 'Something under the lava' })
}

/** What Amberwell is about: the only water for a day's ride. */
const well = (g: Game) => g.model((m) => {
  m.paint('#d8b078', 'stone'); m.cylinder(1.05, 0.2, { sides: 18 }).at(0, 0.1); m.around(12, 0.72, (i) => { m.paint(i % 2 ? '#e4c48c' : '#c99a62', 'stone'); m.box(0.4, 0.5, 0.26, 0.04).at(0, 0.42) }); m.paint('#2fb8c8', 'gloss'); m.cylinder(0.62, 0.05, { sides: 20 }).at(0, 0.56)
  m.paint('#8a5a34', 'wood'); m.both(() => m.box(0.12, 1.5, 0.12, 0.02).at(0.78, 1.1)); m.cylinder(0.07, 1.6, { sides: 8 }).turn(0, 0, Math.PI / 2).at(0, 1.62); m.paint('#2f8f9a', 'cloth'); m.both(() => m.box(0.98, 0.06, 1.3, 0.02).turn(0, 0, -0.5).at(0.42, 2.02)); m.paint('#f2dcb4'); m.both(() => m.box(1, 0.065, 0.2, 0.02).turn(0, 0, -0.5).at(0.42, 2.03, 0.4))
  m.part('float', [0, 1.1, 0], () => { m.paint('#e8d8b0'); m.cylinder(0.014, 0.5, { sides: 5 }).at(0, 1.38); m.paint('#a8713f', 'wood'); m.cylinder(0.14, 0.24, { top: 0.17, sides: 10 }).at(0, 1.02) }); m.paint('#4a9a3a'); m.both(() => m.around(6, 0.2, () => m.plate([[0, 0], [0.09, 0.3], [0, 0.55], [-0.09, 0.3]], 0.02, 0).turn(1).at(0, 0.2, 0.06)).at(0.98, 0.06, 0.62))
}, { shape: 'none' })
/** A gate of weathered sandstone. */
const arch = (g: Game) => g.model((m) => {
  m.paint('#c98f5c', 'stone'); m.both(() => { m.rock(0.7, 0.9, 0.7).at(0.95, 0.4); m.rock(0.56, 0.8, 0.6).at(0.92, 1.05); m.rock(0.44, 0.34, 0.5).at(1.35, 0.12, 0.3) }); m.rock(1.3, 0.55, 0.62).at(-0.36, 1.72); m.rock(1.2, 0.5, 0.6).at(0.5, 1.76); m.paint('#e8b878', 'stone'); m.rock(0.7, 0.34, 0.44).at(0.05, 2.08)
  m.part('glow', [0, 0.75, -0.05], () => { m.paint('#3a2018'); m.box(1.3, 1.5, 0.06, 0.01).at(0, 0.75, -0.08); m.paint('#ff8a2a', 'neon'); m.both(() => m.ball(0.06, 8).at(0.16, 1.02, 0)) })
}, { shape: 'none' })
