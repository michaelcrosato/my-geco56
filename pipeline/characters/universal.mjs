// Builds the 'universal' family: pictures, people, moves, faces, and what the catalogue says about them.
import fs from 'node:fs'
import path from 'node:path'
import { OUT, UNI } from './src.mjs'
import { buildPeople, BODY, REGIONS } from './people.mjs'
import { buildWardrobe } from './wardrobe.mjs'
import { UNI_HIPS, fitRig, writePerson } from './cast.mjs'
import { CAST, HAIR, SKIN } from './cast-universal.mjs'
import { hex, toHex } from './paint.mjs'
import { buildMove, handTurn } from './clips.mjs'
import { ALSO, BASE, MOVES, SHARED } from './moves-universal.mjs'
import { FACE, FACES, MOUTH, faceRig, faceTake, landmarks } from './face.mjs'
import { writeTake } from './rig.mjs'
import { socketMeta, sockets } from './sockets.mjs'
import { addTails, TAILED } from './tails.mjs'

const PLAIN = { skin: '#c0865b', hair: '#33211a', top: '#8a8a84', legs: '#4a4a50', sleeves: '#d8cfb8', trim: '#4a3322', leather: '#5a3a22', boots: '#4a3020', metal: '#b4b8bc', cloak: '#7a2f35', hat: '#6a4a2e', glow: '#c9a24a' }
/** Colours of a person for one picture set: their own, then what the outfit's maker painted, then plain ones. */
export const colours = (c, means) => { const own = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, hex(SKIN[k === 'skin' ? v : ''] ?? HAIR[k === 'hair' ? v : ''] ?? v)])), base = Object.fromEntries(Object.entries(PLAIN).map(([k, v]) => [k, hex(v)])); return (set) => ({ ...base, ...(/ranger|peasant/.test(set) ? means[set] : {}), ...own }) }

