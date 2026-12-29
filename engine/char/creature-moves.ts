// Every move a creature knows, as curves. A curve is "time value time value …" over the length of the move (0..1),
// eased from key to key, or "~amount cycles phase" for a wave. Lengths are in heads-up units, angles in radians.

/** What a curve can drive. Angles: p nods forward, w turns left, r tips to its right. */
export const CHANNELS = [
  // the whole creature: offset, turn, stretch (+) or squash (-), size
  'x', 'y', 'z', 'p', 'w', 'r', 's', 'k',
  // body against the feet, then chest and head
  'bx', 'by', 'bz', 'bp', 'bw', 'br', 'cp', 'cw', 'cr', 'hy', 'hz', 'hp', 'hw', 'hr',
  // arms: pitch forward, raise sideways, turn in, elbow
  'lp', 'lr', 'lw', 'le', 'rp', 'rr', 'rw', 're',
  // feet of the front pair (or only pair) and of the hind pair: up, forward, toes down
  'Ly', 'Lz', 'Lp', 'Ry', 'Rz', 'Rp', 'Iy', 'Iz', 'Jy', 'Jz',
  // ears up, tail up and sideways, wings raised and open, belly out
  'e', 't', 'tw', 'wf', 'wo', 'bb',
  // face: mouth open, smile, eyes open, lower lids up, brows (+ cross, - sad), pupils, gaze
  'm', 'sm', 'eo', 'es', 'et', 'pu', 'gx', 'gy',
  // wrists: 0 holds a blade up and ahead, 1.9 in line with the arm
  'lg', 'rg',
] as const
export type Channel = typeof CHANNELS[number]
export const CH = Object.fromEntries(CHANNELS.map((c, i) => [c, i])) as Record<Channel, number>
/** Channels that swap sides or change sign when a move is mirrored. */
const SWAP: [string, string][] = [['lp', 'rp'], ['lr', 'rr'], ['lw', 'rw'], ['le', 're'], ['lg', 'rg'], ['Ly', 'Ry'], ['Lz', 'Rz'], ['Lp', 'Rp'], ['Iy', 'Jy'], ['Iz', 'Jz']], SIGN = ['x', 'w', 'r', 'bx', 'bw', 'br', 'cw', 'cr', 'hw', 'hr', 'tw', 'gx']

