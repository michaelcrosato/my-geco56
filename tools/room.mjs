// How much room this machine has for games that run at the same time. Whatever opens a game asks here first, so that several agents on
// one machine, each with checks and tests of its own, wait for one another instead of filling its memory until the system stops them all.
// GECO_ROOM=off switches it off.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const GB = 2 ** 30, TOTAL = os.totalmem() / GB, may = (d) => { try { fs.accessSync(d, fs.constants.W_OK); return true } catch { return false } }
/** The list lies where all runs of a user find it: each of them may have a temp folder of its own. */
export const DIR = path.join([process.env.XDG_RUNTIME_DIR, process.platform === 'win32' ? '' : '/tmp'].find((d) => d && may(d)) ?? os.tmpdir(), `geco-room-${process.getuid?.() ?? 0}`)
const LOCK = path.join(DIR, 'lock')
/** Runs in boxes of their own count their processes by themselves: the number of one means nothing in another. Whether somebody in there is still alive is seen by the time on their file, which they renew. */
const NS = (() => { try { return fs.readlinkSync('/proc/self/ns/pid') } catch { return '' } })(), RUN = Math.random().toString(36).slice(2, 8), BEAT = 10000, mine = new Set()
/** GB that stay free for everything else: as a rule, and for a run that has begun and only lacks one more game. */
const KEEP = { ram: Math.min(4, TOTAL * 0.12), card: 0.8 }, TIGHT = { ram: Math.min(1.5, TOTAL * 0.06), card: 0.35 }
/** Seconds until a game has taken all the memory it will take; until then it counts on top of what is measured. */
const YOUNG = 15
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), sum = (l, k) => l.reduce((n, x) => n + x[k], 0)

let asked = 0, card = null
/** GB free on the graphics card, or null where nobody can say. */
async function cardFree() {
  if (Date.now() - asked < 700) return card; asked = Date.now()
  if (process.platform === 'linux') for (const d of ['card0', 'card1', 'card2']) try { const at = `/sys/class/drm/${d}/device/mem_info_vram_`; return card = (+fs.readFileSync(at + 'total', 'utf8') - +fs.readFileSync(at + 'used', 'utf8')) / GB } catch { /* not this one */ }
  if (card === undefined) return null
  return card = await new Promise((r) => execFile('nvidia-smi', ['--query-gpu=memory.free', '--format=csv,noheader,nounits'], { timeout: 4000 }, (e, out) => { const v = Math.max(...String(out).split('\n').map(parseFloat).filter(Number.isFinite)) / 1024; r(e ? undefined : Number.isFinite(v) ? v : undefined) })) ?? null
}
/** GB that a container, or any group around this process, still lets it take. Files that were read lie in memory until somebody needs the room: they count as free here, which process.availableMemory() forgets. */
export function boxFree(root = '/sys/fs/cgroup', groups = fs.readFileSync('/proc/self/cgroup', 'utf8')) {
  const old = /^\d+:(?:[^:]*,)?memory(?:,[^:]*)?:(.*)$/m.exec(groups)?.[1], own = old ?? /^0::(.*)$/m.exec(groups)?.[1] ?? '/', base = old ? path.join(root, 'memory') : root, [limit, used] = old ? ['memory.limit_in_bytes', 'memory.usage_in_bytes'] : ['memory.max', 'memory.current']; let least = Infinity
  for (let at = path.posix.normalize(own); ; at = path.posix.dirname(at)) {
    try { const read = (f) => fs.readFileSync(path.join(base, at, f), 'utf8'), stat = read('memory.stat'), files = ['inactive_file', 'active_file'].reduce((n, k) => n + +(new RegExp(`^${old ? 'total_' : ''}${k} (\\d+)`, 'm').exec(stat)?.[1] ?? 0), 0), most = +read(limit); if (most < 2 ** 60) least = Math.min(least, (most - +read(used) + files) / GB) } catch { /* no limit here */ }
    if (at === '/' || at === '.') return least
  }
}
/** What macOS can still hand out, files it keeps in memory included: the share its own guard of the memory goes by. */
const level = () => new Promise((r) => execFile('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_level'], { timeout: 4000 }, (e, out) => r(!e && +out > 0 ? TOTAL * +out / 100 : null)))
/** GB free on this machine and on its graphics card; null where nobody can say. */
export async function memory() {
  let ram = null; if (process.platform === 'darwin') ram = await level(); else if (process.platform === 'win32') ram = os.freemem() / GB; else if (process.platform === 'linux') try { ram = Math.min(+/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1] / 2 ** 20, boxFree()) } catch { /* nobody knows */ }
  return { ram, card: await cardFree() }
}

