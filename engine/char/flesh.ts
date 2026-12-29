// Bodies of a game's own: g.body('baker', { build: 'dwarf' }, (b) => { b.wear('chef').wear('apron') }). A body is described in words (flesh/maker.ts), put
// together from its parts (flesh/compose.ts), knitted into triangles on the skeleton of the library's people (flesh/knit.ts), and entered under its name, so that it
// works wherever a name of the library does.
import { BufferAttribute, BufferGeometry, Color, Matrix4, Object3D, Skeleton, SkinnedMesh, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { VOICES } from '../audio/voice'
import { check, fail, suggest } from '../core/errors'
import { KINDS } from './creature-kinds'
import { bonesOf } from './flesh/bones'
import { compose } from './flesh/compose'
import type { Figure } from './flesh/figure'
import { Frame, numbers } from './flesh/frame'
import { outline } from './flesh/knit'
import { fleshMaterial } from './flesh/look'
import { BodyMaker, type FleshOptions, type Recipe } from './flesh/maker'
import type { Features } from './flesh/mien'
import { socketsOf } from './flesh/own'
import { Skin } from './flesh/skin'
import type { Hangs } from './flesh/sway'
import { library } from './motion/clips'

/** How high the hips of the family rest, in metres. */ const HIPS = 0.9167
/** How the bones of the family are turned in one another. */ const turnsOf = () => new Map(library.packs.get('universal')!.head.bones.map(([n, , ...q]) => [n, q as readonly number[]]))
/** A skeleton as the library's people have it: what is worked out once for all of them must not come from a child or a giant. */ let usual: Object3D | undefined
const kin = () => usual ??= new Object3D().add(bonesOf(new Frame(numbers(), turnsOf()), HIPS).root)
/** A recipe in short: the same words make the same body, and nobody has to make that again. */
function digest(r: Recipe): string { let h = 2166136261; const text = JSON.stringify(r, (_, v) => { if (!ArrayBuffer.isView(v)) return v; const b = new Uint32Array(v.buffer, v.byteOffset, v.byteLength >> 2); for (const x of b) h = Math.imul(h ^ x, 16777619); return b.length }); return `${h} ${text}` }

/** What swings on him, by the names of its bones. */
function hangsOf({ frame: { list }, drapes, wings, n, k, t, over, skirt }: Figure, s: number): Hangs {
  return { skirt, k: n.tall / 1.78, s, big: [0.074 * t + over, 0.05 * t + over, 0.115 * k * (0.5 + 0.5 * n.thick) + over], wings: wings.map((i) => list[i].name), list: drapes.map((d) => { const on = list.find((j) => j.name === d.on)!, back = on.way.clone().invert(); return { on: d.on, lies: on.lies.toArray(), cols: d.cols, rows: d.rows, closed: d.closed, pins: d.pins.map((i) => list[i].name), top: d.top.flatMap((p) => new Vector3(...p).sub(on.at).applyQuaternion(back).divideScalar(s).toArray()), stiff: d.stiff, legs: d.legs } }) }
}
/** Makes a body and enters it under its name, as if it were one of the library. */
function make(g: Game, made: Map<string, { as: string; n: number }>, name: string, o: FleshOptions, tell: (b: BodyMaker) => void): string {
  const recipe: Recipe = { o, seed: String(o.seed ?? name), wear: [], bare: [], without: [], lumps: [], own: [] }; tell(new BodyMaker(recipe, `g.body('${name}')`)); const as = digest(recipe), was = made.get(name); if (was?.as === as) return name
  const { f, who, h, features, worn } = compose(recipe, turnsOf()), plan = f.plan(), { root: carry, bones, undo, s } = bonesOf(f.frame, HIPS), root = new Object3D(), n = (was?.n ?? 0) + 1, skin = new Skin(plan, f.regions), skeleton = new Skeleton(bones as any, undo); made.set(name, { as, n }); root.name = name; root.add(carry); if (features) carry.userData.features = { ...features, K: f.K / s } satisfies Features; if (f.drapes.length || f.wings.length) carry.userData.hangs = hangsOf(f, s)
  skin.shapes.forEach((shape, i) => { const m = new SkinnedMesh(shape, fleshMaterial()); m.name = i ? `body_lod${i}` : 'body'; m.bind(skeleton, new Matrix4()); root.add(m) }); skin.begin(!!g.tool.hold)
  const o3 = outline(plan), points = new BufferGeometry().setAttribute('position', new BufferAttribute(o3.pos, 3)).setAttribute('skinIndex', new BufferAttribute(o3.bone, 4)).setAttribute('skinWeight', new BufferAttribute(o3.wei, 4, true)), measured = new SkinnedMesh(points); measured.bind(skeleton, new Matrix4())
  const { build = 'person', voice = build === 'child' || build === 'elder' || build === 'giant' ? build : who.woman ? 'woman' : 'man', moves, mood } = o, tall = f.n.tall, eyes = who.eyes[0]?.at[1] ?? tall * 0.93, wide = f.at('hand_l')[0] * 1.4
  g.assets.adopt(name, { name: n > 1 ? `${name}~${n}` : name, root, clips: [], whole: () => { skin.finish() }, outline: new Object3D().add(measured), meta: { type: 'character', rig: 'universal', style: 'hero', tall, eye: eyes, size: [wide, tall, wide * 0.6], col: 'capsule', stride: s, sex: /woman|girl/.test(voice) || voice === 'child' && who.woman ? 'f' : 'm', voice, colors: Object.fromEntries(Object.entries(f.colors).map(([r, c]) => [r, `#${new Color(...c).getHexString()}`])), sockets: socketsOf(f, h, worn, s), kin, ...(moves ? { instead: moves } : {}), ...(mood ? { face: mood } : {}) } as any }); return name
}
declare module '../game' {
  interface GameConfig {
    /** Bodies of your own that are there from the title on, for menus and players' choices: { baker: (b) => { b.wear('chef') }, kid: [{ build: 'child' }, (b) => { b.hair('braids') }] }. The same as g.body. */
    bodies?: Record<string, ((b: BodyMaker) => void) | [o: FleshOptions, make?: (b: BodyMaker) => void]>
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
      if (typeof o === 'function') { tell = o; o = {} } check(o, 'FleshOptions', where); if (tell !== undefined && typeof tell !== 'function') fail(`${where}: what he looks like is told in a function.`, `Example: g.body('${name}', { build: 'child' }, (b) => { b.hair('curly', 'red').wear('raincoat') }).`)
      if (!made.has(name) && (Object.hasOwn(KINDS, name) || g.assets.has('model', name))) fail(`${where}: there is ${Object.hasOwn(KINDS, name) ? 'a kind of creature' : 'a model of the library'} of that name already.`, `Call yours something else: g.body('my_${name}', …).`)
      if (o.voice !== undefined && !(VOICES as readonly string[]).includes(o.voice)) fail(`${where}: there is no voice "${o.voice}".`, suggest(o.voice, VOICES)); if (!library.packs.has('universal')) fail(`${where}: the moves of people are not in this build.`, "game({ assets: { only: […] } }) leaves them out: add 'data:body_f' and 'data:body_m' to that list."); return make(g, made, name, o, tell ?? (() => {}))
    }
    for (const [name, x] of Object.entries(g.config.bodies ?? {})) if (Array.isArray(x)) g.body(name, x[0], x[1]); else g.body(name, x)
  },
}
