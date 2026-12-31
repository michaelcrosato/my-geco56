// What he feels, for all to see: he dances, sings, plays, cheers, laughs, rages, weeps, prays. His legs are his own meanwhile: standing, all
// of him takes part, and as soon as the stick takes him along it goes on above his hips. Dances and songs go by the beat of the music that
// plays, so whoever dances together is together. Package 14.
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import type { Cue } from '../cue'
import type { HeroJob, MoveLook, MoveSet } from '../move'
import { PRESSES } from '../wishes'
import { Work } from '../work'
import { toyOf } from './toys'

/** What else he does with his hands or his whole body ends it, and no step of his legs. */
const OVER = { world: 0, hit: 0, dash: 0, roll: 0, crouch: 0, use: 0, attack: 0 } as const
/** Recordings that go round: how many seconds long, and how many beats of music. */
const ROUND: Record<string, readonly [seconds: number, beats: number]> = { dance: [1, 2], dance2: [2, 4], dance_charleston: [2.3, 4], dance_hips: [2.533, 4], dance_roll: [6.4, 12], moonwalk: [1, 2], guitar: [4, 8], drums: [4.033, 8], sing: [4, 8], clap: [1.5, 4], scared: [0.3, 1], pray: [4, 8], meditate: [1.433, 2] }
const NONE = { at: 0, pace: 1.9 }
/** How far round a recording is, so that its beats fall on those of the music: at the pace that is nearest to its own. */
function onBeat(clip: string) {
  const [seconds, beats] = ROUND[clip]; return (c: Cue) => { const { at, pace } = c.tune ?? NONE, n = beats * 2 ** Math.round(Math.log2(seconds * pace / beats)), u = at / n; return u - Math.floor(u) }
}
/** The same recordings with all of him, and above the hips alone. */
const standing = (l: MoveLook): MoveLook => ({ ...l, part: 'all' }), going = (l: MoveLook): MoveLook => ({ ...l, part: 'upper', hips: undefined, feet: undefined })
/** What his legs may do meanwhile. Whoever rolls, climbs or is thrown has other things on his mind. */ const GOES = new Set(['go', 'crouch', 'jump', 'fall', 'double', 'air_jump', 'rides', 'skid', 'whirl', 'swim'])
/** With all of him while he stands, and above the hips while he goes; '' when it is over. n: how many recordings there are. */
const shows = (b: Body, n: number) => { if (!GOES.has(b.body.name)) return ''; b.now.take = b.now.own + (b.speed > 0.35 || b.on !== 'ground' ? n : 0) }
/** Any button ends what would go on for ever, and does what it is for; so does the stick pushed anew, all the way. Half pushed she goes on with it as she walks; with walks, at any pace. */
const enough = (b: Body, legs: number) => { if (!b.steered) return false; for (const a of PRESSES) if (b.pad.since(a) < b.now.t - 0.03) return true; return b.pad.fresh && b.pad.push > (legs ? 0.6 : 0.3) && !b.n.walks }
/** looks: by turns, each time another one. seconds: how long, Infinity until something ends it. */
function feels(say: string, seconds: number, looks: readonly MoveLook[], more: Partial<HeroJob> = {}): HeroJob {
  const all = [...looks.map(standing), ...looks.map(going)]; return { of: 'go', like: 'stand', say, legs: 1, hands: 2, beats: { [seconds === Infinity ? 'on' : 'say']: seconds }, cut: OVER, when: (b: Body) => GOES.has(b.body.name) ? undefined : 'he is busy with something else',
    begin: (b: Body) => { b.pad.begun(); b.now.own = b.turnOf({ name: b.now.name, looks }); if (b.target) { const p = b.target.place; if (b.speed < 0.3) b.yaw = Math.atan2(p.x - b.pos.x, p.z - b.pos.z) } },
    step: (b: Body) => seconds === Infinity && enough(b, more.legs ?? 1) ? '' : shows(b, looks.length), ...more, look: { ...all[0], join: 0.28, also: all.slice(1) } }
}
/** Goes round to the music. */
const tune = (clip: string, face?: string, more: MoveLook = {}): MoveLook => ({ clip, by: onBeat(clip), face, ...more })
/** With an instrument, if he has come to one: he takes it up, it sounds on every half beat, and he puts it down again. */
function plays(say: string, clip: string, face: string, palm: 'clip' | 'fist'): HeroJob {
  const f = feels(say, Infinity, [tune(clip, face, { palm })]), over = { ...f.look, part: 'upper' as const, hips: undefined }; return { ...f, look: clip === 'drums' ? { ...over, also: [over] } : f.look, cut: { ...OVER, use: 0.3 },
    begin: (b: Body) => { f.begin!(b); const t = toyOf(b, b.found instanceof Work ? b.found.e : b.target); if (t && !t.n && !t.rider) { t.takes(b); if (b.found instanceof Work) b.found.does() } b.now.own = 0 },
    step: (b: Body) => { if (shows(b, 1) === '') return ''; const { toy: t } = b, n = b.e.g.clock.tick; if (t && !t.n && n % 16 === 0) t.sounds?.(b.e, n / 16); if (b.steered && b.t > 0.4 && b.pad.waits('use')) { b.pad.eat('use'); return '' } }, end: (b: Body) => { if (b.toy && !b.toy.n) b.toy.leaves() }, button: (b: Body) => b.toy ? text`Put away` /* button: a guitar or a drum that somebody plays, max 14 */ : undefined }
}

