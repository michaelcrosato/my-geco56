// Batteries, bandages and rounds: they know themselves what they are good for, and stay where they lie while nobody needs them. And what is thrown, as it flies and as it lies there.
import { AdditiveBlending, CanvasTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type Object3D } from 'three'
import type { Game } from '../game'
import { canvas } from '../core/canvas'
import { fail } from '../core/errors'
import type { Entity } from '../core/entity'
import { finishSculpt, Maker } from '../render/sculpt'
import { t } from '../ui/lines'

interface Supply { say: string; icon: string; amount: number; build(m: Maker): void; /** Can this one use it now? */ wants(g: Game, c: any): boolean; give(g: Game, c: any, amount: number): void }
const gunFor = (c: any) => (c.guns ?? []).filter((x: any) => x.o.kind !== 'melee' && isFinite(x.spare)).sort((a: any, b: any) => Number(b === c.gun) - Number(a === c.gun))[0]
/** What somebody carries of a kind, where the game has made it a thing to carry: g.supply. */
export interface Carried { readonly label: string; readonly icon: string; readonly max: number; of(who: Entity): number; give(n?: number, who?: Entity): number; /** So many are theirs again. */ has(who: Entity, n: number): void }
export const CARRIED = new WeakMap<Game, Map<string, Carried>>()
/** What somebody carries, by name, for a checkpoint. */
export const pocket = (g: Game, who: Entity): Record<string, number> => Object.fromEntries([...CARRIED.get(g) ?? []].map(([name, s]) => [name, s.of(who)]))
/** Back at a checkpoint they have what they had there: more if they have found some since (same). */
export function refill(g: Game, who: Entity, had: Record<string, number> = {}, same = false) { for (const [name, s] of CARRIED.get(g) ?? []) if (name in had) s.has(who, same ? Math.max(s.of(who), had[name]) : had[name]) }
/** What is thrown: g.toss, and what lies there to be thrown. */
const THROWN: Record<'bottle' | 'stone' | 'can' | 'flare', (m: Maker) => void> = {
  bottle: (m) => { m.paint('#3f5a34', 'gloss'); m.lathe([[0, 0], [0.036, 0.002], [0.038, 0.02], [0.038, 0.15], [0.03, 0.18], [0.014, 0.21], [0.013, 0.265], [0.016, 0.268], [0.016, 0.28], [0, 0.28]], 12); m.paint('#b9ab88', 'cloth'); m.cylinder(0.0388, 0.07).at(0, 0.09, 0) },
  stone: (m) => { m.paint('#6d675d', 'stone'); m.rock(0.09, 0.07).at(0, 0, 0) },
  can: (m) => { m.paint('#7c2a20', 'metal'); m.cylinder(0.034, 0.11).at(0, 0.055, 0) },
  flare: (m) => { m.paint('#b3261a', 'paint'); m.cylinder(0.013, 0.2).at(0, 0.1, 0); m.paint('#ffd0b0', 'glow'); m.cylinder(0.011, 0.02).at(0, 0.21, 0) },
}
export const thrown = (look: keyof typeof THROWN): Object3D => { const m = new Maker(3); THROWN[look](m); return finishSculpt(m, { fade: 0.05, vary: 0.05, shade: 0.8 }, 10) }
const never = () => false, LIES = Math.PI / 2
/** What lies there to be carried: nobody takes it who has all he can carry. */
const lies = (say: string, icon: string, build: (m: Maker) => void): Supply => ({ say, icon, amount: 1, wants: never, give: never, build })
export const SUPPLIES: Record<string, Supply> = { /* something that lies there, said when it is found, max 14 */
  flare: lies(t`Flare`, 'flare', (m) => m.group(() => { for (const [x, y] of [[-0.017, 0], [0.017, 0], [0, 0.03]]) m.group(() => { m.paint('#b3261a', 'paint'); m.cylinder(0.016, 0.24).at(0, 0, 0); m.paint('#d9cfb8', 'matte'); m.cylinder(0.0165, 0.03).at(0, 0.09, 0); m.paint('#2a2320', 'matte'); m.cylinder(0.012, 0.02).at(0, 0.13, 0) }).at(x, 0, y); m.paint('#3b342b', 'cloth'); m.cylinder(0.041, 0.03, { sides: 14 }).at(0, -0.03, 0.01) }).turn(0, 0, LIES).at(0, 0.02, 0)),
  stone: lies(t`Stone`, 'rock', (m) => { for (const [x, z, s] of [[0, 0, 1], [0.13, 0.05, 0.8], [0.03, 0.14, 0.7]]) { m.paint('#6d675d', 'stone'); m.rock(0.09 * s, 0.07 * s).at(x, 0.03 * s, z) } }),
  bottle: lies(t`Bottle`, 'bottle', (m) => THROWN.bottle(m)),
  can: lies(t`Can`, 'soda_can', (m) => THROWN.can(m)),
  battery: { say: t`Battery` /* found, for a torch */, icon: 'battery_100', amount: 0.6, wants: (g, c) => { const t = g.torches?.get(c); return !t || t.charge < 0.92 }, give: (g, c, n) => { const t = g.torches?.get(c); if (t) t.charge = Math.min(1, t.charge + n) },
    build: (m) => { m.both((s = 1) => m.group(() => { m.paint('#20262a', 'paint'); m.cylinder(0.034, 0.12, { sides: 20, bevel: 0.004 }).at(0, 0.036, 0).turn(Math.PI / 2); m.paint('#d8a23a', 'metal'); m.cylinder(0.0345, 0.03, { sides: 20 }).turn(Math.PI / 2).at(0, 0.036, 0.047); m.paint('#d5d8d6', 'metal'); m.cylinder(0.011, 0.012).turn(Math.PI / 2).at(0, 0.036, 0.066) }).turn(0, s * 0.12, 0).at(s * 0.042, 0, 0)) } },
  medkit: { say: t`Bandages` /* found: they heal */, icon: 'medkit', amount: 40, wants: (_, c) => c.hp < c.maxHp - 1, give: (_, c, n) => c.heal(n),
    build: (m) => { m.paint('#dcd8cb', 'paint'); m.box(0.3, 0.19, 0.11, 0.022).turn(-Math.PI / 2).at(0, 0.056, 0); m.paint('#2f7d57', 'paint'); m.box(0.09, 0.004, 0.028, 0.001).at(0, 0.112, 0.006); m.box(0.028, 0.004, 0.09, 0.001).at(0, 0.1125, 0.006); m.paint('#8b8f8c', 'metal'); m.both(() => m.box(0.03, 0.03, 0.01, 0.003).at(0.08, 0.06, 0.097)); m.tube([[-0.05, 0.06, 0.098], [-0.045, 0.06, 0.125], [0.045, 0.06, 0.125], [0.05, 0.06, 0.098]], 0.007, 8) } },
  ammo: { say: t`Rounds` /* found: for a gun */, icon: 'ammo_box', amount: 6, wants: (_, c) => !!gunFor(c), give: (_, c, n) => gunFor(c)?.give(n),
    build: (m) => { m.paint('#8a6f43', 'matte'); m.box(0.13, 0.05, 0.09, 0.004).at(0, 0.025, 0); m.box(0.13, 0.004, 0.09, 0.001).turn(-1.15).at(0, 0.09, -0.062); m.paint('#c4502e', 'matte'); m.box(0.131, 0.022, 0.0915, 0.003).at(0, 0.02, 0); m.paint('#d2a24a', 'metal'); m.row(5, 0.023, () => m.row(3, 0.026, () => m.cylinder(0.0085, 0.02, { sides: 12 }), 'z'), 'x').at(0, 0.055, 0.004); m.capsule(0.0085, 0.032).turn(0, 0.5, Math.PI / 2).at(0.1, 0.009, 0.05); m.capsule(0.0085, 0.032).turn(0, -0.4, Math.PI / 2).at(0.09, 0.009, -0.03) } },
}
/** What lies there, in the shape of its name. What the game lets people carry goes to what they have, not to work at once. */
export function found(g: Game, shape: string): Supply | undefined {
  const kit = SUPPLIES[shape], own = kit && CARRIED.get(g)?.get(shape); if (own) return { ...kit, say: own.label, icon: own.icon, amount: 1, wants: (_, c) => own.of(c) < own.max, give: (_, c, n) => { own.give(n, c) } }
  if (kit?.wants === never) fail(`g.pickup({ shape: '${shape}' }): nobody in this game can carry one.`, `Say so first, and it has a button and a number: const all = g.supply('${shape}', { count: 0 }); then all.drop(place).`); return kit
}
/** The thing itself, a little larger than life so that a torch finds it. */
export const supply = (kind: string): Object3D => { const m = new Maker(7); SUPPLIES[kind].build(m); return finishSculpt(m, { fade: 0.05, vary: 0.04, shade: 0.8 }, 12) }
const labels = new Map<string, CanvasTexture>()
/** What a game made up and gave no look: a tin as they lie in every drawer, with its sign on a paper label. */
export function tin(g: Game, icon: string): Object3D {
  const m = new Maker(5); m.paint('#4d5348', 'metal'); m.box(0.17, 0.05, 0.115, 0.012).at(0, 0.025, 0); m.paint('#5a6054', 'metal'); m.box(0.176, 0.018, 0.121, 0.006).at(0, 0.052, 0); m.paint('#77786c', 'metal'); m.cylinder(0.008, 0.012).at(0, 0.05, 0.063).turn(Math.PI / 2)
  let map = labels.get(icon); if (!map) {
    const [c, x] = canvas(128, 96), svg = g.ui?.icon(icon) ?? '', d = / d="([^"]+)"/.exec(svg)?.[1], w = +(/viewBox="0 0 (\d+)/.exec(svg)?.[1] ?? 512); x.fillStyle = '#b9ae92'; x.fillRect(0, 0, 128, 96); x.strokeStyle = '#4a4336'; x.lineWidth = 2; x.strokeRect(6, 6, 116, 84); if (d) { x.fillStyle = '#3a342a'; x.translate(35, 19); x.scale(58 / w, 58 / w); x.fill(new Path2D(d)) }
    map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8; labels.set(icon, map)
  }
  const ob = finishSculpt(m, { fade: 0.1, vary: 0.04, shade: 0.8 }, 12), label = new Mesh(new PlaneGeometry(0.116, 0.087), new MeshStandardMaterial({ map, roughness: 0.95 })); label.rotation.x = -Math.PI / 2; label.position.y = 0.0616; label.receiveShadow = true; ob.add(label); return ob
}
interface Glint { e: Entity; star: Mesh<PlaneGeometry, MeshBasicMaterial>; at: number; size: number }
const all = new WeakMap<Game, Set<Glint>>(); let star: CanvasTexture | undefined
const QUAD = new PlaneGeometry(1, 1), _q = new Quaternion(), _r = new Quaternion(), Z = new Vector3(0, 0, 1)
const rays = () => { if (star) return star; const [c, x] = canvas(64, 64), f = (rx: number, ry: number, a: number) => { x.save(); x.translate(32, 32); x.scale(rx, ry); const q = x.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.35, `rgba(255,255,255,${a * 0.28})`); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(-1, -1, 2, 2); x.restore() }; f(32, 2.6, 1); f(2.6, 32, 1); f(9, 9, 0.8); return star = new CanvasTexture(c) }
/** Small things in the dark catch the light now and then, so that nobody has to search the floor. Returns what ends it. */
export function glint(g: Game, e: Entity, up = 0.08, size = 0.22): () => void {
  let S = all.get(g); if (!S) all.set(g, S = new Set()); const s = new Mesh(QUAD, new MeshBasicMaterial({ map: rays(), color: '#fff1d0', blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.position.y = up; s.castShadow = false; s.userData.noCollide = true; s.visible = false; e._ob.add(s); const G: Glint = { e, star: s, at: (e.id * 0.37) % 1, size }; S.add(G); return () => { S.delete(G); s.removeFromParent(); s.material.dispose() }
}
export function glints(g: Game) {
  const S = all.get(g); if (!S?.size) return; const cam = g.camera.three.quaternion, eye = g.player?.entity?.pos, T = g.time
  for (const G of S) { if (!G.e.alive || !g.entities.includes(G.e)) { S.delete(G); G.star.material.dispose(); continue } const d = eye ? eye.distanceTo(G.e.pos) : 99, t = (T / 2.6 + G.at) % 1, k = d < 14 ? Math.sin(Math.min(1, t / 0.24) * Math.PI) : 0; G.star.visible = k > 0.02; if (!G.star.visible) continue; G.star.material.opacity = k * 0.75; G.star.quaternion.copy(G.e._ob.getWorldQuaternion(_q).invert()).multiply(cam).multiply(_r.setFromAxisAngle(Z, t * 1.4)); G.star.scale.setScalar(G.size * (0.55 + 0.45 * k) * (1 + d * 0.07)) }
}
