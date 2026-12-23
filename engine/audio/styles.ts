// What each kind of music is made of: harmony, rhythm, players and their place in the room.
// Patterns are one bar long, split evenly over the bar; '|' separates bars that take turns.
//   drums   X loud  x normal  o soft  r two quick ones  t three quick ones  . rest
//   bass    1 root  8 octave  5 fifth  3 third  7 seventh  - hold  . rest
//   arp     0 1 2 … notes of the chord going up, - hold  . rest        comp   x chord  X accent  d/u strum down/up
//   riff    0 1 2 … a b c semitones above the root

export interface PartDef {
  id?: string
  inst: string | string[]
  role: 'pad' | 'bass' | 'walk' | 'arp' | 'comp' | 'melody' | 'harmony' | 'counter' | 'drum' | 'riff' | 'drone' | 'event' | 'start' | 'leadin'
  /** Sections it plays in. Default all. */ on?: string
  /** Only from the second (1), third … time a section comes round; or only before that time. */ late?: number; first?: number
  /** Heard between these moods, 0 calm to 1 fierce. */ mood?: [number, number]
  play?: string | Record<string, string>
  lo?: number; hi?: number; voices?: number; oct?: number; legato?: number; strum?: number; over?: number; maybe?: number; lag?: number
  every?: number; tones?: number[]; pedal?: boolean; chance?: number; d?: number; gainB?: number
  /** Loudness, side, how much goes to the room and to the echo. */ gain?: number; pan?: number; room?: number; echo?: number
  /** Ducks under the kick drum. */ pump?: boolean
  /** A filter that opens with the mood: [Hz at 0, Hz at 1]. */ cut?: [number, number]
  /** Seconds of unevenness in time. */ hum?: number
}
export interface Style {
  about: string
  bpm: [number, number]; keys: number[]; scale?: string; meter?: 3 | 4
  /** The off-beat unit in beats and where it falls: 0.5 is straight, 0.66 is a triplet. */ swing?: [number, number]
  /** i intro, A verse, B chorus, C bridge. */ form: string; bars?: number; intro?: number; bridge?: number
  chords: Record<string, string[]>
  tune?: { cells: string[]; cellsB?: string[]; lo: number; hi: number; on?: string; lift?: number; leap?: number; busy?: number; ornament?: number; grace?: number; hook?: boolean }
  parts: PartDef[]
  space: ['room' | 'hall' | 'cathedral' | 'cave', number]; echo?: [number, number]; pump?: number
  /** How firmly the finished mix is pressed together: [threshold in dB, ratio]. Default [-18, 2]. */ press?: [number, number]; /** Lows and highs of the finished mix, in dB. */ tone?: [number, number]; /** How far the sides stand out, 1 as mixed. */ wide?: number
  /** Loudness of the whole, measured so that all styles are equal. */ gain?: number; /** Loudness after pressing. */ out?: number; /** Which piece is played when nobody asks for one. */ first?: number
}
const crash = (o: Partial<PartDef> = {}): PartDef => ({ inst: 'crash', role: 'start', on: 'AB', d: 4, gain: 0.5, room: 0.3, mood: [0.35, 1], ...o })

