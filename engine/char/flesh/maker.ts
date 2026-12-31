// The words with which a body of a game's own is described: b.hair('bun', '#ddd'), b.wear('coat', { long: 1.2 }). Nothing is made here: all that
// was said is written down in a recipe, and compose.ts makes somebody of it, in the order in which one part needs another.
import { Color } from 'three'
import type { VoiceKind } from '../../audio/voice'
import { check, fail, suggest, within } from '../../core/errors'
import type { Tint } from '../../core/math'
import { Maker, solids, type Solid } from '../../render/sculpt'

/** What skin or cloth is made of. */
export type FleshStuff = 'skin' | 'plain' | 'cloth' | 'wool' | 'silk' | 'leather' | 'rubber' | 'fur' | 'scales' | 'stone' | 'wood' | 'metal' | 'wet' | 'glow'
export type FleshPattern = 'stripes' | 'hoops' | 'checks' | 'tartan' | 'dots' | 'diamonds' | 'patches'
/** Faces that somebody can keep. */
export type FleshMood = 'calm' | 'smile' | 'joy' | 'stern' | 'sad' | 'rage' | 'shout' | 'shock' | 'pain' | 'cry' | 'laugh' | 'effort' | 'dazed' | 'asleep' | 'dead'
export type FleshBuild = 'person' | 'hero' | 'child' | 'toy' | 'elder' | 'dwarf' | 'giant' | 'ghost'
export type HeadKind = 'egg' | 'round' | 'long' | 'square' | 'heart' | 'pear' | 'frog' | 'cat' | 'dog' | 'bear' | 'pig' | 'mouse' | 'bird' | 'lizard' | 'skull' | 'none'
export type EyeKind = 'round' | 'dots' | 'buttons' | 'slits' | 'glow' | 'cat' | 'goat' | 'none'
export type BrowKind = 'soft' | 'thick' | 'thin' | 'bushy' | 'stern' | 'none'
export type NoseKind = 'usual' | 'button' | 'long' | 'hook' | 'potato' | 'flat' | 'pointed' | 'none'
export type MouthKind = 'usual' | 'small' | 'wide' | 'grin' | 'stitched' | 'none'
export type EarKind = 'round' | 'pointed' | 'cat' | 'dog' | 'bear' | 'pig' | 'mouse' | 'rabbit' | 'fins' | 'none'
export type HairKind = 'short' | 'crop' | 'swept' | 'spiky' | 'curly' | 'bob' | 'long' | 'bun' | 'ponytail' | 'braids' | 'afro' | 'rim' | 'mohawk' | 'none'
export type BeardKind = 'full' | 'long' | 'goatee' | 'moustache' | 'handlebar' | 'braided' | 'stubble' | 'none'
export type HandsKind = 'four' | 'three' | 'mitten' | 'paw' | 'claw' | 'hook' | 'none'
export type FeetKind = 'bare' | 'paw' | 'webbed' | 'claw' | 'hoof' | 'peg' | 'none'
export type TailKind = 'cat' | 'fox' | 'lizard' | 'devil' | 'rabbit' | 'pig'
export type WingKind = 'bat' | 'bird' | 'fairy'
export type HornKind = 'ram' | 'bull' | 'devil' | 'unicorn' | 'antlers'
/** Clothes, hats and what else somebody wears. */
export type WearKind = 'shirt' | 'tshirt' | 'blouse' | 'jumper' | 'hoodie' | 'tunic' | 'dress' | 'gown' | 'robe' | 'skirt' | 'trousers' | 'shorts' | 'breeches' | 'leggings' | 'dungarees' | 'waistcoat' | 'jacket' | 'tailcoat' | 'coat' | 'raincoat' | 'cape' | 'apron' | 'scarf' | 'shawl' | 'ruff' | 'tie' | 'bowtie' | 'belt' | 'sash' | 'armour' | 'gloves'
  | 'shoes' | 'boots' | 'wellies' | 'trainers' | 'clogs' | 'slippers' | 'pointed' | 'heavy' | 'glasses' | 'monocle' | 'patch' | 'bag' | 'satchel' | HatKind
