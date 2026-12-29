// The light and the air of every kind of realistic room, laid over its finish (finish.ts): which lamps, how far apart, how warm, how thick the air.
// Rooms differ by where light comes from, how hard it is and what it leaves dark, not by coloured gels: lamps have the colour of real lamps.
import type { Mood } from './styles'
import type { Kind } from './grim'

/** What real lamps look like to an eye that is used to the dark, from 1,900 to 7,000 kelvin; and the few that are coloured. */
export const WHITE = {
  /** 1,900 K */ candle: '#ffc186', /** 2,100 K */ oil: '#ffc894', /** 2,700 K, an old bulb */ bulb: '#ffdcb6', /** 3,200 K */ halogen: '#ffe8d0', /** 3,500 K */ warm: '#fff0de', /** 4,200 K, with a trace of green */ tube: '#f3f5ec', /** 5,500 K */ cold: '#e4edf2', /** 6,500 K, greenish */ mercury: '#e0ece4', /** Street lamps */ sodium: '#ffcf98',
  /** A lamp behind red glass */ red: '#ff3420', /** Screens */ screen: '#b4c8d4', phosphor: '#a9ccb8', /** Embers and furnaces */ ember: '#ff9a58', /** The night outside */ moon: '#a9b8cc',
} as const
const L = WHITE, NONE = { shade: undefined }
type Air = Partial<Pick<Kind, 'air' | 'lamp' | 'glow' | 'shine' | 'shade' | 'tone' | 'fairy' | 'tint' | 'high'>>
const GREY = '#0b0d0e', COOL = '#090d10', BROWN = '#100e0b', GREEN = '#0a0e0c'