/** Eyes that turn into a sign: happy arches, spirals, crosses, hearts, stars. */
export const EYES = { normal: 0, happy: 1, dizzy: 2, dead: 3, love: 4, star: 5 } as const
export interface MoveDef {
  /** Seconds. */ dur: number
  loop?: boolean
  /** When it strikes, 0..1. */ hit?: number
  /** Eyes while it lasts. */ eyes?: keyof typeof EYES
  /** Stays in its last pose. */ hold?: boolean
  /** Alternates sides when played again and again. */ both?: boolean
  /** Written for the left hand, done with the one that holds something ('busy') or the empty one ('free'). With both empty or both full: the right, or by turns with both. */ hand?: 'busy' | 'free'
  /** Turns about its middle, not its feet. */ mid?: boolean
  /** Curves by channel. */ c: Partial<Record<Channel, string>>
}
const HAPPY = { sm: '0 0 .15 .6 .85 .6 1 0' }, CROSS = { et: '0 0 .15 .9 .8 .9 1 0' }
export const MOVES: Record<string, MoveDef> = {
  // ---- fighting ----
  swipe: { dur: 0.52, hit: 0.38, both: true, hand: 'busy', c: { lg: '0 0 .24 .3 .4 1.9 .62 1.7 1 0', ...CROSS, bw: '0 0 .22 .5 .4 -.7 .62 -.55 1 0', cw: '0 0 .22 .35 .4 -.5 .62 -.4 1 0', hw: '0 0 .22 -.5 .4 .7 .62 .6 1 0', bp: '0 0 .22 -.14 .4 .26 .62 .2 1 0', bz: '0 0 .22 -.05 .4 .09 .62 .06 1 0', by: '0 0 .22 -.02 .4 -.03 1 0', lp: '0 0 .22 -.7 .33 1.2 .42 1.9 .62 1.5 1 0', lr: '0 0 .22 1.3 .36 1.1 .5 .2 1 0', le: '0 0 .22 1.1 .4 .2 1 0', rp: '0 0 .22 .5 .4 -.7 1 0', rr: '0 0 .3 .4 1 0', s: '0 0 .2 -.09 .4 .1 .6 -.03 1 0', m: '0 0 .22 .2 .38 .85 .65 .5 1 0', Lz: '0 0 .22 -.05 .38 .1 .7 .1 1 0', t: '0 0 .22 .3 .4 -.2 1 0', tw: '0 0 .22 -.5 .4 .6 1 0', wo: '0 0 .3 .5 1 0' } },
  heavy: { dur: 0.95, hit: 0.56, c: { lg: '0 0 .4 .2 .56 .75 .76 .7 1 0', rg: '0 0 .4 .2 .56 .75 .76 .7 1 0', ...CROSS, bp: '0 0 .36 -.38 .56 .5 .75 .42 1 0', cp: '0 0 .36 -.2 .56 .3 1 0', hp: '0 0 .36 -.2 .56 -.1 1 0', by: '0 0 .3 .02 .56 -.05 .75 -.04 1 0', bz: '0 0 .36 -.05 .56 .1 1 0', lp: '0 0 .34 2.7 .48 2.5 .57 .5 .75 .5 1 0', rp: '0 0 .34 2.7 .48 2.5 .57 .5 .75 .5 1 0', lr: '0 0 .34 .5 .57 .1 1 0', rr: '0 0 .34 .5 .57 .1 1 0', le: '0 0 .34 .7 .57 0 1 0', re: '0 0 .34 .7 .57 0 1 0', s: '0 0 .16 -.12 .36 .14 .5 .16 .57 -.24 .7 .05 1 0', m: '0 0 .3 .3 .55 1 .75 .6 1 0', t: '0 0 .36 .5 .56 -.3 1 0', wo: '0 0 .34 1 .6 .4 1 0', wf: '0 0 .34 .9 .57 -.6 1 0' } },
  bite: { dur: 0.56, hit: 0.42, c: { ...CROSS, hp: '0 0 .26 -.42 .42 .22 .7 .1 1 0', hz: '0 0 .26 -.05 .42 .12 .66 .05 1 0', bp: '0 0 .26 -.16 .42 .3 .7 .16 1 0', bz: '0 0 .26 -.07 .42 .15 .7 .08 1 0', by: '0 0 .26 .01 .42 -.03 1 0', m: '0 0 .2 .7 .36 1 .43 .04 .54 .3 .62 0 1 0', s: '0 0 .24 -.1 .42 .12 .6 -.04 1 0', lp: '0 0 .26 -.5 .42 .5 1 0', rp: '0 0 .26 -.5 .42 .5 1 0', lr: '0 0 .3 .5 1 0', rr: '0 0 .3 .5 1 0', t: '0 0 .26 -.2 .42 .4 1 0', wo: '0 0 .3 .7 1 0', Lz: '0 0 .26 -.03 .42 .09 1 0' } },
  peck: { dur: 0.4, hit: 0.42, c: { hp: '0 0 .22 -.5 .42 .75 .7 .3 1 0', hz: '0 0 .22 -.04 .42 .08 1 0', bp: '0 0 .22 -.2 .42 .5 .7 .3 1 0', bz: '0 0 .42 .05 1 0', m: '0 0 .3 .8 .42 .1 1 0', lr: '0 0 .25 .8 .5 .2 1 0', rr: '0 0 .25 .8 .5 .2 1 0', et: '0 0 .2 .7 .7 .7 1 0' } },
  butt: { dur: 0.62, hit: 0.45, c: { ...CROSS, hp: '0 0 .28 .5 .45 .62 .7 .4 1 0', hz: '0 0 .28 -.04 .45 .08 1 0', bp: '0 0 .28 -.16 .45 .14 .7 .06 1 0', bz: '0 0 .28 -.12 .45 .2 .7 .12 1 0', by: '0 0 .28 -.02 .45 .02 1 0', s: '0 0 .28 -.1 .45 .1 .6 -.05 1 0', e: '0 0 .2 -.7 .7 -.7 1 0', t: '0 0 .28 .5 .45 -.2 1 0', Lz: '0 0 .3 -.03 .45 .1 1 0', Rz: '0 0 .3 -.03 .45 .1 1 0' } },
  slam: { dur: 0.86, hit: 0.62, c: { ...CROSS, y: '0 0 .2 0 .4 .5 .5 .56 .62 0 1 0', z: '0 0 .2 0 .5 .22 .62 .26 .75 .26 1 0', s: '0 0 .16 -.34 .28 .3 .46 .1 .58 .16 .64 -.42 .76 .12 .88 -.05 1 0', p: '0 0 .2 -.12 .4 -.2 .6 .22 .7 0 1 0', m: '0 0 .3 .5 .62 1 .8 .4 1 0', lr: '0 0 .2 .2 .4 2.2 .6 1.2 1 0', rr: '0 0 .2 .2 .4 2.2 .6 1.2 1 0', wo: '0 0 .4 1 .8 0 1 0', Ly: '0 0 .3 .05 .55 .05 .62 0 1 0', Ry: '0 0 .3 .05 .55 .05 .62 0 1 0' } },
  sting: { dur: 0.6, hit: 0.5, c: { ...CROSS, y: '0 0 .3 .12 .5 -.1 .7 0 1 0', z: '0 0 .3 -.12 .5 .3 .7 .16 1 0', p: '0 0 .3 -.5 .5 .3 .7 0 1 0', bp: '0 0 .3 .2 .5 -.5 1 0', t: '0 0 .4 -1.1 .6 -1 1 0', s: '0 0 .3 -.08 .5 .14 1 0' } },
  snap: { dur: 0.5, hit: 0.42, both: true, hand: 'busy', c: { ...CROSS, lp: '0 0 .24 -.4 .42 .5 .6 .4 1 0', lw: '0 0 .24 .6 .42 -.5 1 0', le: '0 0 .24 .6 .42 -.3 1 0', bw: '0 0 .24 .3 .42 -.35 1 0', bz: '0 0 .24 -.04 .42 .1 1 0', bp: '0 0 .24 -.12 .42 .1 1 0', by: '0 0 .24 .03 .42 -.02 1 0' } },
  shoot: { dur: 0.6, hit: 0.42, c: { ...CROSS, hp: '0 0 .3 -.45 .42 .12 .7 .05 1 0', bp: '0 0 .3 -.22 .42 .16 1 0', bz: '0 0 .3 -.05 .42 .05 .55 -.03 1 0', m: '0 0 .3 .15 .4 1 .62 .6 1 0', sm: '0 0 .3 -.6 .6 -.6 1 0', s: '0 0 .3 .12 .42 -.12 .6 .04 1 0', bb: '0 0 .3 1 .42 -.4 1 0', lr: '0 0 .3 .7 1 0', rr: '0 0 .3 .7 1 0', wo: '0 0 .35 .8 1 0' } },
  spin: { dur: 0.7, hit: 0.4, c: { lg: '0 0 .22 1.9 .82 1.9 1 0', rg: '0 0 .22 1.9 .82 1.9 1 0', ...CROSS, w: '0 0 .18 -.5 .8 6.6 1 6.283', lr: '0 0 .25 1.5 .8 1.5 1 0', rr: '0 0 .25 1.5 .8 1.5 1 0', by: '0 0 .18 -.04 .5 .03 1 0', s: '0 0 .18 -.12 .4 .08 1 0', t: '0 0 .3 .6 .8 .4 1 0', wo: '0 0 .3 1 .8 1 1 0' } },
  stomp: { dur: 0.8, hit: 0.55, both: true, c: { ...CROSS, Ly: '0 0 .35 .16 .48 .16 .55 0 1 0', Lz: '0 0 .35 .08 .55 .1 1 0', br: '0 0 .35 .3 .55 -.06 1 0', bx: '0 0 .35 -.05 .55 0 1 0', bp: '0 0 .35 -.2 .55 .22 1 0', lr: '0 0 .35 1.2 .55 .4 1 0', rr: '0 0 .35 1.2 .55 .4 1 0', s: '0 0 .35 .06 .56 -.18 .7 .04 1 0', m: '0 0 .4 .4 .55 .9 1 0' } },
  kick: { dur: 0.5, hit: 0.42, both: true, c: { Lz: '0 0 .22 -.12 .42 .22 .6 .14 1 0', Ly: '0 0 .22 .05 .42 .14 .7 .04 1 0', Lp: '0 0 .22 .5 .42 -.7 1 0', bp: '0 0 .22 .12 .42 -.22 1 0', br: '0 0 .3 .12 1 0', lp: '0 0 .22 .8 .42 -.7 1 0', rp: '0 0 .22 -.6 .42 .9 1 0', bw: '0 0 .22 .3 .42 -.3 1 0', by: '0 0 .4 .02 1 0' } },
  charge: { dur: 0.5, loop: true, c: { ...{ et: '0 .9' }, s: '~.02 7 0 -.14', by: '0 -.05', bp: '0 .16', lp: '0 -.7', rp: '0 -.7', le: '0 .6', re: '0 .6', bx: '~.006 9 0', hp: '0 -.12', e: '0 -.5', t: '0 .5', sm: '0 -.4', wo: '0 .7', bb: '~.15 5 0' } },
  dash: { dur: 0.36, c: { p: '0 0 .2 .55 .7 .4 1 0', s: '0 0 .18 .26 .6 .14 1 0', lp: '0 0 .2 -1.3 .8 -1.2 1 0', rp: '0 0 .2 -1.3 .8 -1.2 1 0', hp: '0 0 .2 -.42 .7 -.35 1 0', e: '0 0 .2 -1 .8 -.8 1 0', t: '0 0 .2 -.2 1 0', et: '0 0 .15 .6 .8 .6 1 0', wo: '0 0 .2 .4 1 0', Ly: '0 0 .3 .04 1 0', Ry: '0 0 .5 .04 1 0', Lz: '0 0 .3 .1 1 0', Rz: '0 0 .3 -.12 1 0' } },
  roar: { dur: 1.5, hit: 0.32, c: { ...CROSS, hp: '0 0 .16 .35 .32 -.5 .8 -.42 1 0', hw: '0 0 .3 0 .45 .14 .6 -.14 .75 .1 1 0', bp: '0 0 .16 .26 .32 -.2 .8 -.16 1 0', lp: '0 0 .16 .7 .32 -.3 .8 -.3 1 0', rp: '0 0 .16 .7 .32 -.3 .8 -.3 1 0', lr: '0 0 .16 .2 .32 1.3 .8 1.2 1 0', rr: '0 0 .16 .2 .32 1.3 .8 1.2 1 0', le: '0 0 .2 .7 .4 .6 .8 .6 1 0', re: '0 0 .2 .7 .4 .6 .8 .6 1 0', m: '0 0 .22 .1 .32 1 .8 1 .95 0 1 0', sm: '0 0 .3 -1 .8 -1 1 0', s: '0 0 .16 -.14 .32 .12 .8 .06 1 0', bx: '~.005 22 0', e: '0 0 .2 -.6 .8 -.6 1 0', t: '0 0 .32 .7 .8 .6 1 0', wo: '0 0 .32 1 .8 1 1 0', wf: '0 0 .32 .8 .8 .7 1 0' } },
  block: { dur: 0.4, loop: true, c: { lp: '0 1.4', rp: '0 1.4', lr: '0 -.1', rr: '0 -.1', le: '0 1.4', re: '0 1.4', by: '0 -.04', bp: '0 .14', hp: '0 .14', eo: '0 -.25', et: '0 .5', s: '0 -.05' } },
  guard: { dur: 1.1, loop: true, c: { by: '~.012 2 0 -.035', bp: '0 .14', hp: '0 -.08', bw: '~.05 1 0 -.12', hw: '0 .12', lp: '0 .95', rp: '0 .7', le: '0 1.2', re: '0 1.25', lr: '0 .1', rr: '0 .1', et: '0 .7', e: '0 -.25', t: '0 .3', wo: '0 .4', Lz: '0 .035', Rz: '0 -.03' } },
  crouch: { dur: 2, loop: true, c: { by: '~.006 1 0 -.11', bp: '0 .3', hp: '0 -.24', lp: '0 .3', rp: '0 .3', le: '0 .7', re: '0 .7', s: '0 -.05', e: '0 -.3', Lz: '0 .03', Rz: '0 -.02' } },
  // ---- being hurt ----
  hit: { dur: 0.36, c: { bp: '0 0 .18 -.42 .5 -.2 1 0', hp: '0 0 .22 -.35 .5 .15 1 0', bz: '0 0 .2 -.07 1 0', s: '0 0 .15 -.2 .45 .1 .7 -.04 1 0', lr: '0 0 .2 1.1 1 0', rr: '0 0 .2 1.1 1 0', eo: '0 0 .06 -1 .7 -1 1 0', m: '0 0 .15 .6 .6 .3 1 0', sm: '0 0 .1 -1 .7 -.8 1 0', e: '0 0 .2 -.9 1 0', t: '0 0 .2 -.5 1 0', et: '0 0 .1 -.6 .8 -.4 1 0' } },
  hit_big: { dur: 0.75, eyes: 'dead', c: { bp: '0 0 .15 -.6 .5 -.35 1 0', cp: '0 0 .15 -.3 1 0', hp: '0 0 .18 -.5 .45 .3 1 0', y: '0 0 .2 .12 .42 0 1 0', bz: '0 0 .2 -.14 .6 -.08 1 0', s: '0 0 .1 -.26 .25 .16 .45 -.2 .65 .06 1 0', lr: '0 0 .15 1.7 .5 .9 1 0', rr: '0 0 .15 1.7 .5 .9 1 0', lp: '0 0 .2 .6 1 0', rp: '0 0 .2 .6 1 0', m: '0 0 .15 .9 .6 .4 1 0', sm: '0 0 .1 -1 .8 -.8 1 0', Ly: '0 0 .2 .06 .45 0 1 0', Lz: '0 0 .2 .08 1 0', e: '0 0 .2 -1 1 0' } },
  dizzy: { dur: 1.3, loop: true, eyes: 'dizzy', c: { br: '~.16 1 0', bp: '~.12 1 .25', hr: '~.2 1 .1', hp: '~.14 1 .35 .08', bx: '~.025 1 0', lr: '~.25 1 .5 .3', rr: '~.25 1 0 .3', m: '0 .3', sm: '0 -.4', e: '0 -.5', t: '~.2 1 0', by: '0 -.015' } },
  die: { dur: 1.1, hold: true, eyes: 'dead', c: { p: '0 0 .12 .12 .5 -1.56 .62 -1.45 .74 -1.57 1 -1.57', y: '0 0 .15 .06 .3 .14 .5 .02 .62 .06 .74 .02 1 .02', s: '0 0 .1 -.14 .3 .1 .52 -.12 .7 0 1 0', lr: '0 0 .3 1.5 .55 1.2 1 1.1', rr: '0 0 .3 1.5 .55 1.3 1 1.2', lp: '0 0 .4 .4 1 0', rp: '0 0 .4 .4 1 0', hp: '0 0 .2 .3 .5 -.3 .7 -.1 1 -.15', m: '0 0 .2 .9 .7 .5 1 .45', sm: '0 -1', Lz: '0 0 .4 .06 .7 .02 1 .02', Rz: '0 0 .4 .02 .7 .06 1 .05', Ly: '0 0 .4 .05 1 .02', Ry: '0 0 .4 .02 1 .04', e: '0 0 .3 -.7 1 -.8', t: '0 0 .3 .6 1 0' } },
  faint: { dur: 1.3, hold: true, eyes: 'dead', c: { r: '0 0 .2 -.12 .35 .1 .62 1.5 .74 1.42 .84 1.52 1 1.52', x: '0 0 .35 -.02 .62 .1 1 .1', y: '0 0 .62 .05 1 .05', s: '0 0 .62 -.1 .75 0 1 0', hp: '0 0 .3 .4 1 .1', lr: '0 0 .4 .8 .7 .1 1 -.1', rr: '0 0 .35 .5 .55 0 1 0', lp: '0 0 .5 .2 .8 1 1 1.1', rp: '0 0 .35 .3 .55 1.3 1 1.5', re: '0 0 .5 0 .8 .5 1 .5', m: '0 0 .3 .5 1 .3', sm: '0 -.8', e: '0 -.7' } },
  // ---- feelings ----
  cheer: { dur: 1.05, loop: true, eyes: 'happy', c: { lg: '0 1.6', rg: '0 1.6', y: '0 0 .12 0 .3 .26 .46 0 .56 0 .74 .24 .9 0 1 0', s: '0 -.02 .1 -.2 .22 .14 .34 .04 .47 -.18 .56 -.18 .66 .14 .78 .04 .9 -.16 1 -.02', lr: '0 1.6 .12 1.2 .3 2.5 .5 1.4 .74 2.5 .95 1.6 1 1.6', rr: '0 1.6 .12 1.2 .3 2.5 .5 1.4 .74 2.5 .95 1.6 1 1.6', le: '0 .3', re: '0 .3', hp: '0 -.12 .3 -.3 .5 0 .74 -.3 1 -.12', br: '0 0 .3 .1 .5 0 .74 -.1 1 0', m: '0 .75', sm: '0 1', e: '0 .3', t: '0 .6', tw: '~.5 4 0', Ly: '0 0 .12 0 .3 .04 .46 0 1 0', Ry: '0 0 .56 0 .74 .04 .9 0 1 0', wo: '0 1', wf: '~.7 4 0' } },
  dance: { dur: 1.92, loop: true, eyes: 'happy', c: { bx: '~.05 2 0', br: '~.17 2 .5', bw: '~.35 1 0', by: '~.018 8 .25 -.012', s: '~.055 4 .25', hr: '~.17 2 0', hw: '~.3 1 .5', lr: '~.9 2 0 .9', rr: '~.9 2 .5 .9', lp: '~.5 2 .1 .5', rp: '~.5 2 .6 .5', le: '0 .7', re: '0 .7', Ly: '0 .04 .12 0 .5 0 .62 .05 .74 0 1 .04', Ry: '0 0 .25 0 .37 .05 .49 0 .75 0 .87 .05 1 0', m: '~.18 4 0 .25', sm: '0 1', t: '0 .4', tw: '~.5 2 0', e: '~.3 4 0', wo: '0 .6', wf: '~.4 4 0' } },
  sad: { dur: 2.6, loop: true, c: { hp: '~.05 1 0 .42', hr: '~.05 1 .2', bp: '0 .14', cp: '0 .1', by: '~.008 1 .3 -.02', lp: '0 .1', rp: '0 .1', lr: '0 -.2', rr: '0 -.2', sm: '0 -1.1', et: '0 -1', eo: '0 -.22', e: '0 -1', t: '0 -.7', gy: '0 -.5', s: '~.012 1 0 -.02' } },
  cry: { dur: 0.7, loop: true, c: { hp: '~.07 2 0 .3', bp: '~.05 2 0 .16', lp: '0 1.7', rp: '0 1.7', le: '0 1.7', re: '0 1.7', lr: '0 .1', rr: '0 .1', s: '~.03 2 .2', m: '~.2 2 0 .5', sm: '0 -1.2', eo: '0 -.95', et: '0 -1', e: '0 -1' } },
  laugh: { dur: 0.56, loop: true, eyes: 'happy', c: { bp: '~.1 2 0 -.14', hp: '~.08 2 .2 -.26', s: '~.045 2 .1', lp: '0 .7', rp: '0 .7', le: '0 1', re: '0 1', m: '~.18 2 0 .72', sm: '0 1', by: '~.012 2 0', e: '~.2 2 0', bb: '~.7 2 0' } },
  angry: { dur: 0.8, loop: true, c: { et: '0 1', sm: '0 -1', bp: '~.04 2 0 .12', hp: '0 .1', lp: '~.4 2 0 -.25', rp: '~.4 2 .5 -.25', lr: '0 .25', rr: '0 .25', le: '0 .5', re: '0 .5', Ly: '0 0 .15 .07 .3 0 1 0', Ry: '0 0 .5 0 .65 .07 .8 0 1 0', br: '~.07 1 .1', s: '0 0 .15 .03 .3 -.05 .5 0 .65 .03 .8 -.05 1 0', e: '0 -.6', t: '0 .5' } },
  scared: { dur: 0.5, loop: true, c: { bx: '~.007 6 0', hr: '~.02 5 0', by: '0 -.045', bp: '0 -.1', hp: '0 .1', s: '0 -.07', lp: '0 1.5', rp: '0 1.5', le: '0 1.5', re: '0 1.5', lr: '0 -.05', rr: '0 -.05', eo: '0 .1', pu: '0 -.5', et: '0 -.8', m: '~.1 3 0 .3', sm: '0 -1', e: '0 -1', t: '0 -.8' } },
  love: { dur: 1.6, loop: true, eyes: 'love', c: { hr: '~.16 1 0', br: '~.08 1 .1', bx: '~.02 1 0', lp: '0 1.5', rp: '0 1.5', le: '0 1.6', re: '0 1.6', lr: '0 -.15', rr: '0 -.15', sm: '0 1', m: '0 .25', s: '~.02 2 0', tw: '~.4 2 0', t: '0 .5' } },
  surprised: { dur: 0.9, c: { y: '0 0 .16 .13 .32 0 1 0', s: '0 0 .06 -.1 .16 .2 .34 -.1 .5 0 1 0', eo: '0 0 .1 .15 .8 .15 1 0', pu: '0 0 .1 -.35 .8 -.3 1 0', m: '0 0 .12 .85 .75 .5 1 0', sm: '0 0 .1 -.3 .8 -.3 1 0', lr: '0 0 .15 1.7 .7 1.1 1 0', rr: '0 0 .15 1.7 .7 1.1 1 0', le: '0 0 .15 .8 .7 .9 1 0', re: '0 0 .15 .8 .7 .9 1 0', bp: '0 0 .16 -.2 .7 -.12 1 0', e: '0 0 .1 1 .7 .7 1 0', t: '0 0 .1 1 .6 .5 1 0' } },
  think: { dur: 2.4, loop: true, c: { hr: '~.05 1 0 .16', hp: '0 -.1', gx: '0 .4', gy: '0 .7', rp: '0 1.9', re: '0 1.7', rr: '0 -.15', lp: '0 .8', le: '0 1.3', lr: '0 -.3', sm: '0 -.3', et: '0 .1' } },
  // ---- talking and signs ----
  wave: { dur: 1.4, eyes: 'happy', hand: 'free', c: { ...HAPPY, lr: '0 0 .16 2.35 .3 2.75 .42 2.1 .54 2.75 .66 2.1 .78 2.6 1 0', le: '0 0 .16 .3 .3 -.1 .42 .7 .54 -.1 .66 .7 .78 .1 1 0', br: '0 0 .2 .1 .8 .1 1 0', hr: '0 0 .2 .16 .8 .14 1 0', m: '0 0 .2 .55 .75 .45 1 0', bx: '0 0 .2 -.02 .8 -.02 1 0', tw: '~.4 3 0' } },
  talk: { dur: 1.7, loop: true, c: { hp: '~.07 2 0', hw: '~.1 1 .2', hr: '~.05 1 .4', lp: '~.3 1 .1 .5', le: '~.25 2 0 .7', rp: '~.3 1 .6 .5', re: '~.25 2 .4 .7', br: '~.03 1 0', s: '~.012 3 0', m: '~.28 5 0 .3' } },
  yes: { dur: 0.75, c: { hp: '0 0 .18 .42 .36 -.08 .56 .36 .76 0 1 0', sm: '0 0 .2 .5 .8 .5 1 0', bp: '0 0 .2 .06 .56 .05 1 0' } },
  no: { dur: 0.85, c: { hw: '0 0 .16 .55 .38 -.55 .6 .45 .8 -.2 1 0', hp: '0 0 .3 .1 .8 .1 1 0', bw: '0 0 .16 .1 .38 -.1 .6 .08 1 0', sm: '0 0 .2 -.6 .8 -.6 1 0', eo: '0 0 .2 -.4 .8 -.4 1 0' } },
  clap: { dur: 0.42, loop: true, eyes: 'happy', c: { lp: '0 1.3', rp: '0 1.3', lw: '~.38 1 0 .15', rw: '~.38 1 0 .15', le: '0 .5', re: '0 .5', lr: '0 .1', rr: '0 .1', sm: '0 1', m: '0 .5', s: '~.02 1 0', hp: '~.03 1 0' } },
  point: { dur: 1.1, hand: 'busy', c: { lp: '0 0 .2 1.7 .8 1.65 1 0', le: '0 0 .15 .8 .25 0 .8 0 1 0', lr: '0 0 .2 .15 1 0', bw: '0 0 .2 -.2 .8 -.2 1 0', hw: '0 0 .2 .15 .8 .15 1 0', bp: '0 0 .2 .06 1 0', m: '0 0 .2 .4 .6 .2 1 0' } },
  bow: { dur: 1.2, c: { bp: '0 0 .35 .8 .6 .8 1 0', hp: '0 0 .35 .3 .6 .3 1 0', lp: '0 0 .35 -.2 .6 -.2 1 0', rp: '0 0 .35 1 .6 1 1 0', re: '0 0 .35 1.6 .6 1.6 1 0', eo: '0 0 .3 -1 .65 -1 .8 0 1 0', bz: '0 0 .35 -.04 .6 -.04 1 0' } },
  salute: { dur: 1.1, hand: 'free', c: { lr: '0 0 .2 1.6 .8 1.6 1 0', le: '0 0 .2 2.3 .8 2.3 1 0', lp: '0 0 .2 .6 .8 .6 1 0', hp: '0 0 .2 -.08 .8 -.08 1 0', s: '0 0 .2 .04 .8 .04 1 0' } },
  // ---- doing things ----
  eat: { dur: 0.62, loop: true, c: { hp: '0 .34 .4 .5 1 .34', bp: '0 .18', lp: '0 1.5', rp: '0 1.5', le: '0 1.35 .4 1.7 1 1.35', re: '0 1.35 .4 1.7 1 1.35', lr: '0 -.1', rr: '0 -.1', m: '0 .1 .25 .7 .45 .05 .62 .35 .8 .05 1 .1', eo: '0 -.35', s: '~.015 2 0', bb: '~.2 2 0' } },
  sleep: { dur: 3.6, loop: true, c: { by: '~.008 1 0 -.07', bp: '~.02 1 0 .1', hp: '~.05 1 .05 .42', hr: '0 .12', s: '~.028 1 0 -.03', lp: '0 .35', rp: '0 .35', lr: '0 -.15', rr: '0 -.15', eo: '0 -1', m: '~.14 1 .1 .14', sm: '0 .1', Lz: '0 .1', Rz: '0 .1', e: '0 -.5', t: '0 -.4' } },
  sit: { dur: 2.8, loop: true, c: { by: '~.004 1 0 -.075', bp: '0 -.04', lp: '0 .45', rp: '0 .45', lr: '0 -.1', rr: '0 -.1', Lz: '0 .13', Rz: '0 .13', Lp: '0 -.7', Rp: '0 -.7', s: '~.008 1 0' } },
  drive: { dur: 2, loop: true, c: { by: '0 -.07', bp: '0 -.06', lp: '0 1.25', rp: '0 1.25', lw: '0 .1', rw: '0 .1', le: '0 .35', re: '0 .35', lr: '0 .05', rr: '0 .05', Lz: '0 .13', Rz: '0 .13', Lp: '0 -.6', Rp: '0 -.6' } },
  carry: { dur: 1, loop: true, c: { lp: '0 1.35', rp: '0 1.35', le: '0 .45', re: '0 .45', lr: '0 .08', rr: '0 .08', bp: '0 -.1' } },
  push: { dur: 0.9, loop: true, c: { lp: '0 1.55', rp: '0 1.55', le: '~.12 1 0 .1', re: '~.12 1 .5 .1', bp: '~.03 2 0 .34', hp: '0 -.2', et: '0 .5', eo: '0 -.2' } },
  pickup: { dur: 0.7, hit: 0.45, c: { bp: '0 0 .42 .85 .58 .8 1 0', hp: '0 0 .42 .1 1 0', by: '0 0 .42 -.05 .6 -.04 1 0', lp: '0 0 .42 1.1 .6 1.2 .85 1.1 1 0', rp: '0 0 .42 1.1 .6 1.2 .85 1.1 1 0', le: '0 0 .42 .1 .7 .8 1 0', re: '0 0 .42 .1 .7 .8 1 0' } },
  throw: { dur: 0.6, hit: 0.46, hand: 'busy', c: { lp: '0 0 .3 2.9 .44 2.4 .54 .7 .75 .4 1 0', le: '0 0 .3 1.2 .46 .2 1 0', lr: '0 0 .3 .4 1 0', bw: '0 0 .3 .5 .5 -.45 1 0', bp: '0 0 .3 -.25 .5 .3 1 0', rp: '0 0 .3 .9 .5 -.5 1 0', s: '0 0 .3 -.06 .46 .08 1 0', Rz: '0 0 .3 .02 .46 .1 1 0', m: '0 0 .3 .3 .46 .7 1 0' } },
  roll: { dur: 0.55, mid: true, c: { p: '0 0 1 6.283', y: '0 0 .3 .1 .5 .08 .8 .06 1 0', s: '0 0 .2 -.16 .8 -.16 1 0', bp: '0 0 .2 .8 .8 .8 1 0', hp: '0 0 .2 .6 .8 .6 1 0', lp: '0 0 .2 1.6 .8 1.6 1 0', rp: '0 0 .2 1.6 .8 1.6 1 0', le: '0 0 .2 1.4 .8 1.4 1 0', re: '0 0 .2 1.4 .8 1.4 1 0', Ly: '0 0 .2 .09 .8 .09 1 0', Ry: '0 0 .2 .09 .8 .09 1 0', eo: '0 0 .1 -1 .9 -1 1 0' } },
  flip: { dur: 0.62, mid: true, c: { p: '0 0 .14 0 .84 -6.283 1 -6.283', y: '0 0 .14 0 .48 .46 .84 0 1 0', s: '0 0 .12 -.26 .26 .2 .5 -.08 .8 .1 .88 -.2 1 0', lr: '0 0 .3 1.6 .7 1.6 1 0', rr: '0 0 .3 1.6 .7 1.6 1 0', Ly: '0 0 .3 .07 .7 .07 .84 0 1 0', Ry: '0 0 .3 .07 .7 .07 .84 0 1 0', sm: '0 .8', m: '0 .5' } },
  swim: { dur: 1.1, loop: true, c: { p: '0 1.15', y: '~.02 1 0 .12', hp: '0 -.85', lp: '~1.3 1 0 1.5', rp: '~1.3 1 .5 1.5', lr: '~.3 1 .25 .4', rr: '~.3 1 .75 .4', Ly: '~.04 3 0 .04', Ry: '~.04 3 .5 .04', br: '~.12 1 0' } },
  climb: { dur: 0.9, loop: true, c: { lp: '~.7 1 0 2.3', rp: '~.7 1 .5 2.3', le: '~.4 1 .2 .6', re: '~.4 1 .7 .6', Ly: '~.07 1 .5 .07', Ry: '~.07 1 0 .07', bx: '~.02 1 0', br: '~.08 1 0', hp: '0 -.3' } },
  // ---- moves of platform games ----
  hang: { dur: 2.2, loop: true, c: { lp: '0 3', rp: '0 3', le: '0 .1', re: '0 .1', lr: '0 .12', rr: '0 .12', s: '0 .1', hp: '~.04 1 0 -.3', br: '~.05 1 0', Lz: '~.03 1 0 -.01', Rz: '~.03 1 .4 -.01', Ly: '0 .01', Ry: '0 .03', Lp: '0 .5', Rp: '0 .5', t: '~.2 1 0 -.3' } },
  // On the rope of a hook: one arm after it, everything else trails.
  reel: { dur: 0.7, loop: true, c: { p: '0 .85', rp: '0 2.5', rr: '0 .12', re: '0 0', lp: '~.1 2 0 -.9', lr: '0 .5', le: '0 .3', bw: '0 .3', hp: '~.04 2 0 -.75', Ly: '0 .05', Lz: '~.03 2 0 -.13', Ry: '0 .02', Rz: '~.03 2 .4 -.17', Lp: '0 .9', Rp: '0 1.1', s: '~.02 2 0 .14', e: '0 -.9', t: '~.2 2 0 .1', wo: '0 .3', et: '0 .7' } },
  cling: { dur: 0.8, loop: true, c: { lp: '0 2.5', rp: '0 1.5', le: '0 .3', re: '0 .5', bp: '0 .1', hw: '0 .5', hp: '0 .1', s: '~.02 2 0 -.06', Ly: '0 .1', Lz: '0 .06', Ry: '0 .02', Rz: '0 .05', e: '0 .5', t: '0 .5' } },
  glide: { dur: 1.4, loop: true, c: { lr: '~.12 1 0 1.65', rr: '~.12 1 .5 1.65', lp: '0 .2', rp: '0 .2', le: '0 0', re: '0 0', bp: '0 .28', hp: '0 -.2', br: '~.06 1 0', y: '~.02 1 .2', Lz: '0 -.07', Rz: '0 -.05', Lp: '0 .7', Rp: '0 .7', wo: '0 1', e: '0 .7', t: '0 .4', s: '0 -.04' } },
  surf: { dur: 1.1, loop: true, c: { w: '0 1.05', by: '~.012 1 0 -.07', bp: '0 .22', hw: '0 -.95', hp: '0 -.1', lr: '~.18 1 0 1.35', rr: '~.18 1 .4 1.35', lp: '0 0', rp: '0 0', le: '0 .2', re: '0 .2', Lz: '0 .11', Rz: '0 -.09', e: '0 -.6', t: '0 .5' } },
  tuck: { dur: 0.34, hold: true, mid: true, c: { p: '0 0 .6 6.283 1 6.283', s: '0 0 .4 -.18 .7 .06 1 .1', lp: '0 0 .3 1.4 1 1.2', rp: '0 0 .3 1.4 1 1.2', le: '0 0 .3 1.2 1 .5', re: '0 0 .3 1.2 1 .5', Lz: '0 0 .4 .12 1 .13', Rz: '0 0 .4 .12 1 .13', Ly: '0 0 .4 .1 1 .1', Ry: '0 0 .4 .1 1 .1', Lp: '0 0 .4 -.6 1 -.6', Rp: '0 0 .4 -.6 1 -.6', et: '0 0 .3 .9 1 .9', e: '0 0 1 1' } },
  // Backwards over in a leap; head first through the air, and on its belly.
  over_back: { dur: 0.55, mid: true, c: { p: '0 0 .08 0 .92 -6.283 1 -6.283', s: '0 0 .2 -.16 .8 -.16 1 0', hp: '0 0 .2 .5 .8 .5 1 0', lp: '0 0 .2 1.4 .8 1.4 1 0', rp: '0 0 .2 1.4 .8 1.4 1 0', le: '0 0 .2 1.2 .8 1.2 1 0', re: '0 0 .2 1.2 .8 1.2 1 0', Ly: '0 0 .2 .09 .8 .09 1 0', Ry: '0 0 .2 .09 .8 .09 1 0', eo: '0 .5' } },
  dive: { dur: 0.3, hold: true, mid: true, c: { p: '0 0 .8 1.4 1 1.4', y: '0 0 .8 .3 1 .3', s: '0 0 .4 .16 1 .1', lp: '0 0 .6 2.8 1 2.8', rp: '0 0 .6 2.8 1 2.8', le: '0 .1', re: '0 .1', hp: '0 0 .7 -.75 1 -.75', Lp: '0 0 .8 .9 1 .9', Rp: '0 0 .8 .9 1 .9', e: '0 0 .4 -1 1 -.9', t: '0 0 1 .3', et: '0 .4', sm: '0 .5' } },
  belly: { dur: 0.2, hold: true, mid: true, c: { p: '0 1.45', s: '0 0 .3 -.14 1 0', lp: '0 2.7', rp: '0 2.7', hp: '0 -.8', Lp: '0 .9', Rp: '0 .9', e: '0 -.6', t: '0 .5', es: '0 .4' } },
  skid: { dur: 0.5, loop: true, c: { by: '~.006 3 0 -.13', bp: '0 -.62', hp: '0 .5', lp: '0 -.6', rp: '0 .9', lr: '0 .5', rr: '0 .3', Lz: '0 .2', Rz: '0 .13', Ry: '0 .04', Lp: '0 -.5', Rp: '0 -.3', e: '0 -1', t: '0 .5', et: '0 .5' } },
  dig: { dur: 0.5, loop: true, c: { bp: '~.08 1 0 .55', lp: '~.7 1 0 1.2', rp: '~.7 1 .5 1.2', hp: '0 0', bw: '~.15 1 0', by: '0 -.03', t: '0 .5', tw: '~.3 2 0' } },
  // ---- small things it does while nothing happens ----
  appear: { dur: 0.6, c: { k: '0 -1 .4 .14 .6 -.06 .8 .02 1 0', s: '0 .3 .3 .2 .5 -.12 .75 .05 1 0', w: '0 -1.6 .5 .1 1 0' } },
  vanish: { dur: 0.35, hold: true, c: { k: '0 0 .3 .1 1 -1', s: '0 0 .3 -.15 1 .4', w: '0 0 1 1.6' } },
  shake: { dur: 0.9, c: { bw: '~.22 6 0', hw: '~.3 6 .1', br: '~.06 6 .2', eo: '0 0 .1 -1 .85 -1 1 0', e: '~.8 6 0', tw: '~.6 6 0', by: '0 0 .2 -.02 .8 -.02 1 0' } },
  stretch: { dur: 1.8, c: { s: '0 0 .3 .09 .6 .1 .75 -.04 1 0', lr: '0 0 .35 2.5 .65 2.6 1 0', rr: '0 0 .35 2.4 .65 2.5 1 0', hp: '0 0 .35 -.45 .65 -.45 1 0', bp: '0 0 .35 -.16 .65 -.16 1 0', eo: '0 0 .25 -1 .7 -1 .85 0 1 0', m: '0 0 .3 .85 .6 .9 .75 0 1 0', sm: '0 0 .3 -.4 .6 -.4 1 0', t: '0 0 .4 .7 1 0', wo: '0 0 .4 1 .65 1 1 0' } },
  sniff: { dur: 1.3, c: { hp: '0 0 .2 .3 .32 .2 .44 .3 .56 .2 .7 .26 1 0', hz: '0 0 .2 .03 .7 .03 1 0', bp: '0 0 .25 .16 .7 .14 1 0', e: '0 0 .3 .5 1 0' } },
  hop: { dur: 0.45, c: { y: '0 0 .22 0 .55 .13 .85 0 1 0', s: '0 0 .2 -.14 .4 .1 .86 -.1 1 0', lr: '0 0 .5 .8 1 0', rr: '0 0 .5 .8 1 0', e: '0 0 .4 -.4 .8 .5 1 0' } },
}
// Four-legged and legless versions of moves that need them.
const four: Record<string, MoveDef> = {
  swipe: { dur: 0.6, hit: 0.44, both: true, c: { ...CROSS, Ly: '0 0 .26 .17 .4 .15 .5 .02 .7 0 1 0', Lz: '0 0 .26 -.02 .42 .2 .6 .08 1 0', bp: '0 0 .26 -.2 .44 .08 1 0', bw: '0 0 .26 .2 .44 -.2 1 0', hw: '0 0 .26 -.2 .44 .15 1 0', bz: '0 0 .26 -.05 .44 .08 1 0', m: '0 0 .3 .7 .5 .3 1 0', br: '0 0 .26 -.1 1 0' } },
  heavy: { dur: 1.0, hit: 0.58, c: { ...CROSS, bp: '0 0 .38 -.7 .5 -.65 .58 .1 .75 .04 1 0', by: '0 0 .38 .1 .5 .1 .6 -.03 1 0', bz: '0 0 .38 -.12 .58 .08 1 0', Ly: '0 0 .38 .28 .5 .28 .58 0 1 0', Ry: '0 0 .38 .26 .5 .26 .58 0 1 0', Lz: '0 0 .38 .02 .58 .06 1 0', Rz: '0 0 .38 -.02 .58 .06 1 0', hp: '0 0 .38 .3 .58 .2 1 0', m: '0 0 .35 .8 .6 .5 1 0', s: '0 0 .16 -.1 .4 .05 .59 -.16 .75 .03 1 0', t: '0 0 .4 .6 1 0' } },
  roar: { dur: 1.5, hit: 0.32, c: { ...CROSS, hp: '0 0 .16 .4 .32 -.45 .8 -.4 1 0', bp: '0 0 .16 .08 .32 -.14 .8 -.12 1 0', m: '0 0 .22 .1 .32 1 .8 1 .95 0 1 0', sm: '0 0 .3 -1 .8 -1 1 0', by: '0 0 .16 -.03 .32 .01 1 0', bx: '~.005 22 0', hw: '0 0 .45 .14 .6 -.14 .75 .1 1 0', s: '0 0 .16 -.1 .32 .08 1 0', t: '0 0 .3 .7 .8 .6 1 0', e: '0 0 .2 -.6 .8 -.6 1 0', wo: '0 0 .32 1 .8 1 1 0' } },
  die: { dur: 1.1, hold: true, eyes: 'dead', c: { r: '0 0 .15 -.14 .5 1.5 .62 1.4 .74 1.54 1 1.54', x: '0 0 .5 -.05 1 -.05', y: '0 0 .2 .05 .5 .06 .62 .09 .74 .07 1 .07', hp: '0 0 .3 -.4 .6 .15 1 .05', m: '0 0 .2 .8 1 .4', sm: '0 -1', Lz: '0 0 .5 .1 1 .06', Rz: '0 0 .5 .04 1 .1', Iz: '0 0 .5 -.08 1 -.05', Jz: '0 0 .5 -.03 1 -.08', e: '0 -.6' } },
  cheer: { dur: 0.95, loop: true, eyes: 'happy', c: { bp: '0 -.05 .25 -.5 .5 -.05 .75 .22 1 -.05', by: '0 0 .25 .1 .5 .01 .75 .06 1 0', y: '0 0 .5 0 .75 .05 .95 0 1 0', Ly: '0 0 .1 .02 .25 .22 .45 0 1 0', Ry: '0 0 .1 .02 .28 .2 .48 0 1 0', Iy: '0 0 .55 0 .75 .12 .95 0 1 0', Jy: '0 0 .55 0 .75 .12 .95 0 1 0', Iz: '0 0 .75 -.08 .95 0 1 0', Jz: '0 0 .75 -.08 .95 0 1 0', hp: '0 0 .25 .3 .75 -.35 1 0', m: '0 .6', sm: '0 1', e: '0 .4', t: '0 .7', tw: '~.5 3 0', s: '0 0 .5 -.06 1 0', wo: '0 1', wf: '~.6 3 0' } },
  dance: { dur: 1.92, loop: true, eyes: 'happy', c: { br: '~.09 2 0', bx: '~.03 2 0', by: '~.014 4 .2', hr: '~.25 2 .5', hp: '~.14 4 0', Ly: '0 0 .06 .08 .14 0 .5 0 .56 .08 .64 0 1 0', Ry: '0 0 .25 0 .31 .08 .39 0 .75 0 .81 .08 .89 0 1 0', Iy: '0 0 .25 0 .31 .06 .39 0 .75 0 .81 .06 .89 0 1 0', Jy: '0 0 .06 .06 .14 0 .5 0 .56 .06 .64 0 1 0', s: '~.03 4 0', tw: '~.6 2 0', t: '0 .5', sm: '0 1', m: '0 .3', bw: '~.12 1 0' } },
  sleep: { dur: 3.6, loop: true, c: { by: '~.006 1 0 -.17', hp: '~.03 1 0 .5', hr: '0 .16', hy: '0 -.06', s: '~.022 1 0', eo: '0 -1', m: '~.12 1 .1 .12', Lz: '0 .1', Rz: '0 .1', Iz: '0 .06', Jz: '0 .06', e: '0 -.5', t: '0 -.7' } },
  sit: { dur: 2.8, loop: true, c: { bp: '0 -.52', by: '~.004 1 0 -.03', bz: '0 -.06', hp: '0 .46', Iz: '0 .1', Jz: '0 .1', s: '~.008 1 0', t: '0 -.3' } },
  wave: { dur: 1.3, eyes: 'happy', c: { ...HAPPY, Ly: '0 0 .2 .22 .32 .25 .44 .2 .56 .25 .68 .2 .8 .22 1 0', Lz: '0 0 .2 .1 .32 .13 .44 .08 .56 .13 .68 .08 .8 .1 1 0', bp: '0 0 .2 -.1 .8 -.1 1 0', br: '0 0 .2 -.07 .8 -.07 1 0', hr: '0 0 .2 .16 .8 .14 1 0', m: '0 0 .2 .5 .8 .4 1 0' } },
  eat: { dur: 0.7, loop: true, c: { hp: '~.06 1 0 .85', hy: '0 -.1', hz: '0 .02', bp: '0 .13', m: '0 .1 .25 .6 .45 .05 .62 .3 .8 .05 1 .1', eo: '0 -.35', t: '~.1 1 0' } },
  scared: { dur: 0.5, loop: true, c: { bx: '~.007 6 0', by: '0 -.06', bp: '0 -.12', hp: '0 .22', eo: '0 .1', pu: '0 -.5', et: '0 -.8', m: '~.1 3 0 .3', sm: '0 -1', e: '0 -1', t: '0 -1' } },
  angry: { dur: 0.9, loop: true, c: { et: '0 1', sm: '0 -1', hp: '~.05 2 0 .35', Ly: '0 0 .15 .1 .3 0 1 0', Lz: '0 0 .15 .05 .3 -.05 .45 -.08 .6 0 1 0', bp: '0 .06', e: '0 -.7', t: '0 .4' } },
  bow: { dur: 1.2, c: { bp: '0 0 .35 .4 .6 .4 1 0', by: '0 0 .35 -.05 .6 -.05 1 0', hp: '0 0 .35 .4 .6 .4 1 0', Rz: '0 0 .35 .12 .6 .12 1 0', eo: '0 0 .3 -1 .65 -1 1 0' } },
  stretch: { dur: 1.8, c: { bp: '0 0 .35 .32 .65 .32 1 0', by: '0 0 .35 -.05 .65 -.05 1 0', bz: '0 0 .35 -.08 .65 -.08 1 0', Lz: '0 0 .35 .12 .65 .12 1 0', Rz: '0 0 .35 .12 .65 .12 1 0', hp: '0 0 .35 -.5 .65 -.55 1 0', m: '0 0 .35 .85 .62 .9 .75 0 1 0', eo: '0 0 .3 -1 .7 -1 1 0', t: '0 0 .4 .9 1 0' } },
  stomp: { dur: 0.8, hit: 0.55, both: true, c: { ...CROSS, Ly: '0 0 .35 .2 .48 .2 .55 0 1 0', Lz: '0 0 .35 .05 .55 .07 1 0', bp: '0 0 .35 -.16 .55 .08 1 0', s: '0 0 .56 -.1 .7 .02 1 0', hp: '0 0 .35 -.1 .55 .25 1 0' } },
  dash: { dur: 0.4, c: { s: '0 0 .18 .1 .6 .05 1 0', bp: '0 0 .2 .06 1 0', hp: '0 0 .2 .22 .8 .2 1 0', e: '0 0 .2 -1 .8 -.8 1 0', t: '0 0 .2 .2 1 0', et: '0 0 .15 .7 .8 .7 1 0', Lz: '0 0 .3 .16 .7 -.1 1 0', Rz: '0 0 .3 .16 .7 -.1 1 0', Iz: '0 0 .3 -.14 .7 .1 1 0', Jz: '0 0 .3 -.14 .7 .1 1 0' } },
}
/** Moves the body makes by itself while it gets about; playing one acts it out on the spot. */
export const GAITS = ['idle', 'walk', 'run', 'sprint', 'fall', 'fly', 'back', 'strafe'] as const
/** Other names, so that a move that a character of the library knows means the same here. */
export const ALIAS: Record<string, string> = {
  attack2: 'attack', attack3: 'attack', punch: 'swipe', slash: 'swipe', stab: 'swipe', dagger: 'swipe', hook: 'swipe', chop: 'heavy', smash: 'heavy', hammer: 'heavy', ground_pound: 'slam', jump_attack: 'slam', golf: 'swipe', insult: 'roar', call: 'roar', summon: 'roar', shield_bash: 'butt', dash_attack: 'butt', cast: 'shoot', cast_big: 'heavy', bow_shoot: 'shoot', bow_aim: 'point', bow_draw: 'point', aim: 'point', prone_aim: 'point', rifle_shoot: 'shoot', rifle_aim: 'point', pistol_walk: 'walk', guitar: 'dance', drums: 'dance', dab: 'cheer', moonwalk: 'dance', jumping_jacks: 'cheer',
  idle_fight: 'guard', idle_alert: 'guard', idle_two: 'guard', idle_look: 'sniff', idle_hurt: 'sad', idle_calm: 'idle', tired: 'sad', stun: 'dizzy', confused: 'dizzy', death: 'die', die2: 'faint', knockdown: 'faint', dodge: 'roll', tumble: 'roll', backflip: 'flip', slide: 'dash', get_up: 'stretch', stand_up: 'stretch', scratch: 'shake', flex: 'cheer', win: 'cheer', celebrate: 'cheer', happy: 'cheer', fist_pump: 'cheer', power_up: 'charge', nod: 'yes', shake_head: 'no', kneel: 'bow', pray: 'bow', help: 'scared', meditate: 'sleep', lie_down: 'sleep', lean: 'think', phone: 'talk', sing: 'talk', listen: 'think', read: 'think',
  interact: 'pickup', harvest: 'pickup', plant: 'pickup', open_chest: 'pickup', open_door: 'push', pull: 'push', kick_door: 'kick', mine: 'dig', hoe: 'dig', saw: 'dig', water: 'pickup', work: 'dig', lockpick: 'pickup', play: 'hop', jump: 'hop', land: 'hop', drink: 'eat', ride: 'drive', hold_front: 'carry', hold_high: 'carry', hold_side: 'carry', spawn: 'appear', glide: 'fly', freefall: 'fall', trot: 'run', turn_around: 'idle', zombie: 'walk', skeleton: 'walk', fish: 'point', ledge: 'climb', wall: 'climb', rope: 'climb',
}
/** The move a name stands for: its own, one of the shared names, or one of the same family ('dance_hips' is a dance). */
export function moveName(name: string, own?: Record<string, MoveDef>): string | undefined {
  const real = (n: string) => own?.[n] || MOVES[n] || n === 'attack' || (GAITS as readonly string[]).includes(n) ? n : ALIAS[n]
  return real(name) ?? real(name.replace(/_.*$|\d+$/, ''))
}

