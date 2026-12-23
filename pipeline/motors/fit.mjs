// Fittings that many machines share: wheels, seats, steering, lamps, mirrors, wipers, handles, plates, pipes.
import { V, circle, outline, rounded, clamp } from './kit.mjs'

/** Lamps by number: what the engine switches (engine/kit/garage/motor.ts knows the same list). */
export const LAMP = { head: 1, tail: 2, brake: 3, left: 4, right: 5, back: 6, blue: 7, red: 8, dash: 9, work: 10, sign: 11 }

/** A tyre on its rim, standing at [x, r, z]; x > 0 is the left side. w wide, rim: a region, hub: how far the middle stands out. */
export function wheel(b, name, at, r, w, o = {}) {
  const left = at[0] >= 0, rr = o.rim ?? r * 0.6, part = b.part(name, at); b.with({ part }, () => b.at(at, [0, 0, left ? -90 : 90], () => {
    const h = w / 2, s = r - rr, tread = o.tread ?? 'tread', n = o.sides ?? 22, face = o.face ?? 'rim_car'
    b.with({ region: tread }, () => b.lathe([[r * 0.985, -h * 0.8], [r, -h * 0.55], [r, h * 0.55], [r * 0.985, h * 0.8]], n, { each: o.each ?? true }))
    b.with({ region: 'sidewall' }, () => { for (const k of [1, -1]) { const side = k > 0 ? [[rr, h * 0.72], [rr + s * 0.2, h * 0.95], [rr + s * 0.62, h], [r * 0.985, h * 0.8]] : [[rr, -h * 0.72], [rr + s * 0.4, -h], [r * 0.985, -h * 0.8]]; b.lathe(k > 0 ? side.reverse() : side, n, { flat: 1 }) } })
    if (o.lugs && b.mid) b.with({ region: 'rubber' }, () => { const m = b.fine ? o.lugs : Math.round(o.lugs / 2); for (let i = 0; i < m * 2; i++) { const a = i / m / 2 * 360, k = i % 2 ? 1 : -1; b.at([0, 0, 0], [0, a, 0], () => b.at([0, h * 0.48 * k, r + 0.012], [0, 0, 32 * k], () => b.box(r * 0.11, w * 0.58, 0.05, 0.008))) } })
    const deep = o.deep ?? 0.03, hub = o.hub ?? 0.01, e = h * 0.74
    b.with({ region: face }, () => b.lathe([[rr * 1.02, e], [rr * 0.95, e + 0.006], [rr * 0.87, e - deep], [rr * 0.6, e - deep * 0.5], [rr * 0.36, e - deep * 0.8], [rr * 0.26, e + hub], [0, e + hub + 0.004]], n, { flat: 1 }))
    b.with({ region: 'iron' }, () => { b.lathe([[0, -e], [rr * 1.02, -e]].reverse(), 14);  })
    if (b.fine && o.valve) b.with({ region: 'black' }, () => b.at([rr * 0.8, e - deep * 0.6, 0], [0, 0, -20], () => b.lathe([[0.004, 0], [0.004, 0.028, 1], [0, 0.03]], 6)))
  }))
}
/** What the wheel turns in. */
export const arch = (b, x0, x1, y, z, r) => b.pair(() => b.with({ region: 'under', dark: 0.8 }, () => { const n = b.n(12, 6), p = (a, x) => [x, y + Math.sin(a) * r, z + Math.cos(a) * r], a0 = -0.35, a1 = Math.PI + 0.35, rows = [x0, x1].map((x) => Array.from({ length: n + 1 }, (_, i) => p(a0 + (a1 - a0) * i / n, x))); b.skin(rows); const c = [x0, y, z], l = rows[0]; b.add([...l, c], [...l, c].map(() => [1, 0, 0]), null, l.slice(1).flatMap((_, i) => [i, i + 1, l.length])) }))

