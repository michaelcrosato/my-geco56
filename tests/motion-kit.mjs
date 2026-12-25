// For tests of the motion system: a lawn with a hero on it, keys in words, and what an animator would see, in numbers.
//   const s = await lawn(`g.box({ pos: [0, 0.4, 6], size: [4, 0.8, 0.4] })`, { hero: 'skills: true' })
//   const film = await keys(s, 'sprint 1, jump 0.2, until land, left+run 0.5, stop 0.4', { fps: 144 })
//   seen(film).slip      metres a foot slid while it was down
import { play } from './harness.mjs'

/**
 * An empty place, a hero in its middle who looks along +Z, and the game's code. who is his model, hero more of his options as text.
 * motion names the halves that are to be the new ones: 'rules', 'look', or 'before' for none (MOTION=rules in front of node does so for every test); without it both are. g.state.hero is he, also for keys().
 */
export async function lawn(code = '', { who = 'adventurer_f', hero = '', controls = ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], config = '', motion, tool, ...more } = {}) {
  return play(`g.plane({ size: [400, 0, 400], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { pos: [0, 0], control: true, camera: { mode: 'third', yaw: 0 }, ${hero} })\n${code}`, { config: `controls: ${JSON.stringify(controls)}${config && ', ' + config}`, tool: { ...(motion && { motion }), ...tool }, ...more })
}

/** How far the stick is pushed, and which way, in radians to the left. */
const PUSH = { stop: 0, creep: 0.15, stroll: 0.35, walk: 0.5, jog: 0.7, run: 1, sprint: 1 }, WAY = { ahead: 0, left: Math.PI / 2, right: -Math.PI / 2, back: Math.PI }, ALSO = { use: 'interact' }
/**
 * 'sprint 1, jump 0.2, until hang, left+run 0.5' as a list of what to do. Each part lasts its seconds: a push of the stick stays until
 * the next one, a button is let go again (0.1 s without a number). Joined with + things begin together. Also: wait 0.3 · hold crouch,
 * drop crouch · turn 45 (degrees to the left of ahead) · until land, until hang: at most three seconds, by what he does or by the name of his move.
 */
export function parse(text) {
  return text.split(',').map((part) => part.trim()).filter(Boolean).map((part) => {
    const o = { press: [], hold: [], drop: [] }, [, body, time] = /^(.*?)(?:\s+(-?[\d.]+))?$/.exec(part)
    for (const word of body.split('+').map((w) => w.trim())) {
      const [first, second] = word.split(/\s+/), two = /^(until|hold|drop)$/.test(first); if (!first || two !== !!second) throw new Error(`keys: "${part}" is no part of a script. Example: 'sprint 1, jump 0.2, until land, left+run 0.5, hold crouch, stop 0.4'.`)
      if (first === 'until') { o.until = second; o.seconds = 3 } else if (two) o[first].push(ALSO[second] ?? second)
      else if (first === 'turn') { o.way = time * Math.PI / 180; o.seconds = 0; return o } else if (first in PUSH) { o.push = PUSH[first]; o.sprint = first === 'sprint' } else if (first in WAY) o.way = WAY[first]; else if (first !== 'wait') o.press.push(ALSO[first] ?? first)
    }
    o.seconds ??= time === undefined ? 0.1 : +time; if (!(o.seconds >= 0)) throw new Error(`keys: "${part}" has no time.`); return o
  })
}