export type HatKind = 'cap' | 'flatcap' | 'beanie' | 'straw' | 'top' | 'bowler' | 'cowboy' | 'tricorne' | 'captain' | 'chef' | 'crown' | 'wizard' | 'helmet' | 'viking' | 'hood' | 'rainhat' | 'headscarf' | 'beret' | 'santa' | 'party'
/** Places on a body. Without L or R: both sides, the right one mirrored. */
export type FleshPlace = 'head' | 'top' | 'face' | 'neck' | 'chest' | 'back' | 'belly' | 'hips' | 'seat' | `${'shoulder' | 'arm' | 'forearm' | 'hand' | 'thigh' | 'shin' | 'foot'}${'' | 'L' | 'R'}`

export interface FleshOptions {
  /** Proportions by a word: 'person' (default), 'hero', 'child', 'toy' (large head, short legs), 'elder' (stoops), 'dwarf', 'giant' or 'ghost' (long and thin). */
  build?: FleshBuild
  /** Metres from the soles to the top of the head, without a hat. Default from the build: a person 1.78. */
  tall?: number
  /** Size of the head, 1 as his build has it. */
  head?: number
  /** Length of the neck. */
  neck?: number
  /** Length of the trunk. */
  trunk?: number
  /** Length of the legs. */
  legs?: number
  /** Length of the arms: 1.5 reaches the knees. */
  arms?: number
  /** Width of the shoulders. */
  shoulders?: number
  /** Width of the hips. */
  hips?: number
  /** Size of the hands. */
  hands?: number
  /** Size of the feet. */
  feet?: number
  /** How thick his limbs are, 1 as his build has it. */
  thick?: number
  /** 0 thin, 0.22 as most are, 1 as round as a barrel. */
  fat?: number
  /** 0 to 1. */
  muscle?: number
  /** 0 (default) to 1. */
  bust?: number
  /** How far he stoops, 0 to 1. */
  hunch?: number
  /** Another number or word, another face, hair and clothes wherever you say nothing. Default: his name. */
  seed?: string | number
  /** Whose voice he has by himself, for efforts and speech without a recording. A recorded one belongs to the character: g.character('baker', { voice: 'george' }). */
  voice?: VoiceKind
  /** Moves of his own in place of the usual ones, wherever he is used: { walk: 'zombie_walk', idle: 'idle_calm' }. The usual ones: idle, walk, run, sprint, crouch, jump, fall, talk, hit, die … */
  moves?: Record<string, string>
  /** The face he makes when nothing happens. Default 'calm', of a child 'smile'. */
  mood?: FleshMood
}
export interface FleshSkinOptions {
  /** Colour of all that is bare. */
  color?: Tint
  /** What it is made of: 'skin' (default), 'fur', 'scales', 'wet' (frogs, slime), 'stone', 'wood', 'metal' … Whoever has no human skin wears nothing by himself. */
  of?: FleshStuff
  /** Another colour for belly, throat and palms. */
  belly?: Tint
  /** Colour of spots strewn over it: a leopard, moss on a stone. */
  spots?: Tint
  /** How red cheeks, nose and ears are, 0 to 2. Default 1. */
  blush?: number
  /** Freckles on nose and cheeks. */
  freckles?: boolean
  /** Wrinkles and spots of age, 0 to 1. */
  age?: number
}
export interface FleshHeadOptions {
  /** Width, 1 as usual. */
  wide?: number
  /** Height. */
  high?: number
  /** Depth from the face to the back. */
  deep?: number
  /** Width of the jaw. */
  jaw?: number
  /** Length of the chin. */
  chin?: number
  /** How full the cheeks are. */
  cheeks?: number
  /** How far the brows stand out. */
  brow?: number
}
export interface FleshEyesOptions {
  /** Colour of the iris; of glowing eyes the light. */
  color?: Tint
  /** Size, 1 as usual. */
  size?: number
  /** Distance from each other, 1 as usual. */
  apart?: number
  /** Metres higher, for a grown head. */
  up?: number
  /** How far the upper lids hang down, 0 wide awake to 1 closed. Default 0.3. */
  lids?: number
  /** Long lashes. */
  lashes?: boolean
  /** Tilt of the outer corners, in radians. Up is positive. */
  tilt?: number
  /** Colour of the white of the eye. */
  white?: Tint
  /** How many: 1 stands in the middle, more than 2 in rows. Default 2. */
  count?: number
}
export interface FleshNoseOptions {
  /** 1 as usual. */
  size?: number
}
export interface FleshMouthOptions {
  /** Width, 1 as usual. */
  size?: number
  /** How full the lips are, 1 as usual. */
  lips?: number
  /** Colour of the lips. */
  color?: Tint
  /** Corners up (1) or down (-1) when he does nothing. */
  smile?: number
  /** 'even' (default), 'gap', 'buck', 'fangs', 'sharp' or 'none'. */
  teeth?: 'even' | 'gap' | 'buck' | 'fangs' | 'sharp' | 'none'
}
export interface FleshEarsOptions {
  /** 1 as usual. */
  size?: number
}
export interface FleshHairOptions {
  /** Its colour. */
  color?: Tint
  /** Length, 1 as usual. */
  long?: number
  /** How full it is, 1 as usual. */
  full?: number
}
export interface FleshHandsOptions {
  /** Another kind for the left hand: { left: 'hook' }. */
  left?: HandsKind
  /** Another kind for the right one. */
  right?: HandsKind
  /** Colour of nails, claws or the hook. */
  color?: Tint
}
export interface FleshFeetOptions {
  /** Another kind for the left foot. */
  left?: FeetKind
  /** Another kind for the right one: { right: 'peg' }. */
  right?: FeetKind
  /** Colour of claws, hooves or the peg. */
  color?: Tint
}
export interface FleshTailOptions {
  /** Its colour. Default that of the skin. */
  color?: Tint
  /** Colour of its tip. */
  tip?: Tint
  /** Length, 1 as usual. */
  long?: number
  /** Thickness, 1 as usual. */
  full?: number
}
export interface FleshWingsOptions {
  /** Their colour. */
  color?: Tint
  /** 1 as usual. */
  size?: number
}
export interface FleshHornsOptions {
  /** Their colour. */
  color?: Tint
  /** 1 as usual. */
  size?: number
}
export interface FleshWearOptions {
  /** Its colour. */
  color?: Tint
  /** A second colour: of a pattern, of the band of a hat, of the lining of a cape. */
  second?: Tint
  /** Colour of hems, cuffs, collar and laces. Default a darker one of its own. */
  trim?: Tint
  /** Colour of buttons, buckles and clasps. */
  metal?: Tint
  /** 'stripes', 'hoops' (round the body), 'checks', 'tartan', 'dots', 'diamonds' or 'patches'. */
  pattern?: FleshPattern
  /** How large the pattern is, 1 as usual. */
  print?: number
  /** What it is made of: 'cloth', 'wool', 'silk', 'leather', 'rubber', 'fur', 'metal' … */
  of?: FleshStuff
  /** Length, 1 as usual: 0.6 makes a coat a jacket, 1.4 lets it touch the ground. */
  long?: number
  /** 0 none, 1 to the elbow, 2 to the wrist. */
  sleeves?: number
  /** How loose it is, 1 as usual. */
  wide?: number
  /** It stands open in front. */
  open?: boolean
  /** 'left' or 'right', for what one has on one side only: a patch, a monocle, a glove. */
  side?: 'left' | 'right'
  /** Folds: 0 smooth, 1 as usual, 2 crumpled. */
  folds?: number
  /** Size of a hat, a buckle or a ruff, 1 as usual. */
  size?: number
}
export interface FleshPutOptions {
  /** It goes with the skin under it, corner by corner, as a sash does. Default false: it is stiff and goes with one bone. */
  soft?: boolean
}

