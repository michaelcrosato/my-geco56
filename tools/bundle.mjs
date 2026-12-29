// esbuild, which ends when nobody needs it: its helper goes on holding some 350 MB after a game is built, and most tools play that game for minutes.
// Whoever wants something built calls it here, tests as well: a helper that is stopped in the middle of somebody's work never answers, and they would wait for ever.
import { build, stop, transform } from 'esbuild'
let busy = 0, later
const counted = (work) => async (...a) => {
  busy++; clearTimeout(later); try { return await work(...a) } finally { if (!--busy) { later = setTimeout(() => { if (!busy) void stop() }, 1000); later.unref() } }
}
/** Puts a program together. */
export const esbuild = counted(build)
/** Turns one text into another: TypeScript into JavaScript. */
export const translate = counted(transform)