export const STYLES: Record<string, Style> = {
  orchestral: {
    about: 'Heroic adventure with full orchestra', bpm: [96, 108], keys: [2, 4, 0, 7], scale: 'major', form: 'iABACB', first: 5, tone: [4, -0.5], wide: 1.7, out: 1.23, gain: 1.13, space: ['hall', 0.34],
    chords: { i: ['I|I|bVII|IV', 'I|IV/t|I|V'], A: ['I|V/3|vi|IV|I|V/3|IV|V', 'I|I|bVII|IV|I|I|bVII|V', 'I|iii|IV|V|vi|iii|IV|Vsus4 V'], B: ['IV|V|iii|vi|IV|V|I|I', 'bVI|bVII|I|I|bVI|bVII|V|V', 'vi|IV|I|V|vi|IV|V|V'], C: ['vi|iii|IV|I|ii|vi|Vsus4|V', 'bVI|bVI|bIII|bIII|iv|iv|Vsus4|V'] },
    tune: { cells: ['x---x-x-', 'x--xx---', 'x-x-x---', 'x---x---', 'x--xx-x-'], cellsB: ['x-----x-', 'x---x---', 'x---x-x-', 'x--x----'], lo: 69, hi: 86, lift: 3, leap: 1.2, ornament: 0.3 },
    parts: [
      { inst: 'strings', role: 'pad', voices: 4, lo: 52, hi: 76, gain: 0.62, room: 0.5, over: 0.25 }, { inst: 'cello', role: 'bass', play: '1---------------', lo: 36, hi: 52, gain: 0.72, room: 0.35, legato: 1.02 },
      { inst: 'harp', role: 'arp', on: 'iAC', play: '0-2-4-5-7-5-4-2-|0-2-4-6-8-6-4-2-', lo: 50, hi: 88, gain: 0.55, pan: -0.45, room: 0.45, mood: [0, 0.62] },
      { inst: 'spiccato', role: 'arp', on: 'AB', play: { A: '0.002.000.003.02', B: '0022002200330022' }, lo: 50, hi: 68, gain: 0.62, pan: 0.25, room: 0.35, mood: [0.36, 1] },
      { inst: 'flute', role: 'melody', gain: 0.72, pan: 0.15, room: 0.45, mood: [0, 0.52] }, { inst: 'horn', role: 'melody', oct: -1, gain: 0.8, pan: -0.2, room: 0.5, mood: [0.3, 1] }, { inst: 'trumpet', role: 'melody', on: 'B', gain: 0.55, pan: 0.2, room: 0.45, mood: [0.66, 1] },
      { inst: 'strings', role: 'harmony', on: 'AB', late: 1, gain: 0.5, room: 0.45, pan: 0.3 }, { inst: 'clarinet', role: 'counter', on: 'AC', lo: 60, hi: 76, gain: 0.42, pan: -0.3, room: 0.45, mood: [0, 0.7] },
      { inst: 'brass', role: 'comp', on: 'B', play: 'X-----x-X-------', voices: 3, lo: 46, hi: 65, gain: 0.55, room: 0.4, mood: [0.52, 1] }, { inst: 'choir', role: 'pad', on: 'BC', voices: 3, lo: 57, hi: 77, gain: 0.4, room: 0.6, mood: [0.5, 1] },
      { inst: 'timpani', role: 'drum', on: 'AB', play: { A: 'X...............|X.......x.x.x.x.', fill: 'x.x.xrxrxrrrrrrr' }, lo: 43, gain: 0.7, room: 0.35, mood: [0.36, 1] }, { inst: 'taiko', role: 'drum', on: 'AB', play: { A: 'X.....x.X...x...', B: 'X..x..x.X..x..xx', fill: 'X..x..x.X.xxXxXx' }, gain: 0.72, room: 0.3, mood: [0.56, 1] }, { inst: 'march', role: 'drum', on: 'B', play: { B: 'x..xx.x.x..xx.xr', fill: 'xrxrxrxrrrrrrrrr' }, gain: 0.55, pan: 0.15, room: 0.35, mood: [0.62, 1] },
      { inst: 'tamb', role: 'drum', on: 'AB', play: '..x...x...x...x.', gain: 0.4, pan: 0.4, mood: [0.3, 0.8] }, crash({ on: 'B' }), { inst: 'swell', role: 'leadin', on: 'iAC', d: 4, gain: 0.45, room: 0.3 }, { inst: 'glock', role: 'melody', oct: 1, on: 'B', gain: 0.24, room: 0.5, mood: [0, 0.8] },
    ],
  },
  battle: {
    about: 'Dark, fast orchestral combat', bpm: [134, 146], keys: [2, 0, 4, 9], scale: 'minor', form: 'iAABCB', press: [-21, 3], first: 7, tone: [2.5, 1.5], wide: 1.6, out: 1.91, gain: 0.86, space: ['hall', 0.3],
    chords: { i: ['i|i|i|V'], A: ['i|i|bVI|bVII|i|i|bVI|V', 'i|i|bIII|bVII|bVI|bVI|V|V', 'i|i|iv|iv|bVI|bVII|i|V'], B: ['bVI|bVII|i|i|bVI|bVII|bIII|V', 'iv|bVII|bIII|bVI|iv|V|i|i'], C: ['bVI|bVI|bII|bII|iv|iv|V|V', 'i5|i5|bII|bII|i5|i5|V|V'] },
    tune: { cells: ['x---x---', 'x-----x-', 'x--x--x-', 'x---x-x-'], cellsB: ['x---x---', 'x------x', 'x--x----'], lo: 62, hi: 79, lift: 4, leap: 1.2, ornament: 0.2 },
    parts: [
      { inst: 'spiccato', role: 'arp', play: { A: '0002000200030002', B: '0202030302020404', C: '0000000000000001' }, lo: 48, hi: 67, gain: 0.8, pan: 0.2, room: 0.25 }, { inst: 'cello', role: 'bass', play: '1---1-1-1---1-1-', lo: 36, hi: 48, gain: 0.78, room: 0.25 },
      { inst: 'tremolo', role: 'pad', on: 'iC', voices: 3, lo: 57, hi: 76, gain: 0.5, room: 0.4 }, { inst: 'strings', role: 'pad', on: 'AB', voices: 3, lo: 58, hi: 78, gain: 0.45, room: 0.45 },
      { inst: 'horn', role: 'melody', gain: 0.95, pan: -0.15, room: 0.45 }, { inst: 'trumpet', role: 'melody', on: 'B', gain: 0.55, pan: 0.2, room: 0.4, mood: [0.55, 1] }, { inst: 'strings', role: 'melody', oct: 1, on: 'B', gain: 0.5, room: 0.4 },
      { inst: 'brass', role: 'comp', on: 'AB', play: { A: 'X--x--X---------|X--x--X-----x-x-', B: 'X-----X---x-X---' }, voices: 3, lo: 41, hi: 62, gain: 0.7, room: 0.35, mood: [0.4, 1] }, { inst: 'choir', role: 'pad', on: 'BC', voices: 4, lo: 55, hi: 77, gain: 0.52, room: 0.55, mood: [0.45, 1] },
      { inst: 'taiko', role: 'drum', play: { A: 'X..x..x.X..x..x.', B: 'X..xX.x.X..xX.xx', C: 'X.......x.......', fill: 'X.x.X.x.XxXxXXXX' }, gain: 0.85, room: 0.25 }, { inst: 'taiko_small', role: 'drum', on: 'AB', play: '..x..x..x..x.xx.|..x..x..x.xxx.xx', gain: 0.55, pan: -0.35, room: 0.25, mood: [0.35, 1] }, { inst: 'march', role: 'drum', on: 'AB', play: { A: '....X.......X..r', B: 'x.xxX.xxx.xxX.xr', fill: 'rrrrrrrrrrrrrrrr' }, gain: 0.55, pan: 0.15, room: 0.3, mood: [0.5, 1] },
      { inst: 'anvil', role: 'drum', on: 'B', play: '....x.......x...', gain: 0.28, room: 0.35, mood: [0.7, 1] }, crash(), { inst: 'swell', role: 'leadin', on: 'iC', d: 4, gain: 0.5 }, { inst: 'boom', role: 'start', on: 'iABC', gain: 0.6 },
    ],
  },
  dungeon: {
    about: 'Dark and mysterious, for caves and ruins', bpm: [72, 82], keys: [2, 0, 9, 4], scale: 'harmonic', form: 'iABAC', tone: [1, 1], wide: 1.3, out: 1.17, gain: 1.53, space: ['cathedral', 0.42], echo: [0.75, 0.36],
    chords: { i: ['i|i|bII|i'], A: ['i|i|bII|i|i|i|bVI|V', 'i|bVI|iv|V|i|bVI|bII|V', 'i|i|iv|iv|i|i|bII|V'], B: ['iv|i|bII|i|iv|i|V|V', 'bVI|bVI|i|i|bII|bII|V|V'], C: ['bII|i|bII|i|bVI|iv|V|V'] },
    tune: { cells: ['x-----x-', 'x---x---', 'x-------', 'x--x----'], lo: 69, hi: 84, leap: 0.8, busy: 0.4, on: 'AB', ornament: 0.2 },
    parts: [
      { inst: 'oohs', role: 'pad', voices: 3, lo: 50, hi: 69, gain: 0.55, room: 0.7, over: 0.5 }, { inst: 'cello', role: 'drone', lo: 38, tones: [0], every: 2, gain: 0.6, room: 0.4 }, { inst: 'lute', role: 'arp', on: 'ABC', play: '0...2...3...2...|0...2...4..32...', lo: 50, hi: 72, gain: 0.7, pan: -0.3, room: 0.5 },
      { inst: 'celesta', role: 'melody', on: 'A', gain: 0.6, pan: 0.25, room: 0.6, echo: 0.4, mood: [0, 0.75] }, { inst: 'clarinet', role: 'melody', on: 'B', oct: -1, gain: 0.7, room: 0.6 }, { inst: 'tubular', role: 'start', on: 'AB', lo: 62, d: 6, gain: 0.42, room: 0.6 }, { inst: 'pizzicato', role: 'bass', on: 'AB', play: '1.......5.......|1.......1...5...', lo: 38, hi: 55, gain: 0.7, room: 0.4 },
      { inst: 'frame', role: 'drum', on: 'ABC', play: 'X.....x...x.....|X.....x...x..x..', gain: 0.6, room: 0.45, mood: [0.2, 1] }, { inst: 'tremolo', role: 'pad', on: 'ABC', voices: 3, lo: 60, hi: 77, gain: 0.45, room: 0.5, mood: [0.5, 1] }, { inst: 'taiko', role: 'drum', play: { A: 'X.......x.......', B: 'X.....x.X.......', fill: 'X.....x.X..x..xx' }, gain: 0.65, room: 0.5, mood: [0.52, 1] },
      { inst: 'spiccato', role: 'arp', on: 'AB', play: '0.0.0.1.0.0.2.1.', lo: 45, hi: 60, gain: 0.55, room: 0.4, mood: [0.62, 1] }, { inst: 'reverse', role: 'leadin', on: 'AB', d: 3, gain: 0.3, room: 0.4 },
    ],
  },
  folk: {
    about: 'Merry village tune with fiddle and whistle', bpm: [112, 124], keys: [2, 7, 9, 0], scale: 'major', form: 'iAABBC', bars: 8, press: [-20, 2.5], first: 3, tone: [-1, 0.5], wide: 1.7, out: 1.62, gain: 1.2, space: ['room', 0.2],
    chords: { i: ['I|IV|I|V'], A: ['I|IV|I|V|I|IV|V|I', 'I|I|IV|V|I|vi|ii V|I', 'I|bVII|IV|I|I|bVII|V|I'], B: ['IV|I|IV|V|IV|I|V|I', 'vi|IV|I|V|vi|IV|V|I'], C: ['ii|vi|ii|V|ii|vi|IV|V'] },
    tune: { cells: ['x-xxx-xx', 'xxx-xxx-', 'x-x-xxx-', 'xxxxx-x-', 'x-xxx---', 'x-xxxxx-'], cellsB: ['x---x-xx', 'x-xxx-x-', 'x--xx-x-'], lo: 71, hi: 88, busy: 0.5, leap: 0.9, on: 'ABC', ornament: 0.25, grace: 0.45 },
    parts: [
      { inst: 'guitar', role: 'comp', play: 'd---d-u---u-d-u-|d---d-u---u-dudu', voices: 5, lo: 47, hi: 71, strum: 0.022, gain: 0.6, pan: -0.35, room: 0.2, hum: 0.006 }, { inst: 'upright', role: 'bass', play: '1---..5-1---..5-|1---..5-1-5-1-5-', lo: 33, hi: 52, gain: 0.85, room: 0.1 },
      { inst: 'whistle', role: 'melody', on: 'AC', gain: 0.62, pan: 0.1, room: 0.35, legato: 0.88 }, { inst: 'fiddle', role: 'melody', on: 'B', gain: 0.7, pan: 0.2, room: 0.3 }, { inst: 'fiddle', role: 'harmony', on: 'A', late: 1, gain: 0.5, pan: 0.35, room: 0.3 }, { inst: 'whistle', role: 'harmony', on: 'B', late: 1, oct: 1, gain: 0.3, room: 0.35 },
      { inst: 'accordion', role: 'pad', on: 'BC', voices: 3, lo: 57, hi: 74, gain: 0.36, pan: 0.4, room: 0.2 }, { inst: 'frame', role: 'drum', on: 'ABC', play: { A: 'X..xx.x.X..xx.xx', fill: 'X..xx.x.XxxxXrxr' }, gain: 0.62, room: 0.15, mood: [0.15, 1] }, { inst: 'tamb', role: 'drum', on: 'ABC', play: '....x..o....x.oo', gain: 0.5, pan: 0.45, mood: [0.3, 1] },
      { inst: 'clap', role: 'drum', on: 'B', play: '....x.......x...', gain: 0.35, pan: -0.2, mood: [0.45, 1] }, { inst: 'banjo', role: 'arp', on: 'AB', play: '0242024202420253', lo: 60, hi: 79, gain: 0.34, pan: 0.5, room: 0.15, mood: [0.55, 1] },
    ],
  },
  pirate: {
    about: 'Rolling sea shanty', bpm: [164, 184], keys: [2, 9, 4], scale: 'dorian', meter: 3, form: 'iAABBC', bars: 8, press: [-20, 2.5], tone: [2, -0.5], wide: 1.5, out: 1.60, gain: 1.22, space: ['room', 0.24],
    chords: { i: ['i|bVII|i|v'], A: ['i|bVII|i|v|i|bVII|bIII bVII bVII|i', 'i|i|bVII|bVII|bVI|bVII|i|i'], B: ['bIII|bVII|i|v|bIII|bVII|V|i', 'bIII|bVII|i|bVI|bIII|bVII|bVII|i'], C: ['bVI|bVII|i|i|bVI|bVII|V|V'] },
    tune: { cells: ['x---xx', 'x-x-x-', 'x--xx-', 'x---x-', 'x-----'], lo: 69, hi: 86, leap: 1.1, on: 'ABC', busy: 0.3, ornament: 0.3, grace: 0.3 },
    parts: [
      { inst: 'accordion', role: 'melody', gain: 0.6, pan: 0.15, room: 0.25 }, { inst: 'fiddle', role: 'melody', on: 'B', gain: 0.55, pan: -0.25, room: 0.3 }, { inst: 'fiddle', role: 'harmony', on: 'A', late: 1, gain: 0.45, pan: -0.3, room: 0.3 }, { inst: 'oohs', role: 'pad', on: 'BC', voices: 3, lo: 45, hi: 62, gain: 0.55, room: 0.4 },
      { inst: 'steel', role: 'comp', play: '..d-u-|..d-du', voices: 4, lo: 50, hi: 71, strum: 0.02, gain: 0.5, pan: -0.4, room: 0.15 }, { inst: 'upright', role: 'bass', play: '1-----|5-----', lo: 33, hi: 50, gain: 0.85 }, { inst: 'djembe', role: 'drum', on: 'ABC', play: { A: 'X.....|X...x.', fill: 'X.xxxx' }, gain: 0.7, room: 0.15, mood: [0.15, 1] }, { inst: 'tamb', role: 'drum', on: 'ABC', play: '..x.x.', gain: 0.45, pan: 0.4, mood: [0.3, 1] },
      { inst: 'clap', role: 'drum', on: 'B', play: '..x.x.', gain: 0.3, mood: [0.5, 1] }, { inst: 'march', role: 'drum', on: 'AB', play: 'x..x..|x.rx.r', gain: 0.35, room: 0.2, mood: [0.62, 1] },
    ],
  },
  chiptune: {
    about: 'Bright 8-bit arcade', bpm: [138, 152], keys: [0, 2, 7, 9], scale: 'major', form: 'iAABACB', press: [-18, 2.5], tone: [1.5, 1], wide: 1.6, out: 1.53, gain: 1.11, space: ['room', 0.07], echo: [0.75, 0.3],
    chords: { i: ['I|I|IV|V'], A: ['I|V|vi|IV|I|V|IV|V', 'I|bVII|IV|I|I|bVII|IV|V', 'vi|IV|I|V|vi|IV|V|V'], B: ['IV|V|iii|vi|ii|V|I|I', 'IV|V|I|vi|IV|V|I|V'], C: ['vi|vi|IV|IV|ii|ii|V|V'] },
    tune: { cells: ['x.x.x-xx', 'x-xxx.x-', 'xx.xx.x-', 'x-x.xxx-', 'x.xx.x--'], cellsB: ['x--x--x-', 'x---x-x-', 'x-x-x---'], lo: 71, hi: 90, leap: 1.3, busy: 0.6, on: 'ABC', ornament: 0.3 },
    parts: [
      { inst: 'chip', role: 'melody', gain: 0.62, legato: 0.8, echo: 0.3 }, { inst: 'chip2', role: 'harmony', on: 'B', gain: 0.32, pan: 0.3, legato: 0.8 }, { inst: 'chip2', role: 'arp', play: '0123012301230123|0124012401240124', lo: 60, hi: 84, gain: 0.26, pan: -0.35, legato: 0.8 }, { inst: 'chipbass', role: 'bass', play: '1.1.8.1.1.1.8.5.|1.1.8.1.1.8.7.5.', lo: 36, hi: 55, gain: 0.85, legato: 0.8 },
      { inst: 'chip_kick', role: 'drum', play: { i: 'X...X...X...X...', A: 'X...x...X.x.x...', B: 'X...X...X...X.x.', fill: 'X...X...X.X.X.X.' }, gain: 0.8, mood: [0.12, 1] }, { inst: 'chip_snare', role: 'drum', on: 'ABC', play: { A: '....X.......X...', fill: '....X..xX.xxXXXX' }, gain: 0.62, mood: [0.2, 1] }, { inst: 'chip_hat', role: 'drum', on: 'ABC', play: 'x.o.x.o.x.o.x.oo', gain: 0.55, mood: [0.28, 1] },
      { inst: 'chip2', role: 'comp', on: 'B', play: 'x..x..x...x.x...', voices: 2, lo: 60, hi: 76, gain: 0.24, pan: 0.45, legato: 0.6, mood: [0.55, 1] },
    ],
  },
  synthwave: {
    about: 'Neon night drive, eighties synthesisers', bpm: [96, 110], keys: [9, 4, 2, 6], scale: 'minor', form: 'iABACB', press: [-22, 3.5], tone: [-1, 2.5], wide: 1.1, out: 2.34, gain: 0.72, space: ['hall', 0.24], echo: [0.75, 0.38], pump: 0.4,
    chords: { i: ['i|i|bVI|bVII'], A: ['i|bVI|bIII|bVII|i|bVI|iv|V', 'i|i|bVI|bVII|i|i|bIII|bVII', 'iadd9|bVImaj7|bIII|bVII'], B: ['bVI|bVII|i|bIII|bVI|bVII|i|i', 'bVI|bVII|i|v|bVI|bVII|bIII|V'], C: ['iv|iv|bVI|bVI|iv|iv|bVII|V'] },
    tune: { cells: ['x---x-x-', 'x--x--x-', 'x-----xx', 'x---x---'], cellsB: ['x--x--x-', 'x-----x-', 'x--x----'], lo: 69, hi: 86, on: 'AB', ornament: 0.2, busy: 0.6 },
    parts: [
      { inst: 'synthbass', role: 'bass', play: '1.11811.1.11811.|1.11811.1.118178', lo: 33, hi: 50, gain: 0.86, pump: true, cut: [700, 6000] }, { inst: 'pad', role: 'pad', voices: 4, lo: 52, hi: 76, gain: 0.72, room: 0.5, pump: true, over: 0.4 }, { inst: 'pluck', role: 'arp', play: '0.2.3.2.4.3.2.3.|0232423202324235', lo: 60, hi: 86, gain: 0.45, pan: -0.3, room: 0.3, echo: 0.42, cut: [1400, 11000] },
      { inst: 'lead', role: 'melody', gain: 0.55, room: 0.4, echo: 0.4 }, { inst: 'supersaw', role: 'comp', on: 'B', play: 'X-----X-----X---', voices: 4, lo: 55, hi: 77, gain: 0.42, room: 0.35, pump: true, mood: [0.4, 1] }, { inst: 'shimmer', role: 'counter', on: 'AC', lo: 72, hi: 86, gain: 0.4, room: 0.6 },
      { inst: 'kick_808', role: 'drum', play: { i: '................', A: 'X...X...X...X...', C: 'X.......X.......', fill: 'X...X...X.X.X...' }, gain: 0.92, mood: [0.12, 1] }, { inst: 'snare_gate', role: 'drum', on: 'ABC', play: { A: '....X.......X...', fill: '....X.......X.xx' }, gain: 0.72, room: 0.2, mood: [0.2, 1] }, { inst: 'hat', role: 'drum', on: 'ABC', play: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.xxx.', gain: 0.6, pan: 0.25, mood: [0.25, 1] },
      { inst: 'tom', role: 'drum', on: 'ABC', play: { A: '................', fill: '..........5.3.1.' }, lo: 48, gain: 0.7, room: 0.3, mood: [0.3, 1] }, crash({ gain: 0.4 }), { inst: 'rise', role: 'leadin', on: 'AC', d: 6, gain: 0.25, room: 0.2 },
    ],
  },
  lofi: {
    about: 'Dusty, relaxed beats with electric piano', bpm: [74, 84], keys: [5, 3, 10, 1], scale: 'major', swing: [0.25, 0.58], form: 'iABAC', press: [-24, 4], tone: [2, 3.5], wide: 2, out: 2.18, gain: 0.83, space: ['room', 0.16], echo: [0.75, 0.25],
    chords: { i: ['ii9|V13|Imaj9|vi7'], A: ['ii9|V13|Imaj9|VI7b9|ii9|V13|Imaj9|Imaj9', 'IVmaj9|iii7|ii9|Imaj9|IVmaj9|iii7|ii9|V13', 'Imaj9|vi9|ii9|V13|Imaj9|vi9|ii9|V7b9'], B: ['IVmaj9|iv6|iii7|VI7b9|ii9|V13|Imaj9|Imaj9', 'vi9|iii7|IVmaj9|V13'], C: ['IVmaj9|IVmaj9|iii7|vi9|ii9|ii9|V13|V13'] },
    tune: { cells: ['x---..x-', '..x-x---', 'x-x---..', '...xx-x-', 'x-----..'], lo: 67, hi: 82, busy: 0.3, on: 'AB', ornament: 0.2, leap: 0.7 },
    parts: [
      { inst: 'rhodes', role: 'comp', play: 'X-----x---..x---|X-----..x-------', voices: 4, lo: 50, hi: 72, gain: 0.78, strum: 0.012, room: 0.2, hum: 0.012, legato: 1 }, { inst: 'bass', role: 'bass', play: '1---..1-5---..8-|1---..1-..5-7-1-', lo: 29, hi: 48, gain: 0.9, hum: 0.008 }, { inst: ['vibes', 'felt', 'guitar'], role: 'melody', gain: 0.5, room: 0.35, echo: 0.3, hum: 0.014 },
      { inst: 'kick_soft', role: 'drum', play: { A: 'X......x..X.....|X......x..X..x..' }, gain: 0.95, hum: 0.006, mood: [0.1, 1] }, { inst: 'snare_dusty', role: 'drum', play: { A: '....X.......X..o', fill: '....X.......X.xo' }, gain: 0.72, hum: 0.01, mood: [0.15, 1] }, { inst: 'hat_dusty', role: 'drum', play: 'x.o.x.oox.o.x.o.', gain: 0.7, pan: 0.2, hum: 0.01, maybe: 0.06, mood: [0.2, 1] },
      { inst: 'dust', role: 'drone', lo: 60, every: 4, gain: 0.8 }, { inst: 'pad', role: 'pad', on: 'BC', voices: 3, lo: 57, hi: 74, gain: 0.35, room: 0.4 }, { inst: 'shaker', role: 'drum', on: 'BC', play: 'oxoxoxoxoxoxoxox', gain: 0.45, pan: -0.35, mood: [0.45, 1] }, { inst: 'rim', role: 'drum', on: 'B', play: '..x..x....x..x..', gain: 0.3, pan: -0.25, mood: [0.6, 1] },
    ],
  },
  techno: {
    about: 'Driving electronic racing music', bpm: [138, 148], keys: [9, 4, 7, 2], scale: 'minor', form: 'iABCB', bars: 8, bridge: 8, intro: 8, press: [-23, 4], tone: [-1.5, 3], wide: 1.3, out: 2.66, gain: 0.87, space: ['room', 0.14], echo: [0.75, 0.36], pump: 0.62,
    chords: { i: ['i|i|i|i'], A: ['i|i|bVI|bVII|i|i|bVI|v', 'i|i|i|i|bVI|bVI|bVII|bVII', 'i|bVII|bVI|bVII'], B: ['bVI|bVII|i|bIII|bVI|bVII|i|i', 'i|bVI|bIII|bVII|i|bVI|bIII|V'], C: ['bVI|bVI|bVII|bVII|i|i|V|V'] },
    tune: { cells: ['x..x..x.', 'x.xx.x.x', 'x-.x-.x-', 'x..x.x.x'], cellsB: ['x--x--x-', 'x-x--x--', 'x--x-x--'], lo: 69, hi: 86, on: 'BC', busy: 0.7, leap: 1.1, ornament: 0.2 },
    parts: [
      { inst: 'kick_club', role: 'drum', play: { A: 'X...X...X...X...', C: 'X...............|................', fill: 'X...X...X.X.X.XX' }, gain: 1 }, { inst: 'synthbass', role: 'bass', on: 'iAB', play: '..1...1...1...1.|..1..11...1..118', lo: 33, hi: 48, gain: 0.8, pump: true, cut: [600, 7000] }, { inst: 'sub', role: 'bass', on: 'AB', play: '..1-..1-..1-..1-', lo: 28, hi: 43, gain: 0.55, pump: true },
      { inst: 'acid', role: 'riff', on: 'iAC', play: '0.0c.00.3.07.0a.|0.0c.00.7.05.3.0', lo: 45, hi: 70, gain: 0.5, pan: 0.12, echo: 0.18, cut: [900, 9000] }, { inst: 'pluck', role: 'arp', on: 'ABC', play: '0.3.2.4.3.5.4.2.|0324354203243546', lo: 60, hi: 88, gain: 0.42, pan: -0.3, echo: 0.4, room: 0.2, cut: [1500, 12000], pump: true }, { inst: 'supersaw', role: 'melody', gain: 0.52, room: 0.3, echo: 0.3, pump: true }, { inst: 'supersaw', role: 'comp', on: 'B', play: 'X..X..X..X..X.X.', voices: 4, lo: 55, hi: 76, gain: 0.32, pump: true, mood: [0.45, 1] },
      { inst: 'pad', role: 'pad', on: 'BC', voices: 4, lo: 52, hi: 74, gain: 0.5, room: 0.35, pump: true }, { inst: 'hat_open', role: 'drum', on: 'iAB', play: '..X...X...X...X.', gain: 0.62, pan: 0.1, mood: [0.12, 1] }, { inst: 'hat', role: 'drum', on: 'AB', play: 'xoxoxoxoxoxoxoxo', gain: 0.45, pan: -0.25, mood: [0.3, 1] }, { inst: 'clap_club', role: 'drum', on: 'AB', play: { A: '....X.......X...', fill: '....X...X.X.XXXX' }, gain: 0.72, room: 0.2, mood: [0.2, 1] },
      { inst: 'hat', role: 'drum', on: 'B', play: 'x.xxx.xxx.xxx.xx', gain: 0.5, pan: 0.4, mood: [0.55, 1] }, { inst: 'snare_club', role: 'drum', on: 'C', play: { C: '................', fill: 'x.x.x.x.xxxxrrrr' }, gain: 0.5, room: 0.2 }, crash({ on: 'ABC', gain: 0.45 }), { inst: 'rise', role: 'leadin', on: 'iC', d: 8, gain: 0.42, room: 0.2 },
    ],
  },
  horror: {
    about: 'Unease: drones, clusters and things that scrape', bpm: [56, 62], keys: [0, 1, 2], scale: 'phrygian', form: 'iABAC', intro: 2, tone: [0, -1], wide: 1.2, out: 1.19, gain: 1.05, space: ['cathedral', 0.5], echo: [1, 0.4],
    chords: { A: ['i5|i5|i5|i5|bII5|bII5|i5|i5'], B: ['bV5|bV5|i5|i5|bII5|bII5|i5|i5'], C: ['i5|i5|bV5|bV5'] },
    tune: { cells: ['x-------', 'x---x---', '..x---x-', 'x-----x-'], lo: 72, hi: 88, on: 'B', busy: 0.2, leap: 0.6 },
    parts: [
      { inst: 'drone', role: 'drone', lo: 36, tones: [0], every: 2, gain: 0.95, room: 0.3 }, { inst: 'drone', role: 'drone', on: 'BC', lo: 43, tones: [6], every: 4, gain: 0.4, room: 0.4 }, { inst: 'bowed', role: 'event', lo: 60, hi: 84, tones: [0, 1, 6, 7, 11], chance: 0.55, d: 6, gain: 0.6, room: 0.7, pan: -0.4 }, { inst: 'bowed', role: 'event', lo: 66, hi: 88, tones: [1, 6, 8], chance: 0.35, d: 7, gain: 0.4, room: 0.7, pan: 0.45 },
      { inst: 'piano', role: 'event', lo: 29, hi: 41, tones: [0, 1, 6], chance: 0.3, d: 5, gain: 0.8, room: 0.6 }, { inst: 'piano', role: 'event', lo: 84, hi: 98, tones: [1, 6, 11], chance: 0.24, d: 3, gain: 0.35, room: 0.8, echo: 0.5 }, { inst: 'scrape', role: 'event', chance: 0.16, d: 3, gain: 0.55, room: 0.6, pan: 0.5 }, { inst: 'reverse', role: 'event', chance: 0.14, d: 3, gain: 0.4, room: 0.5, pan: -0.5 },
      { inst: 'musicbox', role: 'melody', gain: 0.42, room: 0.7, echo: 0.35, mood: [0, 0.55] }, { inst: 'oohs', role: 'drone', on: 'BC', lo: 60, tones: [0, 1], every: 4, gain: 0.35, room: 0.8 }, { inst: 'tremolo', role: 'drone', on: 'ABC', lo: 72, tones: [0, 1, 6], every: 2, gain: 0.42, room: 0.5, mood: [0.46, 1] }, { inst: 'kick_soft', role: 'drum', on: 'ABC', play: 'X..o............X..o............', gain: 0.75, room: 0.3, mood: [0.52, 1] },
      { inst: 'taiko', role: 'event', chance: 0.4, d: 4, gain: 0.6, room: 0.7, mood: [0.62, 1] }, { inst: 'spiccato', role: 'arp', on: 'ABC', play: '0.0.0.0.0.0.0.0.', lo: 36, hi: 50, gain: 0.5, room: 0.4, mood: [0.75, 1] },
    ],
  },
  jazz: {
    about: 'Smoky club: walking bass, brushes, late-night melody', bpm: [92, 108], keys: [0, 7, 2, 5], scale: 'dorian', swing: [0.5, 0.65], form: 'iABAC', tone: [2, -1.5], wide: 1.9, out: 1.29, gain: 1.3, space: ['room', 0.24],
    chords: { i: ['i6|bVI7|iihdim|V7b9'], A: ['i6|iihdim V7b9|i6|iihdim V7b9|iv7|bVII13|iihdim|V7b9', 'i9|bVI7|iihdim|V7b9|i9|iv7|bVI7 V7b9|i6'], B: ['iv7|bVII13|bIIImaj7|bVImaj7|iihdim|V7b9|i6|V7b9'], C: ['bVImaj7|bVI7|i9|i9|iihdim|V7b9|i6|V7b9'] },
    tune: { cells: ['x-xx-x--', '..xx-xx-', 'x---..xx', 'x-x-.xx-', '.xx-x---'], lo: 65, hi: 82, on: 'ABC', busy: 0.5, leap: 1.2, ornament: 0.35, grace: 0.2 },
    parts: [
      { inst: 'upright', role: 'walk', lo: 31, hi: 50, gain: 0.95, room: 0.12, hum: 0.006 }, { inst: 'ride', role: 'drum', play: 'x.xxx.xx|x.xxx.xo', gain: 0.62, pan: 0.3, room: 0.15, hum: 0.006, mood: [0.1, 1] }, { inst: 'brush', role: 'drum', play: 'x.x.x.x.', gain: 0.7, pan: -0.15, mood: [0, 0.8] }, { inst: 'brush_tap', role: 'drum', on: 'ABC', play: '..x...x.|..x..ox.', gain: 0.55, pan: -0.15, hum: 0.008 }, { inst: 'hat', role: 'drum', on: 'ABC', play: '..x...x.', gain: 0.4, pan: 0.35, mood: [0.2, 1] }, { inst: 'kick_soft', role: 'drum', on: 'ABC', play: 'o...o...|o..xo...', gain: 0.5, mood: [0.35, 1] },
      { inst: 'piano', role: 'comp', play: 'x--...x-|.x--..x.|...x--..|x-..x--.', voices: 4, lo: 52, hi: 72, gain: 0.55, pan: -0.3, room: 0.25, hum: 0.01, strum: 0.006 }, { inst: ['sax', 'muted'], role: 'melody', gain: 0.75, pan: 0.08, room: 0.4, hum: 0.012 }, { inst: 'vibes', role: 'counter', on: 'BC', lo: 64, hi: 79, gain: 0.4, pan: 0.4, room: 0.4 }, { inst: 'strings', role: 'pad', on: 'BC', voices: 3, lo: 57, hi: 74, gain: 0.25, room: 0.5, mood: [0, 0.6] },
    ],
  },
  western: {
    about: 'Dusty frontier: twang, whistle and gallop', bpm: [104, 118], keys: [4, 9, 2], scale: 'minor', form: 'iABACB', press: [-20, 2.5], tone: [-0.5, -2.5], wide: 1.6, out: 1.76, gain: 1.22, space: ['cathedral', 0.24], echo: [0.5, 0.25],
    chords: { i: ['i|i|bVII|i'], A: ['i|i|bVII|bVII|bVI|bVI|V|V', 'i|bIII|bVII|i|i|bIII|bVI|V', 'i|bVII|i|bVII|bVI|bVII|i|i'], B: ['bVI|bVII|i|i|bVI|bVII|bIII|V', 'bIII|bVII|i|bVI|bIII|bVII|V|i'], C: ['iv|i|iv|i|bVI|bVI|V|V'] },
    tune: { cells: ['x-----xx', 'x---x---', 'x--x----', 'x-x-x---', 'x------x'], cellsB: ['x-----x-', 'x---x-x-', 'x--x----'], lo: 64, hi: 81, on: 'ABC', leap: 1.6, busy: 0.4, ornament: 0.2 },
    parts: [
      { inst: 'steel', role: 'comp', play: 'd-..u-dud-..u-du|d-..u-dud---d-du', voices: 5, lo: 45, hi: 69, strum: 0.02, gain: 0.5, pan: -0.35, room: 0.2, hum: 0.008 }, { inst: 'upright', role: 'bass', play: '1-----5-1-----5-', lo: 31, hi: 50, gain: 0.85 }, { inst: 'twang', role: 'melody', on: 'A', gain: 0.8, room: 0.4, echo: 0.3 }, { inst: 'whistling', role: 'melody', on: 'B', oct: 1, gain: 0.55, room: 0.6, echo: 0.3 }, { inst: 'harmonica', role: 'melody', on: 'C', gain: 0.6, room: 0.45 }, { inst: 'twang', role: 'arp', on: 'BC', play: '0-----2-3-----2-', lo: 45, hi: 64, gain: 0.45, pan: 0.35, room: 0.35 },
      { inst: 'march', role: 'drum', on: 'ABC', play: { A: 'x..xx..xx..xx.xx', fill: 'x..xx..xx.xrxrrr' }, gain: 0.4, room: 0.2, mood: [0.22, 1] }, { inst: 'kick_soft', role: 'drum', on: 'ABC', play: 'X.......X.......', gain: 0.75, mood: [0.15, 1] }, { inst: 'tubular', role: 'start', on: 'AB', lo: 64, d: 6, gain: 0.4, room: 0.5 }, { inst: 'oohs', role: 'pad', on: 'BC', voices: 3, lo: 57, hi: 76, gain: 0.42, room: 0.6 }, { inst: 'trumpet', role: 'harmony', on: 'B', gain: 0.45, pan: 0.2, room: 0.5, mood: [0.45, 1] }, { inst: 'strings', role: 'pad', on: 'BC', voices: 4, lo: 55, hi: 76, gain: 0.35, room: 0.5, mood: [0.5, 1] }, { inst: 'timpani', role: 'drum', on: 'AB', play: 'X.......x.......', lo: 40, gain: 0.55, room: 0.4, mood: [0.6, 1] }, { inst: 'whip', role: 'start', on: 'AB', gain: 0.4, room: 0.4, mood: [0.4, 1] },
    ],
  },
  ambient: {
    about: 'Wide, slow and weightless, for space, sea and sky', bpm: [60, 68], keys: [2, 9, 4, 0], scale: 'lydian', form: 'iABAC', first: 7, tone: [-1.5, 2], wide: 1.1, out: 1.12, gain: 0.78, space: ['cathedral', 0.55], echo: [0.75, 0.55],
    chords: { i: ['Imaj9|Imaj9|IVmaj7|IVmaj7'], A: ['Imaj9|Imaj9|II/t|II/t|vi9|vi9|IVmaj7|IVmaj7', 'Imaj9|Imaj9|iii7|iii7|IVmaj9|IVmaj9|vi9|II'], B: ['vi9|vi9|IVmaj9|IVmaj9|Imaj9|Imaj9|II|II'], C: ['IVmaj9|IVmaj9|iii7|iii7|vi9|vi9|II/t|II/t'] },
    tune: { cells: ['x-------', 'x---x---', '..x-----', 'x-----x-'], lo: 74, hi: 91, on: 'AB', busy: 0.15, leap: 1.2 },
    parts: [
      { inst: 'pad', role: 'pad', voices: 4, lo: 50, hi: 74, gain: 0.85, room: 0.5, over: 1 }, { inst: 'shimmer', role: 'pad', on: 'ABC', voices: 3, lo: 67, hi: 88, gain: 0.55, room: 0.7, over: 1.5 }, { inst: 'sub', role: 'drone', lo: 33, tones: [0], every: 2, gain: 0.6 }, { inst: ['celesta', 'vibes', 'felt'], role: 'arp', on: 'AC', play: '0..2..4...5..3..|..4..2..6...3...', lo: 67, hi: 91, gain: 0.5, room: 0.6, echo: 0.6, pan: -0.25, hum: 0.02 }, { inst: 'felt', role: 'melody', gain: 0.6, room: 0.6, echo: 0.45, hum: 0.02 },
      { inst: 'oohs', role: 'counter', on: 'BC', lo: 60, hi: 76, gain: 0.4, room: 0.8 }, { inst: 'pluck', role: 'arp', on: 'ABC', play: '0.2.4.2.0.2.5.2.', lo: 55, hi: 79, gain: 0.35, echo: 0.5, room: 0.4, mood: [0.42, 1], cut: [500, 5000] }, { inst: 'kick_soft', role: 'drum', on: 'ABC', play: 'X.........x.....', gain: 0.6, room: 0.3, mood: [0.55, 1] }, { inst: 'shaker', role: 'drum', on: 'AB', play: '..x...x...x...x.', gain: 0.4, room: 0.3, pan: 0.4, mood: [0.62, 1] }, { inst: 'swell', role: 'leadin', on: 'AC', d: 4, gain: 0.25, room: 0.5 },
    ],
  },
  tribal: {
    about: 'Hand drums, kalimba and wooden flute', bpm: [100, 112], keys: [2, 9, 4], scale: 'dorian', form: 'iABAB', press: [-21, 3], tone: [2, 3.5], wide: 1.9, out: 1.78, gain: 1.08, space: ['room', 0.26], echo: [0.75, 0.25],
    chords: { i: ['i7|i7|i7|i7'], A: ['i7|i7|i7|bVII|i7|i7|bVII|i7', 'i7|i7|IV|i7|i7|i7|bVII|bVII'], B: ['bIII|bVII|i7|i7|bIII|bVII|IV|i7', 'bVI|bVII|i7|i7'] },
    tune: { cells: ['x--x--x-', 'x-x---x-', 'x---x-xx', '..x-x-x-', 'x-xx----'], lo: 69, hi: 86, on: 'AB', busy: 0.5, leap: 0.9, ornament: 0.3, grace: 0.35 },
    parts: [
      { inst: 'djembe', role: 'drum', play: { A: 'X..x..x.X..x.x..|X..x..x.X.x..x.x', fill: 'X.xxX.xxXxXxXXXX' }, gain: 0.95, room: 0.2, hum: 0.005 }, { inst: 'conga', role: 'drum', play: '..x..xx...x..xx.|..x..xx...xx.x.x', gain: 0.6, pan: -0.35, room: 0.2, hum: 0.006 }, { inst: 'conga_low', role: 'drum', on: 'AB', play: 'x.....x.x.....x.', gain: 0.55, pan: -0.2, room: 0.2, mood: [0.2, 1] }, { inst: 'slap', role: 'drum', play: '....x.......x...|....x.......x.xx', gain: 0.55, pan: 0.25, room: 0.25, mood: [0.12, 1] }, { inst: 'shaker', role: 'drum', on: 'AB', play: 'xoxoxoxoxoxoxoxo', gain: 0.62, pan: 0.45, mood: [0.1, 1] },
      { inst: 'log', role: 'bass', play: '1..5..1.1..5..8.', lo: 45, hi: 62, gain: 0.8, room: 0.2 }, { inst: 'kalimba', role: 'arp', play: '0.24.2.40.35.3.5|0.24.2.46.4.2.3.', lo: 62, hi: 84, gain: 0.62, pan: 0.2, room: 0.3, echo: 0.25, hum: 0.005 }, { inst: 'ocarina', role: 'melody', gain: 0.62, room: 0.45, echo: 0.2 }, { inst: 'didgeridoo', role: 'drone', lo: 38, tones: [0], pedal: true, every: 2, gain: 0.55, room: 0.2, mood: [0.2, 1] }, { inst: 'oohs', role: 'comp', on: 'B', play: 'x-----x-........', voices: 3, lo: 50, hi: 67, gain: 0.55, room: 0.4 }, { inst: 'taiko', role: 'drum', on: 'AB', play: 'X.....X.....X...', gain: 0.7, room: 0.3, mood: [0.55, 1] },
    ],
  },
  puzzle: {
    about: 'Light and curious: marimba, plucks and clicks', bpm: [104, 118], keys: [0, 5, 7, 2], scale: 'major', form: 'iABAC', press: [-20, 2.5], tone: [0.5, 2.5], wide: 2, out: 1.57, gain: 1.19, space: ['room', 0.18], echo: [0.75, 0.22],
    chords: { i: ['I|I|IV|V'], A: ['I|vi|ii|V|I|vi|IV|V', 'Iadd9|IVmaj7|Iadd9|V|vi|IV|ii|V', 'I|iii|IV|V|I|iii|ii|V'], B: ['IV|V|iii|vi|ii|V|I|I', 'IVmaj7|I/3|ii7|V|IVmaj7|I/3|ii7|V'], C: ['vi|iii|IV|I|ii|ii|V|V'] },
    tune: { cells: ['x.x.x--.', 'x-.xx-x.', '..x.x.x-', 'x.x--.x.', 'x--.x.x.'], cellsB: ['x---x.x.', 'x-x-x---', 'x--x--..'], lo: 72, hi: 89, on: 'AB', busy: 0.5, leap: 1.2, ornament: 0.2 },
    parts: [
      { inst: 'marimba', role: 'arp', play: '0.2.4.2.0.2.4.2.|0.2.5.2.0.3.5.3.', lo: 55, hi: 77, gain: 0.8, pan: -0.15, room: 0.25 }, { inst: 'pizzicato', role: 'bass', play: '1.....5.1.....5.|1.....5.1...5.3.', lo: 41, hi: 60, gain: 0.85, room: 0.2 }, { inst: 'glock', role: 'melody', on: 'A', gain: 0.4, pan: 0.2, room: 0.4, echo: 0.25 }, { inst: 'clarinet', role: 'melody', on: 'B', oct: -1, gain: 0.6, pan: 0.1, room: 0.35, legato: 0.75 }, { inst: 'pizzicato', role: 'comp', on: 'BC', play: '....x.......x.x.', voices: 3, lo: 60, hi: 76, gain: 0.55, pan: 0.35, room: 0.25 },
      { inst: 'pad', role: 'pad', on: 'BC', voices: 3, lo: 57, hi: 74, gain: 0.35, room: 0.4 }, { inst: 'snap', role: 'drum', on: 'ABC', play: '....x.......x...', gain: 0.6, room: 0.25, mood: [0.1, 1] }, { inst: 'shaker', role: 'drum', on: 'ABC', play: 'x.xox.xox.xox.xo', gain: 0.5, pan: 0.4, mood: [0.22, 1] }, { inst: 'block', role: 'drum', on: 'AB', play: '..x..x....x.....', gain: 0.35, pan: -0.4, room: 0.2, mood: [0.3, 1] }, { inst: 'kick_soft', role: 'drum', on: 'ABC', play: 'X.......X..x....', gain: 0.75, mood: [0.38, 1] }, { inst: 'triangle', role: 'drum', on: 'B', play: 'x.......x.......', gain: 0.3, pan: 0.5, room: 0.3 }, { inst: 'pluck', role: 'arp', on: 'AB', play: '0242353424235342', lo: 60, hi: 84, gain: 0.25, pan: 0.3, echo: 0.3, mood: [0.6, 1] },
    ],
  },
  heavymetal: {
    about: 'Boss fight: heavy guitars and double kick', bpm: [152, 170], keys: [4, 2, 0], scale: 'phrygian', form: 'iAABCB', press: [-27, 5], first: 5, tone: [0, -1.5], wide: 1.2, out: 3.43, gain: 0.84, space: ['room', 0.14], echo: [0.75, 0.22],
    chords: { i: ['i5|i5|i5|bII5'], A: ['i5|i5|bII5|i5|i5|i5|bVI5|bVII5', 'i5|i5|bIII5|bII5|i5|i5|bVI5|bV5', 'i5|bVI5|i5|bVII5|i5|bVI5|bII5|bII5'], B: ['bVI|bVII|i|bIII|bVI|bVII|i|i', 'i|bVI|bIII|bVII|i|bVI|iv|V'], C: ['i5|i5|bII5|bII5|i5|i5|bV5|bV5'] },
    tune: { cells: ['x---x---', 'x-----x-', 'x--x--x-', 'x-x-x---'], lo: 67, hi: 86, on: 'B', leap: 1.4, busy: 0.6, ornament: 0.4 },
    parts: [
      { id: 'l', inst: 'chug', role: 'riff', on: 'iAC', play: { i: '0.000.000.000.00', A: '0.000.00.0.000.0|0.000.00.000.000', C: '0..0..0..0..0.0.' }, lo: 38, gain: 1.25, pan: -0.75 }, { id: 'r', inst: 'chug', role: 'riff', on: 'iAC', play: { i: '0.000.000.000.00', A: '0.000.00.0.000.0|0.000.00.000.000', C: '0..0..0..0..0.0.' }, lo: 38, gain: 1.25, pan: 0.75, hum: 0.007 }, { id: 'l', inst: 'power', role: 'riff', on: 'AC', play: { A: '................|............3-1-', C: '0---------------' }, lo: 38, gain: 1.05, pan: -0.7 }, { id: 'r', inst: 'power', role: 'riff', on: 'AC', play: { A: '................|............3-1-', C: '0---------------' }, lo: 38, gain: 1.05, pan: 0.7, hum: 0.007 },
      { id: 'l', inst: 'power', role: 'riff', on: 'B', play: '0-------0---0---', lo: 38, gain: 1.15, pan: -0.7 }, { id: 'r', inst: 'power', role: 'riff', on: 'B', play: '0-------0---0---', lo: 38, gain: 1.15, pan: 0.7, hum: 0.007 }, { inst: 'bass', role: 'bass', play: { A: '1.111.11.1.111.1', B: '1-1-1-1-1-1-1-1-', C: '1-----------1-1-' }, lo: 26, hi: 40, gain: 0.8 }, { inst: 'shred', role: 'melody', gain: 1.1, room: 0.3, echo: 0.35 }, { inst: 'choir', role: 'pad', on: 'BC', voices: 4, lo: 55, hi: 77, gain: 0.7, room: 0.5, mood: [0.3, 1] }, { inst: 'spiccato', role: 'arp', on: 'AC', play: '0010001000100030', lo: 62, hi: 80, gain: 0.45, room: 0.3, mood: [0.62, 1] },
      { inst: 'kick_metal', role: 'drum', play: { i: 'X...X...X...X...', A: 'X.xxX.x.X.xxX.xx', B: 'X.x.X.x.X.x.X.x.', C: 'X.......X.......', fill: 'xxxxxxxxxxxxxxxx' }, gain: 0.75 }, { inst: 'snare_metal', role: 'drum', on: 'ABC', play: { A: '....X.......X...', C: '........X.......', fill: '....X.X.X.XXXXXX' }, gain: 0.82, room: 0.2 }, { inst: 'hat', role: 'drum', on: 'A', play: 'x.x.x.x.x.x.x.x.', gain: 0.6, pan: 0.3 }, { inst: 'ride', role: 'drum', on: 'B', play: 'x.x.x.x.x.x.x.x.', gain: 0.7, pan: 0.3 }, { inst: 'crash', role: 'drum', on: 'iABC', play: { A: 'X...............|................|X...............|................', C: 'X...............', i: 'X...............|................' }, gain: 0.55, pan: -0.3, room: 0.2 }, { inst: 'tom', role: 'drum', on: 'ABC', play: { A: '................', fill: '......5.5.3.3.1.' }, lo: 45, gain: 0.7, room: 0.2 },
    ],
  },
  calm: {
    about: 'Tender piano and strings', bpm: [70, 82], keys: [0, 7, 5, 2], scale: 'major', form: 'iABAC', tone: [3, -2], wide: 1.6, out: 1.15, gain: 1.6, space: ['hall', 0.36],
    chords: { i: ['Iadd9|IVmaj7|Iadd9|V'], A: ['I|V/3|vi|iii|IV|I/3|ii|V', 'Iadd9|V/3|vi|IVmaj7|I/3|IV|ii|Vsus4 V', 'vi|IV|I|V/3|vi|IV|Vsus4|V'], B: ['IV|V|iii|vi|IV|V|I|I', 'IVmaj7|I/3|ii|vi|IVmaj7|I/3|Vsus4|V'], C: ['vi|iii|IV|I|iv|I|V|V', 'bVI|bVII|I|I|bVI|bVII|Vsus4|V'] },
    tune: { cells: ['x---x-x-', 'x-----x-', 'x---x---', 'x--x----', '..x-x-x-'], lo: 69, hi: 86, on: 'ABC', busy: 0.3, leap: 1.1, ornament: 0.25 },
    parts: [
      { inst: 'felt', role: 'arp', play: '0-2-4-2-5-4-2-4-|0-2-4-2-6-4-2-4-', lo: 48, hi: 76, gain: 0.75, room: 0.4, hum: 0.01, legato: 2 }, { inst: 'felt', role: 'bass', play: '1---------------', lo: 36, hi: 48, gain: 0.7, room: 0.35, legato: 1 }, { inst: 'piano', role: 'melody', on: 'A', gain: 0.68, room: 0.45, hum: 0.012 }, { inst: 'cello', role: 'melody', on: 'B', oct: -1, gain: 0.8, room: 0.5 }, { inst: 'flute', role: 'melody', on: 'C', gain: 0.55, room: 0.5 }, { inst: 'strings', role: 'pad', on: 'ABC', voices: 4, lo: 52, hi: 76, gain: 0.5, room: 0.6, over: 0.4 }, { inst: 'piano', role: 'harmony', on: 'A', late: 1, gain: 0.4, room: 0.45, hum: 0.012 },
      { inst: 'harp', role: 'arp', on: 'BC', play: '0.2.4.5.7.5.4.2.', lo: 55, hi: 88, gain: 0.4, pan: 0.35, room: 0.5 }, { inst: 'horn', role: 'counter', on: 'BC', lo: 50, hi: 67, gain: 0.42, room: 0.55, mood: [0.35, 1] }, { inst: 'shaker', role: 'drum', on: 'BC', play: 'o.x.o.x.o.x.o.x.', gain: 0.35, pan: 0.4, mood: [0.5, 1] }, { inst: 'kick_soft', role: 'drum', on: 'BC', play: 'X.......x.......', gain: 0.6, room: 0.2, mood: [0.45, 1] }, { inst: 'swell', role: 'leadin', on: 'AC', d: 4, gain: 0.25, room: 0.4 },
    ],
  },
  funk: {
    about: 'Party groove with bass and brass stabs', bpm: [106, 116], keys: [4, 9, 2, 7], scale: 'mixolydian', swing: [0.25, 0.54], form: 'iABAC', press: [-22, 3], tone: [0.5, 1], wide: 1.4, out: 2.26, gain: 1.06, space: ['room', 0.14],
    chords: { i: ['I7|I7|I7|I7'], A: ['I7|I7|IV9|I7|I7|I7|IV9|V7sus4', 'I7|bVII|IV|I7|I7|bVII|IV|I7'], B: ['IV9|IV9|I7|I7|IV9|IV9|V7sus4|V7#9', 'vi7|ii9|V13|I7'], C: ['bVI|bVII|I7|I7|bVI|bVII|V7sus4|V7sus4'] },
    tune: { cells: ['x.x.x-.x', '..xx.xx-', 'x-.xx.x-', '.xx.x---', 'x.xx.x..'], lo: 67, hi: 84, on: 'ABC', busy: 0.6, leap: 1.2, ornament: 0.3 },
    parts: [
      { inst: 'bass', role: 'bass', play: '1..1..8.7.5...11|1..1..8.7.5.3.5.', lo: 28, hi: 48, gain: 1, legato: 0.75, hum: 0.004 }, { inst: 'clean', role: 'comp', play: '..d..u.d..d..u..|..d..u.d.du..d..', voices: 4, lo: 57, hi: 76, strum: 0.014, gain: 0.62, pan: -0.4, legato: 0.5, room: 0.08 }, { inst: 'scratch', role: 'comp', play: 'dudu.udu.dud.udu', voices: 3, lo: 55, hi: 72, strum: 0.008, gain: 0.32, pan: -0.4, mood: [0.1, 1] }, { inst: 'rhodes', role: 'comp', on: 'BC', play: 'x-----x---......', voices: 4, lo: 53, hi: 74, gain: 0.5, pan: 0.3 }, { inst: 'brass', role: 'comp', on: 'AB', play: { A: '................|..............x.', B: 'X..x......X.....|X..x....x.x.x...' }, voices: 4, lo: 55, hi: 76, gain: 0.6, room: 0.2, legato: 0.6, mood: [0.3, 1] }, { inst: 'sax', role: 'melody', gain: 0.62, room: 0.25, legato: 0.85 }, { inst: 'trumpet', role: 'harmony', on: 'B', oct: 0, gain: 0.45, room: 0.25, legato: 0.8, mood: [0.45, 1] },
      { inst: 'kick', role: 'drum', play: { A: 'X..x..x...X..x..', B: 'X...X...X...X...', fill: 'X..x..x.X.X.X...' }, gain: 0.95 }, { inst: 'snare', role: 'drum', play: { A: '....X..o.o..X..o', fill: '....X..o.oxxXxXX' }, gain: 0.75, room: 0.12 }, { inst: 'hat', role: 'drum', play: 'xoxoxoxoxoxoxoxo', gain: 0.62, pan: 0.25 }, { inst: 'hat_open', role: 'drum', on: 'ABC', play: '..............x.', gain: 0.45, pan: 0.25 }, { inst: 'clap', role: 'drum', on: 'BC', play: '....x.......x...', gain: 0.5, room: 0.2, mood: [0.35, 1] }, { inst: 'cowbell', role: 'drum', on: 'BC', play: 'x...x...x...x...', gain: 0.35, pan: -0.4, mood: [0.45, 1] }, { inst: 'conga', role: 'drum', on: 'ABC', play: '..x..xx...x..xx.', gain: 0.35, pan: -0.45, mood: [0.55, 1] }, crash({ gain: 0.4 }),
    ],
  },
  eastern: {
    about: 'Koto, flute and temple drums', bpm: [80, 94], keys: [2, 9, 4], scale: 'hirajoshi', form: 'iABAC', first: 2, tone: [0.5, -1.5], wide: 1.8, out: 1.35, gain: 1.55, space: ['hall', 0.3], echo: [0.75, 0.3],
    chords: { i: ['i5|i5|bVI|v5'], A: ['i5|i5|bVI|v5|i5|i5|bVI|v5', 'i5|bVI|i5|v5|i5|bVI|v5|i5'], B: ['bVI|bVI|i5|i5|bVI|bVI|v5|v5', 'iv|i5|bVI|v5'], C: ['i5|v5|bVI|bVI|i5|v5|v5|v5'] },
    tune: { cells: ['x-----xx', 'x---x---', 'x--x----', 'x-xx----', 'x-------'], lo: 69, hi: 88, on: 'ABC', busy: 0.3, leap: 1, ornament: 0.2, grace: 0.6 },
    parts: [
      { inst: 'koto', role: 'arp', play: '0..1..2.3..2..1.|0.123...4.3.2.1.', lo: 50, hi: 81, gain: 0.8, pan: -0.25, room: 0.35, hum: 0.01 }, { inst: 'bamboo', role: 'melody', on: 'AC', gain: 0.72, room: 0.5, echo: 0.2 }, { inst: 'koto', role: 'melody', on: 'B', gain: 0.7, pan: 0.2, room: 0.4 }, { inst: 'cello', role: 'drone', lo: 38, tones: [0, 7], every: 2, gain: 0.45, room: 0.4 }, { inst: 'taiko', role: 'drum', on: 'ABC', play: { A: 'X.......x...x...', B: 'X..x..x.X.......', fill: 'X...x...x.x.xxxx' }, gain: 0.75, room: 0.4, mood: [0.18, 1] }, { inst: 'taiko_small', role: 'drum', on: 'ABC', play: '....x.x.....x.xx', gain: 0.5, pan: 0.3, room: 0.35, mood: [0.45, 1] }, { inst: 'block', role: 'drum', on: 'AB', play: '....x.......x...', gain: 0.35, pan: 0.4, room: 0.35, mood: [0.1, 1] },
      { inst: 'gong', role: 'start', on: 'AB', first: 2, gain: 0.45, room: 0.4 }, { inst: 'strings', role: 'pad', on: 'BC', voices: 3, lo: 55, hi: 76, gain: 0.4, room: 0.5, mood: [0.35, 1] }, { inst: 'spiccato', role: 'arp', on: 'AB', play: '0.00..0.0.00..1.', lo: 50, hi: 64, gain: 0.5, room: 0.3, mood: [0.6, 1] },
    ],
  },
  winter: {
    about: 'Snow and starlight: celesta, sleigh bells, strings', bpm: [100, 116], keys: [0, 5, 10, 7], scale: 'major', form: 'iABAC', tone: [1, -1], wide: 1.6, out: 1.24, gain: 1.62, space: ['hall', 0.34], echo: [0.5, 0.2],
    chords: { i: ['I|IV/t|I|V'], A: ['I|IV|I|V|I|IV|V|I', 'I|vi|IV|V|I|vi|ii|V', 'I|V/3|vi|I/5|IV|I/3|ii|V'], B: ['IV|iv|I|vi|ii|V|I|I', 'vi|iii|IV|I|ii|V7|I|I'], C: ['bVI|bVII|I|I|bVI|bVII|V|V'] },
    tune: { cells: ['x-x-x-x-', 'x---x-x-', 'x--xx-x-', 'x-x-x---'], cellsB: ['x---x---', 'x---x-x-', 'x-----x-'], lo: 72, hi: 88, on: 'ABC', busy: 0.4, leap: 1.1, ornament: 0.25 },
    parts: [
      { inst: 'celesta', role: 'melody', on: 'A', gain: 0.65, room: 0.45, echo: 0.2 }, { inst: 'flute', role: 'melody', on: 'C', gain: 0.55, room: 0.5 }, { inst: 'strings', role: 'melody', on: 'B', gain: 0.55, room: 0.5 }, { inst: 'glock', role: 'harmony', on: 'AB', late: 1, gain: 0.3, room: 0.5 }, { inst: 'pizzicato', role: 'arp', play: '0...2...4...2...|0...3...5...3...', lo: 52, hi: 74, gain: 0.7, pan: -0.25, room: 0.35 }, { inst: 'cello', role: 'bass', on: 'ABC', play: '1-------5-------', lo: 36, hi: 52, gain: 0.55, room: 0.35 }, { inst: 'harp', role: 'arp', on: 'ABC', play: '0.2.4.5.7.5.4.2.', lo: 55, hi: 88, gain: 0.42, pan: 0.35, room: 0.45 },
      { inst: 'bells', role: 'drum', play: 'x.o.x.o.x.o.x.o.', gain: 0.6, pan: 0.2, room: 0.3 }, { inst: 'oohs', role: 'pad', on: 'BC', voices: 4, lo: 55, hi: 76, gain: 0.42, room: 0.6 }, { inst: 'strings', role: 'pad', on: 'ABC', voices: 4, lo: 52, hi: 74, gain: 0.4, room: 0.5 }, { inst: 'horn', role: 'counter', on: 'BC', lo: 50, hi: 67, gain: 0.45, room: 0.5, mood: [0.4, 1] }, { inst: 'march', role: 'drum', on: 'AB', play: 'x...x.x.x...x.xr', gain: 0.35, room: 0.3, mood: [0.5, 1] }, { inst: 'timpani', role: 'drum', on: 'B', play: 'X.......x...x...', lo: 41, gain: 0.5, room: 0.35, mood: [0.55, 1] }, { inst: 'swell', role: 'leadin', on: 'AC', d: 4, gain: 0.3, room: 0.4 },
    ],
  },
}
/** Drums that join a library track when the action rises: for orchestras, for electronic and pop music, for chip music. */
const over = (parts: PartDef[]): Style => ({ about: '', bpm: [100, 100], keys: [0], form: 'AB', space: ['room', 0.2], gain: 0.55, chords: { A: ['I5'], B: ['I5'] }, parts })
export const OVERLAY: Record<string, Style> = {
  war: over([
    { inst: 'taiko', role: 'drum', play: { A: 'X.....x.x.....x.|X.....x.x..x..x.', B: 'X..x..x.X..x..x.|X..x..x.X.x.xxxx' }, gain: 0.8, room: 0.3, mood: [0.62, 1] }, { inst: 'kick_soft', role: 'drum', play: 'X.......X.......', gain: 0.8, mood: [0.62, 1] }, { inst: 'shaker', role: 'drum', play: 'x.o.x.o.x.o.x.o.', gain: 0.7, pan: 0.35, mood: [0.6, 1] },
    { inst: 'taiko_small', role: 'drum', play: '....x..x....x...|....x..x....x.xx', gain: 0.6, pan: -0.3, room: 0.3, mood: [0.78, 1] }, { inst: 'march', role: 'drum', play: { A: '....x.......x..r', B: 'x.xxx.xxx.xxx.xr' }, gain: 0.45, pan: 0.15, room: 0.25, mood: [0.86, 1] },
  ]),
  beat: over([
    { inst: 'kick_club', role: 'drum', play: 'X...X...X...X...', gain: 0.8, mood: [0.62, 1] }, { inst: 'hat', role: 'drum', play: 'x.o.x.o.x.o.x.oo', gain: 0.6, pan: 0.3, mood: [0.6, 1] }, { inst: 'clap_club', role: 'drum', play: { A: '....X.......X...', B: '....X.......X..x' }, gain: 0.5, room: 0.2, mood: [0.72, 1] },
    { inst: 'hat_open', role: 'drum', play: '..X...X...X...X.', gain: 0.45, pan: -0.2, mood: [0.82, 1] }, { inst: 'shaker', role: 'drum', play: 'xoxoxoxoxoxoxoxo', gain: 0.5, pan: 0.45, mood: [0.86, 1] },
  ]),
  chip: over([
    { inst: 'chip_kick', role: 'drum', play: { A: 'X...X...X...X...', B: 'X...X...X.X.X.X.' }, gain: 0.8, mood: [0.62, 1] }, { inst: 'chip_hat', role: 'drum', play: 'x.o.x.o.x.o.x.oo', gain: 0.6, mood: [0.6, 1] }, { inst: 'chip_snare', role: 'drum', play: { A: '....X.......X...', B: '....X.......X.xx' }, gain: 0.6, mood: [0.78, 1] },
  ]),
}
/** Other words for the styles. */
export const STYLE_ALSO: Record<string, string> = {
  adventure: 'orchestral', fantasy: 'orchestral', heroic: 'orchestral', epic: 'battle', war: 'battle', combat: 'battle', action: 'battle', dark: 'dungeon', mystery: 'dungeon', cave: 'dungeon', crypt: 'dungeon', village: 'folk', town: 'folk', tavern: 'folk', farm: 'folk', medieval: 'folk', sea: 'pirate', shanty: 'pirate', '8bit': 'chiptune', retro: 'chiptune', arcade: 'chiptune', neon: 'synthwave', cyberpunk: 'synthwave', retrowave: 'synthwave',
  chill: 'lofi', relax: 'lofi', cozy: 'lofi', cosy: 'lofi', racing: 'techno', edm: 'techno', trance: 'techno', electronic: 'techno', race: 'techno', scary: 'horror', creepy: 'horror', suspense: 'horror', noir: 'jazz', detective: 'jazz', cowboy: 'western', desert: 'western', space: 'ambient', scifi: 'ambient', underwater: 'ambient', dream: 'ambient', jungle: 'tribal', africa: 'tribal', island: 'tribal', playful: 'puzzle', cute: 'puzzle', casual: 'puzzle', boss: 'heavymetal', rock: 'heavymetal', metal: 'heavymetal', sad: 'calm', emotional: 'calm', piano: 'calm', peaceful: 'calm', party: 'funk', disco: 'funk', japan: 'eastern', ninja: 'eastern', samurai: 'eastern', asian: 'eastern', christmas: 'winter', snow: 'winter', holiday: 'winter',
}
