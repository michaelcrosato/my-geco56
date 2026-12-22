// Recorded speech: whose voices there are, and which recording belongs to which line.
// The recorder in tools/voice uses this file as well, so that the build and the game always agree.
import PEOPLE from './voices.json'

/** Recorded voices, by first name. */
export type VoiceName = keyof typeof PEOPLE
/** What a voice sounds through, or what kind of being it belongs to. */
export type VoiceEffect = 'radio' | 'hall' | 'robot' | 'giant' | 'small' | 'ghost'
export const SPEAKERS = PEOPLE as Record<string, { /** The babbling voice that stands in for it. */ like: 'man' | 'woman' | 'elder'; pitch: number }>
export const VOICE_NAMES = Object.keys(PEOPLE) as VoiceName[]
export const VOICE_EFFECTS: VoiceEffect[] = ['radio', 'hall', 'robot', 'giant', 'small', 'ghost']

/** How somebody speaks. */
export interface Voiced { voice?: string | false; as?: string; pace?: number; pitch?: number }
/** What the build notes about a recording. Times are the same on every machine, however long it takes to unpack the sound. */
export interface LineMeta { t: 'mp3'; b: number; src: string; /** Seconds until the last word is spoken. */ dur: number; /** Seconds of sound, with its echo. */ all: number; /** When each word begins: hundredths of a second since the word before, two letters each. What stands between two spaces counts as a word. */ w: string; /** How open the mouth is, a digit for every 1/20 s. */ m: string }

const tidy = (n: number | undefined) => String(Math.round((n ?? 1) * 100) / 100)
/** The name a recording is packed under. */
export function lineName(v: Voiced, text: string): string {
  const s = [v.voice, v.as ?? '', tidy(v.pace), tidy(v.pitch), text.trim().replace(/\s+/g, ' ')].join('|'); let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return `${v.voice}/${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`
}
/** Seconds at which each word of a text begins. */
export function wordTimes(w: string): number[] { const out: number[] = []; let t = 0; for (let i = 0; i + 1 < w.length; i += 2) out.push((t += parseInt(w.slice(i, i + 2), 36)) / 100); return out }
export const packTimes = (starts: number[]) => { let was = 0; return starts.map((s) => { const t = Math.max(was, Math.round(s * 100)), d = Math.min(1295, t - was); was += d; return d.toString(36).padStart(2, '0') }).join('') }