/** World turns of the hands while aiming, so that barrels and arrows point straight ahead. */
export async function aimPoses() { const turn = async (n, b) => handTurn((await buildMove(MOVES.find((m) => m[0] === n))).take, 0, b); return { gun: await turn('aim', 'hand_r'), long: await turn('rifle_aim', 'hand_r'), bow: await turn('bow_aim', 'hand_l') } }
export async function people({ only, log = console.log, lods } = {}) {
  const lib = await buildPeople(log), { P, tex, means } = lib; buildWardrobe(P, 'm'); buildWardrobe(P, 'f'); const poses = await aimPoses(), assets = {}
  for (const [name, sex, parts, colors, o, tags] of CAST) {
    if (only && !only.includes(name)) continue
    const rgb = colours(colors, means), r = { name, sex, parts: parts.split(/\s+/), rgb, ...o }, w = await writePerson(lib, means, r, { lods }); if (TAILED.includes(name)) w.bytes = await addTails(path.join(OUT, `models/characters/${name}.glb`)); let top = 0; for (const x of w.list) if (/head|hair|hat|helmet|crown|cap$|hood|beanie/.test(x.part)) for (let i = 1; i < x.g.pos.length; i += 3) top = Math.max(top, x.g.pos[i])
    const used = new Set(), show = {}; for (const x of w.list) for (const i of x.g.reg) used.add(i); for (const i of [...used].sort((a, b) => a - b)) if (i) show[REGIONS[i]] = toHex(rgb(r.parts.some((p) => /ranger/.test(p)) ? 'ranger' : r.parts.some((p) => /peasant/.test(p)) ? 'peasant' : 'wear')[REGIONS[i]])
    const eye = w.rig.bone('eye_l').wp.y, instead = typeof o.moves === 'string' ? ALTER[o.moves] : o.moves, needs = [...w.sets.flatMap((s) => ['color', 'normal', 'orm'].map((k) => `texture:hero_${s}/${k}`)), ...Object.keys(FACES).map((f) => `clip:universal/face_${f}`), ...Object.values(instead ?? {}).map((c) => `clip:universal/${c}`)]
    assets[`model:${name}`] = { f: `models/characters/${name}.glb`, t: 'glb', b: w.bytes, type: 'character', style: 'hero', rig: 'universal', stride: +w.scale.toFixed(3), size: [0.62, w.size[1], Math.max(0.36, Math.min(0.8, w.size[2]))], tris: w.tris[0], lods: w.tris, col: 'capsule', tall: +w.hi[1].toFixed(2), eye: +eye.toFixed(2), sex, ...(w.parts.length ? { parts: w.parts } : {}), colors: show, ...(instead ? { instead } : {}), ...(o.faceIdle ? { face: o.faceIdle } : {}), sockets: socketMeta(sockets(w.rig, poses, { headTop: top }), w.scale), needs: [...new Set(needs)], tags, src: 'universal' }
    log(`${name.padEnd(15)} ${(w.bytes / 1024).toFixed(0).padStart(4)}K ${w.tris.join('/')} ${w.sets.join('+')} tall ${w.hi[1].toFixed(2)} ${w.parts.join(' ')}`)
  }
  for (const [k, v] of Object.entries(tex)) assets[`texture:${k}`] = { ...v, tags: 'character people', src: 'universal' }
  return { assets, tex }
}
/** Moves some people have instead of the usual ones. */
export const ALTER = { zombie: { idle: 'zombie_idle', idle_alert: 'zombie_idle', walk: 'zombie_walk', run: 'zombie_run', sprint: 'zombie_run', attack: 'zombie_attack' } }
/** Every move and every expression. */
export async function moves({ only, log = console.log } = {}) {
  const assets = {}, dir = path.join(OUT, 'clips/universal'); if (!only) fs.rmSync(dir, { recursive: true, force: true })
  for (const m of MOVES) { if (only && !only.includes(m[0])) continue; const { take, meta } = await buildMove(m), f = `clips/universal/${m[0]}.glb`, w = await writeTake(take, UNI, path.join(OUT, f), { rest: UNI }); const src = m[1] === 'k' || m[3].make ? 'kaykit-moves' : m[1] === 'm' ? 'mesh2motion' : m[1] === 'a' ? 'universal-animation' : 'universal-animation-2'; assets[`clip:universal/${m[0]}`] = { f, t: 'glb', b: w.bytes, ...meta, src } }
  const rest = faceRig(fitRig(BODY.m), landmarks((await loadEyes()), MOUTH.m)); for (const n of Object.keys(FACES)) { const t = faceTake(n, rest), f = `clips/universal/face_${n}.glb`, w = await writeTake(t, rest, path.join(OUT, f)); assets[`clip:universal/face_${n}`] = { f, t: 'glb', b: w.bytes, dur: +t.dur.toFixed(3), ...(t.loop ? { loop: true } : { hold: true }), only: 'face', tags: 'face expression', src: 'geco' } }
  log(`${Object.keys(assets).length} moves`); return assets
}
const loadEyes = async () => { const { loadPieces } = await import('./people.mjs'); return (await loadPieces())['m.eyes'].geo }
const side = (s) => ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap((f) => [1, 2, 3].map((i) => `${f}_0${i}_${s}`))
export const RIG = {
  base: BASE, also: ALSO, moves: Object.fromEntries(MOVES.map(([n]) => [n, n]).filter(([n]) => SHARED.includes(n)).concat(MOVES.filter(([n]) => !SHARED.includes(n)).map(([n]) => [n, n]), BASE.map((n) => [n, n]) /* some are moves of creatures */)), hips: +UNI_HIPS.toFixed(4), tall: 1.83,
  upper: ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', ...side('l'), ...side('r')], face: FACE, faces: Object.keys(FACES),
  bones: { root: 'root', hips: 'pelvis', spine: 'spine_01', middle: 'spine_02', chest: 'spine_03', neck: 'neck_01', head: 'head', ...Object.fromEntries([['L', 'l'], ['R', 'r']].flatMap(([S, x]) => [['shoulder' + S, 'clavicle_' + x], ['arm' + S, 'upperarm_' + x], ['forearm' + S, 'lowerarm_' + x], ['hand' + S, 'hand_' + x], ['thigh' + S, 'thigh_' + x], ['calf' + S, 'calf_' + x], ['foot' + S, 'foot_' + x], ['toe' + S, 'ball_' + x]])) }, fingers: [...side('l'), ...side('r')], legs: 2,
}
export const SOURCES = {
  universal: { name: 'Universal Base Characters and Modular Character Outfits: Fantasy', author: 'Quaternius', licence: 'CC0-1.0', url: 'https://quaternius.com' }, 'universal-animation': { name: 'Universal Animation Library', author: 'Quaternius', licence: 'CC0-1.0', url: 'https://quaternius.com/packs/universalanimationlibrary.html' }, 'universal-animation-2': { name: 'Universal Animation Library 2', author: 'Quaternius', licence: 'CC0-1.0', url: 'https://quaternius.com/packs/universalanimationlibrary2.html' }, geco: { name: 'geco56 faces and gear', author: 'geco56', licence: 'CC0-1.0', url: '' },
}