export const AIR: Record<string, Air> = {
  // ---- asylum: daylight tubes in wet rooms, bulbs under enamel where people lived ----
  asylum_hall: { air: [GREY, 0.014], lamp: ['pendant', 7.5, 0.85, L.warm] }, old_ward: { air: [GREY, 0.014], lamp: ['pendant', 5, 0.85, L.warm] },
  operating: { air: [COOL, 0.022], lamp: ['surgeon', 12, 1, L.tube] }, // one hard lamp over the table, the walls stay dark
  bathhall: { air: [COOL, 0.032], lamp: ['bulkhead', 5, 0.9, L.tube] }, isolation: { air: [BROWN, 0.02], lamp: ['spot', 9, 1.1, L.halogen] }, records: { air: [BROWN, 0.022], lamp: ['desk', 5, 1.3, L.bulb] },
  dispensary: { air: [GREEN, 0.012], lamp: ['tube', 5, 0.75, L.tube] }, dayroom: { air: [BROWN, 0.012], lamp: ['pendant', 5, 0.85, L.bulb] }, morgue: { air: [COOL, 0.024], lamp: ['tube', 5.5, 0.7, L.cold] },
  // ---- bunker: caged and bulkhead lamps, hard and few ----
  bunker_hall: { air: [GREY, 0.018], lamp: ['bulkhead', 7, 0.9, L.warm] }, command: { air: [GREY, 0.018], lamp: ['pendant', 5, 0.7, L.halogen], shine: [1.6, L.phosphor, 0.7] }, barracks: { air: [BROWN, 0.014], lamp: ['bulb', 5.5, 0.9, L.bulb] },
  radio: { air: [BROWN, 0.02], lamp: ['desk', 5, 0.8, L.bulb], shine: [1.6, L.phosphor, 0.6] }, arsenal: { air: [GREY, 0.016], lamp: ['cage', 5, 1.1, L.halogen] }, generators: { ...NONE, air: [BROWN, 0.028], lamp: ['cage', 6.5, 1.3, L.halogen], glow: [0, 1.2, 1, L.ember, 0.35] },
  stores: { air: [GREY, 0.018], lamp: ['bulb', 5, 0.75, L.bulb] }, infirmary: { air: [COOL, 0.012], lamp: ['tube', 4.5, 0.8, L.tube] }, holding: { ...NONE, air: [GREY, 0.028], lamp: ['cage', 9, 1.2, L.tube], high: 2.2 },
  // ---- outpost: bare bulbs, tubes in the laboratory ----
  outpost_hall: { air: [COOL, 0.012], lamp: ['bulb', 6.5, 0.85, L.halogen] }, bunkroom: { air: [BROWN, 0.012], lamp: ['bulb', 5.5, 0.9, L.bulb] }, messhut: { air: [BROWN, 0.013], lamp: ['pendant', 5, 0.75, L.bulb], fairy: ['#ffcf94', '#ffd9ac', '#ffb884'] },
  wetlab: { air: [COOL, 0.018], lamp: ['tube', 5, 0.65, L.cold], glow: [1.4, 1.4, 1, '#a4d8c8', 0.3, 'tank'] }, comms: { air: [COOL, 0.018], shine: [1.6, L.screen, 0.8], lamp: ['desk', 5, 0.8, L.bulb] }, coldshop: { air: [GREY, 0.014], lamp: ['bay', 6, 0.6, L.halogen] },
  coldstore: { air: ['#0e1418', 0.04], lamp: ['tube', 5, 0.8, L.cold] }, genshed: { ...NONE, air: [BROWN, 0.028], lamp: ['cage', 6, 1.3, L.halogen], glow: [0, 1.2, 1, L.ember, 0.35] }, leader: { air: [BROWN, 0.012], lamp: ['desk', 5, 1, L.bulb] },
  // ---- plant: high bays and bulkheads, steam ----
  plant_hall: { air: [GREY, 0.018], lamp: ['cage', 7, 1, L.halogen] }, boilers: { ...NONE, air: [BROWN, 0.026], lamp: ['cage', 6, 1.5, L.halogen], glow: [0, 1, 1.7, L.ember, 0.5, 'boiler'] }, controls: { air: [GREEN, 0.014], lamp: ['pendant', 5, 0.75, L.halogen], shine: [1.6, L.phosphor, 0.8] },
  pumps: { air: [COOL, 0.024], lamp: ['hanging', 5.5, 1, L.warm] }, switchroom: { ...NONE, air: [GREY, 0.024], lamp: ['cage', 8, 1, L.tube] }, washroom: { air: [GREEN, 0.02], lamp: ['bulkhead', 5, 0.9, L.tube] }, foreman: { air: [BROWN, 0.012], lamp: ['desk', 5, 1, L.bulb] },
  valves: { air: [BROWN, 0.024], lamp: ['bulkhead', 5, 0.95, L.halogen] }, partstore: { air: [GREY, 0.016], lamp: ['hanging', 5.5, 0.9, L.halogen] },
  // ---- manor: fire, candles and small bulbs, moonlight at the windows ----
  manor_hall: { air: [BROWN, 0.012], lamp: ['cage', 6, 0.85, L.bulb] }, drawing: { air: [BROWN, 0.016] }, banquet: { air: [BROWN, 0.016], lamp: ['chandelier', 6, 0.7, L.candle] }, master: { air: [COOL, 0.016], lamp: ['nightstand', 9, 0.9, L.bulb] }, nursery: { air: [GREY, 0.014], lamp: ['bulb', 6, 0.55, L.bulb], shine: [2, L.moon, 0.8] },
  library_old: { air: [BROWN, 0.02], lamp: ['desk', 6, 1, L.bulb] }, scullery: { air: [GREEN, 0.018], lamp: ['pendant', 5, 0.75, L.bulb] }, attic: { air: [COOL, 0.03], lamp: ['bulb', 7, 0.6, L.bulb], shine: [1.8, L.moon, 1.2] }, music: { air: [GREY, 0.018], lamp: ['candelabra', 5, 1, L.candle] },
  tickethall: { air: [GREY, 0.012], lamp: ['tube', 5, 0.8, L.tube] },
  // ---- places of their own ----
  greenhouse: { air: [GREEN, 0.028], lamp: ['grow', 4, 0.9, '#f4e4ea'] }, shaft: { air: [GREEN, 0.03], lamp: ['bulkhead', 6, 0.5, L.mercury], glow: [0, 0.7, 0, L.mercury, 0.5] }, garage: { air: [GREY, 0.014], lamp: ['bay', 5.5, 0.62, L.warm] }, laundry: { air: [GREY, 0.028], lamp: ['tube', 4, 0.8, L.tube] },
  cinema: { air: [GREY, 0.03], lamp: ['cage', 9, 0.35, L.bulb], shine: [1.85, '#ccd4d4', 1.8] }, oratory: { air: [GREY, 0.022], lamp: ['candelabra', 5, 1, L.candle], shine: [1.5, L.candle, 0.8], tint: ['#e4c4ac', '#b4c2da', '#e6d2ac'] }, grotto: { air: ['#070c10', 0.03], lamp: ['spot', 7, 0.6, L.cold] },
  snowyard: { air: ['#141a20', 0.02], lamp: ['mast', 9, 0.42, L.sodium], fairy: ['#ffcf94', '#ffd9ac', '#ffb884'] }, courtyard: { air: ['#0e1318', 0.02], lamp: ['mast', 9, 0.8, L.sodium], fairy: ['#ffcf94', '#ffd9ac'] }, roofyard: { air: ['#101215', 0.02], lamp: ['mast', 9, 0.8, L.sodium] },
  // ---- modern rooms: white light, a little warmer where people rest ----
  surgery: { tone: '#f6fbf4' }, medstore: { tone: '#eef1fb' }, servers: { air: ['#0c131a', 0.012], tone: '#d2e2f2' }, biolab: { air: ['#101e1c', 0.01], tone: '#e2f6ee', glow: [1.4, 1.4, 1, '#7ce4c0', 0.4, 'tank'] }, medbay: { tone: '#f4effc' }, bridge: { air: ['#0a1018', 0.012], tone: '#c4dcf4' }, crew: { tone: '#ffe4c4' }, core: { air: ['#08141c', 0.02], tone: '#bfe4f6' }, cargo: { air: ['#12110e', 0.012], tone: '#ffe6c0' }, armory: { air: ['#140f0d', 0.014], tone: '#ffdccb' }, mess: { tone: '#ffeccb' },
}
/** The lamps of the worn styles: strong enough for a pool, too weak for the way to the next one. */
export const LAMPS = { power: 1.3, range: 1.05 }
/** The mood of the worn styles: neutral greys, deep corners, a night that is grey and hardly blue. */
export const MOODS: Record<string, Partial<Mood>> = {
  asylum: { air: GREY, fill: '#98a2a8', lift: 0.13, least: 0.85, night: '#a2b0be' }, bunker: { air: GREY, fill: '#a0a29c', lift: 0.12, least: 0.85, night: '#a6b0b6' }, outpost: { air: COOL, fill: '#9ca8b2', lift: 0.13, least: 0.85, night: '#a0b0c0' },
  metro: { air: GREY, fill: '#9aa4a8', lift: 0.12, least: 0.75, night: '#a0aeb8' }, plant: { air: GREY, fill: '#a29e96', lift: 0.12, least: 0.8, night: '#a6aeb4' }, manor: { air: BROWN, fill: '#98a0ac', lift: 0.3, least: 1.3, night: '#96a6c0' },
}