/** A move, unpacked. Waves are [centre, amount, cycles, phase]. */
export interface Move { name: string; dur: number; loop: boolean; hold: boolean; both: boolean; mid: boolean; hand?: 'busy' | 'free'; hit: number; eyes: number; keys: { ch: number; k?: Float32Array; w?: [number, number, number, number] }[]; twin?: Move }
const ready = new Map<string, Move>()
function unpack(name: string, d: MoveDef, mirrored = false): Move {
  const keys: Move['keys'] = []
  for (const [c, text] of Object.entries(d.c)) {
    let ch = c, sign = 1; if (mirrored) { const s = SWAP.find((x) => x.includes(c)); if (s) ch = s[0] === c ? s[1] : s[0]; else if (SIGN.includes(c)) sign = -1 }
    if (!(ch in CH)) throw new Error(`move ${name}: no channel ${c}`)
    if (text![0] === '~') { const [a, n, p = 0, mid = 0] = text!.slice(1).split(' ').map(Number); keys.push({ ch: CH[ch as Channel], w: [mid * sign, a * sign, n, p] }) }
    else keys.push({ ch: CH[ch as Channel], k: Float32Array.from(text!.split(' ').map(Number), (v, i) => i & 1 ? v * sign : v) })
  }
  return { name, dur: d.dur, loop: !!d.loop, hold: !!d.hold, both: !!d.both, mid: !!d.mid, hand: d.hand, hit: d.hit ?? -1, eyes: d.eyes ? EYES[d.eyes] : -1, keys }
}
/** Finds a move by its name for a kind of body. */
export function findMove(name: string, quad: boolean, own?: Record<string, MoveDef>): Move | undefined {
  const key = (quad ? '4' : '') + name; let m = own?.[name] ? undefined : ready.get(key); if (m) return m
  const d = own?.[name] ?? (quad ? four[name] : undefined) ?? MOVES[name]; if (!d) return
  m = unpack(name, d); if (d.both || d.hand) m.twin = unpack(name, d, true); if (!own?.[name]) ready.set(key, m); return m
}
/** Where a curve is at t (0..1). */
export function sample(k: { k?: Float32Array; w?: [number, number, number, number] }, t: number): number {
  if (k.w) return k.w[0] + k.w[1] * Math.sin((t * k.w[2] + k.w[3]) * 6.283185)
  const a = k.k!, n = a.length; if (n === 2 || t <= a[0]) return a[1]; if (t >= a[n - 2]) return a[n - 1]
  let i = 2; while (a[i] < t) i += 2; const u = (t - a[i - 2]) / (a[i] - a[i - 2]); return a[i - 1] + (a[i + 1] - a[i - 1]) * u * u * (3 - 2 * u)
}

