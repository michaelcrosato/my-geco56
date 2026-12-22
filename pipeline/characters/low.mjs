// Low-poly knights, put on the 'universal' skeleton so that they can do every human move.
import path from 'node:path'
import { Vector3 } from 'three'
import { OUT, UNI, WORK } from './src.mjs'
import { readRig } from './rig.mjs'
import { readParts, writeCharacter } from './geo.mjs'
import { REGIONS } from './people.mjs'
import { hex, toHex } from './paint.mjs'
import { bake } from './creatures.mjs'
import { adopt, bodyFacts } from './toons.mjs'
import { socketMeta, sockets } from './sockets.mjs'
const FX = (n) => `${WORK}/fbx/${n}.glb`, both = (fn) => Object.fromEntries([['l', 'L', 'R'], ['r', 'R', 'L']].flatMap(([s, S, O]) => Object.entries(fn(s, S, O))))
const spine = { pelvis: 'Hips', spine_01: 'Abdomen', spine_03: 'Torso', neck_01: 'Neck', head: 'Head' }
const BONES = {
  knight: { ...spine, ...both((s, S, O) => ({ ['clavicle_' + s]: 'Shoulder.' + S, ['upperarm_' + s]: 'UpperArm.' + S, ['lowerarm_' + s]: 'LowerArm.' + S, ['hand_' + s]: 'Palm.' + S, ['middle_01_' + s]: 'MiddleHand.' + S, ['middle_02_' + s]: 'Fingers.' + S, ['thumb_01_' + s]: 'Thumb.' + O, ['thumb_02_' + s]: 'Thumb2.' + O, ['thigh_' + s]: 'UpperLeg.' + S, ['calf_' + s]: 'LowerLeg.' + S, ['foot_' + s]: 'Foot.' + S })) },
}
const knight = (name, helmet, colors, tags, extra) => ({ name, file: FX('knight_KnightCharacter'), kind: 'knight', tall: 1.78, helmet, colors, regions: { Armor: 'top', Skin: 'skin', Boots: 'boots', Grey: 'metal', DarkGrey: 'metal', Golden: 'trim' }, src: 'quaternius-animals', tags: 'medieval fantasy soldier warrior ' + tags, ...extra })
const LIST = [
  knight('low_knight', 1, { top: '#5a6470', metal: '#a9b0b6', skin: '#d8a47c', boots: '#4a3426' }, 'armour helmet grey'), knight('low_knight_blue', 2, { top: '#2f5fa8', metal: '#b4bac0', skin: '#c98f66', boots: '#3a2c22' }, 'armour helmet blue team'), knight('low_knight_red', 1, { top: '#a8342c', metal: '#a4aab0', skin: '#8a5534', boots: '#33251c' }, 'armour helmet red team'), knight('low_knight_gold', 3, { top: '#3a3f4a', metal: '#c8a44a', trim: '#f0c84a', skin: '#d8a47c', boots: '#2c2420' }, 'armour helmet gold captain crest'), knight('low_knight_black', 2, { top: '#23252b', metal: '#4a4e58', skin: '#c98f66', boots: '#18161a' }, 'armour helmet black dark enemy villain'), knight('low_squire', 0, { top: '#6a7a4a', metal: '#a9b0b6', skin: '#d8a47c', boots: '#5a3c28' }, 'villager guard bald no helmet green', { pads: false }),
]
export async function build({ only, log = console.log } = {}) {
  const { aimPoses } = await import('./universal.mjs'), poses = await aimPoses(), assets = {}
  for (const c of LIST) {
    if (only && !only.includes(c.name)) continue
    const own = await readRig(c.file, 'x'), parts = (await readParts(c.file, own)).filter((p) => !c.hide?.test(p.name)), bones = { ...BONES[c.kind] }, put = async (file, bone, place) => { const l = await readParts(file, await readRig(file, 'h', { all: true })); for (const p of l) { place(p.geo); for (let i = 0; i < p.geo.n; i++) { p.geo.jnt.set([own.index.get(bone), 0, 0, 0], i * 4); p.geo.wgt.set([1, 0, 0, 0], i * 4) } parts.push({ ...p, name: 'Helmet' }) } }
    const hi = own.index.get('Head'), head = { x0: 9, x1: -9, y0: 9, y1: -9, z0: 9, z1: -9 }; for (const { geo: g } of parts) for (let i = 0; i < g.n; i++) if (g.jnt[i * 4] === hi) { const [x, y, z] = g.pos.subarray(i * 3, i * 3 + 3); head.x0 = Math.min(head.x0, x); head.x1 = Math.max(head.x1, x); head.y0 = Math.min(head.y0, y); head.y1 = Math.max(head.y1, y); head.z0 = Math.min(head.z0, z); head.z1 = Math.max(head.z1, z) }
    const moveTo = (y, z, k = 1) => (g) => g.warp((p) => p.multiplyScalar(k).add(new Vector3(0, y, z)), false)
    if (c.helmet) await put(FX('knight_Helmet' + c.helmet), 'Head', moveTo(head.y1 - 0.72, (head.z0 + head.z1) / 2, 1)); if (c.kind === 'knight' && c.pads !== false) await put(FX('knight_ShoulderPads'), 'Torso', moveTo(own.bone('UpperArm.L').wp.y + 0.12, own.bone('UpperArm.L').wp.z))
    const a = adopt(own, parts, bones, { tall: c.helmet ? c.tall * 1.03 : c.tall }), geos = {}; for (const p of a.parts) { const wear = p.name === 'Helmet' && p.geo.bounds().lo[1] > a.rig.bone('neck_01').wp.y - 0.1 ? 'helmet' : ''; (geos[wear] ??= []).push(p) }
    const made = {}, show = {}; for (const [k, l] of Object.entries(geos)) { const g = await bake(l, null, (mat) => REGIONS.indexOf(c.regions?.[mat] ?? 'paint')); if (c.main) for (let i = 0; i < g.n; i++) if (g.reg[i] === 1) g.reg[i] = REGIONS.indexOf(c.main); for (const [r, col] of Object.entries(c.colors)) { const ri = REGIONS.indexOf(r), h = hex(col), s = [0, 0, 0]; let n = 0; for (let i = 0; i < g.n; i++) if (g.reg[i] === ri) { for (let j = 0; j < 3; j++) s[j] += g.col[i * 3 + j]; n++ } if (!n) continue; const L = (x) => 0.3 * x[0] + 0.6 * x[1] + 0.1 * x[2], base = L(s) / n; for (let i = 0; i < g.n; i++) if (g.reg[i] === ri) { const q = Math.min(1.5, Math.max(0.6, L(g.col.subarray(i * 3, i * 3 + 3)) / base)); for (let j = 0; j < 3; j++) g.col[i * 3 + j] = h[j] * q } } for (let i = 0; i < g.n; i++) if (g.reg[i]) show[REGIONS[g.reg[i]]] ??= toHex([...g.col.subarray(i * 3, i * 3 + 3)]); made[k] = g }
    const list = Object.values(made), tris = list.reduce((s, g) => s + g.tris, 0), F = bodyFacts(a.rig, list), lv = [1, 0.4, 0.15].slice(0, tris > 1200 ? 3 : 1).flatMap((k, i) => Object.entries(made).map(([n, g]) => ({ name: (n || c.name) + (i ? `_lod${i}` : ''), prims: [{ mat: 'low', geo: i ? g.simplify(Math.round(g.tris * k), [0, 0.03, 0.12][i], { nrm: 0.2, uv: 0, col: 0.8, flags: ['Prune', 'Permissive'] }) : g }] })))
    const f = `models/characters/${c.name}.glb`, w = await writeCharacter(path.join(OUT, f), { rig: a.rig, scale: a.scale, levels: lv, mats: { low: { name: 'creature', rough: 0.72, metal: 0 } }, name: c.name, regions: REGIONS, joints: UNI.bones.filter((b) => b.pi >= 0).map((b) => b.name) }), per = Object.keys(made).length, lods = [0, 1, 2].map((i) => w.tris.slice(i * per, i * per + per).reduce((s, v) => s + v, 0)).filter(Boolean)
    assets[`model:${c.name}`] = { f, t: 'glb', b: w.bytes, type: 'character', style: 'low', rig: 'universal', stride: +a.scale.toFixed(3), size: [2 * F.wide, w.hi[1], 2 * F.deep].map((v) => +v.toFixed(2)), tris: lods[0], lods, col: 'capsule', tall: +w.hi[1].toFixed(2), eye: +(a.rig.bone('head').wp.y + (F.headTop - a.rig.bone('head').wp.y) * 0.5).toFixed(2), ...(c.helmet ? { parts: ['helmet'] } : {}), colors: show, sockets: socketMeta(sockets(a.rig, poses, F), a.scale), tags: c.tags, src: c.src }
    log(`${c.name.padEnd(18)} ${(w.bytes / 1024).toFixed(0)}K ${lods.join('/')} tall ${w.hi[1].toFixed(2)} arms ${a.lift.toFixed(2)} ${Object.keys(show)}`)
  }
  return { assets }
}