/** Runs inside the page: plays the parts at so many pictures a second, as the loop of a game does, and writes down every step and every picture. */
const film = async (g, { parts, fps, slow }) => {
  const h = g.state.hero, out = { fps, steps: [], frames: [], events: [] }, STEP = 1 / 60, i = g.player.input, B = h.rig.bones, info = h.rig.info?.bones ?? {}, bone = (n) => h.anim.bones[B[n] ?? h.rig.index.get(info[n]) ?? h.rig.index.get(n) ?? -1]
  const names = Object.fromEntries(['hips', 'chest', 'head', 'armL', 'armR', 'forearmL', 'forearmR', 'handL', 'handR', 'thighL', 'thighR', 'calfL', 'calfR', 'footL', 'footR', 'ballL', 'ballR'].map((n) => [n, bone(n) ?? bone(n.replace(/^ball([LR])$/, (_, s) => 'ball_' + s.toLowerCase()))]).filter(([, b]) => b)); out.names = Object.keys(names)
  const r = (x) => Math.round(x * 1e5) / 1e5, V = h.pos.constructor, say = g._emit; g._emit = function (event, e, a) { if (e === h) out.events.push([r(g.time), event, typeof a === 'object' && a ? a.id ?? a.amount ?? null : a ?? null]); return say.call(this, event, e, a) }
  // Where a point is on what he stands on, and how high over it. That may move: it is drawn between two steps, and the physics has it at the end of the second.
  const over = (p) => { const on = h.mover.ground, hit = g.physics.ground(p.x, p.z, p.y + 0.5, h), y = (hit?.y ?? -Infinity) + (on && hit?.entity === on ? on._ob.position.y - on.pos.y : 0), at = on ? p.clone().sub(on._ob.position).applyQuaternion(on._ob.quaternion.clone().invert()) : p; return [r(at.x), r(at.z), r(p.y - y)] }
  const shoot = (t) => { h._ob.updateWorldMatrix(true, true); const joints = Object.values(names).map((b) => { const m = b.matrixWorld.elements; return [r(m[12]), r(m[13]), r(m[14])] }), feet = ['ballL', 'ballR'].map((n) => over(new V(...(joints[out.names.indexOf(n)] ?? joints[out.names.indexOf(n.replace('ball', 'foot'))])))); out.frames.push({ t: r(t), at: h._ob.position.toArray().map(r), yaw: r(h.yaw), on: h.grounded, joints, feet, seen: h._look.seen ? JSON.parse(JSON.stringify(h._look.seen)) : null }) }
  let push = 0, way = 0, sprint = false, acc = 0; const held = new Set(), frame = (dt, draw = true) => { g._frame(dt, acc / STEP, draw); shoot(g.time + acc) }; frame(1 / fps)
  for (const p of parts) {
    if (p.push !== undefined) { push = p.push; sprint = p.sprint } if (p.way !== undefined) way = p.way; for (const k of p.hold) held.add(k); for (const k of p.drop) held.delete(k)
    let left = Math.round(p.seconds * 60), first = true; const done = () => p.until && (p.until === 'land' ? h.grounded : h.doing === p.until || h.motion?.name === p.until)
    while (left > 0 && !(p.until && !first && done())) {
      acc += slow / fps; while (acc >= STEP - 1e-9 && left > 0) {
        i.set({ dir: { x: Math.sin(way) * push, z: Math.cos(way) * push }, hold: [...held, ...p.press, ...(sprint && g.inputs.index.has('sprint') ? ['sprint'] : [])], press: first ? p.press : [] }); first = false; acc -= STEP; left--; await window.__geco.tick(1)
        const m = h.motion ?? {}; out.steps.push({ t: r(g.time), pos: h.pos.toArray().map(r), vel: h.vel.toArray().map(r), yaw: r(h.yaw), doing: h.doing, move: m.name ?? '', beat: m.beat ?? '', pressed: p.press.length && left === Math.round(p.seconds * 60) - 1 ? p.press.join('+') : '' }); if (p.until && done()) left = 0
      } acc = Math.max(0, acc); frame(1 / fps)
    }
  }
  g._emit = say; return out
}
/** Plays keys (see parse) and gives back every step { t pos vel yaw doing move beat pressed }, every picture { t at yaw on joints feet seen } and every event [t, name, value]. slow: 0.3 is slow motion. */
export const keys = (s, text, { fps = 60, slow = 1 } = {}) => s.eval(film, { parts: parse(text), fps, slow })

const most = (l) => l.reduce((a, b) => Math.max(a, b), 0), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** The value that so many in a hundred stay below. */
export const share = (list, k = 95) => { const l = [...list].sort((a, b) => a - b); return l.length ? l[Math.min(l.length - 1, Math.floor(l.length * k / 100))] : 0 }
/**
 * What the pictures show, whoever drew them. Metres, seconds, m/s. The film should begin with him standing.
 *   slips   for each time a foot was down, how far it slid on what he stands on; slip: 95 in 100 stay below; worst: the most
 *   under   how deep a sole was under the ground
 *   leaps   speed of hands and feet against the hips, picture by picture; leap: 95 in 100 stay below
 *   bob     how far the hips go up and down against his place
 * and from the look itself, if it tells (Seen in poser.ts): short, held, answer.
 */
export function seen({ frames, names, fps }) {
  const stand = [0, 1].map((k) => frames[0].feet[k][2]), slips = [], leaps = []; let under = 0
  for (const k of [0, 1]) { let from = null, slid = 0; for (const f of [...frames, null]) { const p = f?.feet[k], down = f?.on && p[2] < stand[k] + 0.025; if (down) { from ??= p; slid = Math.max(slid, Math.hypot(p[0] - from[0], p[1] - from[1])); under = Math.max(under, stand[k] - p[2]) } else if (from) { slips.push(slid); from = null; slid = 0 } } }
  const hips = names.indexOf('hips'); for (const n of ['handL', 'handR', 'footL', 'footR']) { const j = names.indexOf(n); for (let i = 1; i < frames.length; i++) { const a = frames[i - 1].joints, b = frames[i].joints; leaps.push(far(a[j].map((x, q) => x - a[hips][q]), b[j].map((x, q) => x - b[hips][q])) * fps) } }
  const highs = frames.filter((f) => f.on).map((f) => f.joints[hips][1] - f.at[1]), own = frames.map((f) => f.seen).filter(Boolean)
  return { slips, slip: share(slips), worst: most(slips), under, leaps, leap: share(leaps), bob: highs.length ? most(highs) - Math.min(...highs) : 0, short: most(own.map((x) => x.short)), answer: most(own.map((x) => x.answer)), held: own.map((x) => x.held) }
}
/** Seconds from a press to the first picture in which a joint of somebody who stood still has moved by a centimetre against his place. */
export function answer({ steps, frames }) {
  const p = steps.find((x) => x.pressed); if (!p) return Infinity; const from = frames.findLast((f) => f.t < p.t - 1 / 60 + 1e-6), local = (f) => f.joints.map((j) => j.map((x, q) => x - f.at[q])), a = local(from)
  const hit = frames.find((f) => f.t > from.t && local(f).some((j, i) => far(j, a[i]) >= 0.01)); return hit ? hit.t - (p.t - 1 / 60) : Infinity
}