const lives = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
/** The games that tools of this machine have open now. */
export function open() {
  let names = []; try { names = fs.readdirSync(DIR) } catch { return [] }
  const out = [], boot = Date.now() - os.uptime() * 1000
  for (const f of names) { if (!f.endsWith('.json')) continue; try { const at = path.join(DIR, f), p = JSON.parse(fs.readFileSync(at, 'utf8')), there = (p.ns ?? '') === NS ? lives(p.pid) : Date.now() - fs.statSync(at).mtimeMs < BEAT * 5; if (p.at > boot - 5000 && there) out.push(p); else fs.rmSync(at, { force: true }) } catch { /* just being written or gone */ } }
  return out
}
/** One at a time looks and takes a place. */
async function alone(fn) {
  for (let i = 0; ; i++) {
    let fd; try { fd = fs.openSync(LOCK, 'wx') } catch (e) { if (e.code !== 'EEXIST') return fn(); try { if (Date.now() - fs.statSync(LOCK).mtimeMs > 8000) fs.rmSync(LOCK, { force: true }) } catch { /* gone */ } await wait(20 + Math.random() * 60); continue }
    try { return await fn() } finally { fs.closeSync(fd); fs.rmSync(LOCK, { force: true }) }
  }
}
let made = 0, timer
/** Says every few seconds that this run is still there. */
const beat = () => { timer ??= setInterval(() => { const now = new Date(); for (const f of mine) try { fs.utimesSync(f, now, now) } catch { /* swept away while this machine slept */ } }, BEAT); timer.unref() }
/**
 * Waits until there is room for so many more games, keeps their places, and gives back what frees them again.
 * mb is the size of the built file: a big game takes more. hands: the processor draws them, so only so many go at once as it has cores for. more: GB that each takes on top, for its driver. Nobody waits for ever: after `most` seconds it goes ahead if that is not plainly foolish.
 */
export async function room({ games = 1, mb = 5, most = 240, hands = false, more = 0, say = (t) => console.error(t) } = {}) {
  if (process.env.GECO_ROOM === 'off') return () => {}
  const need = { ram: games * (0.45 + mb * 0.04 + more), card: games * (0.2 + mb * 0.03) }, t0 = Date.now(), file = path.join(DIR, `${process.pid}-${RUN}-${++made}.json`); let told = false, m, all
  try { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }) } catch { return () => {} }
  for (;;) {
    const got = await alone(async () => {
      all = open(); m = await memory(); const waited = (Date.now() - t0) / 1000, begun = all.some((p) => p.run === RUN), keep = begun && waited > 15 || waited > most ? TIGHT : KEEP, young = all.filter((p) => Date.now() - p.at < YOUNG * 1000)
      const ram = m.ram === null ? sum(all, 'ram') + need.ram < TOTAL * 0.6 : m.ram - sum(young, 'ram') - need.ram > keep.ram, gl = m.card === null || m.card - sum(young, 'card') - need.card > keep.card
      const others = all.reduce((n, p) => n + (p.games ?? 1), 0), free = !hands || waited > most || begun && waited > 15 || others + games <= Math.max(2, Math.round(os.availableParallelism() * 0.75))
      if (all.length && !(ram && gl && free)) return false
      fs.writeFileSync(file, JSON.stringify({ pid: process.pid, ns: NS, run: RUN, at: Date.now(), games, ...need })); mine.add(file); beat(); return true
    })
    if (got) { let done = false; return () => { if (!done) { done = true; mine.delete(file); fs.rmSync(file, { force: true }) } } }
    const waited = (Date.now() - t0) / 1000, own = all.filter((p) => p.run === RUN).length, now = `${[[own, 'of this run'], [all.length - own, 'of others']].filter(([n]) => n).map(([n, whose]) => `${n} game${n > 1 ? 's' : ''} ${whose}`).join(' and ')} ${all.length > 1 ? 'are' : 'is'} open on this machine${m.ram === null && m.card === null ? '' : `, ${[m.ram !== null && `${m.ram.toFixed(1)} GB of memory`, m.card !== null && `${m.card.toFixed(1)} GB on the graphics card`].filter(Boolean).join(' and ')} are free`}`
    if (!told && waited > 4) { told = true; say(`Waiting for room: ${now}.`) }
    if (waited > most * 1.5) throw Object.assign(new Error(`There is no room for another game: ${now}.\n  Fix: Close games that are still open, or run fewer things at the same time. GECO_ROOM=off opens it all the same.`), { name: 'UsageError' })
    await wait(300 + Math.random() * 500)
  }
}
/** How many of n games may run side by side just now. */
export async function fits(n, mb = 5) {
  if (process.env.GECO_ROOM === 'off') return n; const m = await memory(), a = m.ram === null ? n : Math.floor((m.ram - KEEP.ram) / (0.45 + mb * 0.04)), b = m.card === null ? n : Math.floor((m.card - KEEP.card) / (0.2 + mb * 0.03)); return Math.max(1, Math.min(n, a, b))
}
process.on('exit', () => { for (const f of mine) fs.rmSync(f, { force: true }) })
