// The law: who is asked first when a button is pressed, or when nobody pressed anything. Every step the runner takes each press that is
// waiting, reads the list for where he is from left to right, and the first move that is switched on, has its hands and gives no reason
// against it starts and eats the press. If none does, the press waits out its time. No move knows of another, and no pair is ever
// written down. A game's own moves are asked before these. All names of the plan stand here from the first day: one that is not
// written yet, or not switched on, is passed over.
import type { Act, Stance } from './move'

export const LAW: Record<Act, Partial<Record<Stance, readonly string[]>>> = {
  dash: { ground: ['dash'], air: ['dash'], hold: ['dash'] },
  jump: {
    ground: ['through' /* a thin floor, in side views */, 'sideflip', 'backflip', 'long', 'pound_jump', 'triple', 'double', 'spin_jump', 'vault', 'hop_down', 'jump'],
    air: ['sideflip', 'long', 'triple', 'double', 'jump' /* these a moment after the edge */, 'spin_jump', 'wall_kick', 'air_jump', 'glide'], hold: ['kick_off', 'edge_leap', 'pull_up', 'leap_off'],
    water: ['climb_out', 'leap_out', 'kick_up'], down: ['roll_out', 'spring_up'],
  },
  roll: { ground: ['dive', 'roll'], air: ['breakfall', 'dive'], down: ['roll_aside', 'roll_on', 'roll'] },
  crouch: { ground: ['set_down' /* what he carries */, 'slide', 'lower', 'crouch'], air: ['pound'], hold: ['let_go'], water: ['sink'] },
  use: { ground: ['door', 'use'], air: ['use' /* what he carries is thrown */], hold: ['use'], water: ['use'] },
  attack: { ground: ['finish', 'charge', 'dash_cut', 'rising_cut', 'cut'], air: ['plunge', 'air_cut'] },
  // The world may start a move only if that is quicker than not doing it, or if the stick asks for it. All else it wants is a habit.
  world: {
    ground: ['rides' /* a board under his feet */, 'land_roll', 'land_hard', 'stumble', 'slip', 'hot_foot', 'hill_slide', 'burst' /* a shut door, at a sprint */, 'rebuff' /* a wall, at a sprint */, 'vault' /* sprinting at it */, 'ladder', 'rope', 'climb' /* a wall made for it that he pushes against */, 'lower' /* over an edge with crouch held */, 'push' /* a crate that he runs against */, 'squeeze', 'sidle', 'whirl', 'skid', 'go'],
    air: ['tread', 'stomp', 'pull_up' /* a low lip */, 'hang', 'toes', 'ladder', 'rope', 'pole', 'bars', 'high_bar', 'rail', 'zip', 'climb', 'wall_run', 'two_steps', 'bonk', 'wall_slide', 'hill_slide' /* ground too steep to stand on */, 'whirl', 'fall'],
    hold: ['grip_slip'], water: ['dive_in', 'ladder' /* that he swims against */, 'swim'],
  },
}
/** Moves that no list asks for: others lead to them, a blow does, or the game itself (hero.do). Sets may bring more such moves; one that says what starts it has to stand in a list above. */
const FOLLOW = ['belly', 'belly_up', 'stagger', 'knockdown', 'scramble', 'climb_leap', 'pole_top', 'hook', 'hook_swing', 'startle', 'look_back', 'touch', 'button', 'lever', 'valve', 'crank', 'pump', 'key', 'cord', 'plate', 'gate', 'drawer', 'chest', 'take', 'put', 'work', 'read', 'look', 'knock', 'talk', 'lift', 'toss', 'pull', 'drag', 'sit', 'lie', 'lean', 'kneel',
  'seated', 'lying', 'leaning', 'kneeling', 'stand_up', 'rises', 'chop', 'mine', 'hammer', 'dig', 'sweep', 'pour', 'plant', 'pluck', 'eat', 'drink', 'wave', 'nod', 'shake', 'point', 'beckon', 'shrug', 'give',
  // With somebody else (sets/two.ts): what one asks for, and what the two of them do then.
  'high_five', 'handshake', 'hug', 'help_up', 'carry', 'shoulder', 'lead', 'leg_up', 'boost', 'cups', 'hand_up', 'take_hand', 'catch', 'pet', 'pets', 'petted', 'tackle', 'throw', 'fives', 'fived', 'shakes', 'shaken', 'hugs', 'hugged', 'wakes', 'helps_up', 'helped_up', 'hoists', 'borne', 'set_off', 'leads', 'led', 'climbs', 'boosts', 'boosted', 'reaches_down', 'pulls_up', 'pulled_up', 'tackles', 'tackled', 'throws', 'thrown_over', 'hauls', 'hauled',
  'asleep', 'downed', 'comes_to', 'cower', 'dizzy', 'drunk', 'sick', 'ride', 'gets_off', 'fish', 'reels', 'saw', 'dance', 'sing', 'guitar', 'drums', 'cheer', 'clap', 'laugh', 'rage', 'weep', 'tremble', 'bow', 'salute', 'pray'] as const
