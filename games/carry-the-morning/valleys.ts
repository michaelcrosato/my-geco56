// The valleys, seen from above: one letter is a metre of the tray, the first line is the far edge.
//   .  a field under snow     #  hedge     T  fir     H  house, wakes when the sun rolls past its door
//   o  pond                   =  thin ice, breaks a moment after it was warmed, freezes again
//   I  a wall of ice, melts when leaned on     S  here the sun begins     G  the bowl of the east     c  a cat
import { t } from 'geco'

export interface Valley { id: string; name: string; map: string[]; rooster: number; hint?: string; wind?: number }

export const VALLEYS: Valley[] = [
  { id: 'dell', name: t`Little Dell` /* a valley */, rooster: 26, hint: t`Tip the tray: the sun rolls. Roll it past every door.`, map: [
    'S...#....H..',
    '....#.......',
    '..T.#..##...',
    'H.......#..H',
    '........#...',
    '..##........',
    '..H#....T..G',
    '............'] },
  { id: 'pond', name: t`Mill Pond` /* a valley */, rooster: 32, hint: t`Water puts the sun out. It comes back at the last door it woke.`, map: [
    'S....#..H...',
    '.....#......',
    '..H..#..oo..',
    '........oo..',
    '..oo........',
    '..oo...##..H',
    '.......H#...',
    '....T......G'] },
  { id: 'frostgate', name: t`Frostgate` /* a valley */, rooster: 34, hint: t`Ice melts where the sun leans on it.`, map: [
    'S..I...H#..H',
    '...#....#...',
    '##H#....I...',
    '...#.oo.#...',
    '...I.oo.#I##',
    '.#######....',
    '.....I..H...',
    'H....#.....G'] },
  { id: 'thinice', name: t`Thin Ice Lane` /* a valley */, rooster: 52, hint: t`Thin ice holds for a moment. Do not stop on it.`, map: [
    'S..==...#..H',
    '...oo...=...',
    'H..oo.T.#...',
    '...oo...####',
    '#==###......',
    '.....#..oo..',
    '..H..=..oo.H',
    '.....#..H..G'] },
  { id: 'cats', name: t`Cats' Corner` /* a valley where cats live */, rooster: 34, hint: t`Cats love what is warm, and hate water.`, map: [
    'S...#...H...',
    '....#.......',
    '.H..=..oo...',
    '....#..oo.c.',
    '##=##.......',
    '.......###=#',
    'H.c.........',
    '......H...#G'] },
  { id: 'weathercock', name: t`Weathercock Hill` /* a valley */, rooster: 36, wind: 7, hint: t`Watch the weathercock: it turns before the wind comes.`, map: [
    'S....oo...H.',
    '.....oo.....',
    '..H.....T...',
    '.....oo.....',
    '##...oo..o..',
    'H..T.....o.H',
    '.........o..',
    '...oo..H...G'] },
  { id: 'long-night', name: t`The Long Night` /* a valley */, rooster: 44, wind: 9, map: [
    'S..#H...I..H',
    '...#..o.#...',
    '.=##..o.#=##',
    '....=.o.....',
    'H.#.#...T.c.',
    '..#.####....',
    '..I....I..oo',
    'o.#.H..#H..G'] },
  { id: 'morning-town', name: t`Morning Town` /* the last valley */, rooster: 80, wind: 8, map: [
    'S.H#..=..H#H',
    '...I.#o#..I.',
    '#=##.#o#.##.',
    '..H..=...c..',
    'oo.T.##I##..',
    'oo.c.#..H...',
    '.....=..##=#',
    'H.o..#H.o..G'] },
]

/** Small trays for the small carries: one thing each. */
export const TRIALS: Record<string, Valley> = {
  street: { id: 'street', name: '', rooster: 10, map: ['H.H.H.H', '.......', 'S......', '.......', '.H.H.H.'] },
  bowl: { id: 'bowl', name: '', rooster: 8, map: ['S..##..', '.o..#..', '....o..', '##.....', '##.o..G'] },
  ice: { id: 'ice', name: '', rooster: 8, map: ['ooooooo', 'S.=.=.G', 'ooooooo'] },
  gate: { id: 'gate', name: '', rooster: 10, map: ['######.', 'S..I.I.', '######G'] },
  storm: { id: 'storm', name: '', rooster: 12, wind: 3, map: ['ooooooo', 'o.....o', 'o..S..o', 'o.....o', 'ooooooo'] },
  field: { id: 'field', name: '', rooster: 60, map: ['S.........', '..T....o..', '......T...', '..o.......', '....T.....', '........o.'] },
}
