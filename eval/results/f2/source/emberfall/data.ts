// Every number and place of Emberfall. +Z is the way from the hearth to the guardian; +X is on the left of the picture.
export type P2 = [number, number]
export const SIZE = 290
export const COL = { ember: '#ff8a2a', gold: '#ffc861', ash: '#8b8e99', stone: '#8f8a86', dark: '#4a474d', blood: '#ff4a36', cold: '#8fb6d8' }

export const AT = {
  hearth: [0, -112] as P2, village: [0, -40] as P2, meadow: [0, 18] as P2,
  mire: [86, -28] as P2, cinder: [-86, -16] as P2, ridge: [68, 62] as P2, giant: [-62, 58] as P2,
  gate: [0, 79] as P2, arena: [0, 108] as P2,
}

export type BeaconId = 'mire' | 'cinder' | 'ridge'
export const BEACONS: Record<BeaconId, { at: P2, name: string, area: string, wait: string, gift: string, icon: string, text: string, line: string }> = {
  mire: { at: AT.mire, name: 'Beacon of the Mire', area: 'The Drowned Chapel', wait: 'Its fire is drowned. Light the three *chapel lanterns*.', gift: 'Flamewake', icon: 'flame_tunnel', text: 'Your roll leaves a trail of fire.', line: 'The Mire remembers the sun. Now your steps burn behind you.' },
  cinder: { at: AT.cinder, name: 'Beacon of Cinderwood', area: 'Cinderwood', wait: 'The pack still *hunts here*. Drive it off.', gift: 'Kindled Edge', icon: 'flame', text: 'The last blow of your combo sets foes on fire.', line: 'The wood stops smoking, and starts to breathe. Take its fire into your blade.' },
  ridge: { at: AT.ridge, name: 'Beacon of Windscar', area: 'Windscar Ridge', wait: 'Its keeper will not yield. Defeat *Ser Aldric*.', gift: 'Sunguard', icon: 'shield_echoes', text: 'A block raised just in time answers with a burst of fire.', line: 'Even the wind stands still to look. Your shield carries the sun.' },
}
export const IDS = Object.keys(BEACONS) as BeaconId[]

/** Lanterns of the chapel, and who wakes when each is lit. */
export const LANTERNS: { at: P2, wake: string[] }[] = [
  { at: [70, -46], wake: ['husk', 'husk'] }, { at: [104, -42], wake: ['caller', 'husk'] }, { at: [98, -6], wake: ['husk', 'caller', 'husk'] },
]
export const PACK: string[][] = [['hound', 'hound'], ['hound', 'husk', 'hound'], ['alpha', 'hound']]

/** Braziers: light one to rest, refill and return there. */
export const BRAZIERS: { id: string, name: string, at: P2 }[] = [
  { id: 'hearth', name: 'The Last Hearth', at: [0, -105] }, { id: 'village', name: 'Emberfall Village', at: [0, -47] },
  { id: 'mire', name: 'Chapel Causeway', at: [54, -30] }, { id: 'cinder', name: 'Edge of Cinderwood', at: [-52, -22] },
  { id: 'ridge', name: 'Foot of Windscar', at: [31, 33] }, { id: 'gate', name: 'The Ashen Gate', at: [6, 66] },
]

/** Who stands where from the beginning. */
export const FOES: { kind: string, at: P2, roam?: number }[] = [
  { kind: 'husk', at: [1, -84] }, { kind: 'husk', at: [-5, -66], roam: 3 }, { kind: 'husk', at: [5, -63], roam: 3 },
  { kind: 'husk', at: [12, -34], roam: 4 }, { kind: 'husk', at: [-11, -30], roam: 4 }, { kind: 'caller', at: [3, -20] },
  { kind: 'husk', at: [41, -33], roam: 4 }, { kind: 'caller', at: [76, -14] }, { kind: 'husk', at: [68, -24], roam: 4 },
  { kind: 'hound', at: [-33, -27], roam: 6 }, { kind: 'hound', at: [-37, -22], roam: 6 }, { kind: 'hound', at: [-64, -26], roam: 6 }, { kind: 'husk', at: [-66, -14], roam: 3 },
  { kind: 'husk', at: [8, 26], roam: 6 }, { kind: 'hound', at: [-10, 30], roam: 8 },
  { kind: 'brute', at: [44, 45] }, { kind: 'caller', at: [56, 50] }, { kind: 'husk', at: [60, 47], roam: 3 },
  { kind: 'brute', at: [-54, 50], roam: 4 }, { kind: 'hound', at: [-48, 60], roam: 6 },
  { kind: 'brute', at: [-3, 58], roam: 3 }, { kind: 'caller', at: [9, 57] },
]

export const RELICS: { id: string, at: P2, rot: number, name: string, text: string, icon: string }[] = [
  { id: 'flask', at: [22, -52], rot: -1.2, name: "Keeper's Flask", text: 'You carry one more healing flask.', icon: 'round_bottom_flask' },
  { id: 'shield', at: [112, -26], rot: -1.6, name: 'Dawnward', text: 'A shield of the first keepers. Blocks cost less, and parrying is easier.', icon: 'shield' },
  { id: 'hound', at: [-108, -34], rot: 1.1, name: "Hound's Breath", text: 'Your stamina returns much faster.', icon: 'lungs' },
  { id: 'sword', at: [-68, 66], rot: 2.4, name: 'Oathlight', text: "The giant's own blade. All your blows cut deeper.", icon: 'sword_spin' },
  { id: 'heart', at: [84, 74], rot: -2.3, name: "Warden's Heart", text: 'Your health grows by 30.', icon: 'heart_plus' },
]
export const SPARKS: P2[] = [[-12, -96], [15, -72], [-20, -44], [27, -8], [92, -56], [-74, -44], [-100, 2], [-28, 24], [-78, 46], [48, 76], [-16, 62], [118, -8]]

/** What cinders buy at a lit brazier. */
export const FORGE = [
  { id: 'blade', label: 'Blade', icon: 'sword', text: '+15% damage', cost: [20, 40, 70] },
  { id: 'heart', label: 'Heart', icon: 'heart', text: '+20 health', cost: [20, 40, 70] },
  { id: 'breath', label: 'Breath', icon: 'lungs', text: '+20 stamina', cost: [15, 30, 55] },
  { id: 'flask', label: 'Flask', icon: 'flask', text: 'Flasks heal +12', cost: [15, 30, 55] },
] as const

export const LEVEL = { Easy: { hurt: 0.5, hp: 0.8 }, Normal: { hurt: 0.75, hp: 1 }, Hard: { hurt: 1.15, hp: 1.25 } } as Record<string, { hurt: number, hp: number }>

/** The sky after 0, 1, 2 and 3 beacons, in the crown, and at the end. */
export const SKIES = [
  { time: 18.0, weather: 'ash', amount: 0.55, haze: 0.8 }, { time: 17.8, weather: 'ash', amount: 0.25, haze: 0.7 },
  { time: 17.5, weather: 'cloudy', haze: 0.6 }, { time: 17.1, weather: 'fair', haze: 0.5 },
] as const

export interface State {
  started: boolean; lit: Record<string, boolean>; ready: Record<string, boolean>; fires: Record<string, boolean>; lanterns: boolean[]; relics: Record<string, boolean>; sparks: number[]
  cinders: number; ember: number; flasks: number; up: Record<string, number>; deaths: number; kills: number; clock: number; boss: 'no' | 'on' | 'dead'; seen: Record<string, boolean>
}
