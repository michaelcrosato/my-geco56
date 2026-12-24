// Recorded runs: scenes in which everything that walks does all it can, played by keys, by brains and by computer players. What the
// rules and the picture came to is written down in motion-runs.json, one number for every half second. The motion system is rebuilt
// behind the same face, and these say whether a change was only a change of places.
//   node --test tests/motion-face.test.mjs                    plays them again: every bit must be the same
//   RECORD=hero,side node --test tests/motion-face.test.mjs   writes some of them down anew (RECORD=all: all), after a change that was meant
import fs from 'node:fs'
import { play } from './harness.mjs'

const FILE = new URL('motion-runs.json', import.meta.url)
export const written = () => fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}
export function write(name, run) { const all = { ...written(), [name]: run }; fs.writeFileSync(FILE, `{\n${Object.keys(all).sort().map((k) => ` ${JSON.stringify(k)}: ${JSON.stringify(all[k])}`).join(',\n')}\n}\n`) }

/** How a hero is steered whose numbers must stay those of today. */
export const TODAY = ''
const PLACE = `g.plane({ size: [240, 0, 240], mat: 'olive' }); const box = (x: number, y: number, z: number, w: number, h: number, d: number, more: any = {}) => g.box({ pos: [x, y + h / 2, z], size: [w, h, d], mat: '#b9b3a6', ...more })`
const ALL = `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'attack', 'heavy', 'block', 'lock', 'interact']`
const N = [0, 1], S = [0, -1], E = [1, 0], W = [-1, 0], O = [0, 0], X = Math.SQRT1_2
/** A line of keys: at this second, the way he is pushed in the world, what is held and what is pressed. */
const at = (t, way, hold = [], press = [], more = {}) => [t, { ...(way ? { dir: { x: way[0], z: way[1] } } : {}), hold, press, ...more }]
/** The same as the stick has it, for side views. */
const stick = (t, move, hold = [], press = []) => [t, { move, hold, press }]