/** A seat, its cushion's middle at the origin, looking ahead. */
export function seat(b, w = 0.5, o = {}) {
  const region = o.region ?? 'seat', back = o.back ?? 0.56, side = o.side ?? 'vinyl'
  b.with({ region }, () => { b.at([0, 0, 0.02], [-6, 0, 0], () => b.pad(w, 0.15, 0.5, { p: 6, seg: 5 })); b.at([0, 0.07 + back / 2, -0.27], [-(o.lean ?? 14), 0, 0], () => { b.pad(w * 0.96, back, 0.13, { p: 6, seg: 5 }); if (o.rest !== false && b.mid) b.at([0, back / 2 + 0.11, 0], () => b.pad(w * 0.55, 0.17, 0.1, { p: 4, seg: 4 })) }) })
  if (b.mid) b.with({ region: side }, () => { b.at([0, -0.07, 0], () => b.box(w * 0.86, 0.09, 0.44, 0.02)); if (o.rest !== false) b.at([0, 0.07 + back + 0.02, -0.27 - Math.tan((o.lean ?? 14) / 57.3) * back / 2], () => { for (const x of [-0.05, 0.05]) b.tube([[x, -0.04, 0], [x, 0.06, 0]], 0.006, 5, { region: 'chrome', caps: false }) }) })
}
/** A bench for the back or for a bus. */
export const bench = (b, w, o = {}) => seat(b, w, { rest: false, ...o })
/** The steering wheel: a part that turns about its own z axis. at: its middle; tilt: degrees its face leans back. */
export function steering(b, at, tilt = 28, r = 0.19, o = {}) {
  b.steer = { at: b.flip ? [-at[0], at[1], at[2]] : at, tilt }; const part = b.part('steering', at, o.parent)
  b.with({ part }, () => b.at(at, [tilt, 0, 0], () => {
    b.with({ region: o.region ?? 'black' }, () => { const n = b.n(20, 8); b.sweep(circle(0, 0, r, n).map(([x, y]) => [x, y, 0]), circle(0, 0, 0.0145, b.n(6, 3)), { closed: true, keep: true, up: [0, 0, 1] }); if (b.mid) { b.at([0, -0.012, 0.03], () => b.pad(r * 0.95, r * 0.62, 0.05, { p: 5, seg: 4 })); for (const a of o.spokes ?? [8, 172, 270]) b.sweep([[Math.cos(a / 57.3) * r * 0.35, Math.sin(a / 57.3) * r * 0.35 - 0.01, 0.025], [Math.cos(a / 57.3) * r * 0.98, Math.sin(a / 57.3) * r * 0.98, 0]], circle(0, 0, 1, 6).map(([x, y]) => [x * 0.02, y * 0.007]), { keep: true, caps: false }) } })
  }))
  if (b.mid) b.with({ region: 'black' }, () => b.at(at, [tilt, 0, 0], () => { b.at([0, 0, 0.12], [90, 0, 0], () => b.lathe([[0.034, -0.06], [0.034, 0.16]], 10)); if (b.fine) for (const s of [1, -1]) b.tube([[0, 0, 0.07], [s * 0.13, 0.01, 0.06]], 0.006, 5) }))
}
/** A round lamp looking along +z at the origin: bowl, bulb, chrome ring and glass. */
export function roundLamp(b, r, lamp = LAMP.head, o = {}) {
  b.at([0, 0, 0], [90, 0, 0], () => {
    b.with({ region: 'reflector', lamp }, () => b.lathe([[0.012, -r * 0.6], [r * 0.55, -r * 0.42], [r * 0.95, 0]].map(([x, y]) => [x, y]), 18, { flat: 1, back: 1 }))
    if (b.fine) b.with({ region: 'bulb', lamp }, () => b.lathe([[0.012, -r * 0.6], [0.012, -r * 0.3], [0.0001, -r * 0.24]], 8))
    b.with({ region: o.ring ?? 'chrome' }, () => b.lathe([[r * 1.12, -(o.long ?? 0.03)], [r * 1.12, 0.006], [r * 1.05, 0.014], [r * 0.95, 0.006], [r * 0.94, -0.004]], 22))
    if (o.shell) b.with({ region: o.shell }, () => b.lathe([[0.01, -r * 1.25], [r * 0.6, -r * 1.05], [r * 1.02, -r * 0.45], [r * 1.12, -0.02]], 18))
    b.with({ mat: 'motors/glass', region: 'lens_clear', lamp }, () => b.lathe([[r * 0.95, 0.002], [r * 0.6, r * 0.16], [r * 0.25, r * 0.22], [0.0001, r * 0.235]], 16))
  })
}
/** A lamp behind a pane, on a shell: a bowl as deep as deep, a bulb, and glass flush with the body. */
export function paneLamp(b, shell, view, shape, o = {}) {
  const lamp = o.lamp ?? LAMP.head
  b.with({ region: 'reflector', lamp }, () => { b.panel(shell, view, shape, { deep: o.deep ?? 0.055, hem: 0, gap: 0.004, grid: 0.1 }) }); b.with({ region: 'chrome' }, () => wall(b, shell, view, shape, o.deep ?? 0.055))
  if (b.fine) { const u = shape.reduce((s, p) => s + p[0], 0) / shape.length, v = shape.reduce((s, p) => s + p[1], 0) / shape.length, [p, n] = b.on(shell, view, u, v); b.with({ region: 'bulb', lamp }, () => b.at(V.add(p, n, -(o.deep ?? 0.055)), () => b.pad(0.05, 0.05, 0.05, { p: 2, seg: 3 }))) }
  b.with({ mat: 'motors/glass', region: 'lens_clear', lamp }, () => b.panel(shell, view, shape, { deep: 0.002, hem: 0, gap: 0.002, grid: 0.1 }))
}
/** The wall of a hole in a shell, from the skin to deep under it. */
export function wall(b, shell, view, shape, deep) { const l = [...shape, shape[0]].map(([u, v]) => b.on(shell, view, u, v)); b.skin([l.map(([p, n]) => V.add(p, n, -deep)), l.map(([p]) => p)], { crease: 40 }); b.skin([l.map(([p]) => p), l.map(([p, n]) => V.add(p, n, -deep))], { crease: 40 }) }
/** A coloured lamp glass on the skin itself. */
export const lens = (b, shell, view, shape, region, lamp, o = {}) => { b.with({ region, lamp }, () => b.panel(shell, view, shape, { deep: -0.004, hem: 0.012, bevel: 0.006, grid: 0.12, ...o })) }

