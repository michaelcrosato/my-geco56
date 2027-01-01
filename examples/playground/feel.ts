// The numbers of the feel on the page Developer (F2, or from the pause menu): a slider each, beside the running game. What was turned stays on
// this machine for days of trying; "Copy what was changed" gives it as text, to be sent back and put into engine/char/motion/drive.ts and law.ts,
// and those of the camera into engine/render/behind.ts.
import { tune, type Game } from 'geco'
import { DRIVE } from 'geco/char/motion/drive'
import { HELP } from 'geco/char/motion/law'
import { OPERATOR } from 'geco/render/behind'

type Table = Record<string, unknown>
const TABLES: Record<string, Table> = { DRIVE, HELP, OPERATOR }
/** What each number of a list says; with the name of its table before it where two tables have the same word. */
const PARTS: Record<string, string[]> = {
  sprint: ['begins', 'full'], turn: ['standing', 'running', 'sprinting'], tight: ['costs', 'from'], skid: ['from', 'above', 'brakes'], cap: ['level', 'downhill'], grade: ['uphill', 'downhill'],
  wall: ['before', 'after'], slides: ['running', 'sprinting', 'long'], toes: ['metres', 'share'], short: ['metres', 'faster'], use: ['metres', 'seconds', 'keeps'], lip: ['lowest', 'highest'], roof: ['ducks', 'knees', 'belly', 'least'], into: ['begins', 'ends'], straight: ['begins', 'ends'], beam: ['begins', 'ends'], teeter: ['deep', 'near'], trail: ['begins', 'ends', 'least'], hill: ['grade', 'seconds'], brace: ['floor', 'wind'],
  hop: ['share', 'above', 'below'], landing: ['metres', 'seconds'], duck: ['rate', 'seconds'], after: ['feet', 'look', 'mouse'], slope: ['down', 'up'], patience: ['post', 'wall'], corner: ['rate', 'tight', 'seconds', 'ends'], lock: ['rate', 'most'],
  steep: ['free', 'seconds', 'takes'], rise: ['feet', 'air'], towards: ['further', 'down', 'ahead'], 'OPERATOR.round': ['after', 'takes', 'rate'], small: ['seconds', 'metres'], lost: ['pace', 'share', 'stands', 'strolls', 'above'], finds: ['step', 'way', 'seen', 'hidden'],
  links: ['within', 'lasts', 'loses', 'gives'],
  'OPERATOR.fall': ['least', 'most', 'place', 'feet'], 'OPERATOR.falls': ['air', 'edge', 'back'], 'OPERATOR.sprint': ['degrees', 'distance', 'ahead', 'rate'], 'OPERATOR.turn': ['keys', 'touch'],
}
/** Every number with its slider and the place it belongs to: one of a list is called after both, turnRunning. */
const spots: { of: Table; key: string; read: () => unknown }[] = []
const dials = (of: string, t: Table, read: () => Table, before = '', parts?: string[]): Table => Object.fromEntries(Object.entries(t).flatMap(([k, v]): [string, unknown][] => {
  const word = parts?.[+k] ?? (parts || Array.isArray(t) ? `n${+k + 1}` : k), name = before ? before + word[0].toUpperCase() + word.slice(1) : word
  if (typeof v === 'number') { spots.push({ of: t, key: k, read: () => read()[name] }); return [[name, v]] }
  return v && typeof v === 'object' ? Object.entries(dials(of, v as Table, read, name, PARTS[`${of}.${name}`] ?? PARTS[name])) : []
}))
const T: Table = tune(Object.fromEntries(Object.entries(TABLES).map(([name, t]) => [name, dials(name, t, () => T[name] as Table)])))
/** Puts what the sliders say where the rules read it: at once while the game stands still beside them, else four times a second, for these are many numbers. */
export function feel(g: Game) { const put = () => { for (const { of, key, read } of spots) of[key] = read() }; let still = false; put(); g.frame(() => { still ||= g.paused }); g.update(() => { if (still || g.clock.tick % 15 === 0) { still = false; put() } }) }