/** Melts more flesh into the body: b.add('back').ball(0.12).at(0, 0.1, -0.04). Sizes are metres of somebody 1.8 m tall. */
export interface Lump { place: FleshPlace; form: 'ball' | 'limb' | 'box' | 'ring'; r: number[]; to?: [number, number, number]; at: [number, number, number]; rot?: [number, number, number]; soft: number; color?: Tint; carve?: boolean }
export class LumpMaker {
  /** @internal */ constructor(private readonly list: Lump[], private readonly place: FleshPlace) {}
  private now?: Lump; private put(l: Omit<Lump, 'place' | 'at' | 'soft'>) { this.list.push(this.now = { place: this.place, at: [0, 0, 0], soft: 0.04, ...l }); return this }
  private get last(): Lump { return this.now ?? fail('b.add(): there is no shape yet.', "First the shape, then what is done with it: b.add('belly').ball(0.2).at(0, 0, 0.05).") }
  /** A ball, or an egg with three radii. */ ball(x: number, y = x, z = x) { return this.put({ form: 'ball', r: [x, y, z] }) }
  /** A limb from its place to another one beside it: b.add('head').limb([0, 0.3, -0.2], 0.05, 0.01) is a tail of hair. */ limb(to: [number, number, number], from: number, end = from) { return this.put({ form: 'limb', to, r: [from, end] }) }
  /** A box with round edges. */ box(w: number, h = w, d = w) { return this.put({ form: 'box', r: [w / 2, h / 2, d / 2] }) }
  /** A ring that lies flat. */ ring(r: number, thick: number) { return this.put({ form: 'ring', r: [r, thick] }) }
  /** Moves the last shape: x to his left, y up, z ahead. */ at(x: number, y = 0, z = 0) { this.last.at = [x, y, z]; return this }
  /** Turns it, in radians about x, y and z. */ turn(x: number, y = 0, z = 0) { this.last.rot = [x, y, z]; return this }
  /** How softly it melts into what is there, in metres. Default 0.04. */ blend(metres: number) { this.last.soft = metres; return this }
  /** Another colour where it comes to the surface. */ color(c: Tint) { this.last.color = c; return this }
  /** Takes away instead of adding: dents, holes. */ carve() { this.last.carve = true; return this }
}