export function mirror(b, at, o = {}) { // on the left; at: where it holds on to the door
  const w = o.w ?? 0.17, h = o.h ?? 0.11, out = o.out ?? 0.1, up = o.up ?? 0.05, x = at[0] + out + w / 2
  b.with({ region: o.arm ?? 'black' }, () => b.tube([at, [at[0] + out * 0.6, at[1] + up * 0.4, at[2] + 0.01], [x - w * 0.3, at[1] + up, at[2]]], o.thin ?? 0.012, 6))
  b.at([x, at[1] + up + h * 0.15, at[2]], [0, -6, 0], () => { b.with({ region: o.region ?? 'black' }, () => b.pad(w, h, 0.075, { p: 4.5, seg: 5, bend: (p) => [p[0], p[1], p[2] > 0 ? p[2] : p[2] * 0.35] })); if (b.mid) b.with({ region: 'chrome' }, () => b.at([0, 0, -0.0145], () => b.box(w * 0.88, h * 0.84, 0.002, 0))) })
}
/** Two wiper arms on a windscreen. seats: [x of the pivot, x and y of the blade's middle, half its length, its turn]. */
export function wipers(b, shell, view, list) { if (b.mid) for (const [px, py, mx, my, half, turn] of list) { const p = b.on(shell, view, px, py), q = b.on(shell, view, mx, my), lift = (a, k) => V.add(a[0], a[1], k), c = Math.cos(turn), s = Math.sin(turn), e = [-1, 0, 1].map((k) => lift(b.on(shell, view, mx + c * half * k, my + s * half * k), 0.008)); b.with({ region: 'black' }, () => { b.at(p[0], () => b.pad(0.03, 0.03, 0.03, { p: 3, seg: 2 })); b.tube([lift(p, 0.012), lift(q, 0.024)], 0.005, 4); b.sweep(e, [[0.004, -0.006], [0.004, 0.008], [-0.004, 0.008], [-0.004, -0.006]], { normals: [q[1], q[1], q[1]] }) }) } }
/** A pull handle in its dish, on the skin. */
export function handle(b, shell, view, u, v, o = {}) { const [p, n] = b.on(shell, view, u, v), w = o.w ?? 0.15, q = V.unit([n[2], 0, -n[0]]); void q
  b.with({ region: o.region ?? 'chrome' }, () => { const e = [-1, -0.75, 0, 0.75, 1].map((k) => { const [a, m] = b.on(shell, view, u + k * w / 2, v); return V.add(a, m, Math.abs(k) === 1 ? 0 : 0.026) }); b.sweep(e, circle(0, 0, 1, b.n(6, 3)).map(([x, y]) => [x * 0.013, y * 0.006]), { keep: true, normals: e.map(() => n) }) })
  if (b.mid) { b.with({ region: 'dark' }, () => b.panel(shell, view, outline([[u - w * 0.36, v - 0.02, 0.018], [u + w * 0.36, v - 0.02, 0.018], [u + w * 0.36, v + 0.02, 0.018], [u - w * 0.36, v + 0.02, 0.018]], 0.1, 2), { deep: -0.0012, hem: 0, gap: 0 })); b.with({ region: 'chrome' }, () => { const [a, m] = b.on(shell, view, u - w * 0.72, v - 0.005); b.at(a, [0, 0, -90], () => { void m; b.lathe([[0.011, 0], [0, 0.004]], 8) }) }) } }
