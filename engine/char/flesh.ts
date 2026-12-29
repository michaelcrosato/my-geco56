// Bodies of a game's own: g.body('baker', { build: 'dwarf' }, (b) => { b.wear('chef').wear('apron') }). A body is described in words (flesh/maker.ts), put
// together from its parts (flesh/compose.ts), knitted into triangles on the skeleton of the library's people (flesh/knit.ts), and entered under its name, so that it
// works wherever a name of the library does.
import { BufferAttribute, BufferGeometry, Color, Matrix4, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { VOICE_NAMES } from '../audio/lines'
import { check, closest, fail, suggest, within } from '../core/errors'
import { digest } from '../core/stored'
import { KINDS } from './creature-kinds'
import { bonesOf } from './flesh/bones'
import { compose } from './flesh/compose'
import type { Figure } from './flesh/figure'
import { Frame, numbers } from './flesh/frame'
import { outline } from './flesh/knit'
import { fleshMaterial } from './flesh/look'
import { BodyMaker, SPANS, type FleshBuild, type FleshOptions, type Recipe } from './flesh/maker'
import type { Features } from './flesh/mien'
import { GRIP, socketsOf } from './flesh/own'
import { Skin } from './flesh/skin'
import type { Hangs } from './flesh/sway'
import { library } from './motion/clips'

/** How high the hips of the family rest, in metres. */ const HIPS = 0.9167
/** How the bones of the family are turned in one another. */ const turnsOf = () => new Map(library.packs.get('universal')!.head.bones.map(([n, , ...q]) => [n, q as readonly number[]]))
/** A skeleton as the library's people have it: what is worked out once for all of them must not come from a child or a giant. */ let usual: Object3D | undefined
const kin = () => usual ??= new Object3D().add(bonesOf(new Frame(numbers(), turnsOf()), HIPS).root)

const TRUNK = ['pelvis', 'spine_01', 'spine_03']
/** What swings on him, by the names of its bones. */
function hangsOf({ frame, frame: { list }, drapes, props, wings, n, k, t, over, sleeves, shaft, skirt }: Figure, s: number, [thigh, knee]: [thigh: number, knee: number], belly?: [front: number, flank: number]): Hangs {
  const local = (bone: string, p: number[]) => { const on = list[frame.no(bone)]; return new Vector3(...p).sub(on.at).applyQuaternion(on.way.clone().invert()).divideScalar(s).toArray() }
  return {
    skirt, belly, grip: ['hand_l', 'hand_r'].flatMap((h) => new Vector3(0, 1, 0).applyQuaternion(new Quaternion(...GRIP)).applyQuaternion(list[frame.no(h)].lies).toArray()), k: n.tall / 1.78, s, big: [Math.max(0.074 * t + over, thigh), Math.max(0.05 * t + over, shaft, knee), 0.115 * k * (0.5 + 0.5 * n.thick) + over, 0.036 * t + sleeves], wings: wings.map((i) => list[i].name), props: props.map((p) => ({ a: p.a[0], from: local(...p.a), b: p.b[0], to: local(...p.b), r: p.r, s: p.s })),
    list: drapes.map((d) => ({ on: d.on, lies: list[frame.no(d.on)].lies.toArray(), cols: d.cols, rows: d.rows, closed: d.closed, pins: d.pins.map((i) => list[i].name), top: d.top.flatMap((p) => local(d.on, p)), stiff: d.stiff, legs: d.legs, back: d.back, deep: d.deep / s, ...(d.waist ? { waist: { on: d.waist.bone, share: d.waist.share, top: d.top.flatMap((p) => local(d.waist!.bone, p)) } } : {}) })),
  }
}
/** Whoever is told to walk by a word that is no move would walk like everybody, and nobody would know why. */
function knows(g: Game, moves: Record<string, string>, where: string) {
  const a = g.assets, by: Record<string, string> = (a.manifest['data:rig/universal'] as any)?.moves ?? {}, lib = ((g.tool.catalog?.clip ?? []) as string[]).filter((c) => c.startsWith('universal/')).map((c) => c.slice(10)), all = [...new Set([...Object.keys(by), ...lib])]
  for (const [move, own] of Object.entries(moves)) {
    if (!all.includes(move)) fail(`${where}: moves: nobody ever makes a move called "${move}".`, `${closest(move, all).length ? suggest(move, all) + ' ' : ''}Those he makes by himself: idle, walk, run, sprint, crouch, crouch_walk, jump, fall, land, talk, hit, die.`)
    if (a.clip(`universal/${by[own] ?? own}`)) continue; const near = closest(own, all, 5); if (all.includes(own)) fail(`${where}: moves: "${own}" is in the library but not in this build, because your code puts its name together while running.`, `Add it to your game: game({ assets: ['${own}'], … }).`)
    fail(`${where}: moves: { ${move}: '${own}' }: people have no such move.`, `${near.length ? `Did you mean ${near.map((n) => `"${n}"`).join(', ')}? ` : ''}Look for one: ./geco find --kind clip ${move}`)
  }
}
/** How each build walks by itself: metres a second, and moves in place of the usual ones. */
const WAYS: Partial<Record<FleshBuild, [walk: number, moves?: Record<string, string>]>> = { child: [1.6, { walk: 'walk_happy' }], toy: [1.4, { walk: 'walk_happy' }], elder: [1.15, { idle: 'idle_calm', walk: 'walk_cautious' }], dwarf: [1.5, { walk: 'walk_heavy' }], giant: [2.4, { walk: 'walk_heavy' }], ghost: [1.5, { idle: 'idle_calm', walk: 'walk_sneak' }] }
/** Makes a body and enters it under its name, as if it were one of the library. */
function make(g: Game, made: Map<string, { as: string; n: number }>, name: string, o: FleshOptions, tell: (b: BodyMaker) => void): string {
  const recipe: Recipe = { o, seed: String(o.seed ?? name), wear: [], bare: [], without: [], lumps: [], own: [] }; tell(new BodyMaker(recipe, `g.body('${name}')`)); const as = digest(recipe), was = made.get(name); if (was?.as === as) return name // the same words make the same body
  const { f, who, h, features, worn } = compose(recipe, turnsOf()), plan = f.plan(), { root: carry, bones, undo, s } = bonesOf(f.frame, HIPS), root = new Object3D(), n = (was?.n ?? 0) + 1, skin = new Skin(plan, f.regions), skeleton = new Skeleton(bones as any, undo); made.set(name, { as, n }); root.name = name; root.add(carry); if (features) carry.userData.features = { ...features, K: f.K / s } satisfies Features
  // How far he sticks out ahead and to his sides: whoever has a belly stands further off from others, and in his lap his hands go round it.
  const { tall } = f.n, F = f.field(worn), sticks = (b: string, x: number, z: number) => { const y = f.at(b)[1]; let t = 0, v = 0; while (t < tall && (v = F.at(x * t, y, z * t, F.all)) < 0) t += Math.max(0.002 * tall, -0.8 * v); return t } /* from his middle outwards: from outside one would come upon his hands */, ahead = Math.max(...TRUNK.map((b) => sticks(b, 0, 1))), stout = Math.max(0, ahead - 0.082 * tall), belly = stout > 0.024 * tall ? [ahead, Math.max(sticks('pelvis', 1, 0), sticks('spine_01', 1, 0))] as [number, number] : undefined
  // How thick his legs are in what he wears, to the side and ahead: wide breeches and the thighs of a giant would come through whatever hangs over them. (sway.ts takes a little more than what it is told.)
  const thigh = f.at('thigh_l'), calf = f.at('calf_l'), leg = (u: number) => { const p = thigh.map((v, i) => v + (calf[i] - v) * u); return Math.max(...[[1, 0], [0.7, 0.7], [0, 1]].map(([x, z]) => { let r = 0, v = 0; while (r < 0.2 * tall && (v = F.at(p[0] + x * r, p[1], p[2] + z * r, F.all)) < 0) r += Math.max(0.002 * tall, -0.8 * v); return r })) }
  if (f.drapes.length || f.wings.length || belly) carry.userData.hangs = hangsOf(f, s, [Math.max(leg(0.15), leg(0.35)) / 1.12, Math.max(leg(0.65), leg(0.85)) / 1.3], belly)
  skin.shapes.forEach((shape, i) => { const m = new SkinnedMesh(shape, fleshMaterial()); m.name = i ? `body_lod${i}` : 'body'; m.bind(skeleton, new Matrix4()); root.add(m) }); skin.begin(!!g.tool.hold)
  // How far he reaches is found out when he first comes into a scene: whoever is described ahead has that much less to wait for.
  let reach: Object3D | undefined; const measured = () => { const { pos, bone, wei } = outline(plan), m = new SkinnedMesh(new BufferGeometry().setAttribute('position', new BufferAttribute(pos, 3)).setAttribute('skinIndex', new BufferAttribute(bone, 4)).setAttribute('skinWeight', new BufferAttribute(wei, 4, true))); m.bind(skeleton, new Matrix4()); return new Object3D().add(m) }
  const { build = 'person', voice = build === 'child' || build === 'elder' || build === 'giant' ? build : who.woman ? 'woman' : 'man', mood = build === 'child' ? 'smile' : undefined } = o, [walk, ways = {}] = WAYS[build] ?? [], moves = { ...Object.fromEntries(Object.entries(ways).filter(([, c]) => g.assets.clip(`universal/${c}`))), ...o.moves }, eyes = who.eyes[0]?.at[1] ?? tall * 0.93, wide = f.at('hand_l')[0] * 1.4
  g.assets.adopt(name, { name: n > 1 ? `${name}~${n}` : name, root, clips: [], whole: () => { skin.finish() }, get outline() { return reach ??= measured() }, meta: { type: 'character', rig: 'universal', style: 'hero', tall, eye: eyes, arm: 0.365 * f.n.arms * f.k / tall * 1.8 /* a person of ours is 1.8 of the lengths in frame.ts */, stout, size: [wide, tall, wide * 0.6], col: 'capsule', stride: s, sex: /woman|girl/.test(voice) || voice === 'child' && who.woman ? 'f' : 'm', voice, colors: Object.fromEntries(Object.entries(f.colors).map(([r, c]) => [r, `#${new Color(...c).getHexString()}`])), sockets: socketsOf(f, h, worn, s), kin, ...(walk ? { walk } : {}), ...(Object.keys(moves).length ? { instead: moves } : {}), ...(mood ? { face: mood } : {}) } as any }); return name
}
/** A cast by names, for game({ bodies }): what g.body is told of each, a function or [options, function]. In a file of its own: export const CAST = { … } satisfies Bodies. */
export type Bodies = Record<string, ((b: BodyMaker) => void) | [o: FleshOptions, make?: (b: BodyMaker) => void]>
declare module '../game' {
  interface GameConfig {
    /** Bodies of your own that are there from the title on, for menus and players' choices: { baker: (b) => { b.wear('chef') }, kid: [{ build: 'child' }, (b) => { b.hair('braids') }] }. The same as g.body. */
    bodies?: Bodies
  }
  interface Game {
    /** Makes a body of your own and gives its name, which works wherever the name of a person of the library does: g.body('baker', { build: 'dwarf' }, (b) => { b.wear('chef') }). See: ./geco docs bodies */
    body(name: string, o?: FleshOptions | ((b: BodyMaker) => void), make?: (b: BodyMaker) => void): string
  }
}
export const fleshPlugin: Plugin = {
  name: 'flesh', order: 4,
  install(g) {
    const made = new Map<string, { as: string; n: number }>()
    g.body = (name, o = {}, tell) => {
      const where = `g.body('${name}')`; if (typeof name !== 'string' || !/^[a-z]\w*$/i.test(name)) fail(`g.body(${JSON.stringify(name)}): a body needs a name of letters and digits first.`, "Example: g.body('baker', { build: 'dwarf' }, (b) => { b.wear('chef') }). Then: g.character('baker', { pos: [0, 0] }).")
      if (typeof o === 'function') { tell = o; o = {} } if ((VOICE_NAMES as readonly string[]).includes(o.voice!)) fail(`${where}: "${o.voice}" is a recorded voice, and that belongs to the character.`, `g.character('${name}', { voice: '${o.voice}' }). Here stands how he sounds without one: 'woman', 'elder', 'robot' …`)
      within(check(o, 'FleshOptions', where), SPANS.body, 'FleshOptions', where); if (tell !== undefined && typeof tell !== 'function') fail(`${where}: what he looks like is told in a function.`, `Example: g.body('${name}', { build: 'child' }, (b) => { b.hair('curly', 'red').wear('raincoat') }).`)
      if (!made.has(name) && (Object.hasOwn(KINDS, name) || g.assets.has('model', name))) fail(`${where}: there is ${Object.hasOwn(KINDS, name) ? 'a kind of creature' : 'a model of the library'} of that name already.`, `Call yours something else: g.body('my_${name}', …).`)
      if (!library.packs.has('universal')) fail(`${where}: the moves of people are not in this build, because it did not see that your code makes bodies.`, "Name them: game({ assets: ['data:body_f', 'data:body_m'] }), or both in the list of assets: { only: […] } if you have one."); if (o.moves) knows(g, o.moves, where); return make(g, made, name, o, tell ?? (() => {}))
    }
    for (const [name, x] of Object.entries(g.config.bodies ?? {})) if (Array.isArray(x)) g.body(name, x[0], x[1]); else g.body(name, x)
  },
}
