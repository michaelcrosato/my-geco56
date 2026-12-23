// A small campaign: three battles, a fork in the road, a camp where they talk, and a pig who calls himself a lord.
import { battleControls, game } from 'geco'

game({
  title: 'Thistlewatch: The Last Harvest', tagline: 'Six small swords. One very large pig.', look: 'storybook',
  controls: battleControls(),
  menu: {
    modes: [{ id: 'go', label: 'Campaign', icon: 'road', text: 'Three battles and a last stand.' }, { id: 'new', label: 'Start again', icon: 'restart', text: 'Leave the old road behind.' }],
    options: { difficulty: ['Easy', 'Normal', 'Hard'] },
    howto: [
      { title: 'Read them', icon: 'eye', text: 'The sign over a foe says *what it will do next*, and when. Every kind has a habit.' },
      { title: 'Use the land', icon: 'mountain', text: 'Throw them off edges. Fell trees on them. *Fire runs with the wind.*' },
      { title: 'Nothing is lost', icon: 'undo', text: 'Take back any step of this turn. The battle saves itself.' }],
  },
  cast: { Bramble: 'george', Skye: 'emma', Russet: 'puck', Inkwell: 'bella', Juniper: 'nova' },
  play(g) {
    g.campaign({
      world: 'animals', squad: 4, place: 'forest',
      heroes: [
        { like: 'knight', name: 'Bramble', barks: { hurt: ['Shell held.'] } },
        { like: 'archer', name: 'Skye', barks: { go: ['I see him.'] } },
        { like: 'rogue', name: 'Russet', barks: { go: ['Too slow!'] } }],
      fighters: { boar: { like: 'wolf', title: 'Boar', hp: 5 }, lord: { like: 'warlord', name: 'Lord Truffle', title: 'Eater of Harvests', hp: 32, power: 1, abilities: ['cleaver', 'sweep', 'squeal'], rage: ['bellyflop'], says: 'Marks the ground, then *falls on it*. Get out from under him.' } },
      abilities: {
        squeal: { label: 'Squeal', icon: 'trumpet', reach: 3, summon: 'boar', wait: 3, move: 'roar' },
        bellyflop: { like: 'crash', label: 'Belly flop', damage: 3, push: 2, warn: true },
        thorns: { label: 'Thorn wall', icon: 'shield', shape: 'around', size: 1, damage: 2, state: { root: 1 }, wait: 3 },
      },
      learn: { Bramble: ['thorns', 'crash'], Skye: ['bomb', 'smoke'], Russet: ['whirl', 'bomb'] },
      items: { acorn: { label: 'Lucky acorn', icon: 'star', hp: 3 }, boots: { label: 'Hare boots', icon: 'boot', moves: 1 } },
      intro: [['Bramble', 'They came for the harvest again. This time they brought *torches*.'], ['Russet', 'Then we had better be at the ford before them.']],
      missions: {
        ford: {
          name: 'The Mill Ford', text: 'Three jackals and a crow on the wrong side of the stream. *Push them in.*', place: 'forest', foes: '3 raider, 1 bowman', star: { falls: 1 },
          map: ['. . . 1T 1. . . . T .', '. T E . . 1R E . . .', '. . . . E . . g g T', 'T . r . . . T g . .', '~ ~ ~ = ~ ~ ~ ~ - ~', '. . . . r . . . . .', 'T . g g . . 1T 1r . .', '. . g . P P . 1. T .', '. T . . . P . . . .'],
          reward: { join: { like: 'mage', name: 'Inkwell' }, item: 'acorn' }, camp: [['Inkwell', 'You threw him in the *river*. I like you. I set things on fire.'], ['Skye', 'She may stand in front of me. *Far* in front.']],
        },
        granary: {
          name: 'The Granary', text: 'The winter wheat is in there. Six turns, then the rain comes.', place: 'village', time: 'golden', aim: 'protect', turns: 6, foes: '2 raider, 1 bowman, 1 burner', waves: [{ turn: 3, foes: '2 boar', text: 'Boars from the lane!' }], wind: 'near', seed: 4, late: '1 bomber',
          reward: { join: { like: 'priest', name: 'Juniper' } }, camp: [['Juniper', 'Bread for everyone. *Quietly*, please: the wounded are asleep.']],
        },
        wall: {
          name: 'The Old Wall', text: 'Whoever holds the gate holds the valley. They know it too.', place: 'ruins', time: 'morning', aim: 'hold', turns: 4, foes: '1 shieldman, 2 raider, 1 bowman, 1 sniper, 1 brute', waves: [{ turn: 3, foes: '1 raider' }], after: 'ford', seed: 8, late: '1 bowman',
          reward: { item: 'boots', points: 2 }, camp: [['Russet', 'Did you see the ram go over the edge? He never even *looked*.'], ['Bramble', 'Rams do not look. Remember that.']],
        },
        lord: {
          name: 'Lord Truffle', text: 'He sits in our harbour and eats our winter. *All of you go.*', place: 'harbour', time: 'sunset', aim: 'boss', foes: '1 lord, 3 raider, 1 bowman, 1 shaman', waves: [{ turn: 3, foes: '3 boar', text: 'He squeals for his boars!' }], after: ['granary', 'wall'], seed: 3, size: [12, 10], squad: 6,
          intro: [['Lord Truffle', 'Six of you? I had *six of you* for breakfast.'], ['Bramble', 'Hold the line. Mind the marks on the ground.']],
        },
      },
      ending: ['He went into the harbour with a splash they heard in three valleys.', ['Skye', 'So. Who is cooking?']],
    })
  },
})
