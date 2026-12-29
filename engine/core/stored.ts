// What took long to work out is stored in the browser between visits, under a name that says all it was made of: so nothing in there can be
// out of date. Where a page may store nothing, everything is worked out as on the first visit. For the next scene of the same visit: kept.ts.
import { nameOf } from './kept'

const MOST = 80
let door: Promise<IDBDatabase | undefined> | undefined
const open = () => door ??= new Promise((r) => { try { const q = indexedDB.open('geco stored', 1); q.onupgradeneeded = () => { q.result.createObjectStore('all') }; q.onsuccess = () => r(q.result); q.onerror = q.onblocked = () => r(undefined) } catch { r(undefined) /* the page around the game forbids it */ } })
const asks = <T>(q: IDBRequest<T>) => new Promise<T | undefined>((r) => { q.onsuccess = () => r(q.result); q.onerror = () => r(undefined) })

/** What was stored under a name, or nothing. */
export async function fetched<T>(name: string): Promise<T | undefined> { const d = await open(); try { return d && await asks(d.transaction('all').objectStore('all').get(name)) } catch { return } }
/** Stores something made of plain numbers and lists. When there is too much of it all, it begins anew. */
export async function store(name: string, what: unknown): Promise<void> { const d = await open(); try { if (!d) return; const s = d.transaction('all', 'readwrite').objectStore('all'); if ((await asks(s.count()) ?? 0) >= MOST) s.clear(); s.put(what, name) } catch { /* no room: then the next visit works it out again */ } }
/** A short name for something made of numbers, texts and lists: whatever differs in it, the name does. */
export const digest = (of: unknown): string => nameOf(new TextEncoder().encode(JSON.stringify(of, (_, v) => ArrayBuffer.isView(v) ? nameOf(v as Float32Array) : v)))