/** Faces to pull: eyelids, brows, pupils, mouth. */
export interface Face { eo?: number; es?: number; et?: number; pu?: number; sm?: number; m?: number; e?: number; t?: number; hp?: number; eyes?: keyof typeof EYES; wink?: number; blush?: number }
export const FACES: Record<string, Face> = {
  neutral: {}, happy: { sm: 0.7, es: 0.35, e: 0.2, blush: 0.25 }, joy: { eyes: 'happy', sm: 1, m: 0.55, e: 0.4, blush: 0.35 }, sad: { sm: -1, et: -0.9, eo: -0.18, e: -0.8, t: -0.5, hp: 0.12 }, angry: { et: 1, sm: -0.8, eo: -0.05, es: 0.15, e: -0.5 }, furious: { et: 1.3, sm: -1, m: 0.35, es: 0.2, pu: -0.25, e: -0.8 },
  surprised: { eo: 0.15, pu: -0.3, m: 0.55, sm: -0.2, e: 0.8 }, scared: { eo: 0.12, pu: -0.5, et: -0.8, sm: -1, m: 0.25, e: -1, t: -0.8 }, sleepy: { eo: -0.55, sm: 0, e: -0.4, hp: 0.1 }, love: { eyes: 'love', sm: 1, m: 0.2, blush: 0.5 }, dizzy: { eyes: 'dizzy', sm: -0.4, m: 0.25 }, dead: { eyes: 'dead', sm: -0.6, m: 0.2 }, star: { eyes: 'star', sm: 1, m: 0.6 }, smug: { eo: -0.35, et: 0.35, sm: 0.8 }, wink: { wink: 1, sm: 0.9 }, bored: { eo: -0.45, sm: -0.3, gx: 0.4 } as Face, worried: { et: -0.6, sm: -0.5, pu: -0.15 }, cheeky: { es: 0.4, et: 0.25, sm: 1, m: 0.15 },
}