type Span = readonly [least: number, most: number]; const SHARE: Span = [0, 1], SIZE: Span = [0.2, 4]
/** How far numbers go: beyond that nobody is recognised any more. */
export const SPANS: Record<'body' | 'part' | 'wear', Record<string, Span>> = {
  body: { tall: [0.25, 40], head: [0.5, 3], neck: [0.1, 3], trunk: [0.5, 1.7], legs: [0.3, 2.5], arms: [0.3, 2.5], shoulders: [0.4, 2.2], hips: [0.4, 2.2], hands: [0.3, 3.5], feet: [0.3, 3.5], thick: [0.3, 2.2], fat: SHARE, muscle: SHARE, bust: SHARE, hunch: SHARE },
  part: { wide: [0.4, 2.5], high: [0.4, 2.5], deep: [0.4, 2.5], jaw: [0.3, 2.5], chin: [0, 3], cheeks: [0, 3], brow: [0, 4], size: SIZE, apart: [0.3, 3], lids: SHARE, count: [0, 20], lips: [0, 4], smile: [-1, 1], long: [0.1, 5], full: [0.2, 4], blush: [0, 2], age: SHARE },
  wear: { print: [0.05, 20], long: [0.2, 3], sleeves: [0, 2], wide: [0.3, 4], folds: [0, 4], size: SIZE },
}
type Pair<K, O> = { kind?: K } & O
/** All that was said about somebody. */
export interface Recipe {
  o: FleshOptions; seed: string; skin?: FleshSkinOptions; head?: Pair<HeadKind, FleshHeadOptions>; eyes?: Pair<EyeKind, FleshEyesOptions>; brows?: Pair<BrowKind, FleshHairOptions>; nose?: Pair<NoseKind, FleshNoseOptions>; mouth?: Pair<MouthKind, FleshMouthOptions>; ears?: Pair<EarKind, FleshEarsOptions>; hair?: Pair<HairKind, FleshHairOptions>; beard?: Pair<BeardKind, FleshHairOptions>
  hands?: Pair<HandsKind, FleshHandsOptions>; feet?: Pair<FeetKind, FleshFeetOptions>; tail?: Pair<TailKind, FleshTailOptions>; wings?: Pair<WingKind, FleshWingsOptions>; horns?: Pair<HornKind, FleshHornsOptions>; wear: { kind: WearKind; o: FleshWearOptions }[]; bare: string[]; without: string[]; lumps: Lump[]; own: { place: FleshPlace; soft: boolean; solids: Solid[] }[]
}
const plain = (x: unknown): x is object => !!x && typeof x === 'object' && !(x instanceof Color)

