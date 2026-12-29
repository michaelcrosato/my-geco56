// The echo of a room. A browser prepares one on the page's own thread, in the moment in which it is given its samples: three seconds of a hall take as long there as a whole picture, and three of them on a phone.
// So it comes in pieces that sound one after the other. Their sum is the same echo, and none of them is felt.

/** Seconds of a piece, and milliseconds from one to the next: until the last has come only the end of the echo is missing. */
const PIECE = 0.4, REST = 40
export interface Echo { /** What sounds in the room goes in here. */ in: AudioNode; /** Its echo comes out here. */ out: AudioNode; /** Lets go of it. */ end(): void }
/** even: as loud as a ConvolverNode makes it that is left to weigh its samples by itself. */
export function echo(c: BaseAudioContext, b: AudioBuffer, even = false, /** What is worked out faster than it sounds gets it in one go. */ whole = 'startRendering' in c): Echo {
  const to = c.createGain(), from = c.createGain(), { sampleRate: sr, length: n, numberOfChannels: ways } = b, piece = whole ? n : Math.round(PIECE * sr); let next: ReturnType<typeof setTimeout> | undefined
  if (even) { let e = 0; for (let k = 0; k < ways; k++) { const x = b.getChannelData(k); for (let i = 0; i < n; i++) e += x[i] * x[i] } from.gain.value = 0.00125 / Math.max(0.000125, Math.sqrt(e / (ways * n))) * 44100 / sr }
  const add = (at: number) => {
    const long = n - at < piece * 1.5 ? n - at : piece, v = c.createConvolver(); let part = b
    if (long < n) { part = c.createBuffer(ways, long, sr); for (let k = 0; k < ways; k++) part.copyToChannel(b.getChannelData(k).subarray(at, at + long), k) }
    v.normalize = false; v.buffer = part; if (at) { const d = c.createDelay(at / sr + 0.1); d.delayTime.value = at / sr; to.connect(d).connect(v) } else to.connect(v); v.connect(from); next = at + long < n ? setTimeout(() => add(at + long), REST) : undefined
  }
  add(0); return { in: to, out: from, end: () => { clearTimeout(next); to.disconnect(); from.disconnect() } }
}
