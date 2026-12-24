// esbuild, which ends when nobody needs it: its helper goes on holding some 350 MB after a game is built, and most tools play that game for minutes.
import { build, stop } from 'esbuild'
let busy = 0, later
export async function esbuild(o) {
  busy++; clearTimeout(later); try { return await build(o) } finally { if (!--busy) { later = setTimeout(() => { if (!busy) void stop() }, 1000); later.unref() } }
}
