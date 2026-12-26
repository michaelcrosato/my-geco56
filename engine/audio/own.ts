// Arrangements of a game's own: game({ styles: { lane: { like: 'folk', … } } }), then g.music({ style: 'lane' }). Whatever is written wrong is said before a note is played.
import { check, fail, suggest } from '../core/errors'
import { readChord, SCALES } from './compose'
import { hz } from './dsp'
import { INSTRUMENTS } from './instruments'
import { STYLES, STYLE_ALSO, type PartDef, type Style } from './styles'

export interface MusicPartOptions {
  /** Who plays, or several of whom each piece takes one: strings cello pizzicato spiccato tremolo choir oohs, horn brass trumpet sax flute whistle clarinet accordion organ fiddle harmonica, harp guitar steel lute banjo koto piano felt rhodes celesta musicbox glock marimba vibes, upright bass twang power, pad lead pluck synthbass chip, kick snare hat brush march taiko frame djembe conga shaker tamb bells clap block crash swell … A wrong name gets the whole list. */
  inst: string | string[]
  /** What they play: 'melody', 'harmony' (just below it), 'counter' (a slow second voice), 'bass', 'walk' (a jazz bass), 'pad' (held chords), 'comp' (chords in rhythm), 'arp' (broken chords), 'riff', 'drone', 'drum', 'event' (now and then), 'start' (where a section begins), 'leadin' (into the next). */
  role: 'pad' | 'bass' | 'walk' | 'arp' | 'comp' | 'melody' | 'harmony' | 'counter' | 'drum' | 'riff' | 'drone' | 'event' | 'start' | 'leadin'
  /** The rhythm of a bar, split evenly; '|' stands between bars that take turns; or one for each section: { A: 'x..x', fill: 'xxxx' }. A dot rests, a dash holds. Drums: X loud, x, o soft, r two quick ones, t three. Bass: 1 root, 8 octave, 5 3 7. Arp: 0 1 2 … up the chord. Comp: x, X loud, d u strummed. Riff: 0 to 9, a b c semitones above the root. */
  play?: string | Record<string, string>
  /** Sections it plays in, such as 'AB'. Default all. */
  on?: string
  /** Between which moods it is heard, 0 calm to 1 fierce: [0.5, 1] joins in when things get hot. Default always. */
  mood?: [number, number]
  /** Loudness: 0.3 behind, 0.6 among the others, 0.9 in front. Default 0.6. */
  gain?: number
  /** Where it stands: -1 left to 1 right. */
  pan?: number
  /** Share of it that goes round the room, 0 to 1. */
  room?: number
  /** Share of it that comes back as an echo, 0 to 1. The style needs an echo for that. */
  echo?: number
  /** Lowest note: 60 is the C in the middle of a piano, 12 an octave. */
  lo?: number
  /** Highest note. */
  hi?: number
  /** Octaves up or down, for melody and harmony. */
  oct?: number
  /** Notes in each chord. Default 4. */
  voices?: number
  /** Length of its notes: 0.5 cut short, 1 up to the next. */
  legato?: number
  /** Seconds between the strings of a chord that is strummed. */
  strum?: number
  /** Joins in when a section comes round for the second (1) or third (2) time. */
  late?: number
  /** Ducks under the kick drum. */
  pump?: boolean
}
export interface MusicTuneOptions {
  /** Rhythms of a bar that tunes are made of: x begins a note, - holds it, a dot rests: ['x--xx-x-', 'x---x-xx']. */
  cells?: string[]
  /** Others for section B. */
  cellsB?: string[]
  /** Lowest note of the tune: 60 is the C in the middle of a piano. */
  lo?: number
  /** Highest note of the tune. */
  hi?: number
  /** Sections with a tune. Default 'AB'. */
  on?: string
  /** How often it leaps: 0.5 mostly steps, 1.3 bold. */
  leap?: number
  /** Share of notes with a small decoration when the tune comes back. */
  ornament?: number
  /** The third phrase says the first again, so that it sticks. */
  hook?: boolean
}
export interface MusicStyleOptions {
  /** The style it starts from: whatever you leave out is as there. */
  like?: string
  /** Beats a minute: 96, or [92, 104] from which each piece takes one. */
  bpm?: number | [number, number]
  /** Keynotes to choose from: ['D', 'G']. */
  keys?: string[]
  /** Notes the tunes are made of: major minor dorian phrygian lydian mixolydian harmonic pentatonic minpent blues hirajoshi insen gypsy. */
  scale?: string
  /** Beats in a bar: 4, or 3 for a waltz. */
  meter?: 3 | 4
  /** Where the off-beats fall: 0.5 straight, 0.66 swinging. */
  swing?: number
  /** The order of its sections: 'iABACB'. i is the opening; A, B and C have harmony and tunes of their own. */
  form?: string
  /** Bars in a section. Default 8. */
  bars?: number
  /** Harmony of each section, bar by bar, one or several to choose from: { A: ['I|V/3|vi|IV'], B: 'IV|V|iii|vi' }. Large letters are major, small ones minor; b or # before, 7 maj7 9 sus4 sus2 6 dim aug 5 after, /3 /5 for another bass; two in a bar with a space. */
  chords?: Record<string, string | string[]>
  /** How its tunes go. */
  tune?: MusicTuneOptions
  /** Players that join those of the style it starts from. The same instrument in the same role takes its place. */
  parts?: MusicPartOptions[]
  /** Instruments of that style that stay at home: ['banjo', 'clap'], or ['*'] for all, so that only parts play. */
  without?: string[]
  /** Where it sounds, and how much of that is heard: ['hall', 0.35]. */
  space?: ['room' | 'hall' | 'cathedral' | 'cave', number]
  /** An echo: [beats until it comes, how much of it comes again]. */
  echo?: [number, number]
  /** Loudness beside the other music: 1.4 lifts a thin arrangement. Default as the style it starts from. */
  gain?: number
}
const ROLES = ['pad', 'bass', 'walk', 'arp', 'comp', 'melody', 'harmony', 'counter', 'drum', 'riff', 'drone', 'event', 'start', 'leadin']
/** What may stand in the pattern of a role. */
const SIGNS: Partial<Record<string, [RegExp, string]>> = {
  drum: [/^[XxoOrt0-9.\-| ]*$/, 'X loud, x, o soft, r two quick ones, t three, a dot for a rest'], bass: [/^[1-8.\-| ]*$/, '1 root, 8 octave, 5 fifth, 3 third, 7 seventh, a dash holds, a dot rests'], arp: [/^[0-9a-g.\-| ]*$/, '0 1 2 … for the notes of the chord going up, a dash holds, a dot rests'],
  comp: [/^[xXdDu.\-| ]*$/, 'x chord, X loud, d and u strummed down and up, a dash holds, a dot rests'], riff: [/^[0-9a-g.\-| ]*$/, '0 to 9, a b c for semitones above the root, a dash holds, a dot rests'],
}
const list = <T>(x: T | T[]) => Array.isArray(x) ? x : [x]

