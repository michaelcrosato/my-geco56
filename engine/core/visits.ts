// What takes long to work out and always comes out the same, the browser keeps for the next visit: a land and its horizon, the shapes of plants and vehicles, the light of a level, how a hand closes round a grip.
// Every game has a shelf of its own, for exactly this build of it: so nothing on it can be out of date. What the first scene needs is read while the program is still being unpacked, what the next one needs while its
// curtain falls, and new things are put away in moments in which the page has nothing else to do. Did an opening break off halfway, the shelf is cleared. Where a page may store nothing, everything is worked out as on
// the first visit. Within one visit: kept.ts.

/** Bytes for one game, and for all games that share an address. What is worth its room: so many milliseconds of work, and so many for each megabyte, which also has to be read. */
const ROOM = 32e6, HOUSE = 160e6, WORTH = 0.4, RATE = 4
interface Thing { n: number; ms: number; /** The last visit that needed it, and the scenes that do. */ visit: number; for: string[] }
interface Shelf { build: string; /** When somebody last played. */ at: number; visit: number; things: Record<string, Thing>; /** The scene it began with, and the one that came after the title. */ first?: string; next?: string; /** How many visits a scene made something else of this kind than the time before. */ turns: Record<string, number> }
let on = false, place = '', shelf: Shelf | undefined, coming: Promise<unknown> | undefined, stale = false, busy = false, news = false, scene = '', timer: ReturnType<typeof setTimeout> | undefined
/** What has been read and not been put aside again; and what is new, with the milliseconds it took. */ const had = new Map<string, unknown>(), fresh = new Map<string, { pack: () => unknown; ms: number; for: string }>(); /** The game has these already. */ const given = new Set<string>(), turned = new Set<string>()

let door: Promise<IDBDatabase | undefined> | undefined
const open = () => door ??= new Promise((r) => { try { const q = indexedDB.open('geco visits', 1); q.onupgradeneeded = () => { q.result.createObjectStore('shelves'); q.result.createObjectStore('things') }; q.onsuccess = () => { q.result.onversionchange = () => q.result.close(); r(q.result) }; q.onerror = q.onblocked = () => r(undefined) } catch { r(undefined) /* the page around the game forbids it */ } })
const asks = <T>(q: IDBRequest<T>) => new Promise<T>((r, no) => { q.onsuccess = () => r(q.result); q.onerror = () => no(q.error) })
/** All things on one shelf. */ const all = (of: string) => IDBKeyRange.bound([of], [of, []])
const off = () => { on = false; had.clear(); fresh.clear() }

/** Reads what a scene needed on an earlier visit, as far as it is not here yet. Asked in one go if it is most of the shelf. */
async function read(things: IDBObjectStore, of: string) {
  const want = Object.entries(shelf!.things).filter(([k, x]) => x.for.includes(of) && !had.has(k) && !given.has(k)).map(([k]) => k), many = Object.keys(shelf!.things).length; if (!want.length) return
  if (want.length > 8 && want.length > many * 0.7) { const [names, what] = await Promise.all([asks(things.getAllKeys(all(place))), asks(things.getAll(all(place)))]); names.forEach((k, i) => { had.set((k as string[])[1], what[i]) }) } else await Promise.all(want.map(async (k) => { const v = await asks(things.get([place, k])); if (v !== undefined) had.set(k, v) }))
}
/** Goes to look what is on the shelf. build: which one this is; none, and nothing is kept. broken: the last opening did not come to its end. */
export function begin(build: string | undefined, broken = false): void {
  const { protocol, pathname } = globalThis.location ?? {}; if (!build || !protocol || protocol === 'blob:' /* another address every time */) return
  on = true; place = protocol === 'about:' ? build : pathname; reading(async () => {
    const d = await open(); if (!d) return off(); const t = d.transaction(['shelves', 'things']), s = await asks<Shelf | undefined>(t.objectStore('shelves').get(place))
    if (!s || s.build !== build || broken) { shelf = { build, at: 0, visit: 1, things: {}, turns: {} }; stale = !!s } else { shelf = { ...s, visit: s.visit + 1 }; await read(t.objectStore('things'), s.first ?? '') }
  })
}
/** Another scene is coming, by the name that says what is built for it. ahead: perhaps, for this one goes on. */
export function expect(next: string, ahead = false): void {
  if (!on) return; const before = scene; if (!ahead) { scene = next; clearTimeout(timer) }
  const was = coming; reading(async () => { await was; if (shelf && !ahead) { if (!before && shelf.first !== next) { shelf.first = next; news = true } if (before === 'title' && next !== 'title' && shelf.next !== next) { shelf.next = next; news = true } } const d = await open(); if (d && shelf) await read(d.transaction('things').objectStore('things'), next) })
}
/** Is something still being read? */ let reads = 0
export const awaited = (): boolean => on && reads > 0
/** Resolves when it has been read, or after so many milliseconds: then what is needed is worked out. */
export const ready = (most = 300): Promise<unknown> => awaited() ? Promise.race([coming, new Promise((r) => setTimeout(r, most))]) : Promise.resolve()
const reading = (f: () => Promise<unknown>) => { reads++; coming = f().catch(off).finally(() => { reads-- }) }
/** Notes that this scene needs it. */
export function needs(name: string): Thing | undefined { const x = shelf?.things[name]; if (x) { if (!x.for.includes(scene)) { x.for.push(scene); news = true } if (x.visit !== shelf!.visit) { x.visit = shelf!.visit; news = true } } return x }
/** What lay there under this name, or nothing. */
export function take(name: string): unknown { needs(name); given.add(name); return had.get(name) }
/** The game has let go of it. */
export function dropped(name: string): void { given.delete(name) }
/** Something new for the shelf, after so many milliseconds of work. pack() makes plain numbers and lists of it when it is put there, or gives nothing as long as a part of it is still on its way. */
export function keep(name: string, pack: () => unknown, ms: number): void { if (on && ms >= WORTH && !needs(name)) fresh.set(name, { pack, ms, for: scene }) }