/** name: what the game is, what is pressed when, and for how many seconds. dry: the same rules must come out when nothing is drawn. Pictures are coarse unless tool asks for fine ones. */
export const RUNS = {
  // On foot with keys, seen from behind: half a stick, runs, turns, stops, stairs, ramps, posts, every jump, a roll, falls, a lift, a belt.
  hero: { seconds: 30, dry: true, config: ALL, code: `${PLACE}
    for (let i = 0; i < 8; i++) box(0, 0, 8 + i * 0.5, 3, 0.3 * (i + 1), 0.5); box(0, 0, 14.5, 3, 2.4, 5); box(0, 2.4, 17.2, 4, 3, 0.4); g.ramp({ pos: [9, 1.5, 12], size: [3, 3, 8] }); g.ramp({ pos: [14, 3, 12], size: [3, 6, 3] })
    box(-3, 0, 20, 0.2, 2, 0.2); box(-7, 0, 6, 3, 1.1, 3); for (let i = 0; i < 3; i++) g.box({ pos: [-6 + i * 0.9, 0.4, 14], size: 0.7, body: 'dynamic', mass: 12 }); g.platform({ at: [-12, 0.4, 0], move: [[-12, 3.4, 0], [-18, 3.4, 4]], size: [3, 0.4, 3], waits: true }); g.platform({ at: [-12, 0.3, 10], size: [8, 0.3, 3], belt: 2.5 })
    const h = g.state.hero = g.character('ranger_f', { pos: [0, 0], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, hp: 100, jumps: 2, fallSafe: 12, hold: { right: 'sword_1', back: 'shield_round' } })
    const go = (t: number, x: number, z: number, y = 0) => g.after(t, () => { h.pos.set(x, y, z); h.vel.set(0, 0, 0); h._snap() }); go(8, 9, 5); go(11, 14, 9); go(13, -3, 16); go(15, -9, 14); go(17, -12, 0, 0.6); go(22, -15, 10, 0.4); go(25, 20, 0, 9); go(27, 30, 0)`,
    keys: [at(0.2, [0, 0.5]), at(1, N), at(1.6, E), at(2, W), at(2.4, [0.3, 0.3]), at(2.8, N, ['sprint']), at(3.4, O), at(3.8, S), at(4, S, ['jump']), at(4.6, O), at(5, [-0.4, 1], [], ['jump']), at(5.3, [-0.4, 1], [], ['jump']), at(6, N), at(6.4, N, [], ['roll']), at(7.2, O, [], ['roll']), at(8.1, N), at(9.4, N, ['sprint']), at(10.4, S), at(11.1, N), at(13.1, N), at(15.1, E), at(16.2, W, [], ['dash']), at(17.1, O), at(19, O, ['jump']), at(19.4, [0.2, 0]), at(20.4, E, ['jump']), at(22.1, O), at(23, W), at(24, E, ['jump']), at(25.1, O), at(27.1, N, ['sprint']), at(27.8, N, ['sprint', 'jump']), at(28.6, N, ['crouch']), at(29.2, E, ['crouch']), at(29.6, O)] },

  // What the fighting kit and the calls of games do to him: combos, a guard, a lock, blows from all sides, thrown, stunned, dead, back again.
  fight: { seconds: 26, config: ALL, code: `${PLACE}
    const h = g.state.hero = g.character('toy_knight', { pos: [0, 0], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, hp: 160, fight: { stamina: 100 }, team: 'us', hold: { right: 'toy_sword_knight', left: 'toy_shield_round' } })
    const foe = (n: string, x: number, z: number, o: any = {}) => g.character(n, { pos: [x, z], rot: Math.PI, hp: 60, team: 'them', tag: 'enemy', ...o }); const a = foe('toy_barbarian', 0, 1.7), b = foe('orc', 1.6, 6, { brain: { kind: 'melee', damage: 9 } }); foe('goblin', -2, 9, { brain: 'swarm', hp: 25 })
    g.after(4, () => a.alive && a.strike({ damage: 12 })); g.after(6, () => h.push(new THREE.Vector3(3, 5, -2))); g.after(8, () => h.stun(0.7)); g.after(10, () => { void h.play('wave', { upper: true }); h.look(b) }); g.after(11, () => h.talk(1.2)); g.after(12, () => { h.rest = 'guard'; void h.play('cheer', { at: [[0.3, () => h.jumpUp(0.6)]] }) }); g.after(13, () => { h.feel('smile'); h.look() })
    g.after(14, () => h.hurt(10, { from: a.alive ? a : b })); g.after(15, () => h.hurt(60, { from: b, push: 6 })); g.after(17, () => { h.pace = 0.6; h.dash({ speed: 11, seconds: 0.3, move: 'dodge', safe: 0.2 }) }); g.after(18.5, () => { h.pace = 1; h.die() }); g.after(20.5, () => h.revive(80)); g.after(21, () => { h.steers = false; h.move({ x: 0.7, z: -0.2 }, true) }); g.after(22, () => { h.steers = true }); g.after(23, () => { h.hold('left'); h.hold('right', 'toy_axe_hand'); h.rest = 'idle' })`,
    keys: [at(0.3, O, [], ['attack']), at(0.8, O, [], ['attack']), at(1.3, N, [], ['attack']), at(2, O, [], ['heavy']), at(3, O, ['block']), at(5, O, [], ['lock']), at(5.4, E), at(6.4, W), at(7, O, [], ['lock']), at(7.4, N, ['sprint']), at(8.2, N), at(10, [0, 0.4]), at(12, O), at(15.5, S), at(19, N), at(22, N), at(23, E, [], ['attack']), at(24, O, ['block']), at(24.6, S, ['block'])] },

  // Seen finely: feet find steps, slopes and stones, which a poor picture leaves out.
  fine: { seconds: 14, tool: { quality: 'high' }, config: ALL, code: `${PLACE}
    for (let i = 0; i < 6; i++) box(0, 0, 3 + i * 0.5, 5, 0.17 * (i + 1), 0.5); g.ramp({ pos: [6, 0.75, 4], size: [3, 1.5, 5] }); for (const [x, z, y] of [[-4, 3, 0.2], [-3.7, 3.5, 0.12], [-4.4, 3.4, 0.28], [-5, 3, 0.1]]) box(x, 0, z, 0.5, y, 0.5)
    const h = g.state.hero = g.character('ranger_f', { pos: [0, 1.9], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, hp: 100 }), c = (n: string, p: number[], o: any = {}) => g.character(n, { pos: p, ...o }); c('real_nurse_f', [6, 1.2, 3.6], { rot: 1.2 }); c('toy_knight', [-4.2, 0.4, 3.2], { rot: 2.6 }); c('real_gaunt', [1.6, 0.6, 4.4], { rot: 0.4 }); const w = c('mage_f', [5.6, 0.5, 2]); w.update = () => { w.move({ x: 0.1, z: Math.sin(g.time * 1.3) * 0.8 }, false) }
    g.after(7, () => { h.pos.set(-4.4, 0.4, 2.2); h.vel.set(0, 0, 0); h._snap() }); g.after(10.5, () => { h.pos.set(6.4, 0.6, 1.6); h.vel.set(0, 0, 0); h._snap() })`,
    keys: [at(0.3, [0, 0.5]), at(1.6, O), at(2.4, [0, 0.4]), at(3.2, O), at(4, [0.45, 0.1]), at(5, O), at(5.6, [0, -0.45]), at(6.4, O), at(7.1, [0, 0.45]), at(7.7, O), at(8.4, [0.3, 0.4]), at(9.2, O, ['crouch']), at(10.6, [0, 0.5]), at(12, O)] },

  // The six skills and what they are used on, seen from behind.
  skills: { seconds: 34, dry: true, config: ALL, code: `${PLACE}
    box(0, 0, 9, 8, 2.9, 4); box(12, 0, 9, 8, 9, 1); box(12, 0, 12.6, 8, 9, 1); const ice = box(24, 0, 9, 6, 9, 1); ice.addTag('slippery'); g.platform({ at: [80, 2.7, 8], move: [[84, 3.1, 8]], size: [12, 0.6, 3] }); box(-24, 1.05, 8, 6, 1, 6); g.ladder({ at: [-34, 0, 9.4], h: 4, rot: Math.PI }); box(-34, 0, 11, 4, 4, 3); g.rope({ at: [34, 8, 8], h: 5 }); g.rail([[44, 1.2, 4], [44, 2, 12], [48, 1, 20]]); g.rail([[54, 9, 4], [54, 5, 26]], { hang: true }); g.updraft({ at: [64, 4], h: 9, r: 2 })
    const h = g.state.hero = g.character('ranger_m', { pos: [0, 4], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, hp: 200, skills: true, jumps: 2, team: 'us' }); g.creature('slime', { pos: [70, 8], hp: 20, team: 'them', tag: 'enemy' })
    const go = (t: number, x: number, z: number, y = 0) => g.after(t, () => { h.skills.stop(); h.pos.set(x, y, z); h.vel.set(0, 0, 0); h._snap() }); go(4, 12, 10.8, 4); go(8, 24, 6.4, 4); go(10, 82, 4.8); go(14, -24, 1); go(17, -34, 6); go(20.5, 34, 7, 3.6); go(23.5, 44, 3.6, 2.4); go(26, 54, 6, 7.2); go(29, 64, 1.4); go(32, 70, 8, 4)`,
    keys: [at(0.2, N, ['jump']), at(1.2, E), at(1.9, O), at(2.4, O, ['crouch']), at(2.7, N, ['jump']), at(3.4, N), at(4.1, N), at(4.7, N, [], ['jump']), at(5.1, S, [], ['jump']), at(5.5, O, [], ['jump']), at(6, O, ['crouch']), at(6.8, O, ['jump']), at(7.2, O, ['jump']), at(8.1, N), at(9, N, [], ['jump']), at(10.1, N, ['jump']), at(10.7, O), at(11.2, E), at(12.2, W), at(12.8, S, [], ['jump']), at(14.1, N, ['sprint']), at(14.6, N, ['sprint', 'crouch']), at(15.6, N), at(16, N, ['crouch']), at(16.2, N, ['jump', 'crouch']), at(17.1, N), at(18.8, O), at(19.2, S), at(19.6, O, [], ['jump']), at(20.6, N), at(21, S), at(21.7, N), at(22.6, N, [], ['jump']), at(23.6, N), at(25, N, ['jump']), at(26.1, N), at(27.6, O, [], ['jump']), at(29.1, N, ['jump']), at(29.6, O), at(29.7, O, ['jump']), at(31, O, ['jump', 'crouch']), at(32.1, O, ['jump']), at(33.2, N, [], ['dash'])] },

  // A side-scroller: eight ways to dash, thin platforms, a ladder, ropes, pounding, on the line along x.
  side: { seconds: 22, config: `controls: ['jump', 'dash', 'crouch', 'interact']`, code: `
    g.box({ pos: [0, -0.5, 0], size: [120, 1, 6] }); g.box({ pos: [8, 1.5, 0], size: [2, 3, 3] }); g.box({ pos: [13, 5, 0], size: [1, 10, 3] }); g.box({ pos: [16.4, 5, 0], size: [1, 10, 3] }); g.box({ pos: [-3, 1.35, 0], size: [2, 1, 3] }); g.platform({ at: [-8, 1.8, 0], size: [3, 0.4, 3], through: true }); g.platform({ at: [22, 1, 0], size: [4, 0.4, 3], belt: 2 }); g.ladder({ at: [-13, 0, -0.5], h: 4 }); g.platform({ at: [-15, 4, 0], size: [3, 0.4, 3] }); g.rope({ at: [-22, 9, 0], h: 5 }); g.rail([[-28, 2, 0], [-38, 2, 0]]); g.carry(g.box({ pos: [30, 0.4, 0], size: 0.7, body: 'dynamic' }))
    const h = g.state.hero = g.character('toy_knight', { tall: 1.4, pos: [0, 0, 0], control: true, ${TODAY} camera: 'side', jump: 2.2, jumps: 2, speed: 7, skills: true, hp: 100 }); const go = (t: number, x: number, y = 0) => g.after(t, () => { h.skills.stop(); h.pos.set(x, y, 0); h.vel.set(0, 0, 0); h._snap() }); go(3, 14.2, 0); go(7, -8, 0); go(9.6, -13, 0); go(12.4, -20.3, 4.6); go(15.4, -29, 3.2); go(17.6, 22, 1.2); go(19, 28.6, 0)`,
    keys: [stick(0.2, E), stick(0.7, E, ['jump']), stick(1.6, W), stick(1.8, W, ['jump']), stick(2.1, [X, X], ['jump'], ['dash']), stick(3.1, E, ['jump']), stick(3.6, E), stick(3.8, E, [], ['jump']), stick(4.2, W), stick(4.4, W, [], ['jump']), stick(4.8, E, [], ['jump']), stick(5.4, W, [], ['dash']), stick(5.9, O, ['crouch']), stick(7.1, O, ['jump']), stick(8.1, S), stick(8.3, S, ['jump']), stick(8.9, O), stick(9.7, N), stick(11, S), stick(11.4, N), stick(12, W), stick(12.5, W, ['jump']), stick(13.2, E), stick(13.9, W), stick(14.6, W, [], ['jump']), stick(16.4, O, ['jump']), stick(18.4, O, ['jump']), stick(19.1, E), stick(19.6, O, [], ['interact']), stick(20.4, E), stick(20.9, E, [], ['interact'])] },

  // Shooters: always looking where the view looks. From behind with a rifle, then through his own eyes.
  strafe: { seconds: 14, dry: true, config: `controls: ['jump', 'crouch', 'sprint', 'fire', 'aim', 'reload', 'roll']`, code: `${PLACE}
    box(0, 0, 12, 6, 1.2, 0.6); const h = g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, strafe: true, camera: { mode: 'third', yaw: 0 }, hp: 100 }); h.arm('rifle'); g.character('bandit_m', { pos: [1, 18], rot: Math.PI, hp: 40, team: 'them', tag: 'enemy', brain: 'ranged' }).arm('pistol'); g.after(9, () => h.hurt(20))`,
    keys: [at(0.2, N), at(1, [X, X]), at(1.8, E), at(2.6, [X, -X]), at(3.2, S), at(4, [-X, X], ['sprint']), at(4.8, W, ['aim']), at(5.4, O, ['aim', 'fire']), at(6.2, O, [], ['reload'], { yaw: 0.8 }), at(7, N, ['crouch'], [], { yaw: 1.6, pitch: 0.2 }), at(8, E, ['crouch', 'fire']), at(9, N, ['jump'], [], { yaw: 0.2 }), at(9.8, [0.3, 0.3]), at(10.6, O, [], ['roll']), at(11.6, W, ['fire'], [], { yaw: -0.5 }), at(12.6, O)] },
  eyes: { seconds: 10, config: `controls: ['jump', 'crouch', 'sprint', 'fire', 'aim', 'reload', 'interact']`, code: `${PLACE}
    box(2, 0, 8, 3, 1, 1); const h = g.state.hero = g.character('casual_m_1', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); h.arm('pistol'); g.character('zombie_m', { pos: [0, 9], rot: Math.PI, hp: 90, team: 'them', tag: 'enemy', brain: 'zombie' }); const l = g.box({ pos: [-2, 1, 3], size: 0.4, body: 'static' }); g.use(l, { label: 'Pull', run: () => { g.state.used = true } })`,
    keys: [at(0.2, N, [], [], { yaw: 0 }), at(0.8, W, ['aim'], [], { yaw: 0.1 }), at(1.4, O, ['aim', 'fire']), at(1.6, O, [], ['fire']), at(2.4, S, ['sprint']), at(3.2, O, [], ['fire'], { yaw: 0.05, pitch: -0.02 }), at(4, E, ['jump'], [], { yaw: -0.9 }), at(4.8, N, ['crouch']), at(5.6, O, [], ['interact'], { yaw: 0.6 }), at(6.4, N, ['sprint', 'jump']), at(7.4, O, [], ['fire'], { yaw: 3 }), at(8.6, S)] },

  // Others: minds of many kinds, moves in place of the usual ones, orders, a way that is walked by itself, somebody a game lifts by hand.
  people: { seconds: 22, dry: true, config: ALL, code: `${PLACE}
    box(6, 0, 6, 0.4, 3, 8); box(-8, 0, 4, 4, 1, 4); const h = g.state.hero = g.character('knight_m', { pos: [0, 0], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, hp: 900, fight: true, team: 'us' }), c = (n: string, x: number, z: number, o: any = {}) => g.character(n, { pos: [x, z], hp: 50, team: 'them', tag: 'enemy', ...o })
    c('orc', 3, 12, { brain: { kind: 'melee', attacks: ['cone', 'leap', 'charge', 'slam'], signs: true } }); c('zombie_m', -4, 11, { brain: 'zombie' }); c('bandit_m', 9, 12, { brain: { kind: 'ranged', jump: true }, hold: 'bow_wood' }); c('guard_m_1', -10, 14, { brain: { kind: 'guard', patrol: [[-10, 14], [-3, 16]], sight: 9 } }); c('mage_m', 12, 2, { brain: { kind: 'flyer', fly: 3 } }); c('villager_f_1', -12, -3, { team: 'us', tag: 'folk', brain: { kind: 'villager', places: [[-12, -3], [-6, -8]] } }); c('goblin', 2, 16, { brain: 'coward', hp: 20 })
    const w = c('ranger_f', -14, 8, { team: 'us', tag: 'walker', moves: { walk: 'walk_happy', idle: 'think' } }); void w.goTo([-2, -10]).then(() => w.goTo([-14, 0])); const p = c('monk', 8, -8, { team: 'us', tag: 'led' }) as any; p._route = { held: true }; p.update = () => { const a = g.time * 0.9; p.vel.set(Math.cos(a) * 2.7, 0, -Math.sin(a) * 2.7); p.pos.x += p.vel.x / 60; p.pos.z += p.vel.z / 60; p.yaw = a + Math.PI / 2 }
    const u = c('soldier_f', 14, -6, { team: 'us', tag: 'lifted' }); u.update = () => { if (g.time > 3 && g.time < 9) { u.pos.y = Math.min(4, (g.time - 3) * 1.4); u.vel.y = 0 } }; const m = c('toon_bunny', -6, -5, { team: 'us', tag: 'crowd', speed: 4 }); m.update = () => m.move({ x: Math.sin(g.time), z: Math.cos(g.time * 0.7) }, g.time % 4 > 2); g.after(10, () => { m.crouching = true }); g.after(12, () => { m.crouching = false; m.strafe = true; m.yaw = 1 }); g.after(15, () => m.dash({ dir: { x: 1, z: 0 }, move: 'roll' })); const f = c('mage_f', 5, -4, { team: 'us', tag: 'cold' }); f.update = () => f.move({ x: 0.4, z: 0.2 }, true); g.after(5, () => { f._ice = true }); g.after(7, () => { f._ice = false; f._slow = 0.5 })`,
    keys: [at(1, N), at(2, O, [], ['attack']), at(3, E), at(4, O, ['block']), at(6, W, ['sprint']), at(7.4, S), at(8.4, O, [], ['attack']), at(8.9, O, [], ['attack']), at(10, N, [], ['roll']), at(11, O, [], ['attack']), at(13, E, ['jump']), at(14, S, ['sprint']), at(16, O, ['block']), at(19, N, [], ['heavy'])] },

  // Realistic people and creatures: their own ways of walking, their feet are heard, they are hit, fall in their own way, wait for nobody to look.
  dread: { seconds: 16, config: `controls: ['jump', 'sprint', 'fire', 'interact']`, code: `${PLACE}
    const h = g.state.hero = g.character('real_guard_m', { pos: [0, 0], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, hp: 400, team: 'us' }); h.arm('shotgun'); const c = (n: string, x: number, z: number, o: any = {}) => g.character(n, { pos: [x, z], hp: 60, team: 'them', tag: 'enemy', ...o }), b = { kind: 'melee', damage: 6, sight: 30 }
    c('real_gaunt', 4, 9, { brain: b }); c('real_crawler', -5, 8, { brain: b }); c('real_brute', 0, 14, { brain: b, hp: 200 }); c('real_yoke', 9, 6, { brain: b }); const s = c('real_stilt', -9, -6); s.update = () => s.move({ x: Math.sin(g.time * 0.6), z: Math.cos(g.time * 0.6) }, g.time % 6 > 3); const t = c('real_nurse_f', 7, -6, { team: 'us', tag: 'folk' }); t.update = () => { if (t.alive) t.yaw += 0.02 }; c('real_frozen', 3, -9).statue({ damage: 5 }); g.after(6, () => t.hurt(20, { from: h })); g.after(8, () => t.hurt(900, { from: h })); g.after(9, () => s.hurt(900, { from: h, push: 5 }))`,
    keys: [at(0.5, O, [], ['fire'], { yaw: 0 }), at(1.6, N, ['fire']), at(2.4, S, ['sprint']), at(4, O, ['fire'], [], { yaw: 0.3 }), at(6, W), at(7, O, ['fire'], [], { yaw: -0.4 }), at(9, N, ['jump']), at(10, E, ['sprint']), at(12, O, ['fire'], [], { yaw: 0.9 })] },

  // Grown creatures: one is played with every skill, others roll, hover, swim against each other and think.
  creatures: { seconds: 18, config: ALL, code: `${PLACE}
    box(0, 0, 8, 6, 2.2, 3); box(8, 0, 6, 5, 8, 1); const h = g.state.hero = g.creature('fox', { tall: 1.2, pos: [0, 3], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, skills: true, jumps: 2, hp: 100, team: 'us' }), c = (n: any, x: number, z: number, o: any = {}) => g.creature(n, { pos: [x, z], hp: 40, team: 'them', tag: 'enemy', ...o })
    c('slime', 4, -4, { brain: 'melee' }); c('bee', -4, -5, { brain: 'flyer' }); const p = c('panda', -8, 0, { physics: 'ball', team: 'us' }); g.every(1.3, () => p.push(new THREE.Vector3(g.range(-6, 6), 2, g.range(-6, 6)))); const q = c('pig', -10, 3, { team: 'us', tag: 'herd', brain: 'animal' }); g.after(5, () => q.launch({ x: 3, y: 6, z: 0 })); g.after(9, () => h.resize(1.8)); g.after(3, () => h.jumpUp(2)); g.after(12, () => { void h.play('wave', { upper: true }); h.hurt(20) }); const go = (t: number, x: number, z: number, y = 0) => g.after(t, () => { h.skills.stop(); h.pos.set(x, y, z); h.vel.set(0, 0, 0); h._snap() }); go(5, 8, 3.4, 3.5)`,
    keys: [at(0.3, N, ['jump']), at(1.4, N), at(2.2, S), at(2.8, O), at(3.4, W, [], ['dash']), at(3.8, W, ['sprint']), at(4.3, W, ['sprint', 'crouch']), at(5.1, N), at(5.6, N, [], ['jump']), at(6, S), at(6.4, O, ['jump']), at(6.8, O), at(6.9, O, ['jump']), at(7.8, O, ['crouch']), at(8.6, E, [], ['attack']), at(9.4, E, [], ['roll']), at(10.4, O, ['block']), at(11.4, N), at(13, S, ['jump']), at(14, W, [], ['heavy']), at(15.4, [0.4, 0])] },

  // A model of a game's own as the hero, and one that code steers.
  model: { seconds: 16, config: ALL, code: `${PLACE}
    box(0, 0, 8, 6, 2.2, 3); box(8, 0, 6, 5, 8, 1); g.ladder({ at: [-8, 0, 6], h: 3, rot: Math.PI }); box(-8, 0, 7.4, 3, 3, 2.4); const robo = g.model((m) => { m.paint('#ff8a3d'); m.box(0.7, 0.8, 0.5, 0.1).at(0, 0.7, 0); m.part('leg_l', [0.18, 0.36, 0], () => m.box(0.2, 0.36, 0.26).at(0.18, 0.18, 0)); m.part('leg_r', [-0.18, 0.36, 0], () => m.box(0.2, 0.36, 0.26).at(-0.18, 0.18, 0)) })
    const h = g.state.hero = robo.put({ pos: [0, 0], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, skills: true, jumps: 2, hp: 50 }) as any, w = robo.put({ pos: [4, -4], control: false, jump: 1 }) as any; w.update = () => { w.move({ x: Math.sin(g.time), z: Math.cos(g.time) }, g.time % 3 > 1.5) }; g.every(1.7, () => w.jump()); g.after(10, () => h.push(new THREE.Vector3(5, 4, 0))); g.after(12, () => h.hurt(500)); g.after(13.5, () => h.revive()); const go = (t: number, x: number, z: number, y = 0) => g.after(t, () => { h.skills.stop(); h.pos.set(x, y, z); h.vel.set(0, 0, 0); h._snap() }); go(4, 8, 3.4, 3.5); go(7, -8, 3)`,
    keys: [at(0.2, N), at(0.9, N, ['jump']), at(2.2, S, ['sprint']), at(3, O, [], ['roll']), at(4.1, N), at(4.6, N, [], ['jump']), at(5, O, [], ['jump']), at(5.4, O, ['jump']), at(6.2, O, ['jump', 'crouch']), at(7.1, N), at(8.6, O), at(9, E, [], ['dash']), at(11, W, ['crouch']), at(14, N, ['jump'])] },

  // Seats: into a car and out again, others who are driven, one who is carried.
  seats: { seconds: 16, config: `controls: ['gas', 'brake', 'drift', 'interact', 'jump']`, code: `${PLACE}
    const h = g.state.hero = g.character('casual_f_1', { pos: [0, 0], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, hp: 100 }), car = g.vehicle('car', { pos: [3, 2], driver: false }), kart = g.vehicle('kart', { pos: [-12, 0], driver: g.character('toy_knight', { pos: [-14, 0] }) }), bike = g.vehicle('bike', { pos: [12, -6], driver: false }); bike.enter(g.character('ranger_f', { pos: [12, -8] })); kart.drive({ gas: 0.8, steer: 0.3 }); bike.drive({ gas: 0.5, steer: -0.2 })
    g.after(2, () => car.enter(h)); g.after(3, () => car.drive({ gas: 1, steer: 0.2 })); g.after(6, () => { car.drive({ gas: 0, brake: 1, steer: 0 }) }); g.after(8, () => car.leave()); g.after(11, () => kart.leave()); const lift = g.box({ pos: [8, 0.5, 8], size: [2, 1, 2], body: 'kinematic' }), m = g.character('knight_m', { pos: [8, 1, 8] }); lift.attach(m, [0, 0.5, 0]); void m.play('wave', { loop: true }); g.update(() => { lift.pos.x = 8 + Math.sin(g.time) * 2 })`,
    keys: [at(0.3, N), at(1, E), at(1.6, O), at(8.6, N), at(9.6, W, ['jump']), at(11, [0.4, 0.4]), at(13, O)] },

  // Computer players press the same buttons.
  bots: { seconds: 20, dry: true, config: `controls: ['attack', 'jump', 'roll', 'sprint', 'block'], players: { min: 4, max: 4, bots: true }`, code: `${PLACE}
    box(0, 0, 0, 4, 1, 4); box(9, 0, 0, 0.5, 2, 9); const who = ['knight_m', 'ranger_f', 'toy_knight', 'barbarian']; for (const p of g.players) { const c = g.character(who[p.index], { pos: [Math.sin(p.index * 1.57) * 7, Math.cos(p.index * 1.57) * 7], control: p, ${TODAY} camera: false, hp: 300, fight: true, team: 't' + p.index }); if (p.index < 3) g.bot(p, 'fighter', { skill: 0.7 }); else g.bot(p, 'runner', { dir: [1, 0] }); if (!p.index) g.state.hero = c }`, keys: [] },

  // In and out of deep water.
  water: { seconds: 14, config: ALL, code: `
    g.world({ biome: 'meadow', size: 90, seed: 4, trees: 0, details: 0, grass: 0, landmarks: false, paths: false, water: false, flat: [{ at: [0, 0], r: 12 }] }); g.water({ area: { at: [0, 17], r: 7 }, depth: 3 }); const h = g.state.hero = g.character('ranger_f', { pos: [0, 4], control: true, ${TODAY} camera: { mode: 'third', yaw: 0 }, hp: 100, skills: true }); const f = g.creature('frog', { pos: [4, 6], hp: 20 }); f.update = () => { f.move({ x: 0, z: 1 }) }`,
    keys: [at(0.2, N), at(3, N, ['sprint']), at(4.4, O), at(5.2, W), at(6, O, [], ['jump']), at(7, N, ['jump']), at(8, S), at(12, O, ['crouch'])] },
}