/** Makes a style of what a game wrote about it. */
export function ownStyle(name: string, o: MusicStyleOptions): Style {
  const at = `game({ styles: { ${name} } })`; check(o, 'MusicStyleOptions', at); const from = o.like === undefined ? undefined : STYLES[o.like] ?? STYLES[STYLE_ALSO[o.like]]
  if (o.like !== undefined && !from) fail(`${at}: like: '${o.like}' is no style.`, `${suggest(o.like, Object.keys(STYLES))} Choose one of: ${Object.keys(STYLES).join(', ')}.`.trim())
  if (!from && !(o.chords && o.parts)) fail(`${at} does not say what it starts from.`, "Example: { like: 'folk', bpm: 96, without: ['banjo'], parts: [{ inst: 'celesta', role: 'melody' }] }. Without like it needs chords and parts of its own.")
  if (o.scale !== undefined && !SCALES[o.scale]) fail(`${at}: there is no scale called '${o.scale}'.`, `Choose one of: ${Object.keys(SCALES).join(', ')}.`)
  const keys = o.keys?.map((k) => { const f = hz(k + '4'); return Number.isNaN(f) ? fail(`${at}: '${k}' is not a note.`, "Use letters from A to G, with # or b if you like: keys: ['D', 'F#', 'Bb'].") : (Math.round(69 + 12 * Math.log2(f / 440)) + 120) % 12 })
  const chords = { ...from?.chords, ...Object.fromEntries(Object.entries(o.chords ?? {}).map(([l, c]) => [l, list(c)])) }
  for (const [l, all] of Object.entries(o.chords ?? {})) for (const bars of list(all)) for (const c of bars.split(/[|\s]+/).filter(Boolean)) try { readChord(c, 0) } catch { fail(`${at}: chords ${l} has '${c}', which is no chord.`, "Write I ii iii IV V vi vii (large for major, small for minor), b or # before it, 7 maj7 9 sus4 dim … after it, /3 or /5 for another bass: 'bVII', 'V7sus4', 'I/3'.") }
  const form = o.form ?? from?.form ?? 'iABAB'; if (!/^i?[A-C]+$/.test(form)) fail(`${at}: form '${form}' is no order of sections.`, "Use A, B and C, with an i in front if it has an opening: 'iABACB'."); if (!chords.A) fail(`${at} has no harmony for section A.`, "Example: chords: { A: 'I|V|vi|IV' }.")
  for (const p of o.parts ?? []) {
    check(p, 'MusicPartOptions', `${at} → parts`); for (const i of list(p.inst)) if (!INSTRUMENTS[i]) fail(`${at}: nobody plays '${i}'.`, `${suggest(String(i), Object.keys(INSTRUMENTS))} There are: ${Object.keys(INSTRUMENTS).join(' ')}.`.trim())
    if (!ROLES.includes(p.role)) fail(`${at}: '${p.role}' is nothing that ${list(p.inst)[0]} could play.`, `${suggest(String(p.role), ROLES)} Roles: ${ROLES.join(', ')}.`.trim()); const s = SIGNS[p.role]
    for (const x of typeof p.play === 'string' ? [p.play] : Object.values(p.play ?? {})) { if (!x) fail(`${at}: ${list(p.inst)[0]} has an empty bar.`, `Leave play out, or write its rhythm: ${s?.[1] ?? "'x---'"}.`); if (s && !s[0].test(x)) fail(`${at}: ${list(p.inst)[0]} cannot read '${x}'.`, `A ${p.role} knows: ${s[1]}.`) }
  }
  if (o.tune) check(o.tune, 'MusicTuneOptions', `${at} → tune`); for (const c of [...o.tune?.cells ?? [], ...o.tune?.cellsB ?? []]) if (!/^[xX.\-]*[xX][xX.\-]*$/.test(c)) fail(`${at}: tune cannot read '${c}'.`, "x begins a note, a dash holds it, a dot rests: 'x--xx-x-'.")
  const gone = new Set(o.without ?? []), had = from?.parts ?? [], names = had.flatMap((p) => list(p.inst)); for (const w of gone) if (w !== '*' && !names.includes(w)) fail(`${at}: '${w}' does not play in '${o.like}' anyway.`, `There are: ${[...new Set(names)].join(' ')}.`)
  const mine = (o.parts ?? []) as PartDef[], same = (a: PartDef, b: PartDef) => a.role === b.role && list(a.inst).join() === list(b.inst).join(), parts = [...had.filter((p) => !gone.has('*') && !list(p.inst).every((i) => gone.has(i)) && !mine.some((q) => same(p, q))), ...mine]; if (!parts.length) fail(`${at}: nobody plays.`, "Give it parts: [{ inst: 'piano', role: 'melody' }].")
  // Patterns of the style it starts from are written for its own bars.
  const { like: _, without: _w, bpm, swing, keys: _k, parts: _p, chords: _c, tune, ...rest } = o, base = from ?? { about: name, bpm: [96, 104], keys: [0, 7, 2, 5], form, chords, parts, space: ['room', 0.2] } as Style
  return { ...base, ...rest, about: name, form, chords, parts, ...(keys ? { keys } : {}), ...(bpm ? { bpm: Array.isArray(bpm) ? bpm : [bpm, bpm] } : {}), ...(swing !== undefined ? { swing: [0.5, swing] } : {}), tune: tune ? { lo: 67, hi: 84, cells: ['x---x---', 'x-x-x---', 'x--x--x-'], ...base.tune, ...tune } as Style['tune'] : base.tune } as Style
}