/** A number plate at the origin, facing +z. */
export const plate = (b, region = 'plate1') => { b.with({ region }, () => b.box(0.32, 0.16, 0.006, 0.002)); if (b.fine) b.with({ region: 'black' }, () => b.at([0, 0, -0.006], () => b.box(0.34, 0.18, 0.008, 0.003))) }
export const exhaust = (b, path, r = 0.024, o = {}) => { b.with({ region: 'iron' }, () => { b.tube(path, r, 8, { round: 0.12, caps: false }); if (o.box) b.at(o.box, () => b.pad(o.wide ?? 0.24, 0.13, 0.5, { p: 6, seg: 4 })) }); b.with({ region: 'dark' }, () => { const e = path.at(-1), d = V.unit(V.sub(e, path.at(-2))); b.at(V.add(e, d, -0.004), [Math.abs(d[1]) > 0.7 ? 0 : 90, 0, 0], () => b.lathe([[0, 0], [r * 0.98, 0.001]].reverse(), 8)); b.at(V.add(e, d, -0.004), [Math.abs(d[1]) > 0.7 ? 180 : -90, 0, 0], () => b.lathe([[0, 0], [r * 0.98, 0.001]].reverse(), 8)) }) }
/** A lever with a knob. */
export const lever = (b, at, to, knob = 0.022, region = 'black') => { if (!b.mid) return; b.with({ region: 'chrome' }, () => b.tube([at, to], 0.007, 5)); b.with({ region }, () => b.at(to, () => b.pad(knob * 2, knob * 2.2, knob * 2, { p: 2, seg: 4 }))) }
/** A light bar or a beacon: a turning light under coloured glass. */
export const beacon = (b, at, lamp, region = 'blue', r = 0.075) => b.at(at, () => { b.with({ region: 'black' }, () => b.lathe([[r * 1.1, 0], [r * 1.1, 0.03, 1], [0, 0.03]], 16)); b.with({ region, lamp }, () => b.lathe([[r, 0.03], [r * 0.95, r * 1.5], [r * 0.6, r * 1.95], [0.0001, r * 2.05]], 16)) })
export const lightBar = (b, at, w, regions = ['blue', 'red']) => b.at(at, () => { b.with({ region: 'black' }, () => { b.box(w, 0.035, 0.2, 0.012); b.pair(() => b.at([w * 0.36, -0.045, 0], () => b.box(0.05, 0.07, 0.14, 0.01))) }); b.at([0, 0.075, 0], () => { b.with({ region: 'white' }, () => b.pad(w * 0.22, 0.12, 0.2, { p: 6, seg: 3 })); for (const [i, s] of [1, -1].entries()) b.with({ region: regions[i], lamp: i ? LAMP.red : LAMP.blue }, () => b.at([s * w * 0.3, 0, 0], () => b.pad(w * 0.38, 0.125, 0.23, { p: 7, seg: 5 }))) }) })
export const pipe = (b, path, r, region = 'black', o = {}) => b.with({ region }, () => b.tube(path, r, o.sides ?? 8, { round: o.round ?? 0.06, ...o }))
export const jerrycan = (b) => b.with({ region: 'olive' }, () => { b.pad(0.34, 0.44, 0.15, { p: 9, seg: 4 }); b.at([0, 0.235, 0], () => { b.tube([[-0.1, 0, 0], [-0.1, 0.04, 0], [0.06, 0.04, 0], [0.06, 0, 0]], 0.01, 5); b.at([0.13, 0, 0], () => b.lathe([[0.025, -0.02], [0.025, 0.02, 1], [0, 0.02]], 8)) }) })
export { circle, outline, rounded, clamp }