/** Describes a body, part by part: whatever is not said is as his name has it. Every method gives the body back, so calls can be chained. */
export class BodyMaker {
  /** @internal */ constructor(/** @internal */ readonly recipe: Recipe, private readonly where: string) {}
  /** Reads (kind, colour or options) and writes it down. */
  private say<O extends object>(part: 'head' | 'eyes' | 'brows' | 'nose' | 'mouth' | 'ears' | 'hair' | 'beard' | 'hands' | 'feet' | 'tail' | 'wings' | 'horns', kinds: readonly string[], options: string, kind?: string | O, o?: Tint | O): this {
    const at = `${this.where}: b.${part}`; if (plain(kind)) { o = kind as O; kind = undefined } if (kind !== undefined && !kinds.includes(kind as string)) fail(`${at}(${JSON.stringify(kind)}): there is no such ${part}.`, suggest(String(kind), kinds)); if (o !== undefined && !plain(o)) o = { color: o } as O; if (o) within(check(o, options, at) as object, SPANS.part, options, at)
    ;(this.recipe as any)[part] = { ...(this.recipe as any)[part], ...(kind === undefined ? {} : { kind }), ...(o as object) }; return this
  }
  /** His skin: a colour, or { color, of: 'scales', belly, spots, blush, freckles, age }. */
  skin(o: Tint | FleshSkinOptions) { if (plain(o)) within(check(o, 'FleshSkinOptions', `${this.where}: b.skin`) as object, SPANS.part, 'FleshSkinOptions', `${this.where}: b.skin`); this.recipe.skin = { ...this.recipe.skin, ...(plain(o) ? o as FleshSkinOptions : { color: o as Tint }) }; return this }
  /** The shape of the head. Heads of animals bring their ears, nose and mouth; 'none' leaves room for one of your own: b.put('head', (m) => …). */
  head(kind?: HeadKind | FleshHeadOptions, o?: FleshHeadOptions) { return this.say('head', HEADS, 'FleshHeadOptions', kind, o) }
  /** Eyes that look and blink. */
  eyes(kind?: EyeKind | FleshEyesOptions, o?: Tint | FleshEyesOptions) { return this.say('eyes', EYES, 'FleshEyesOptions', kind, o) }
  /** Brows. Their colour is that of the hair unless you say another. */
  brows(kind?: BrowKind | FleshHairOptions, o?: Tint | FleshHairOptions) { return this.say('brows', BROWS, 'FleshHairOptions', kind, o) }
  /** The nose: b.nose('potato'), b.nose({ size: 1.4 }). */
  nose(kind?: NoseKind | FleshNoseOptions, o?: FleshNoseOptions) { return this.say('nose', NOSES, 'FleshNoseOptions', kind, o) }
  /** A mouth that speaks: b.mouth('wide', { teeth: 'gap' }). One that is 'stitched' tries to. */
  mouth(kind?: MouthKind | FleshMouthOptions, o?: FleshMouthOptions) { return this.say('mouth', MOUTHS, 'FleshMouthOptions', kind, o) }
  /** Ears, of a person or a beast, on any head: b.ears('rabbit'). */
  ears(kind?: EarKind | FleshEarsOptions, o?: FleshEarsOptions) { return this.say('ears', EARS, 'FleshEarsOptions', kind, o) }
  /** Hair, with its colour: b.hair('bun', '#ddd'). What hangs down swings. */
  hair(kind?: HairKind | FleshHairOptions, o?: Tint | FleshHairOptions) { return this.say('hair', HAIRS, 'FleshHairOptions', kind, o) }
  /** A beard, the colour of the hair unless you say another: b.beard('braided'). A long one swings. */
  beard(kind?: BeardKind | FleshHairOptions, o?: Tint | FleshHairOptions) { return this.say('beard', BEARDS, 'FleshHairOptions', kind, o) }
  /** Hands that close round what they hold: 'four' fingers, 'three', 'mitten', 'paw', 'claw', 'hook'. b.hands({ left: 'hook' }) changes one. */
  hands(kind?: HandsKind | FleshHandsOptions, o?: FleshHandsOptions) { return this.say('hands', HANDS, 'FleshHandsOptions', kind, o) }
  /** Bare feet of a kind; shoes are something to wear. */
  feet(kind?: FeetKind | FleshFeetOptions, o?: FleshFeetOptions) { return this.say('feet', FEET, 'FleshFeetOptions', kind, o) }
  /** A tail that swings: b.tail('fox', { tip: 'white' }). */
  tail(kind?: TailKind | FleshTailOptions, o?: Tint | FleshTailOptions) { return this.say('tail', TAILS, 'FleshTailOptions', kind, o) }
  /** Wings on his back, folded on the ground and beating while he is in the air: b.wings('bat'). */
  wings(kind?: WingKind | FleshWingsOptions, o?: Tint | FleshWingsOptions) { return this.say('wings', WINGS, 'FleshWingsOptions', kind, o) }
  /** Horns or antlers: b.horns('ram'). */
  horns(kind?: HornKind | FleshHornsOptions, o?: Tint | FleshHornsOptions) { return this.say('horns', HORNS, 'FleshHornsOptions', kind, o) }
  /** Puts something on, over all that belongs under it, in whatever order you say it: b.wear('coat', '#2f4a6b'), b.wear('shirt', { color: 'white', pattern: 'stripes' }). */
  wear(kind: WearKind, o: Tint | FleshWearOptions = {}) {
    const at = `${this.where}: b.wear('${kind}')`; if (!WEARS.includes(kind)) fail(`${this.where}: b.wear('${kind}'): there is nothing like that to wear.`, `${suggest(kind, WEARS) || `There are: ${WEARS.join(', ')}.`} Anything else is made with b.put('chest', (m) => …).`)
    const own = plain(o) ? within(check(o as FleshWearOptions, 'FleshWearOptions', at), SPANS.wear, 'FleshWearOptions', at) : { color: o as Tint }; this.recipe.wear.push({ kind, o: own }); return this
  }
  /** Takes off what he would wear by himself: 'top', 'legs', 'feet', 'hair', or everything. */
  bare(...what: ('top' | 'legs' | 'feet' | 'hair')[]) { this.recipe.bare.push(...(what.length ? what : ['top', 'legs', 'feet', 'hair'])); return this }
  /** Leaves out flesh, for whoever is put together from parts of your own: b.without('arms', 'legs'). Hands and feet go with them, unless you ask for some: b.without('arms').hands('mitten'). */
  without(...what: ('trunk' | 'arms' | 'legs' | 'hands' | 'feet' | 'neck')[]) { this.recipe.without.push(...what); return this }
  /** Something of your own, made with the words of g.model: b.put('head', (m) => { m.paint('copper'); m.ball(0.16).at(0, 0.16) }). Each place has its own zero: chest, back, belly, seat, top, face and shoulder on the skin, head where the neck ends, neck and hips in the middle, arm, forearm, hand, thigh and shin in the joint from which they hang, foot on the ground. x to his left, y up, z ahead, as he stands with his arms down, in metres of somebody 1.8 m tall: upper arm 0.24, forearm 0.25, thigh 0.4, shin 0.46. */
  put(place: FleshPlace, make: (m: Maker) => void, o: FleshPutOptions = {}) {
    if (!PLACES.includes(place)) fail(`${this.where}: b.put('${place}'): a body has no such place.`, suggest(place, PLACES)); if (typeof make !== 'function') fail(`${this.where}: b.put('${place}') needs a function that builds it.`, `Example: b.put('${place}', (m) => { m.paint('gold'); m.ball(0.05) }).`); check(o, 'FleshPutOptions', `${this.where}: b.put`)
    const m = new Maker(this.recipe.own.length + 1); m.near = true; make(m); if (!m.raws.length) fail(`${this.where}: b.put('${place}'): nothing was made.`, `Add pieces in the function: b.put('${place}', (m) => { m.paint('gold'); m.ball(0.05) }).`); this.recipe.own.push({ place, soft: !!o.soft, solids: solids(m) }); return this
  }
  /** More flesh that melts into the body: b.add('back').ball(0.14).at(0, 0.1, -0.05) is a hump. */
  add(place: FleshPlace) { if (!PLACES.includes(place)) fail(`${this.where}: b.add('${place}'): a body has no such place.`, suggest(place, PLACES)); return new LumpMaker(this.recipe.lumps, place) }
}
export const HEADS: readonly HeadKind[] = ['egg', 'round', 'long', 'square', 'heart', 'pear', 'frog', 'cat', 'dog', 'bear', 'pig', 'mouse', 'bird', 'lizard', 'skull', 'none'], EYES: readonly EyeKind[] = ['round', 'dots', 'buttons', 'slits', 'glow', 'cat', 'goat', 'none'], BROWS: readonly BrowKind[] = ['soft', 'thick', 'thin', 'bushy', 'stern', 'none'], NOSES: readonly NoseKind[] = ['usual', 'button', 'long', 'hook', 'potato', 'flat', 'pointed', 'none'], MOUTHS: readonly MouthKind[] = ['usual', 'small', 'wide', 'grin', 'stitched', 'none'], EARS: readonly EarKind[] = ['round', 'pointed', 'cat', 'dog', 'bear', 'pig', 'mouse', 'rabbit', 'fins', 'none']
export const HAIRS: readonly HairKind[] = ['short', 'crop', 'swept', 'spiky', 'curly', 'bob', 'long', 'bun', 'ponytail', 'braids', 'afro', 'rim', 'mohawk', 'none'], BEARDS: readonly BeardKind[] = ['full', 'long', 'goatee', 'moustache', 'handlebar', 'braided', 'stubble', 'none'], HANDS: readonly HandsKind[] = ['four', 'three', 'mitten', 'paw', 'claw', 'hook', 'none'], FEET: readonly FeetKind[] = ['bare', 'paw', 'webbed', 'claw', 'hoof', 'peg', 'none'], TAILS: readonly TailKind[] = ['cat', 'fox', 'lizard', 'devil', 'rabbit', 'pig'], WINGS: readonly WingKind[] = ['bat', 'bird', 'fairy'], HORNS: readonly HornKind[] = ['ram', 'bull', 'devil', 'unicorn', 'antlers']
export const HATS: readonly HatKind[] = ['cap', 'flatcap', 'beanie', 'straw', 'top', 'bowler', 'cowboy', 'tricorne', 'captain', 'chef', 'crown', 'wizard', 'helmet', 'viking', 'hood', 'rainhat', 'headscarf', 'beret', 'santa', 'party']
export const WEARS: readonly WearKind[] = ['shirt', 'tshirt', 'blouse', 'jumper', 'hoodie', 'tunic', 'dress', 'gown', 'robe', 'skirt', 'trousers', 'shorts', 'breeches', 'leggings', 'dungarees', 'waistcoat', 'jacket', 'tailcoat', 'coat', 'raincoat', 'cape', 'apron', 'scarf', 'shawl', 'ruff', 'tie', 'bowtie', 'belt', 'sash', 'armour', 'gloves', 'shoes', 'boots', 'wellies', 'trainers', 'clogs', 'slippers', 'pointed', 'heavy', 'glasses', 'monocle', 'patch', 'bag', 'satchel', ...HATS]
export const PLACES: readonly FleshPlace[] = ['head', 'top', 'face', 'neck', 'chest', 'back', 'belly', 'hips', 'seat', ...(['shoulder', 'arm', 'forearm', 'hand', 'thigh', 'shin', 'foot'] as const).flatMap((p) => [p, `${p}L`, `${p}R`] as const)]