/** What he does because somebody asks for it by its name, by code or by what a prompt says; and what follows from that. */
export const ASKED: ReadonlySet<string> = new Set(FOLLOW.slice(FOLLOW.indexOf('touch')).filter((n) => n !== 'pull' && n !== 'drag' /* crates, which anybody may push about */))
/** Names of moves that people have recordings of as well: can() answers for those, for what is found there may be played. */
export const RECORDED: ReadonlySet<string> = new Set(['dash', 'backflip', 'jump', 'glide', 'roll', 'slide', 'crouch', 'climb', 'push', 'wall_run', 'fall', 'swim', 'knockdown', 'hook', 'work', 'talk', 'pull', 'sit', 'lean', 'kneel', 'stand_up', 'chop', 'mine', 'hammer', 'dig', 'plant', 'eat', 'drink', 'wave', 'nod', 'point', 'carry', 'throw', 'ride', 'dance', 'sing', 'guitar', 'drums', 'cheer', 'clap', 'laugh', 'bow', 'salute', 'pray', 'get_up'])
/** Every move of the plan. */
export const NAMES: readonly string[] = [...new Set([...Object.values(LAW).flatMap((on) => Object.values(on).flat()), ...FOLLOW])]

/** Words for skills: ['wall', 'dive'], and what each brings. Moves of 'go' need no word: everybody has them. */
export const WORDS = {
  go: 'goes from tiptoe to a sprint, jumps, lands, rolls, crouches, climbs ladders and ropes, rides rails, swims on the surface',
  wall: 'slides down walls and jumps off them', ledge: 'hangs on edges, goes along them, pulls himself up', glide: 'sails under a cloth', pound: 'crashes down', slide: 'slides on his hip', stomp: 'treads on heads',
  tricks: 'double, triple and long jump, flips, a whirl', dive: 'dives, slides on his belly, rolls out of it', vault: 'over low things with a hand on top, and down from high ones', wallrun: 'runs along walls and two steps up them', climb: 'marked surfaces and poles', swing: 'monkey bars and high bars',
  low: 'crawls, squeezes and sidles where it is narrow', falls: 'stumbles, slips, is knocked down and gets up', swim: 'dives in and swims under water', hands: 'uses, carries, pushes, sits: with his hands on the thing',
  attack: 'blows of what he holds',
} as const
export type Word = keyof typeof WORDS

/** Help that nobody notices. Seconds, metres and shares; with two numbers the first lets something begin and the second lets it end, so that nothing flickers. */
export const HELP = {
  /** A press that comes too early still counts for so long. */ early: { dash: 0.12, jump: 0.18, roll: 0.15, crouch: 0.1, use: 0.3, attack: 0.22, world: 0 } as Record<Act, number>,
  /** And one in the middle of a move that lets nothing in, a roll, a dash, a crash, for so long. */ patient: 0.35,
  /** A jump after the edge is gone. */ coyote: 0.1,
  /** The next jump of a chain after landing. */ chain: 0.2,
  /** With the stick held he rolls off a landing this hard; without it 1 puts a hand to the ground. A triple jump on level ground comes to .77. */ rolls: 0.85,
  /** A crouch so many seconds before the ground is meant for it, a slide and no crash: at a run, at a sprint, out of a long leap. */ slides: [0.1, 0.18, 0.3],
  /** A press at a wall before he touches it, and after he has left it. */ wall: [0.12, 0.13],
  /** How far ahead he looks, in seconds: a roof or a wall beside him, a door or a thing to use, an edge. */ ahead: { roof: 0.1, side: 0.1, door: 0.16, use: 0.16, lip: 0.24, drop: 0.12 },
  /** Metres a head is nudged round the corner of a ceiling. */ corner: 0.15,
  /** Toes find an edge this much too high: metres, and share of his height. */ toes: [0.24, 0.11],
  /** A jump that would miss a top by so many metres gets at most this share of speed more, never another way. */ short: [0.35, 0.12],
  /** Reach of use: metres, seconds of his speed on top, and how much further for the thing he has already. */ use: [2.2, 0.16, 1.25],
  /** Heights of an edge over his feet at which hands take it, in body heights; and how much higher at the top of a leap, for who has lost a hand's breadth at an overhang. */ lip: [0.55, 1.12, 0.025],
  /** Low roofs, in body heights: under the first he ducks at full pace, under the second he goes on hands and knees, under the third on his belly, under the last he does not go. */ roof: [1, 0.62, 0.45, 0.25],
  /** The narrowest gap that he squeezes through, in metres. */ slot: 0.32,
  /** Stick against a thing that he climbs, sits on or pushes. */ into: [0.5, 0.3],
  /** Radians within which he runs straight at something. */ straight: [0.52, 0.7],
  /** Width of a beam on which the arms go out, in metres. */ beam: [0.55, 0.7],
  /** On a beam: radians by which his way is bent back onto it, seconds that he looks ahead for it, and how long he fights for his balance at a walk before he steps off. */ keep: [0.44, 0.22, 0.4],
  /** Metres of drop, and how near its edge is, that make him teeter. */ teeter: [0.45, 0.15],
  /** Metres from his middle to a wall for a hand on it, and how near is too near. */ trail: [0.62, 0.68, 0.34],
  /** Grade that he slides down, and after how many seconds. */ hill: [0.8, 0.2],
  /** Push of the floor (m/s²) and wind (m/s) against which he braces. */ brace: [1.5, 3.3],
}
