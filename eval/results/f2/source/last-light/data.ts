// Numbers, map and everything that can be read. Columns and rows count from 0, one cell is 1.8 m.
export const MAP = `
############################
#.....#........#......#....#
#..G..#........#......#....#
#.....+...Y....+..D...+..K.#
#.....#........#......#....#
#.....#........#......######
##########+########+########
#................#.........#
#.############+#.#...W.....#
#.#....#.......#.+.........#
#.#.L..#.......#.#.........#
#.+....#...M...#.###########
#.#....#.......#.#....#
#.######.......+.+.R..#
#.#....###+##+##.#....#
#.+.B..#....#S.#.######
#.#....#..C.#..#.#
#.###########+##.#
#................#
####+###+#######+#
#....#.....#.....#
#.I..#..T..#..P..#
#....#.....#.....#
##################`

/** Middle of each room, by its letter. */
export const ROOM: Record<string, [number, number]> = {
  G: [3, 3], Y: [10, 3], D: [18, 3], K: [25, 2], W: [21, 9], L: [4, 10], M: [11, 11], B: [4, 15], C: [9, 16], S: [13, 15], R: [19, 13], I: [3, 21], T: [8, 21], P: [14, 21],
}

export const N = {
  walk: 2.7, sprint: 4.5, torch: 165, power: 0.55,
  listener: { hp: 170, damage: 34, speed: 4.3 },
  moth: { hp: 110, damage: 26, speed: 4.9, sight: 19 },
  still: { hp: 42, damage: 28, speed: 3.3, range: 11, light: 15 },
  gun: { damage: 60, loaded: 4 },
  flare: 24, fire: 80,
}

/** Where small things lie: [column, row] with fractions; what stands there carries them. */
export const LOOT = {
  battery: [[0.3, 22.0], [4.8, 15.8], [12.95, 9.45], [16, 11.4], [13.6, 15.7], [9.35, 9.5], [18.15, 11.35], [18, 7], [1.3, 0.4], [20.4, 4.6], [9.0, 19.3]],
  bottle: [[4.2, 15.2], [3.2, 15.2], [10.6, 10.7], [9, 12.0], [13, 12.35], [13.4, 16.4], [1.3, 9.8], [16, 17.2], [14.6, 7.4], [12.6, 4.2], [20.1, 14.65]],
  flare: [[9.5, 20.45], [25.9, 8.4], [13.7, 1.4], [1.2, 5.6], [17.3, 4.4]],
  medkit: [[2.6, 21.1], [8.4, 15.3], [18.2, 9.9], [21.1, 3.2]],
  ammo: [[13.6, 14.9], [18.0, 11.5], [4.95, 12.1], [16.4, 2.6]],
}