/** Runs inside the page. Plays the keys and turns every bit of what the rules know, and of what is drawn, into one number for each half second. */
export const film = async (g, { keys, seconds, dry, full }) => {
  const F = new Float64Array(1), U = new Uint32Array(F.buffer), lane = () => ({ a: 0x51f15e, b: 0x2c1b3c6d, n: 0, rows: [] }), R = lane(), L = lane(), out = { rules: [], look: [], way: [] }, trace = []
  const mix = (l, x) => { l.a = Math.imul(l.a ^ x, 0x9e3779b1); l.a ^= l.a >>> 15; l.b = Math.imul((l.b ^ x) + l.a | 0, 0x85ebca6b); l.b ^= l.b >>> 13 }
  const note = (l, k, v) => { if (full && l === R) l.rows.push(k + '=' + v); if (typeof v === 'number') { F[0] = v; mix(l, U[0]); mix(l, U[1]) } else if (typeof v === 'string') { mix(l, v.length); for (let i = 0; i < v.length; i++) mix(l, v.charCodeAt(i)) } else mix(l, v === undefined ? 11 : v === null ? 12 : v === true ? 13 : v === false ? 14 : 15) }
  const vec = (l, k, v) => { note(l, k + '.x', v.x); note(l, k + '.y', v.y); note(l, k + '.z', v.z) }, turn = (l, k, q) => { vec(l, k, q); note(l, k + '.w', q.w) }, sum = (l) => (l.a >>> 0).toString(16).padStart(8, '0') + (l.b >>> 0).toString(16).padStart(8, '0')
  // Every event that a game could hear, in its order.
  const say = g._emit; g._emit = function (event, e, a) { note(R, 'event', event); note(R, 'of', e.id); note(R, 'with', typeof a === 'object' && a ? a.id ?? a.amount ?? 'thing' : a); return say.call(this, event, e, a) }
  const VALUES = ['rooted', 'pace', 'crouching', 'blocking', 'sprinting', 'swimming', 'strafe', 'speed', 'walkSpeed', 'sprintSpeed', 'jumpHeight', 'rest', 'doing', 'busy', 'acting', 'stamina', 'eye', 'height', 'radius', '_phase']
  const rules = () => {
    note(R, 'time', g.time); note(R, 'dice', g.rng.a); note(R, 'dice', g.rng.b); note(R, 'dice', g.rng.c)
    for (const e of g.entities) {
      note(R, 'id', e.id); note(R, 'alive', e.alive); vec(R, 'pos', e.pos); vec(R, 'vel', e.vel); turn(R, 'quat', e.quat); note(R, 'hp', e.hp); note(R, 'safe', e.safe); if (!e.actor) continue
      for (const k of VALUES) if (k in e) note(R, k, e[k]); if (e.wish) vec(R, 'wish', e.wish)
      const m = e.mover, s = e.skills; if (m) { note(R, 'grounded', m.grounded); note(R, 'air', m.air); note(R, 'free', m.free); note(R, 'wall', m.wall); vec(R, 'wallNormal', m.wallNormal); vec(R, 'normal', m.normal); note(R, 'lift', m.lift); vec(R, 'carry', m.carry); note(R, 'on', m.ground?.id); note(R, 'tall', m.s.height); note(R, 'heavy', m.heavy) }
      if (s) for (const k of ['state', 't', 'span', 'tilt', 'rate', 'flips', 'spring', 'plane']) note(R, k, s[k])
      if (e.anim) for (const a of e.anim.actions) { note(R, 'plays', a.clip.name); for (const k of ['t', 'speed', 'loop', 'hold', 'upper', 'ending']) note(R, k, a[k]) }
    }
  }
  const look = () => { for (const e of g.entities) if (e.actor) {
    if (e.anim) { note(L, 'phase', e.anim.phase); for (const b of e.anim.base) { note(L, 'loop', b.clip.name); note(L, 'w', b.w) } for (const a of e.anim.actions) note(L, 'w', a.w) } if (full) L.rows.push(`${e.id} loops ${sum(L)}`)
    e._ob.traverse((o) => { note(L, 'node', o.name); note(L, 'seen', o.visible); vec(L, 'at', o.position); turn(L, 'turned', o.quaternion); vec(L, 'scale', o.scale); if (full) L.rows.push(`${e.id} ${o.name} ${sum(L)}`) }); if (e._pose?.out) for (const x of e._pose.out) note(L, 'out', x)
  } }
  let next = 0; const steps = Math.round(seconds * 60)
  for (let i = 0; i < steps; i++) {
    while (next < keys.length && keys[next][0] * 60 <= i + 1e-6) g.player.input.set(keys[next++][1])
    await window.__geco.tick(1); rules(); if (!dry && i % 2) { g._frame(1 / 30, [1, 0.35, 0.7][(i >> 1) % 3]); look() }
    if (full) { trace.push({ rules: R.rows, look: L.rows }); R.rows = []; L.rows = [] }
    if (i % 30 === 29) { out.rules.push(sum(R)); if (!dry) out.look.push(sum(L)); const h = g.state.hero; out.way.push([...h.pos.toArray().map((x) => +x.toFixed(2)), h.doing ?? '']) }
  }
  g._emit = say; return { ...out, trace }
}

/** Plays a run. dry: without a single picture. full: gives every value of every step as well, to find where two differ. tool: more for the page, as { motion: 'look' }. */
export async function run(name, { dry = false, full = false, tool } = {}) {
  const r = RUNS[name], s = await play(r.code, { config: r.config, tool: { ...r.tool, ...tool } }), out = await s.eval(film, { keys: r.keys, seconds: r.seconds, dry, full }), errors = await s.errors(); await s.close(); return { ...out, errors }
}
