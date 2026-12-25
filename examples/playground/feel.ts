// The numbers of the feel as sliders. What was changed is printed as code, to be sent back as text and put into engine/char/motion/drive.ts and
// law.ts. It stays in the save of this browser, so that one can play with it for days.
import type { Game } from 'geco'
import { DRIVE } from 'geco/char/motion/drive'
import { HELP } from 'geco/char/motion/law'

type Table = Record<string, unknown>
const TABLES: Record<string, Table> = { DRIVE, HELP }, FIRST = JSON.parse(JSON.stringify(TABLES)) as Record<string, Table>, KEY = 'feel'
/** In plain words, where the name does not say enough. */
const WORDS: Record<string, string> = {
  'DRIVE.least': 'Slowest walk, share of a run', 'DRIVE.sprint': 'Push at which a sprint begins, and is full', 'DRIVE.first': 'First step at once, share of a run', 'DRIVE.gather': 'Gathers speed, m/s²', 'DRIVE.stop': 'Stops, m/s²', 'DRIVE.ease': 'Slows down to a lower stick, m/s²', 'DRIVE.turn': 'Turns, rad/s: standing, running, sprinting', 'DRIVE.tight': 'A tight turn: speed it costs, from how many radians',
  'DRIVE.skid': 'A skid: from how many radians, above which speed, brakes at', 'DRIVE.bleed': 'Loses what is over his top, m/s²', 'DRIVE.cap': 'Never faster than, in sprints: on the level, downhill', 'DRIVE.grade': 'A slope of 1: uphill takes, downhill gives', 'DRIVE.air': 'Stick in the air, m/s²', 'DRIVE.drift': 'Without it he loses, m/s²', 'DRIVE.round': 'Turns in the air, rad/s', 'DRIVE.tap': 'Rise that a tap leaves',
  'HELP.early': 'Pressed too early, still counts for, s', 'HELP.coyote': 'Jumps after the edge, s', 'HELP.chain': 'Next jump of a chain, s', 'HELP.wall': 'Wall kick: before the wall, after it, s', 'HELP.toes': 'Toes find an edge: metres, share of his height', 'HELP.short': 'Jump that would just miss: metres, more speed',
}
interface Num { table: string; key: string; at: string; words: string; get(): number; set(v: number): void; first: number }
/** Every number of the tables, also those in lists. */
const numbers = (): Num[] => Object.entries(TABLES).flatMap(([table, t]) => Object.entries(t).flatMap(([key, v]): Num[] => {
  const words = WORDS[`${table}.${key}`] ?? key, one = (o: Record<string, number>, k: string, f: Record<string, number>, at: string): Num => ({ table, key, at, words, get: () => o[k], set: (x) => { o[k] = x }, first: f[k] })
  return typeof v === 'number' ? [one(t as Record<string, number>, key, FIRST[table] as Record<string, number>, '')] : v && typeof v === 'object' ? Object.keys(v).filter((k) => typeof (v as Table)[k] === 'number').map((k) => one(v as Record<string, number>, k, FIRST[table][key] as Record<string, number>, Array.isArray(v) ? `${+k + 1}` : k)) : []
}))
/** Only what is not as it was: 'DRIVE: { gather: 26, turn: [22, 9, 5.5] }'. */
export function code() {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), print = (v: unknown): string => Array.isArray(v) ? `[${v.map(print).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${print(x)}`).join(', ')} }` : String(v)
  return Object.entries(TABLES).map(([name, t]) => [name, Object.fromEntries(Object.entries(t).filter(([k, v]) => !same(v, FIRST[name][k])))] as const).filter(([, t]) => Object.keys(t).length).map(([name, t]) => `${name}: ${print(t)}`).join('\n')
}
/** Puts in what was kept by the last visit. */
export function recall(kept?: Record<string, number>) { for (const n of numbers()) { const v = kept?.[`${n.table}.${n.key}.${n.at}`]; if (typeof v === 'number') n.set(v) } }

/** About so much, as 1, 2 or 5 and noughts. */
const round = (x: number) => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return p * (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) }

export function feel(g: Game) {
  const sheet = g.ui.shell.sheet('Feel', '', { wide: true, cls: 'ui-settings' }), all = numbers(), out = document.createElement('pre'); out.style.cssText = 'margin:0;padding:.8em 1em;border-radius:.6em;background:#0001;white-space:pre-wrap;user-select:text;-webkit-user-select:text;font:500 .85em/1.5 ui-monospace,monospace'
  const kept: Record<string, number> = { ...g.save[KEY] }, tell = () => { out.textContent = code() || 'Nothing is changed. What you change stands here as code.' }
  sheet.body.style.display = 'block'; let last = ''
  for (const n of all) {
    const row = document.createElement('div'), top = n.first ? Math.abs(n.first) * 3 : 1, unit = round((Math.abs(n.first) || 0.2) / 20), head = `${n.table}.${n.key}`; row.className = 'ui-row'; row.dataset.f = ''; row.tabIndex = -1; row.style.paddingBlock = '.45em'
    row.innerHTML = `<b>${last === head ? '' : n.words}<small>${head}${n.at && ` ${n.at}`}</small></b><span style="position:relative;flex:0 0 38%;height:1.5em;border-radius:9em;background:currentColor;opacity:.25"></span><i style="position:absolute;right:calc(12*var(--g-u,1px) + 4.2em);height:.9em;border-radius:9em;background:var(--g-accent-dark,#d90);pointer-events:none"></i><output style="flex:0 0 3.4em;text-align:right;font-variant-numeric:tabular-nums"></output>`; last = head
    const bar = row.children[1] as HTMLElement, fill = row.children[2] as HTMLElement, value = row.children[3] as HTMLElement
    const draw = () => { const v = n.get(), b = bar.getBoundingClientRect(), r = row.getBoundingClientRect(); value.textContent = String(v); value.style.fontWeight = v === n.first ? '500' : '800'; fill.style.right = 'auto'; fill.style.left = `${b.left - r.left + 4}px`; fill.style.width = `${Math.max(0.03, Math.min(1, v / top)) * (b.width - 8)}px` }
    const put = (v: number) => { const x = Math.max(0, Math.min(top, +(Math.round(v / unit) * unit).toFixed(4))); if (x === n.get()) return; n.set(x); if (x === n.first) delete kept[`${n.table}.${n.key}.${n.at}`]; else kept[`${n.table}.${n.key}.${n.at}`] = x; g.save[KEY] = { ...kept }; draw(); tell() }
    const drag = (e: PointerEvent) => { const b = bar.getBoundingClientRect(); put((e.clientX - b.left) / b.width * top) }; bar.addEventListener('pointerdown', (e) => { bar.setPointerCapture(e.pointerId); drag(e) }); bar.addEventListener('pointermove', (e) => { if (e.buttons) drag(e) }); bar.addEventListener('click', (e) => e.stopPropagation())
    Object.assign(row, { _adjust: (dx: number) => { if (!dx) return false; put(n.get() + dx * unit); return true } }); row.addEventListener('pick', () => { put(n.first) }); sheet.body.append(row); draw()
  }
  tell(); const copy = document.createElement('button'); copy.className = 'ui-btn main'; copy.style.margin = '.7em 0'; copy.dataset.f = ''; copy.textContent = 'Copy as code'; copy.addEventListener('pick', () => { void navigator.clipboard?.writeText(code()); console.info(code()) }); sheet.body.prepend(out, copy)
  g.ui.nav.focus(sheet.body.querySelector<HTMLElement>('.ui-row')!, true)
}