export type Sheet = { id: string; at?: number[]; rot?: number; title: string; text: string; by?: string; date?: string; look?: 'note' | 'letter' | 'report' | 'screen'; stamp?: string; stained?: boolean }
export const PAPERS: Sheet[] = [
  { id: 'chart', at: [1.8, 19.4], title: 'Patient: Vik', look: 'report', by: 'Dr Y. Karim', date: '13 February',
    text: 'Station electrician. Fell from the radio mast in the dark. Concussion, two ribs. I am keeping Vik asleep, because Vik would go and look.\n\nIf you wake and I am not here: *it hears you*. It is blind, and it hears everything. Go slowly. Go low. If it comes close, throw something and let it chase the noise.' },
  { id: 'fuse', at: [15, 20.2], title: 'Taped to the generator', by: 'Jonas', date: '15 February',
    text: 'Took the *main fuse* for the heater in the bunkroom. Better to be dark than frozen.\n\nIf you put it back, the generator will wake up everything that can hear. *Know where you will hide* before you pull the lever.' },
  { id: 'petra', at: [4.5, 15.5], title: 'Petra, driller', look: 'letter', by: 'P.', date: '29 January',
    text: '562 metres. We were through the ice and there was no rock. The drill simply fell.\n\nMarit put a microphone down the hole and we all listened. It was humming. When she laughed, *it laughed*. When she switched the lamp off, it stopped.\n\nNothing down there has ever seen light. I do not think it knew it was dark.' },
  { id: 'sun', at: [12.65, 9.9], title: 'Kitchen calendar', look: 'report',
    text: 'LAST SUNSET: *24 October*\nNEXT SUNRISE: *17 February*, 11:52\n\n116 days. Waffles when it is over.\n\n(Somebody has crossed off every day up to yesterday.)' },
  { id: 'gun', at: [10.7, 10.6], title: 'For whoever comes next', by: 'Anders', date: '16 February',
    text: 'The bear gun. Four rounds in it, a few more in the station if you look.\n\nOne shot breaks the ones that stand still. It only teaches the others where you are.' },
  { id: 'safe', at: [4.65, 10.4], title: 'Station leader’s log', by: 'Anders Lie', date: '10 February',
    text: 'Changed the safe again. *The day we last saw the sun*, day and month. Nobody here will forget that one.\n\nI no longer think there are three of them. I think it is one thing, learning. First it learned to *listen*. Then to *look*. Then to *stand* the way we stand.\n\nI keep asking myself what comes after that.' },
  { id: 'stills', at: [7, 18.44, 1.5], rot: Math.PI, title: 'HOW TO WALK PAST THEM', look: 'report', by: 'Dr Y. Karim',
    text: 'They were our friends, so please do not run.\n\n1. They cannot move while *light falls on them and you are looking*.\n2. A torch will do. So will a flare on the floor.\n3. The cold kept them slow. If the heating ever comes back, *count them*.' },
  { id: 'moth', at: [18.3, 9.6], title: 'Greenhouse log', by: 'Petra', date: '11 February',
    text: 'It came in on Tuesday and it has not left the lamps. I call it the *Moth*. It does not care about me at all, as long as my torch is off.\n\nThe yard door has no power because the lamps are eating the whole circuit. The breaker is on the *far wall*. But if I throw it, the Moth will want another light, and I am holding one.\n\nA flare might do. *It will always choose the brighter thing.*' },
  { id: 'radio', at: [19.65, 13.0], title: 'Radio log', look: 'report', by: 'Jonas Berg', date: '4 February',
    text: '02:10. M. Solheim on the intercom from the core lab. Asks me to open the door. Says she is cold.\n02:14. Asks again. *Same words. Same breath in the same place.*\n02:20. I went to the cold store and looked.\n02:31. I have cut the intercom to my cabin.' },
  { id: 'tag', at: [9.5, 15.2], title: 'A tag, tied to the wrist', by: 'Dr Y. Karim', date: '2 February', stamp: 'DECEASED',
    text: '*Marit Solheim*, glaciologist, 34.\n\nFound standing at the borehole at 09:40, without a lamp. Dead about six hours.\n\nShe was still talking when we reached her. Her mouth was not moving.' },
  { id: 'anders', at: [16.9, 3.4], title: 'The last page', by: 'Anders Lie', date: '16 February', stained: true,
    text: 'I locked it in the core lab. It has been asking me to open the door for two weeks, in her voice. *Marit is in the cold store.* I carried her there myself.\n\nIt has never been near a real fire. The drilling fluid is kerosene: open the valve, let it run down the hole, and *drop a light after it*. Then you have *little more than a minute* before the tanks go.\n\nHave the snowcat ready first. I did not.' },
  { id: 'garage', at: [4.75, 5.6], title: 'Snowcat, before driving', look: 'report', by: 'Petra',
    text: 'Battery, fuel, key. In any order. It will start even at minus forty if you are polite.\n\nHeadlights are 2 x 100 watt. *Do not switch them on in the yard* while the Moth is about.' },
]

export const ENDINGS: Record<string, { title: string; hint: string }> = {
  headlights: { title: 'Headlights', hint: 'Leave while you can.' },
  company: { title: 'Company', hint: 'Do as she asks.' },
  last: { title: 'Last Light', hint: 'Stay with the fire.' },
  first: { title: 'First Light', hint: 'Burn it, and be gone.' },
}

export const TIPS = {
  listener: 'It is blind. Creep, stand still, or throw a bottle and let it follow the noise.',
  moth: 'It hunts light. Switch your torch off, or throw a flare and go the other way.',
  still: 'They only move when no light falls on them. Keep your torch on them and walk backwards.',
}