const weigh = (v: any): number => ArrayBuffer.isView(v) ? v.byteLength : typeof v === 'string' ? v.length : Array.isArray(v) ? v.reduce((n, x) => n + weigh(x), 8) : v && typeof v === 'object' ? Object.values(v).reduce<number>((n, x) => n + weigh(x), 16) : 8
/** Waits until the page has nothing to do, and says for how many milliseconds. */
const idle = () => new Promise<number>((r) => { if (typeof requestIdleCallback === 'function') requestIdleCallback((d) => r(d.didTimeout ? 4 : d.timeRemaining()), { timeout: 1000 }); else setTimeout(() => r(4), 100) })
/** Some time after a scene has begun what is new is put away. */
export function tend(after = 2000): void { if (on) { clearTimeout(timer); timer = setTimeout(() => void settle(), after) } }
/** @internal Puts it away now, a little in every idle moment: a slow phone takes some milliseconds for a megabyte. */
export async function settle(): Promise<void> {
  if (!on || busy) return; busy = true
  try {
    await coming; had.clear() /* the scene stands: whatever it needed of this it has */; const d = await open(), s = shelf; if (!d || !s) return; const things = () => d.transaction('things', 'readwrite').objectStore('things')
    if (stale) { stale = false; await asks(things().delete(all(place))) } const note = () => asks(d.transaction('shelves', 'readwrite').objectStore('shelves').put({ ...s, at: s.at = Date.now() }, place)); let left = 0, batch: Promise<unknown>[] = []
    for (const [name, x] of [...fresh]) {
      // Is it another one at every visit, such as a land by the roll of dice, nothing of its kind is worth keeping.
      const kind = `${name.split(' ')[0]} ${x.for}`; if (!turned.has(kind)) { turned.add(kind); for (const [k, o] of Object.entries(s.things)) if (o.visit < s.visit && o.for.join() === x.for && k.startsWith(name.split(' ')[0] + ' ')) { delete s.things[k]; await asks(things().delete([place, k])); turned.add(`${kind} again`) } if (turned.has(`${kind} again`)) { s.turns[kind] = (s.turns[kind] ?? 0) + 1; news = true } } if (s.turns[kind] >= 3) { fresh.delete(name); continue }
      if (left <= 0) { if (batch.length) { await Promise.all(batch); await note(); batch = [] } left = await idle() } const v = x.pack(); if (v === undefined) continue; fresh.delete(name); const n = weigh(v); if (n > ROOM / 3 || x.ms < n / 1e6 * RATE) continue; left -= 0.2 + n / 1e5
      try { batch.push(asks(things().put(v, [place, name])).then(() => { s.things[name] = { n, ms: x.ms, visit: s.visit, for: [x.for] }; news = true }, () => { /* there is no room: the next visit works it out again */ })) } catch { /* it cannot be stored */ }
    } await Promise.all(batch)
    if (scene === 'title' && s.next) expect(s.next, true) // most likely somebody presses Play
    if (!news && s.at) return; news = false
    // What nobody has needed for the longest goes when there is too much, and of that what saves the least time for its size: first of this game, then of the others.
    let sum = Object.values(s.things).reduce((n, x) => n + x.n, 0); for (const [name, x] of Object.entries(s.things).sort(([, a], [, b]) => a.visit - b.visit || a.ms / a.n - b.ms / b.n)) { if (sum <= ROOM) break; sum -= x.n; delete s.things[name]; await asks(things().delete([place, name])) }
    await note(); const t = d.transaction('shelves').objectStore('shelves'), [names, others] = await Promise.all([asks(t.getAllKeys()), asks(t.getAll() as IDBRequest<Shelf[]>)]), list = names.map((k, i) => ({ k, at: others[i].at, n: Object.values(others[i].things).reduce((n, x) => n + x.n, 0) })).sort((a, b) => a.at - b.at); let house = list.reduce((n, x) => n + x.n, 0)
    for (const x of list) { if (house <= HOUSE) break; if (x.k === place) continue; house -= x.n; const w = d.transaction(['shelves', 'things'], 'readwrite'); w.objectStore('things').delete(all(String(x.k))); await asks(w.objectStore('shelves').delete(x.k)) }
  } catch { off() } finally { busy = false }
}
