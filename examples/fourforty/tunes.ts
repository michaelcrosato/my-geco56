// Three tunes that need no more than five notes. A bar has eight eighths: a digit is the string, counted from the left, '-' lets it ring, '.' is a rest.
// Under each half bar stands the step of the scale on which the orchestra builds its chord.
export interface Tune {
  /** Metres a second: they make the tempo. */ speed: number; /** Semitones over A of the seven steps. */ scale: number[]
  /** Who plays the tune along, once there are notes enough in a row. */ lead: string; /** Chords are held, not struck. */ soft?: boolean
  /** How much stands on the other strings, 0 to 1. */ busy: number; bars: string[]; chords: string[]
}
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 11]

export const TUNES: Record<string, Tune> = {
  // The Largo from Antonín Dvořák's symphony From the New World
  adagio: {
    speed: 9, scale: MAJOR, lead: 'clarinet', soft: true, busy: 0.3,
    bars: ['3--55---', '3--21---', '2--35--3', '2-------', '3--55---', '3--21---', '2--32--1', '1-------', '3--55---', '3--21---', '2--35--3', '2-------', '3--55---', '3--21---', '2--32--1', '1-------'],
    chords: ['11', '16', '51', '55', '11', '46', '25', '11', '11', '16', '51', '55', '11', '46', '25', '11'],
  },
  // The Ode to Joy from Ludwig van Beethoven's ninth symphony
  allegro: {
    speed: 11, scale: MAJOR, lead: 'strings', busy: 0.6,
    bars: ['3-3-4-5-', '5-4-3-2-', '1-1-2-3-', '3--22---', '3-3-4-5-', '5-4-3-2-', '1-1-2-3-', '2--11---', '2-2-3-1-', '2-343-1-', '2-343-2-', '1-2-.---', '3-3-4-5-', '5-4-3-2-', '1-1-2-3-', '2--11---'],
    chords: ['11', '55', '11', '15', '11', '55', '11', '51', '51', '51', '53', '65', '11', '55', '11', '51'],
  },
  // After the beginning of his fifth
  presto: {
    speed: 12.5, scale: MINOR, lead: 'horn', busy: 0.85,
    bars: ['.5553---', '.4442---', '.5553---', '.4442---', '.3331---', '.4442---', '.5543-1-', '2-------', '.5553---', '.4442---', '.5543-3-', '.5543-1-', '.3332---', '.4443---', '.5543-2-', '1-------'],
    chords: ['11', '55', '11', '55', '11', '55', '11', '55', '11', '55', '11', '41', '15', '51', '15', '11'],
  },
}
