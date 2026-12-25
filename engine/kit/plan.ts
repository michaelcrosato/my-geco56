// The map of a level, drawn from the level itself: what has been seen so far, doors and locks, papers, hiding places, what one is after. A plan on worn paper with a red pencil, or a screen where the world has screens.
import type { Game } from '../game'
import { Rng, toVec } from '../core/math'
import type { Level } from '../world/level/level'
import type { LevelRoom } from '../world/level/map'
import type { Paper } from './papers'
import { paintSheet } from './sheet'

const SCREENS = /scifi|station|spaceship|lab|server|bunker/, HAND = 'Caveat,"Segoe Print","Bradley Hand",cursive', TERM = 'VT323,"Courier New",monospace'
const levels = (g: Game): Level[] => ((g as any)._levels?.() ?? []).filter((l: Level) => !l.outdoors && l.rooms.length > 1)
/** Rooms that somebody has been in, by level: part of the round, so that a checkpoint keeps it. */
const seenOf = (g: Game): Record<string, number[]> => (g.state as any).$seen ??= {}
export const hasPlan = (g: Game) => levels(g).length > 0
/** Remembers the rooms people stand in. */
export function planTick(g: Game) {
  if (g.clock.tick % 12 || g.demo) return; const all = levels(g); if (!all.length) return; const seen = seenOf(g)
  all.forEach((l, i) => { for (const p of g.players) { const e = p.entity; if (!e || p.bot) continue; const r = l.roomAt(e.pos); if (!r || e.pos.x < r.min.x - 1 || e.pos.x > r.max.x + 1) continue; const s = seen[i] ??= []; if (!s.includes(r.id)) s.push(r.id) } })
}
const title = (t: string) => { const s = t.replace(/_(old|\d+)$/, '').replace(/^old_/, '').replace(/_/g, ' '); return s[0].toUpperCase() + s.slice(1) }
/** Draws the storey the player is on into a sheet of its own, as large as there is room. */
export function drawPlan(g: Game, W: number, H: number, papers: Paper[], floor?: number): { el: HTMLCanvasElement; floors: number[]; floor: number } | undefined {
  const all = levels(g), me = g.player?.entity, at = me?.pos; let li = at ? all.findIndex((l) => l.inside(at)) : 0; if (li < 0) li = 0; const l = all[li]; if (!l) return
  const seen = new Set(seenOf(g)[li] ?? []), here = at ? l.under(at)?.floor ?? 0 : 0, f = floor ?? here, rooms = l.rooms.filter((r) => r.floor === f), known = rooms.filter((r) => seen.has(r.id)), near = new Set<LevelRoom>(); for (const r of known) for (const n of r.next) if (n.floor === f && !seen.has(n.id)) near.add(n)
  const screen = SCREENS.test(l.o.style ?? '') || /scifi|neon|blueprint|pixel/.test(g.ui.themeName), dpr = Math.min(2, devicePixelRatio || 1), c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; c.style.cssText = `width:${W}px;height:${H}px`
  if (!screen) paintSheet(c, 'report', W, H, `plan ${l.seed}`, {}); const x = c.getContext('2d')!; x.setTransform(c.width / W, 0, 0, c.height / H, 0, 0); if (screen) { x.fillStyle = '#04110c'; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(90,220,150,.08)'; for (let i = 0; i < W; i += 18) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke() } for (let i = 0; i < H; i += 18) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i); x.stroke() } }
  // What is known decides the size, not what is still to come: the way on lies where the lines stop.
  const show = known.length ? [...known, ...near] : rooms, x0 = Math.min(...show.map((r) => r.min.x)), x1 = Math.max(...show.map((r) => r.max.x)), z0 = Math.min(...show.map((r) => r.min.z)), z1 = Math.max(...show.map((r) => r.max.z)), pad = Math.min(W, H) * 0.12, k = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0), 90), ox = W / 2 - (x0 + x1) / 2 * k, oy = H / 2 - (z0 + z1) / 2 * k + (screen ? 0 : 4), X = (v: number) => ox + v * k, Y = (v: number) => oy + v * k
  const ink = screen ? '#7dffb0' : '#2b241b', red = screen ? '#ffb347' : '#9c2018', soft = screen ? 'rgba(125,255,176,.1)' : 'rgba(60,46,28,.09)', font = screen ? TERM : HAND, r = new Rng(`plan ${l.seed}`), px = Math.max(13, Math.min(26, W / 40, k * 0.9)), wob = screen ? 0 : 0.9
  const line = (ax: number, ay: number, bx: number, by: number, w: number, col = ink, alpha = 1) => { x.globalAlpha = alpha; x.strokeStyle = col; x.lineCap = 'round'; for (let n = 0; n < (screen ? 1 : 2); n++) { const j = () => r.range(-wob, wob); x.lineWidth = w * (n ? 0.55 : 1); x.beginPath(); x.moveTo(ax + j(), ay + j()); x.quadraticCurveTo((ax + bx) / 2 + j() * 1.6, (ay + by) / 2 + j() * 1.6, bx + j(), by + j()); x.stroke() } x.globalAlpha = 1 }
  const text = (s: string, tx: number, ty: number, size: number, col = ink) => { x.font = `${screen ? 400 : 600} ${size}px ${font}`; x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, tx, ty) }
  const half = l.cell / 2, cells = l.cells.filter((q) => q.floor === f), at_ = (col: number, row: number) => l.read.storeys[f]?.at(col, row)
  for (const q of cells) if (q.room && (seen.has(q.room.id) || near.has(q.room)) && q.kind !== 'wall') {
    const on = seen.has(q.room.id), a = X(q.pos.x - half), b = Y(q.pos.z - half), s = l.cell * k; if (on) { x.fillStyle = soft; x.fillRect(a, b, s, s) } if (q.kind === 'pool') { x.globalAlpha = 0.5; for (let n = 1; n < 4; n++) line(a + 3, b + s * n / 4, a + s - 3, b + s * n / 4, 1, ink, 0.35) } if (q.kind === 'stairs') for (let n = 1; n < 5; n++) line(a + s * n / 5, b + 2, a + s * n / 5, b + s - 2, 1.2, ink, 0.7)
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const n = at_(q.col + dx, q.row + dz); if (n && n.room === q.room && n.kind !== 'wall') continue; if (n && (n.kind === 'arch' || n.kind === 'door')) continue; if (n && n.room && n.kind !== 'wall' && n.kind !== 'mass' && n.kind !== 'window') continue; const mx = a + s / 2 + dx * s / 2, my = b + s / 2 + dz * s / 2; line(mx - dz * s / 2, my - dx * s / 2, mx + dz * s / 2, my + dx * s / 2, on ? 2.6 : 1.1, ink, on ? 1 : 0.34) }
  }
  // Words never lie on each other: the names of rooms first, then those of keys, where there is room for them.
  const keys: [string, number, number, number][] = [], words: [number, number, number, number][] = [], fits = (s: string, a: number, b: number, size: number) => { x.font = `600 ${size}px ${font}`; const w = x.measureText(s).width / 2 + 3, h = size * 0.55; if (a - w < 4 || a + w > W - 4 || words.some((q) => a - w < q[2] && a + w > q[0] && b - h < q[3] && b + h > q[1])) return false; words.push([a - w, b - h, a + w, b + h]); return true }
  // Doors: a gap with a leaf, crossed out in red while it is locked.
  for (const d of l.doors) {
    const q = l.under(d.pos); if (!q || q.floor !== f) continue; const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([a, b]) => at_(q.col + a, q.row + b)?.room).filter(Boolean) as LevelRoom[]; if (!sides.some((s) => seen.has(s.id))) continue; const w = Math.max(5, d.width * k / 2), dx = Math.cos(d.yaw) * w, dz = -Math.sin(d.yaw) * w, a = X(d.pos.x), b = Y(d.pos.z)
    const tx = Math.sin(d.yaw) * l.cell * k / 2, tz = Math.cos(d.yaw) * l.cell * k / 2; for (const m of [-1.15, 1.15]) line(a + dx * m - tx, b + dz * m - tz, a + dx * m + tx, b + dz * m + tz, 1.6, ink, 0.8)
    line(a - dx, b - dz, a + dx, b + dz, d.locked ? 4 : 2.2, d.locked ? red : ink, d.locked ? 1 : 0.55); if (d.locked) { x.strokeStyle = red; x.lineWidth = 2; const s = Math.max(4, px * 0.3); x.strokeRect(a - s, b - s * 0.2 - (Math.abs(dx) > Math.abs(dz) ? s * 2.4 : 0), s * 2, s * 1.5); x.beginPath(); x.arc(a, b - s * 0.2 - (Math.abs(dx) > Math.abs(dz) ? s * 2.4 : 0), s * 0.66, Math.PI, 0); x.stroke(); if (typeof d.key === 'string' && k > 5) keys.push([d.key, a, b, s]) }
  }
  for (const q of known) if (q.theme && q.kind === 'room') { const [w, d] = q.size, name = title(q.theme), s = Math.min(Math.max(px * 1.15, W / 42), w * k / (name.length * 0.46)); if (s > 8.5 && d * k > s * 1.3) { fits(name, X(q.center.x), Y((q.min.z + q.max.z) / 2 - Math.min(0.24 * d, d / 2 - s / k)), s); x.save(); x.globalAlpha = 0.86; if (!screen) { x.translate(X(q.center.x), Y(q.center.z)); x.rotate(r.range(-0.05, 0.05)); x.translate(-X(q.center.x), -Y(q.center.z)) } text(name, X(q.center.x), Y((q.min.z + q.max.z) / 2 - Math.min(0.24 * d, d / 2 - s / k)), s); x.restore() } } else r.next()
  for (const [word, a, b, s] of keys) { const size = Math.max(13, px * 0.95), side = x.measureText(word).width / 2 + s * 2.4; for (const [u, v] of [[a, b + size * 0.95], [a, b - s * 3.4 - size * 0.4], [a + side, b - s], [a - side, b - s]]) if (fits(word, u, v, size)) { text(word, u, v, size, red); break } }
  for (const q of near) text('?', X((q.min.x + q.max.x) / 2), Y((q.min.z + q.max.z) / 2), px, screen ? 'rgba(125,255,176,.5)' : 'rgba(43,36,27,.45)')
  const lies = (p: { x: number; y: number; z: number }) => { const u = l.under([p.x, p.y, p.z]); return !!u && u.floor === f }, known_ = (p: { x: number; y: number; z: number }) => { const u = l.roomAt([p.x, p.y, p.z]); return !!u && seen.has(u.id) && u.floor === f }
  for (const e of g.all('hideout')) if (known_(e.pos)) { const a = X(e.pos.x), b = Y(e.pos.z), s = px * 0.34; x.fillStyle = ink; x.globalAlpha = 0.6; x.fillRect(a - s, b - s, s * 2, s * 2); x.globalAlpha = 1 }
  for (const p of papers) if (p.where && known_({ x: p.where[0], y: p.where[1], z: p.where[2] })) { const a = X(p.where[0]), b = Y(p.where[2]), s = px * 0.4; x.fillStyle = screen ? '#04110c' : '#efe4cb'; x.strokeStyle = ink; x.lineWidth = 1.3; x.beginPath(); x.rect(a - s * 0.75, b - s, s * 1.5, s * 2); x.fill(); x.stroke(); for (const n of [-0.45, 0, 0.45]) line(a - s * 0.45, b + n * s, a + s * 0.45, b + n * s, 1, ink, 0.7) }
  // What one is after: ringed twice in red.
  const goal = g.player?.hud.quest ?? g.hud.quest, of = goal?.of, lead = g.player && g.guide.of(g.player)?.at(g.player), marks = [...typeof of === 'string' ? g.all(of).map((e) => e.pos.toArray()) : of ?? [], ...(lead ? [toVec(lead).toArray()] : [])]
  // The way there, where somebody has been already, in the same pencil.
  const way = g.player ? g.guide.of(g.player)?.way(g.player) ?? [] : []; for (let i = 1; i < way.length; i++) { const p = way[i - 1], q = way[i], n = Math.ceil(p.distanceTo(q) / 0.8); for (let j = 0; j < n; j += 2) { const u = p.clone().lerp(q, j / n), v = p.clone().lerp(q, Math.min(1, (j + 1) / n)); if (known_(u)) line(X(u.x), Y(u.z), X(v.x), Y(v.z), 2.4, red, 0.85) } }
  for (const m of marks) { const v = toVec(m as any); if (!lies(v)) continue; for (const n of [0, 1]) { x.strokeStyle = red; x.lineWidth = 2; x.beginPath(); x.ellipse(X(v.x) + r.range(-1, 1), Y(v.z) + r.range(-1, 1), px * (0.8 + n * 0.12), px * (0.68 + n * 0.1), r.range(-0.4, 0.4), n, n + 6) ; x.stroke() } }
  if (at && here === f) { const a = X(at.x), b = Y(at.z), y = me.yaw, s = px * 0.62; x.save(); x.translate(a, b); x.rotate(Math.PI - y); x.fillStyle = red; x.beginPath(); x.moveTo(0, -s); x.lineTo(s * 0.66, s * 0.72); x.lineTo(0, s * 0.32); x.lineTo(-s * 0.66, s * 0.72); x.closePath(); x.fill(); x.restore() }
  if (goal?.text) { const s = goal.text.replace(/[*_]/g, '').replace(/\[(\w+)\]/g, '$1'); let q = Math.max(14, Math.min(26, W / 30)); x.font = `600 ${q}px ${font}`; const w = x.measureText(s).width; if (w > W * 0.8) q *= W * 0.8 / w; text(s, W / 2, H - pad * 0.52, q, red) }
  return { el: c, floors: [...new Set(l.rooms.filter((q) => seen.has(q.id) || q.floor === here).map((q) => q.floor))].sort(), floor: f }
}