export const feelings: MoveSet = {
  dance: feels(text`Dances to the music, each time another dance: hero.do('dance').`, Infinity, [tune('dance2', 'joy'), tune('dance_charleston', 'joy'), tune('dance_hips', 'smile'), tune('dance', 'joy')], { hands: 1, nums: { walks: 0 } }),
  sing: feels(text`Sings to the music: hero.do('sing').`, Infinity, [tune('sing', 'joy', { palm: 'loose' })], { hands: 1, nums: { walks: 0 } }),
  guitar: plays(text`[use] at a guitar, or hero.do('guitar'): he plays it to the music.`, 'guitar', 'smile', 'clip'),
  drums: plays(text`[use] at a drum, or hero.do('drums'): he beats it to the music.`, 'drums', 'joy', 'fist'),
  cheer: feels(text`Jumps for joy: hero.do('cheer').`, 1.6, [{ clip: 'cheer', cut: [0, 1.6], face: 'joy', effort: 'yah' }, { clip: 'fist_pump', cut: [0.75, 2.35], face: 'joy', effort: 'yah' }, { clip: 'win', cut: [0, 1.6], face: 'joy', effort: 'yah' }], { step: (b: Body) => { if (b.at('say') && b.now.own === 0 && b.on === 'ground' && b.speed < 1) b.leap(0.16) /* off the ground for joy */; return shows(b, 3) } }),
  clap: feels(text`Claps his hands: hero.do('clap').`, 1.5, [{ clip: 'clap', cut: [0, 1.5], face: 'smile', palm: 'flat' }]),
  laugh: feels(text`Laughs out loud: hero.do('laugh', at whom).`, 2, [{ clip: 'laugh', cut: [0, 2], face: 'laugh', effort: 'hah' }]),
  rage: feels(text`Stamps and shouts: hero.do('rage', at whom).`, 1.9, [{ clip: 'angry', cut: [0, 1.9], face: 'rage', effort: 'yah', palm: 'fist' }, { clip: 'insult', cut: [0.3, 2.2], face: 'rage', effort: 'hah', palm: 'fist' }]),
  weep: feels(text`Sinks down and weeps, until the stick or a friend gets him up: hero.do('weep').`, Infinity, [{ clip: 'cry', by: (c) => (c.job?.t ?? 0) / 2.5 % 1, face: 'cry', feet: 'free' }], { legs: 0 }),
  tremble: feels(text`Arms round himself, shivering with fear or cold: hero.do('tremble').`, Infinity, [{ clip: 'scared', by: (c) => (c.job?.t ?? 0) / 0.3 % 1, face: 'shock' }], { cut: { ...OVER, jump: 0 } }),
  bow: feels(text`Bows to somebody: hero.do('bow', to).`, 2.2, [{ clip: 'bow', cut: [0, 2.2], face: 'calm' }]),
  salute: feels(text`Salutes somebody: hero.do('salute', to).`, 2, [{ clip: 'salute', cut: [0, 2], face: 'stern' }], { hands: 1 }),
  pray: feels(text`Folds his hands: hero.do('pray').`, Infinity, [tune('pray', 'calm', { feet: 'free' })], { legs: 0 }),
}
