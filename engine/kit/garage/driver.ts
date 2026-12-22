// Who sits at the wheel: a suit in the vehicle's colours and a dozen heads with character.
import { egg, lathe, loft, plate, rbox, tube, warp, type Coat, type Geo, type P3, type Shop } from './bodyshop'

interface Face { s: Shop; put(g: Geo, coat: string | Coat, at?: P3, rot?: P3, mirror?: boolean): void }
const fur = (c: string): Coat => ({ c, r: 0.72 }), PINK = fur('#f59aa8'), CREAM = fur('#fff3e2'), up: P3 = [-Math.PI / 2, 0, 0]
const cone = (r: number, h: number, soft = 0.25): Geo => lathe([[r, 0], [r * 0.92, h * 0.12], [r * (0.55 + soft * 0.4), h * 0.55], [r * soft, h * 0.93], [0, h]], 14, 2)
function eyes(f: Face, x: number, y: number, z: number, r = 0.05, look = 0.012) {
  f.put(egg(r * 0.86, r * 1.15, r * 0.6, { seg: 14 }), 'eye', [x, y, z], [0, x * 1.6, 0], true); f.put(egg(r * 0.5, r * 0.74, r * 0.4, { seg: 12 }), 'pupil', [x - look, y - 0.004, z + r * 0.33], [0, x * 1.6, 0], true); f.put(egg(r * 0.16, r * 0.18, r * 0.12, { seg: 6 }), { c: '#ffffff', r: 0.3, g: 0.7 }, [x - look + r * 0.16, y + r * 0.32, z + r * 0.62], undefined, true)
}
/** An open racing helmet in team colours, with a rim and a stripe. */
function openHelmet(f: Face, rx: number, ry: number, rz: number, low = 0.035) {
  const g = 0.014, R: [number, number, number] = [rx + g, ry + g, rz + g]
  f.put(egg(...R, { lat: [low, 0.25], seg: 22 }), 'paint'); f.put(egg(...R, { lat: [-0.09, low], lon: [0.21, 0.79], seg: 22 }), 'paint')
  f.put(egg(R[1] + 0.004, R[0] + 0.004, R[2] + 0.004, { lat: [-0.028, 0.028], lon: [0.29, 0.62], seg: 26 }), 'accent', [0, 0, 0], [0, 0, -Math.PI / 2])
  const rim: P3[] = []; const a = low * Math.PI * 2, b = -0.09 * Math.PI * 2, at = (lon: number, lat: number): P3 => [Math.sin(lon) * Math.cos(lat) * R[0], Math.sin(lat) * R[1], Math.cos(lon) * Math.cos(lat) * R[2]]
  for (const l of [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]) rim.push(at(l, a)); rim.push(at(1.36, a * 0.4), at(1.38, b * 0.55), at(1.55, b)); for (const l of [2.1, 2.7, 3.14, 3.58, 4.18]) rim.push(at(l, b)); rim.push(at(4.73, b), at(4.9, b * 0.55), at(4.92, a * 0.4))
  f.put(tube(rim, 0.011, { closed: true, seg: 6, steps: 2 }), 'dark')
}
const HEADS: Record<string, (f: Face) => void> = {
  racer(f) {
    const chin = (g: Geo) => warp(g, (x, y, z) => { const k = Math.max(0, -y / 0.2) * Math.max(0, z / 0.2); return [x * (1 - k * 0.12), y + k * 0.03, z + k * 0.05] })
    f.put(chin(egg(0.2, 0.2, 0.215, { seg: 26 })), 'paint'); f.put(chin(egg(0.203, 0.203, 0.218, { lon: [-0.2, 0.2], lat: [-0.055, 0.085], seg: 26 })), 'dark'); f.put(chin(egg(0.21, 0.209, 0.226, { lon: [-0.185, 0.185], lat: [-0.042, 0.072], seg: 26 })), 'glass')
    f.put(egg(0.205, 0.205, 0.22, { lat: [-0.03, 0.03], lon: [0.345, 0.76], seg: 30 }), 'accent', [0, 0, 0], [0, 0, -Math.PI / 2]); f.put(lathe([[0.05, 0], [0.05, 0.012], [0.035, 0.022], [0, 0.022]], 16), 'accent', [0.19, 0.0, 0.0], [0, Math.PI / 2, 0], true)
    f.put(rbox(0.1, 0.026, 0.03, 0.01), 'dark', [0, -0.112, 0.2])
  },
  ace(f) {
    f.put(egg(0.17, 0.185, 0.175, { seg: 22 }), 'skin'); f.put(egg(0.19, 0.2, 0.195, { lat: [0.03, 0.25], seg: 22 }), 'leather'); f.put(egg(0.19, 0.2, 0.195, { lat: [-0.12, 0.03], lon: [0.17, 0.83], seg: 22 }), 'leather'); f.put(rbox(0.05, 0.14, 0.09, 0.022), 'leather', [0.165, -0.12, 0.03], [0, 0, 0.12], true)
    f.put(lathe([[0.062, -0.03], [0.066, 0.02], [0.056, 0.032], [0.05, 0.02]], 18), 'gold', [0.075, 0.1, 0.16], [-0.35, 0.3, 0], true); f.put(egg(0.052, 0.052, 0.02, { seg: 14 }), 'sky', [0.077, 0.105, 0.17], [-0.35, 0.3, 0], true); f.put(egg(0.2, 0.026, 0.205, { lat: [-0.12, 0.12], seg: 24 }), 'dark', [0, 0.085, 0])
    eyes(f, 0.062, 0.012, 0.148, 0.032, 0.006); f.put(egg(0.032, 0.03, 0.036, { seg: 10 }), 'skin', [0, -0.035, 0.175]); f.put(tube([[0, -0.066, 0.178], [0.05, -0.07, 0.172], [0.105, -0.045, 0.15], [0.13, -0.02, 0.135]], [0.022, 0.024, 0.015, 0.006], { seg: 7 }), fur('#6b3f1f'), undefined, undefined, true)
    f.put(tube([[0.13, -0.2, 0.02], [0, -0.22, 0.11], [-0.13, -0.2, 0.02], [0, -0.19, -0.1]], 0.05, { closed: true, seg: 8 }), 'white'); f.put(warp(rbox(0.1, 0.025, 0.42, 0.012), (x, y, z) => [x * (1 + z * -0.6) + Math.sin(z * 9) * 0.02, y + Math.sin(z * 11) * 0.035, z]), 'white', [0.04, -0.17, -0.3], [0.1, 0, 0])
  },
  cat(f) {
    const c = fur('#f5a042'), d = fur('#d9772a'); f.put(egg(0.205, 0.178, 0.185, { seg: 24 }), c); openHelmet(f, 0.205, 0.178, 0.185, 0.05)
    f.put(cone(0.072, 0.17), c, [0.12, 0.145, -0.01], [-1.45, 0, -0.35], true); f.put(cone(0.045, 0.125), PINK, [0.122, 0.15, 0.018], [-1.38, 0, -0.35], true); eyes(f, 0.082, -0.005, 0.158, 0.05)
    f.put(egg(0.058, 0.045, 0.045, { seg: 14 }), CREAM, [0.036, -0.075, 0.165], undefined, true); f.put(egg(0.024, 0.017, 0.016, { seg: 8 }), PINK, [0, -0.047, 0.208]); f.put(tube([[0.07, -0.07, 0.19], [0.17, -0.055, 0.17]], 0.0045, { seg: 4 }), 'white', undefined, undefined, true); f.put(tube([[0.07, -0.085, 0.188], [0.165, -0.1, 0.165]], 0.0045, { seg: 4 }), 'white', undefined, undefined, true); f.put(egg(0.21, 0.182, 0.19, { lon: [0.2, 0.3], lat: [-0.03, 0.0] }), d, undefined, undefined, true)
  },
  bear(f) {
    const c = fur('#9a6238'); f.put(egg(0.21, 0.19, 0.19, { seg: 24 }), c); openHelmet(f, 0.21, 0.19, 0.19, 0.05); f.put(egg(0.068, 0.068, 0.04, { seg: 14 }), c, [0.155, 0.165, 0], undefined, true); f.put(egg(0.042, 0.042, 0.03, { seg: 12 }), fur('#d8a878'), [0.157, 0.165, 0.02], undefined, true)
    eyes(f, 0.08, 0.005, 0.168, 0.036, 0.006); f.put(egg(0.092, 0.07, 0.07, { seg: 16 }), fur('#e2ba8c'), [0, -0.065, 0.165]); f.put(egg(0.034, 0.024, 0.02, { seg: 10 }), 'pupil', [0, -0.035, 0.228])
  },
  panda(f) {
    f.put(egg(0.215, 0.19, 0.19, { seg: 24 }), fur('#fafafa')); openHelmet(f, 0.215, 0.19, 0.19, 0.055); const k = fur('#22232a'); f.put(egg(0.07, 0.07, 0.045, { seg: 14 }), k, [0.158, 0.168, 0], undefined, true)
    f.put(egg(0.062, 0.078, 0.03, { seg: 14 }), k, [0.088, -0.008, 0.152], [0, 0.45, -0.45], true); eyes(f, 0.082, 0.004, 0.168, 0.034, 0.005); f.put(egg(0.07, 0.05, 0.05, { seg: 14 }), fur('#ffffff'), [0, -0.075, 0.165]); f.put(egg(0.028, 0.019, 0.018, { seg: 10 }), 'pupil', [0, -0.055, 0.212])
  },
  bunny(f) {
    const c = fur('#f7f2ef'); f.put(egg(0.19, 0.18, 0.18, { seg: 24 }), c); openHelmet(f, 0.19, 0.18, 0.18, 0.05); const ear = (w: number, d: number) => loft([{ z: 0, w: w * 0.7, h: d }, { z: 0.12, w, h: d * 1.1 }, { z: 0.26, w: w * 0.9, h: d }, { z: 0.36, w: w * 0.45, h: d * 0.7 }], { ring: 12, cap: [0.03, 0] })
    f.put(ear(0.052, 0.026), c, [0.075, 0.15, -0.03], [-1.75, 0.2, -0.16], true); f.put(ear(0.03, 0.02), PINK, [0.076, 0.16, -0.018], [-1.75, 0.2, -0.16], true); eyes(f, 0.078, 0.0, 0.152, 0.048)
    f.put(egg(0.045, 0.036, 0.036, { seg: 12 }), c, [0.03, -0.072, 0.168], undefined, true); f.put(egg(0.02, 0.015, 0.014, { seg: 8 }), PINK, [0, -0.05, 0.2]); f.put(rbox(0.028, 0.04, 0.012, 0.005), 'white', [0, -0.112, 0.172])
  },
  fox(f) {
    const c = fur('#ea6a24'); f.put(egg(0.2, 0.172, 0.18, { seg: 24 }), c); openHelmet(f, 0.2, 0.172, 0.18, 0.055); f.put(cone(0.075, 0.21, 0.12), c, [0.125, 0.135, -0.01], [-1.42, 0, -0.3], true); f.put(cone(0.046, 0.15, 0.12), CREAM, [0.127, 0.14, 0.02], [-1.34, 0, -0.3], true)
    eyes(f, 0.085, 0.0, 0.15, 0.04); f.put(loft([{ z: 0, w: 0.1, h: 0.07 }, { z: 0.07, w: 0.065, h: 0.045 }, { z: 0.15, w: 0.028, h: 0.022 }], { ring: 14, cap: [0.015, null] }), c, [0, -0.055, 0.13]); f.put(loft([{ z: 0, w: 0.104, h: 0.01, d: 0.072 }, { z: 0.07, w: 0.068, h: 0.008, d: 0.048 }, { z: 0.15, w: 0.029, h: 0.006, d: 0.022 }], { ring: 14, cap: [0.012, null] }), CREAM, [0, -0.062, 0.13]); f.put(egg(0.021, 0.018, 0.018, { seg: 8 }), 'pupil', [0, -0.045, 0.3])
  },
  frog(f) {
    const c: Coat = { c: '#5cc64a', r: 0.4, k: 0.3 }; f.put(egg(0.225, 0.155, 0.19, { seg: 24 }), c); f.put(egg(0.228, 0.158, 0.193, { lat: [-0.25, -0.035], seg: 24 }), { c: '#eaf5c4', r: 0.5 }); f.put(egg(0.075, 0.075, 0.07, { seg: 16 }), c, [0.11, 0.135, 0.05], undefined, true)
    f.put(egg(0.055, 0.058, 0.03, { seg: 14 }), 'eye', [0.113, 0.142, 0.1], [0, 0.15, 0], true); f.put(egg(0.032, 0.038, 0.02, { seg: 12 }), 'pupil', [0.106, 0.138, 0.121], undefined, true); f.put(tube([[0.18, -0.005, 0.105], [0.1, -0.04, 0.175], [0, -0.05, 0.196], [-0.1, -0.04, 0.175], [-0.18, -0.005, 0.105]], 0.0075, { seg: 5 }), fur('#2f6d29')); f.put(egg(0.008, 0.006, 0.006, { seg: 6 }), 'pupil', [0.022, 0.03, 0.188], undefined, true)
    f.put(egg(0.17, 0.07, 0.16, { lat: [0, 0.25], seg: 20 }), 'paint', [0, 0.115, -0.07], [-0.25, 0, 0]); f.put(egg(0.175, 0.012, 0.165, { seg: 20 }), 'accent', [0, 0.115, -0.07], [-0.25, 0, 0])
  },
  robot(f) {
    f.put(rbox(0.34, 0.27, 0.3, 0.06, 3), 'paint'); f.put(rbox(0.28, 0.15, 0.06, 0.03, 2), 'black', [0, 0.015, 0.135]); f.put(rbox(0.062, 0.07, 0.03, 0.014), 'glow', [0.068, 0.02, 0.158], undefined, true); for (let k = -2; k <= 2; k++) f.put(rbox(0.018, 0.04, 0.02, 0.005), 'steel', [k * 0.03, -0.1, 0.146])
    f.put(lathe([[0.055, 0], [0.055, 0.03], [0.03, 0.05], [0, 0.05]], 14), 'steel', [0.165, 0, 0], [0, Math.PI / 2, 0], true); f.put(tube([[0, 0.13, 0], [0, 0.25, 0]], 0.012, { seg: 6 }), 'steel'); f.put(egg(0.034, 0.034, 0.034, { seg: 12 }), 'glow', [0, 0.265, 0]); f.put(rbox(0.36, 0.03, 0.32, 0.012), 'accent', [0, 0.1, 0])
  },
  alien(f) {
    const c: Coat = { c: '#9be34a', r: 0.38, k: 0.35 }; f.put(warp(egg(0.19, 0.22, 0.19, { seg: 24 }), (x, y, z) => { const k = 1 - Math.max(0, -y / 0.22) * 0.42 + Math.max(0, y / 0.22) * 0.1; return [x * k, y, z * k] }), c); f.put(egg(0.062, 0.085, 0.03, { seg: 16 }), 'pupil', [0.078, 0.005, 0.158], [0.08, 0.42, -0.5], true)
    f.put(tube([[0.05, -0.115, 0.118], [0, -0.128, 0.13], [-0.05, -0.115, 0.118]], 0.006, { seg: 5 }), fur('#3d6d1c')); f.put(tube([[0.07, 0.19, 0], [0.11, 0.29, 0.01], [0.15, 0.33, 0.04]], 0.011, { seg: 6 }), c, undefined, undefined, true); f.put(egg(0.032, 0.032, 0.032, { seg: 10 }), 'glow', [0.155, 0.335, 0.045], undefined, true)
    f.put(lathe([[0.17, 0], [0.19, 0.012], [0.19, 0.04], [0.17, 0.052]], 20), 'accent', [0, -0.2, 0], up)
  },
  skull(f) {
    const c: Coat = { c: '#f1ead6', r: 0.5 }; f.put(egg(0.19, 0.18, 0.19, { seg: 24 }), c); f.put(rbox(0.19, 0.12, 0.13, 0.04, 2), c, [0, -0.12, 0.085]); f.put(egg(0.058, 0.06, 0.04, { seg: 14 }), 'hole', [0.075, -0.005, 0.155], [0, 0.4, 0.2], true); f.put(egg(0.019, 0.019, 0.02, { seg: 8 }), { c: '#ff5a1f', r: 0.4, g: 3 }, [0.073, -0.005, 0.182], undefined, true)
    f.put(plate([[-0.022, 0], [0.022, 0], [0, 0.045]], 0.02, 0.004), 'hole', [0, -0.085, 0.176]); for (let k = -3; k <= 3; k++) f.put(rbox(0.006, 0.055, 0.01, 0.002), 'hole', [k * 0.025, -0.14, 0.148]); f.put(egg(0.2, 0.19, 0.2, { lat: [0.075, 0.25], seg: 22 }), 'paint'); f.put(lathe([[0.183, 0], [0.198, 0.0], [0.198, 0.028], [0.183, 0.028]], 26), 'accent', [0, 0.078, 0], up); f.put(tube([[-0.15, 0.09, -0.13], [-0.2, 0.07, -0.24], [-0.17, 0.03, -0.34]], [0.03, 0.026, 0.01], { flat: 0.35, seg: 8 }), 'accent')
  },
  astro(f) {
    f.put(egg(0.225, 0.225, 0.225, { seg: 26 }), 'white'); f.put(egg(0.23, 0.226, 0.232, { lon: [-0.17, 0.17], lat: [-0.1, 0.13], seg: 26 }), 'dark'); f.put(egg(0.236, 0.231, 0.24, { lon: [-0.15, 0.15], lat: [-0.08, 0.11], seg: 26 }), { c: '#ffb13d', r: 0.06, m: 1 }); f.put(lathe([[0.07, 0], [0.07, 0.03], [0.05, 0.045], [0, 0.045]], 16), 'paint', [0.205, 0, 0], [0, Math.PI / 2, 0], true); f.put(lathe([[0.18, 0], [0.2, 0.012], [0.2, 0.05], [0.18, 0.062]], 22), 'steel', [0, -0.22, 0], up); f.put(rbox(0.03, 0.09, 0.03, 0.01), 'accent', [0.235, 0.075, 0]); f.put(egg(0.016, 0.016, 0.016, { seg: 8 }), 'glow', [0.235, 0.13, 0])
  },
  duck(f) {
    const c = fur('#ffd536'); f.put(egg(0.19, 0.185, 0.185, { seg: 24 }), c); openHelmet(f, 0.19, 0.185, 0.185, 0.055); eyes(f, 0.083, 0.005, 0.15, 0.044); const bill: Coat = { c: '#ff8a1c', r: 0.4, k: 0.3 }; f.put(loft([{ z: 0, w: 0.085, h: 0.03, d: 0.012 }, { z: 0.06, w: 0.085, h: 0.022, d: 0.01 }, { z: 0.12, w: 0.092, h: 0.014, d: 0.01 }], { ring: 16, cap: [0.035, null] }), bill, [0, -0.045, 0.15], [-0.08, 0, 0]); f.put(loft([{ z: 0, w: 0.075, h: 0.006, d: 0.02 }, { z: 0.09, w: 0.07, h: 0.005, d: 0.014 }], { ring: 14, cap: [0.03, null] }), { c: '#e06a10', r: 0.45 }, [0, -0.068, 0.145], [0.1, 0, 0])
  },
}
export const DRIVERS = Object.keys(HEADS)
/** Puts a driver on a seat. hands is where the left hand holds on; feet where the left foot rests. */
export function seatDriver(s: Shop, look: string, seat: P3, o: { hands: P3; feet: P3; knee?: P3; hold?: string; lean?: number; big?: number }) {
  const k = o.big ?? 1, lean = o.lean ?? 0.12, [sx, sy, sz] = seat, at = (x: number, y: number, z: number): P3 => { const c = Math.cos(lean), n = Math.sin(lean); return [sx + x * k, sy + (y * c - z * n) * k, sz + (z * c + y * n) * k] }
  s.bone('driver', 'chassis', at(0, 0.08, 0)); s.bone('head', 'driver', at(0, 0.5, 0)); const b = { bone: 'driver' }
  const body = [{ z: 0, w: 0.15, h: 0.12, d: 0.12 }, { z: 0.14, w: 0.15, h: 0.115, d: 0.125 }, { z: 0.3, w: 0.175, h: 0.12, d: 0.13 }, { z: 0.42, w: 0.15, h: 0.095, d: 0.1 }, { z: 0.49, w: 0.075, h: 0.065, d: 0.06 }], place = { ...b, at: at(0, 0, 0), rot: [-Math.PI / 2 + lean, 0, 0] as P3, scale: k }
  s.put(loft(body, { ring: 20, cap: [0.01, 0.06] }), 'cloth', place); s.put(loft(body, { arc: [0.715, 0.785], part: [0, 0.86], grow: 0.005, ring: 5 }), 'cloth2', place); s.put(loft(body, { arc: [0.56, 0.6], part: [0.05, 0.84], grow: 0.009, ring: 3 }), 'dark', { ...place, mirror: true })
  s.put(lathe([[0.07, -0.02], [0.095, -0.012], [0.092, 0.03], [0.068, 0.035]], 18), 'cloth2', { ...b, at: at(0, 0.475, 0), rot: [-Math.PI / 2 + lean, 0, 0], scale: k })
  const hold = o.hold ?? 'steering', S = at(0.165, 0.375, 0), H = o.hands, E: P3 = [S[0] * 0.45 + H[0] * 0.55 + 0.13 * k, S[1] * 0.45 + H[1] * 0.55 - 0.075 * k, S[2] * 0.5 + H[2] * 0.5 - 0.03 * k], span = Math.hypot(H[0] - S[0], H[1] - S[1], H[2] - S[2]), far = (x: number, y: number, z: number) => Math.min(1, Math.hypot(Math.abs(x) - S[0], y - S[1], z - S[2]) / span)
  s.put(tube([S, E, H], [0.068 * k, 0.056 * k, 0.044 * k], { seg: 10 }), 'cloth', { ...b, mirror: true, to: [hold, far] }); s.put(tube([[S[0] * 0.75 + E[0] * 0.25, S[1] * 0.75 + E[1] * 0.25, S[2] * 0.75 + E[2] * 0.25], [S[0] * 0.55 + E[0] * 0.45, S[1] * 0.55 + E[1] * 0.45, S[2] * 0.55 + E[2] * 0.45]], 0.07 * k, { open: true }), 'cloth2', { ...b, mirror: true, to: [hold, far] })
  s.put(egg(0.056 * k, 0.052 * k, 0.062 * k, { seg: 12 }), 'white', { bone: hold, at: H, mirror: true })
  const hip = at(0.085, 0.045, 0.02), F = o.feet, K: P3 = o.knee ?? [Math.max(hip[0], F[0]) + 0.05 * k, Math.max(hip[1], F[1]) + 0.13 * k, (hip[2] + F[2]) / 2]
  s.put(tube([hip, K, F], [0.085 * k, 0.07 * k, 0.05 * k], { seg: 10 }), 'cloth', { mirror: true }); s.put(egg(0.052 * k, 0.048 * k, 0.1 * k, { seg: 12 }), 'black', { at: [F[0], F[1] - 0.01, F[2] + 0.035 * k], mirror: true })
  const c = at(0, 0.655, 0.012), face: Face = { s, put: (g, coat, p = [0, 0, 0], rot, mirror) => s.put(g, coat, { bone: 'head', at: [c[0] + p[0] * k, c[1] + p[1] * k, c[2] + p[2] * k], rot, mirror, scale: k }) }
  HEADS[look](face)
}
/** Someone standing sideways on a board, knees bent, arms out, looking ahead. */
export function standDriver(s: Shop, look: string, deck: number, o: { stance?: number; big?: number } = {}) {
  const k = o.big ?? 1, w = (o.stance ?? 0.27) / k, from = s.p.length / 3, at = (x: number, y: number, z: number): P3 => [x * k, deck + y * k, z * k], b = { bone: 'driver' }, lean = 0.16
  s.bone('driver', 'chassis', at(0, 0.5, 0)); s.bone('head', 'driver', at(0, 1.0, 0)); const body = [{ z: 0, w: 0.15, h: 0.12, d: 0.12 }, { z: 0.14, w: 0.15, h: 0.115, d: 0.125 }, { z: 0.3, w: 0.175, h: 0.12, d: 0.13 }, { z: 0.42, w: 0.15, h: 0.095, d: 0.1 }, { z: 0.49, w: 0.075, h: 0.065, d: 0.06 }], place = { ...b, at: at(0, 0.48, -0.03), rot: [-Math.PI / 2 + lean, 0, 0] as P3, scale: k }
  s.put(loft(body, { ring: 20, cap: [0.01, 0.06] }), 'cloth', place); s.put(loft(body, { arc: [0.715, 0.785], part: [0, 0.86], grow: 0.005, ring: 5 }), 'cloth2', place); s.put(lathe([[0.07, -0.02], [0.095, -0.012], [0.092, 0.03], [0.068, 0.035]], 18), 'cloth2', { ...b, at: at(0, 0.95, 0.05), rot: [-Math.PI / 2 + lean, 0, 0], scale: k })
  for (const m of [1, -1]) { const S = at(m * 0.165, 0.85, 0.03), E = at(m * 0.38, 0.72, 0.07), H = at(m * 0.56, m > 0 ? 0.86 : 0.8, 0.12); s.put(tube([S, E, H], [0.066 * k, 0.055 * k, 0.043 * k], { seg: 10 }), 'cloth', b); s.put(egg(0.055 * k, 0.05 * k, 0.06 * k, { seg: 12 }), 'white', { ...b, at: H }); s.put(tube([at(m * 0.24, 0.8, 0.045), at(m * 0.3, 0.765, 0.055)], 0.069 * k, { open: true }), 'cloth2', b) }
  s.put(tube([at(0.085, 0.52, -0.03), at(w * 0.98, 0.3, 0.1), at(w, 0.05, 0.0)], [0.086 * k, 0.07 * k, 0.05 * k], { seg: 10 }), 'cloth', { mirror: true }); s.put(egg(0.056 * k, 0.05 * k, 0.105 * k, { seg: 12 }), 'white', { at: at(w, 0.045, 0.03), mirror: true }); s.put(tube([at(w * 0.98, 0.26, 0.09), at(w * 0.985, 0.34, 0.095)], 0.075 * k, { seg: 10 }), 'black', { mirror: true })
  s.turn(from, -Math.PI / 2); const c: P3 = [-0.05 * k, deck + 1.14 * k, 0.02 * k]
  HEADS[look]({ s, put: (g, coat, p = [0, 0, 0], rot, mirror) => { const n = s.p.length / 3; s.put(g, coat, { bone: 'head', at: [p[0] * k, p[1] * k, p[2] * k], rot, mirror, scale: k }); for (let i = n * 3; i < s.p.length; i += 3) { s.p[i] += c[0]; s.p[i + 1] += c[1]; s.p[i + 2] += c[2] } } })
}
