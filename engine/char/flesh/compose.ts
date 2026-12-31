// Makes somebody of a recipe, in the order in which one part needs another: bones, flesh, face, then hair and clothes over it, then whatever is
// his own. What was not said comes from his name: the same name always looks the same.
import { Rng, type Tint } from '../../core/math'
import type { Blob, V3 } from '../creature-mesh'
import { beastEars, beastFace, beastFoot, BEASTS, hook, horns, nails, tail, wings } from './beasts'
import { band, type Spot } from './cloth'
import { add, blend, Figure, HEAD, light, shade, SIDES, sub, unit } from './figure'
import { Frame, numbers, type Numbers } from './frame'
import { CUTS, dressed } from './garments'
import { hair, Heap, shaven } from './hair'
import { HatStand } from './hats'
import { brow, ears, eyeball, Head, HINGE, lid, mouth, nose, person, skull, SKULLS, teeth } from './head'
import type { Dab, Ink, Layer } from './knit'
import { arm, foot, hand, leg, limbZones, stanceOf, trunk, wristOf, type HandKind } from './limbs'
import { STUFF } from './look'
import { HATS, type EyeKind, type HatKind, type Recipe, type WearKind } from './maker'
import type { Features } from './mien'
import { bearded, haircut, LEGS, outfit, SHOES, SKIRTS, TOPS } from './outfits'
import { lumps, put, sidesOf } from './own'
import { backbone, beard } from './trims'
import { knob, Wardrobe } from './wear'

/** Colours that go together, for whoever is given none. */
const SKINS = ['#f0c4a2', '#e6ae88', '#d99a72', '#c17f58', '#9c6243', '#7d4c33', '#643c28'], HAIRS = ['#3a2417', '#5a3a22', '#7d4a26', '#a8682f', '#c9973f', '#26201e', '#8a3b1c'], DARK = ['#26201e', '#3a2417', '#2c1c14', '#4a2c1c'], GREY = ['#d6d6da', '#efece6', '#b4b2b0', '#cbc4b8'], IRIS = ['#4f7fa8', '#6b8f4e', '#7a5230', '#4c3020', '#6d8a96']

/** An eye: where its middle is while he is modelled, how large, how far it looks aside; its bone, and those of its lids if it has some. */
export interface Eye { at: V3; r: number; side: 0 | 1; yaw: number; bone: string; lids?: [up: string, low: string]; /** Radians above the middle at which its upper lid ends. */ open: number }
/** What he is, with everything filled in that was not said. */
export interface Person { r: Recipe; rng: Rng; human: boolean; /** Of those that a name makes, about half are women. */ woman: boolean; iris: V3; skin: V3; hair: V3; eyes: Eye[]; mouth?: { at: V3; wide: number }; /** Where his hat sits. */ stand?: HatStand; /** What hands he has if nobody says. */ hand: string }

export function compose(r: Recipe, turns: ReadonlyMap<string, readonly number[]>): { f: Figure; who: Person; h: Head; features?: Omit<Features, 'K'>; /** His flesh and what he has on, but for his head; and that round his trunk and legs, garment by garment. */ worn: Blob[]; round: Blob[] } {
  const rng = new Rng(`body ${r.seed}`), pick = <T>(l: readonly T[]) => l[Math.floor(rng.next() * l.length)], { o } = r, own: Partial<Numbers> = {}, base = numbers(o.build), beast = r.head?.kind ? BEASTS[r.head.kind] : undefined, of = r.skin?.of ?? beast?.of ?? 'skin', human = of === 'skin' && !beast
  const woman = human && (o.voice ? /woman|girl/.test(o.voice) : (/(a|ie|ine|elle|ette|anne?)$/i.test(r.seed) ? rng.next() < 0.97 : rng.next() < 0.4)); if (woman && o.build !== 'toy' && o.build !== 'child' && o.build !== 'giant') Object.assign(own, { bust: 0.4, waist: 0.86, shoulders: base.shoulders * 0.88, hips: base.hips * 1.05, muscle: base.muscle * 0.5, thick: base.thick * 0.9, tall: base.tall * 0.95 })
  if (beast) Object.assign(own, r.head!.kind === 'skull' ? { head: base.head * 1.12, thick: base.thick * 0.62, muscle: 0, fat: 0 } : { head: base.head * 1.42, neck: base.neck * 0.72, trunk: base.trunk * 1.04, legs: base.legs * 0.86, shoulders: base.shoulders * 0.84, hands: base.hands * 1.14, feet: base.feet * 1.14, muscle: base.muscle * 0.2, fat: Math.max(base.fat, 0.4) })
  for (const k of ['head', 'neck', 'trunk', 'legs', 'arms', 'shoulders', 'hips', 'hands', 'feet', 'thick'] as const) if (o[k] !== undefined) own[k] = (own[k] ?? base[k]) * o[k]!; for (const k of ['tall', 'fat', 'muscle', 'bust', 'hunch'] as const) if (o[k] !== undefined) own[k] = o[k]
  const tint = Math.floor(rng.next() * SKINS.length), locks = pick(o.build === 'elder' ? GREY : tint > 3 ? DARK : HAIRS), iris = pick(IRIS), look = pick(['egg', 'round', 'heart', 'long', 'square', 'pear'] as const), beak = pick(['usual', 'button', 'usual', 'pointed', 'long', 'potato'] as const)
  const n = numbers(o.build, own), F = new Frame(n, turns, stanceOf(new Figure(new Frame(n, turns), n))), f = new Figure(F, n), { k, K } = f, c = (t: Tint | undefined, or: Tint | V3): V3 => t !== undefined ? light(t) : Array.isArray(or) ? or : light(or), skin = c(r.skin?.color, beast?.color ?? (human ? SKINS[tint] : SKINLESS[of] ?? '#8a9a6a')), S = STUFF[of], hairs = c(r.hair?.color, locks)
  const small = human && (o.build === 'child' || o.build === 'toy'), kind = r.head?.kind ?? (small ? 'round' : look), h = new Head(f, skull(kind, { ...(small ? { young: 1, jaw: 0.94, chin: 0.8, cheeks: 1.22, brow: 0.12, eye: 1.36, eyes: 0.86, apart: 1.1, high: 0.96, mouth: 1.02 } : woman ? { jaw: 0.93 * (SKULLS[kind]?.jaw ?? 1), brow: 0.6, eye: 1.05 * (SKULLS[kind]?.eye ?? 1) } : {}), ...(r.head as never as object) })), no = (w: string) => r.without.includes(w as never), said = r.wear.map((w) => w.kind)
  // What he does not say he has from his name.
  const bare = (what: 'top' | 'legs' | 'feet', kinds: readonly WearKind[]) => human && !r.bare.includes(what) && !no(what === 'top' ? 'trunk' : what) && !said.some((w) => kinds.includes(w)), plate = said.includes('armour'), want = { top: bare('top', TOPS), legs: bare('legs', LEGS), feet: bare('feet', SHOES) && !no('legs') && !r.feet?.kind && !(r.feet?.left && r.feet.right), all: human && !said.length && !r.bare.length }
  const wear: Recipe['wear'] = [...outfit(new Rng(`wear ${r.seed}`), o.build, woman, said, { ...want, top: want.top && !plate }), ...(plate && want.top ? [{ kind: 'jumper' as const, o: { color: '#5a5d63' } }] : []), ...r.wear], hangs = wear.find((w) => SKIRTS.includes(w.kind)), hooded = wear.some((w) => w.kind === 'hood' || w.kind === 'headscarf')
  if (hangs && human && !no('legs') && !r.bare.includes('legs') && !wear.some((w) => LEGS.includes(w.kind) && !SKIRTS.includes(w.kind))) wear.unshift({ kind: 'leggings', o: { long: hangs.kind === 'gown' || hangs.kind === 'robe' ? 0.9 /* nobody sees more than a foot */ : 0.4, color: hangs.o.color ?? CUTS[hangs.kind].color, trim: hangs.o.color ?? CUTS[hangs.kind].color } }) /* cloth flies up */
  const looks = new Rng(`hair ${r.seed}`), style = haircut(looks, o.build, woman, tint > 3), whiskers: Recipe['beard'] = r.beard ?? (human && !woman && !small && !r.hair && !r.mouth && !r.bare.includes('hair') ? { kind: bearded(looks, o.build) } : undefined)
  const who: Person = { r, rng, human, woman, iris: c(r.eyes?.color, beast?.eyes.iris ?? iris), skin, hair: hairs, eyes: [], hand: beast ? 'three' : 'four' }, there = kind !== 'none'

  // ---- flesh ----
  const lip = r.mouth ?? {}, M = beast?.mouth, speaks = there && lip.kind !== 'none' && lip.kind !== 'stitched' && M !== null; let m: ReturnType<typeof mouth> | undefined, noses: [number, number] = [0, 0], hears: [number, number] = [0, 0]
  if (beast) { const back = beast.shape(h); noses = back ? [h.blobs.length - back, h.blobs.length - back + 1] : noses } else if (there) person(h)
  if (speaks) m = mouth(h, { size: (lip.size ?? 1) * (small ? 0.88 : 1) * (M?.wide ?? 1) * (lip.kind === 'small' ? 0.72 : lip.kind === 'wide' ? 1.35 : lip.kind === 'grin' ? 1.6 : 1), lips: (lip.lips ?? (small ? 0.76 : woman ? 1.22 : 1)) * (M?.lips ?? 1), curl: lip.smile ?? (small ? 0.36 : 0.2), y: M?.y })
  if (there && !beast) { const a = h.blobs.length; nose(h, r.nose?.kind ?? (small ? 'button' : beak), (r.nose?.size ?? 1) * (small ? 0.82 : woman ? 0.88 : 1)); noses = [a, a] } const earKind = r.ears?.kind ?? beast?.ears ?? 'round', plainEars = earKind === 'round' || earKind === 'pointed'
  if (there && plainEars && (human || r.ears) && !hooded) { const a = h.blobs.length; ears(h, earKind, r.ears?.size ?? 1); hears = [a, h.blobs.length] }
  who.eyes = there ? eyesOf(h, who) : []; for (const e of who.eyes) if (r.eyes?.kind !== 'buttons' && r.eyes?.kind !== 'slits') h.blobs.push({ form: 'ball', at: e.at, r: [e.r * 0.93, e.r * 0.93, e.r * 0.97], k: e.r * 0.1, carve: true, bone: HEAD })
  const J = h.at(...HINGE); F.place('jaw', J); who.mouth = m; if (m) f.chains[HEAD].jaw = { bone: f.bone('jaw'), y: J[1], z: J[2], from: m.from, wide: m.wide, near: 0.05, far: 0.42, ahead: 0.045 * K }; const sewn = there && lip.kind === 'stitched'; if (sewn) f.chains[HEAD].jaw = { bone: f.bone('jaw'), y: J[1], z: J[2], from: 0.165, wide: 0.05 * K, near: 0.24, far: 0.42, ahead: 0.045 * K }
  const shod = wear.some((w) => SHOES.includes(w.kind)), SK = { c: skin, stuff: S.id, rough: S.rough }, claws = light(r.feet?.color ?? r.hands?.color ?? '#3a3028'), feet = ([0, 1] as const).map((i) => (i ? r.feet?.right : r.feet?.left) ?? (shod || no('feet') || no('legs') && !r.feet ? undefined : r.feet?.kind ?? (beast ? kind === 'frog' ? 'webbed' : kind === 'bird' || kind === 'lizard' ? 'claw' : kind === 'pig' ? 'hoof' : kind === 'skull' ? 'bare' : 'paw' : 'bare')))
  f.feet = feet
  const limbs: Blob[] = [...(no('trunk') ? [] : trunk(f).filter((_, i) => i !== 4 || !no('neck'))), ...(no('arms') ? [] : [...arm(f, 0), ...arm(f, 1)]), ...(no('legs') ? [] : ([0, 1] as const).flatMap((i) => leg(f, i, 0, feet[i] === 'peg' ? 1.42 : 2))), ...([0, 1] as const).flatMap((i) => { const q = feet[i]; return !q || q === 'none' ? [] : q === 'bare' ? foot(f, i) : beastFoot(f, i, q, { nail: q === 'peg' ? light(r.feet?.color ?? '#8a5c38') : claws, skin: SK }) })], at0 = limbs.length
  f.limbs0 = limbs; const hands = ([0, 1] as const).map((i) => no('hands') || no('arms') && !r.hands ? 'none' : (i ? r.hands?.right : r.hands?.left) ?? r.hands?.kind ?? (beast && ['cat', 'dog', 'bear', 'mouse'].includes(kind) ? 'paw' : who.hand)), more = lumps(f, h, r.lumps, at0 + h.blobs.length), flesh = [...limbs, ...h.blobs, ...more.blobs, ...hands.flatMap((q, i) => q === 'none' || q === 'hook' ? [] : hand(f, i as 0 | 1, q as HandKind))]
  const neck = f.at('head'), heel = f.at('foot_l'), toes = feet.some((q) => q && !['peg', 'none', 'hoof'].includes(q))
  f.zones.push({ c: h.at(0, 0.055, 0.075), r: there ? 0.088 * K : 0, n: [0, 0, 1], d: neck[2] + 0.03 * K }, { c: h.at(0, 0.12, 0), r: there ? 0.3 * K : 0, n: [0, 1, 0], d: neck[1] - 0.03 * K }, wristOf(f, 0), wristOf(f, 1), { c: [0, heel[1], heel[2] + 0.05 * k], r: toes ? 0.42 * k * Math.max(1, n.hips) : 0, n: [0, -1, 0], d: -heel[1] - 0.03 * k }, ...limbZones(f))
  const pale = Math.min(1, 0.25 + 1.6 * (skin[0] * 0.3 + skin[1] * 0.59 + skin[2] * 0.11)), red = (r.skin?.blush ?? 1) * pale, rosy: V3 = [skin[0] + (0.62 - skin[0] * 0.55) * 0.5, skin[1] * 0.58, skin[2] * 0.54], age = r.skin?.age ?? (o.build === 'elder' && human ? 0.6 : 0), dabs: Dab[] = human && red && there ? [{ at: h.at(0.044, 0.056, 0.066), r: [0.027 * K, 0.022 * K, 0.03 * K], c: rosy, much: 0.6 * red, soft: 1, both: true }, { at: h.at(0, 0.066, 0.115), r: [0.018 * K, 0.016 * K, 0.026 * K], c: rosy, much: 0.55 * red, soft: 1 }] : [], lips = r.mouth?.color !== undefined ? light(r.mouth.color) : human ? blend(skin, [0.42, 0.075, 0.065], 0.55) : beast?.mouth ? shade(skin, 0.6) : shade(skin, 0.72)
  const cut = !there ? 'none' : r.hair?.kind ?? (r.hair || human && !r.bare.includes('hair') ? style : 'none'), chin = whiskers?.kind === 'stubble'; if (there && human && (cut === 'crop' || cut === 'mohawk')) dabs.push(shaven(h, blend(skin, shade(hairs, 0.6), 0.86), cut === 'crop' ? 0.94 : 0.5))
  if (there && chin) for (const [y, z, r3, q] of [[0.012, 0.062, [0.052, 0.034, 0.05], 0.5], [0.05, 0.02, [0.082, 0.05, 0.055], 0.42]] as const) dabs.push({ at: h.jaw(0, y, z), r: r3.map((v) => v * K) as V3, c: c(whiskers!.color, hairs), much: q, soft: 0.5 })
  const belly = r.skin?.belly ?? beast?.belly
  if (belly !== undefined) { const b = light(belly); dabs.push({ at: add(f.at('spine_02'), [0, 0.03 * k * n.trunk, 0.13 * k]), r: [0.155 * k * n.hips, 0.37 * k * n.trunk, 0.2 * k], c: b, much: 1, soft: 0.62 }); if (beast) dabs.push({ at: h.at(0, kind === 'frog' ? 0.0 : 0.04, kind === 'frog' ? 0.07 : 0.1), r: kind === 'frog' ? [0.1 * K, 0.05 * K, 0.09 * K] : [0.042 * K, 0.042 * K, 0.07 * K], c: b, much: 1, soft: 0.45 }) }
  const inks: Ink[] = [...more.inks, ...(m ? [{ from: at0 + m.lips[0], to: at0 + m.lips[1], c: lips, much: 0.85, reach: 0.0035 * K }] : []), ...(human && hears[1] > hears[0] ? [{ from: at0 + hears[0], to: at0 + hears[1], c: rosy, much: 0.4 * red, reach: 0.006 * K }] : []), ...(beast?.nose && noses[1] > noses[0] ? [{ from: at0 + noses[0], to: at0 + noses[1], c: light(beast.nose), much: 1, reach: 0.0022 * K }] : [])]
  const region = f.region('skin', skin), alike = feet[0] === feet[1] && r.lumps.every((l) => !/[LR]$/.test(l.place) && (sidesOf(l.place).sides.length > 1 || !l.at[0] && !l.to?.[0] && !l.rot?.[1] && !l.rot?.[2])), deep: V3 = human ? [0.62, 0.36 + 0.14 * (1 - pale), 0.3 + 0.2 * (1 - pale)] : [0.42, 0.42, 0.44], cell = 1.78 / n.tall, spots = r.skin?.spots, d = spots !== undefined ? light(spots) : shade(skin, 0.45), L: Omit<Layer, 'h' | 'zone' | 'blobs' | 'even' | 'last' | 'region' | 'size'> = { c: skin, rough: S.rough, metal: S.metal, glow: S.glow ?? 0, stuff: S.id, d, much: spots !== undefined ? 1 : 0, deep, dabs, rocky: of === 'stone' ? 0.008 * k : undefined }
  const face = { sky: 0.5, inks, ...(r.skin?.freckles || age > 0.3 ? { much: r.skin?.freckles ? 0.75 : age * 0.4, d: r.skin?.freckles ? blend(skin, [0.3, 0.09, 0.03], 0.62) : blend(skin, [0.2, 0.1, 0.05], 0.45) } : {}), maw: m ? { ...m.maw, c: light('#4a1016') } : undefined }
  const among = f.along({ region, blobs: flesh, h: Math.min(0.0182, Math.max(0.009, 0.05 * f.t * cell)) /* his shoulders may be thin as well */, even: alike, ...L, inks: more.inks }, { arms: no('arms') ? undefined : 0.0258 * f.t, legs: no('legs') ? undefined : 0.036 * f.t }, [1, 2, 3, 4, 5])
  for (const [zone, h0] of [[1, 0.0047 * K], [2, 0.0092 * K], [3, 0.0063 * k * n.hands], [4, 0.0063 * k * n.hands], [5, 0.0088 * k * n.feet]] as const) if (there || zone > 2) f.layer({ region, blobs: flesh, h: h0 * cell, zone, among, even: alike, ...L, ...(zone < 3 ? face : { inks: more.inks, ...(zone === 5 ? { sky: 0.45 } : {}) }) })
  f.skin = flesh
  hands.forEach((q, i) => { if (q === 'hook') hook(f, i as 0 | 1, light(r.hands?.color ?? '#b9bec6'), light('#5a3a24')); else if (q === 'claw' || q === 'paw' && beast) nails(f, i as 0 | 1, q, light(r.hands?.color ?? '#3a3028')) })

  // ---- face ----
  if (there) {
    who.eyes.forEach((e, i) => eye(f, who, e, i, beast?.eyes.kind)); if (m) { bite(f, m, lip.teeth ?? (beast ? kind === 'mouse' ? 'buck' : kind === 'frog' || kind === 'pig' ? 'none' : 'fangs' : 'even'), K, small); lipsOf(f, m, K) } if (lip.kind === 'stitched') stitched(f, h, who); if (kind === 'skull') grin(f, h)
    if (r.brows ? r.brows.kind !== 'none' : human) brows(f, h, who); if (age > 0.2 && human) wrinkles(f, h, age, skin); if (beast) beastFace(h, kind, beast); if (!plainEars && earKind !== 'none' && !hooded) beastEars(h, earKind, r.ears?.size ?? 1, SK, blend(skin, [0.62, 0.26, 0.24], 0.6)); if (r.horns?.kind) horns(h, r.horns.kind, light(r.horns.color ?? '#c9b48a'), r.horns.size ?? 1)
  }
  // ---- hair, clothes, his own ----
  const cap = [...wear].reverse().find((w) => HATS.includes(w.kind as HatKind)); if (cap && there) who.stand = new HatStand(f, h, cap.kind as HatKind, cut === 'none' || cut === 'rim' ? 0.002 : 0.011, cap.o.size ?? 1, beast?.hat);
  if (whiskers && whiskers.kind !== 'none' && !chin && m) beard(f, h, whiskers.kind ?? 'full', { c: c(whiskers.color, hairs), long: whiskers.long ?? 1, full: whiskers.full ?? 1, seed: r.seed, mouth: m.at, wide: m.wide })
  const W = new Wardrobe(f, limbs); dressed(W, who, h, wear); if (cut === 'long' || cut === 'ponytail' || cut === 'braids') backbone(W); if (cut !== 'none') hair(f, h, { over: [...W.all, ...W.cloak], hat: who.stand, kind: cut, c: hairs, long: r.hair?.long ?? 1, full: r.hair?.full ?? 1, seed: r.seed }); f.over = Math.max(0, W.over.legs) + 0.012 * k; f.sleeves = W.over.arms
  { const y = f.at('pelvis')[1], low = W.hemmed; if (low !== undefined) f.skirt = [W.sheets(Math.PI, y), W.sheets(Math.PI, low + 0.01 * k), y - low] } if (r.tail) tail(f, r.tail.kind ?? 'cat', { c: c(r.tail.color, skin), tip: c(r.tail.tip, belly !== undefined ? light(belly) : shade(c(r.tail.color, skin), 0.5)), long: r.tail.long ?? 1, full: r.tail.full ?? 1, stuff: S.id, rough: S.rough })
  if (r.wings) wings(f, r.wings.kind ?? 'bird', light(r.wings.color ?? '#efe9dc'), r.wings.size ?? 1); put(f, h, r)
  const undone = (bone: string) => F.list[F.no(bone)].lies.clone().invert().toArray(); return { f, who, h, worn: [...limbs, ...W.all], round: W.all, features: there ? { up: undone('head'), low: undone('jaw'), eyes: who.eyes.map((e) => ({ bone: e.bone, lids: e.lids, shut: e.open + 0.22, rise: 0.24 })), mouth: !!m, brows: r.brows ? r.brows.kind !== 'none' : human, gape: m || kind === 'bird' || kind === 'skull' ? 1 : sewn ? 0.34 : 0 } : undefined }
}
/** Colours of whoever has no human skin, by what he is made of. */
const SKINLESS: Record<string, string> = { fur: '#a8794a', scales: '#5f8f5a', wet: '#6fae5a', stone: '#8d8a82', wood: '#9a6a3c', metal: '#b4bac2', cloth: '#d9c9a8', leather: '#8a5c38', wool: '#d8cbb0', glow: '#bfe8ff', plain: '#d8d4cc', rubber: '#3a3a40', silk: '#c9b8d9' }

/** Where his eyes are and how large. */
function eyesOf(h: Head, { r }: Person): Eye[] {
  const o = r.eyes ?? {}, { K, s } = h, b = r.head?.kind ? BEASTS[r.head.kind]?.eyes : undefined, kind = o.kind ?? b?.kind ?? 'round', count = o.count ?? 2, R = 0.0224 * s.eye * K * (o.size ?? 1) * (b?.size ?? 1) * ({ dots: 0.72, buttons: 1.15, slits: 0.95 } as Record<string, number>)[kind] || 0.0224 * s.eye * K * (o.size ?? 1) * (b?.size ?? 1); if (kind === 'none' || count < 1) return []
  const X = (b?.x ?? 0.0338) * s.apart * (o.apart ?? 1), Y = (b?.y ?? 0.104) * s.eyes + (o.up ?? 0), sink = b?.out ?? 0.6, lids = kind === 'buttons' || kind === 'slits' || b?.kind === 'glow' && !o.kind ? undefined : true
  // One stands in the middle; more than two in rows, each smaller than the first.
  const spots: [number, number, number][] = count === 1 ? [[0, Y + 0.004, 1.55]] : Array.from({ length: count }, (_, i) => { const row = i >> 1; return i === count - 1 && count % 2 ? [0, Y + 0.045 * (row || 1), 0.8] : [(i % 2 ? -1 : 1) * X * (1 + 0.22 * row), Y + 0.036 * row, row ? 0.62 : 1] })
  return spots.map(([x, y, big], i) => { const q = h.front(x, y), yaw = (b?.yaw ?? 0) * Math.sign(x), rr = R * big, side = x < 0 ? 1 : 0, name = i < 2 ? `eye_${SIDES[i]}` : `eye_${i}`; return { at: [q[0] - Math.sin(yaw) * rr * sink, q[1], q[2] - Math.cos(yaw) * rr * sink] as V3, r: rr, side, yaw, bone: name, lids: lids && [`lid_up_${i}`, `lid_lo_${i}`], open: 0.62 - 0.55 * (o.lids ?? (b ? 0.1 : h.s.eye > 1.25 ? 0.14 : 0.3)) } })
}
function eye(f: Figure, { r, skin, human, woman, iris }: Person, e: Eye, i: number, usual?: EyeKind) {
  const o = r.eyes ?? {}, kind = o.kind ?? usual ?? 'round', { r: R, at, yaw } = e, region = f.region('eyes', iris), white = light(o.white ?? '#f4f0ea'); if (i < 2) f.frame.place(e.bone, at); else f.frame.add({ name: e.bone, up: 'head', at }); const bone = f.bone(e.bone), out: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  if (kind === 'buttons') { const s: Spot = { p: add(at, out, R * 0.62), out }; knob(f, s, R * 1.05, R * 0.34, { region, c: iris, rough: 0.35, stuff: 0, bone }); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) knob(f, { p: add(s.p, [a * R * 0.24, b * R * 0.24, R * 0.27]), out }, R * 0.12, R * 0.05, { region, c: [0.01, 0.01, 0.01], rough: 0.8, stuff: 0, bone }); return }
  if (kind === 'slits') { const E = eyeball(at, R, yaw); f.patch({ region, ...E, pos: E.pos.map((v, j) => j % 3 === 1 ? at[1] + (v - at[1]) * 0.3 + (E.pos[j - 1] - at[0]) * 0.22 * (e.side ? -1 : 1) : v), c: iris, rough: 0.3, glow: 1.4, stuff: 0, bone, dim: false }); return }
  const glows = kind === 'glow', dots = kind === 'dots'; f.patch({ region, ...eyeball(at, R, yaw), c: glows ? iris : white, rough: glows ? 0.5 : 0.1, glow: glows ? 1.8 : 0, stuff: glows ? 0 : STUFF.eye.id, d: dots ? light(o.color ?? '#120c0a') : iris, much: dots ? 1 : 0.54, size: dots ? 9 : kind === 'cat' ? 1 : kind === 'goat' ? 2 : 0, bone, dim: false }); if (!e.lids) return
  const c: V3 = human ? [skin[0] * 0.92, skin[1] * 0.8, skin[2] * 0.76] : shade(skin, 0.86), stuff = STUFF[r.skin?.of ?? (r.head?.kind ? BEASTS[r.head.kind]?.of : undefined) ?? 'skin'].id, up = e.open, hi = f.frame.add({ name: e.lids[0], up: 'head', at, yaw }), lo = f.frame.add({ name: e.lids[1], up: 'head', at, yaw }), L = { region: f.region('skin', skin), c, rough: 0.5, stuff, dim: false }, tilt = (o.tilt ?? 0) * (e.side ? -1 : 1)
  f.patch({ ...L, ...lid(at, R * 1.1, up, 1.9, R * (woman ? 0.1 : 0.07), [0.03, 0.02, 0.02], tilt, yaw), bone: hi }); f.patch({ ...L, c: human ? [skin[0] * 0.98, skin[1] * 0.91, skin[2] * 0.89] : c, ...lid(at, R * 1.09, -0.46, -1.9, R * 0.06, human ? [0.6, 0.42, 0.4] : [0.5, 0.5, 0.5], tilt, yaw), bone: lo })
  if (o.lashes ?? woman) { const H = new Heap(), x = e.side ? -1 : 1; for (let j = 0; j < 4; j++) { const a = 0.24 + j * 0.24, b = up + 0.05, w = (q: number, l: number): V3 => { const s = Math.sin(q); return add(at, [x * Math.cos(q) * l * Math.cos(tilt), s * Math.sin(b) * l + Math.cos(q) * Math.sin(tilt) * l + (l - 1.1 * R) * 0.55, s * Math.cos(b) * l]) }; band(H, [w(a, R * 1.1), w(a - 0.06, R * 1.24), w(a - 0.16, R * 1.38)].map((p) => ({ p, out: [0, 1, 0.2] as V3 })), (t) => R * 0.1 * (1 - 0.8 * t), R * 0.03) } f.patch({ region: L.region, c: [0.02, 0.015, 0.015], rough: 0.6, stuff: 0, last: 0, dim: false, ...H.arrays, bone: hi }) }
}
function brows(f: Figure, h: Head, { r, woman, hair: own }: Person) {
  const o = r.brows ?? {}, young = r.o.build === 'child' || r.o.build === 'toy', { K, s } = h, c = o.color !== undefined ? light(o.color) : shade(own, 0.8), full = (o.full ?? 1) * ({ soft: 1, thick: 1.45, thin: 0.6, bushy: 1.9, stern: 1.3, none: 0 })[o.kind ?? 'soft'] * (young ? 0.62 : woman ? 0.78 : 1), fall = o.kind === 'stern' ? 0.012 : 0
  for (const x of [1, -1]) {
    const ts = Array.from({ length: 10 }, (_, i) => i / 9), path = ts.map((t) => h.front(x * (0.0115 + 0.0415 * t * (o.long ?? 1)), 0.1335 * s.eyes + 0.018 * s.young + 0.0072 * Math.sin(Math.PI * Math.pow(t * 0.88 + 0.03, 1.35 - 0.45 * s.young)) - 0.002 - 0.001 * t - fall * (1 - t) * (1 - t) + fall * 0.4 * t)), out = path.map((p) => { const q = sub(p, h.at(0, 0.11, 0)); return unit([q[0] * 0.7, 0.15 * K, q[2]]) })
    const n = x > 0 ? 'brow_l' : 'brow_r'; f.frame.place(n, path[4]); (f.chains[HEAD].pulls ??= []).push({ bone: f.bone(n), at: path[4], r: [0.03 * K, 0.017 * K, 0.03 * K], much: 0.55 })
    f.patch({ region: f.region('hair', c), ...brow(path, out, 0.0035 * K * Math.sqrt(full), 0.0052 * K * full), c, rough: 0.7, stuff: STUFF.hair.id, bone: f.bone(n) })
  }
}
/** Teeth above and below, and a tongue. */
function bite(f: Figure, m: ReturnType<typeof mouth>, kind: string, K: number, thin: boolean) {
  const w = m.wide * 0.86, top = m.maw.at[1] + m.maw.r[1] - 0.001 * K, low = m.maw.at[1] - m.maw.r[1] + 0.001 * K, z = m.at[2] - (thin ? 0.0085 : 0.004) * K, white = light('#f3ede0'), n = Math.max(6, Math.min(16, Math.round(w / K / 0.0024 / 2) * 2)), bow = (t: number) => m.bow(t * 0.86) - 0.007 * K * t * t, T = { region: f.region('teeth', white), c: white, rough: 0.2, last: 1 }
  if (kind !== 'none') { f.patch({ ...T, ...teeth([0, top, z], w, bow, -0.0085 * K, n, kind), bone: f.bone('head') }); f.patch({ ...T, ...teeth([0, low, z - 0.003 * K], w * 0.9, bow, 0.007 * K, n, kind === 'buck' || kind === 'gap' ? 'even' : kind), bone: f.bone('jaw') }) }
  const t = f.region('tongue', [0.5, 0.12, 0.13]); knob(f, { p: [0, low + 0.0015 * K, m.maw.at[2] - (w > 0.024 * K ? 0.016 : 0.003) * K], out: [0, 1, 0.12] }, Math.min(0.016 * K, w * 0.62), 0.006 * K, { region: t, c: [0.5, 0.12, 0.13], rough: 0.3, stuff: STUFF.plain.id, bone: f.bone('jaw') })
}
/** The bones that shape words: the lips and the corners of the mouth. */
function lipsOf(f: Figure, m: { at: V3; wide: number }, K: number) {
  const F = f.frame, y = m.at[1], z = m.at[2]; for (const [n, x] of [['mouth_l', 1], ['mouth_r', -1]] as const) F.place(n, [x * m.wide, y, z - 0.012 * K]); const up = F.add({ name: 'lip_up', up: 'head', at: [0, y + 0.01 * K, z] }), lo = F.add({ name: 'lip_lo', up: 'jaw', at: [0, y - 0.01 * K, z] }), r = Math.max(0.018 * K, m.wide * 0.8)
  const head = f.chains[HEAD]
  ;(head.pulls ??= []).push({ bone: f.bone('mouth_l'), at: [m.wide, y, z - 0.006 * K], r: [0.022 * K + m.wide * 0.35, 0.03 * K, 0.04 * K], much: 0.82 }, { bone: f.bone('mouth_r'), at: [-m.wide, y, z - 0.006 * K], r: [0.022 * K + m.wide * 0.35, 0.03 * K, 0.04 * K], much: 0.82 }, { bone: up, at: [0, y + 0.01 * K, z], r: [r, 0.02 * K, 0.034 * K], much: 0.85 })
  head.jaw!.pulls = [{ bone: lo, at: [0, y - 0.01 * K, z], r: [r, 0.018 * K, 0.034 * K], much: 0.85 }]
}
/** A mouth that is sewn up. */
function stitched(f: Figure, h: Head, { r }: Person) {
  const { K } = h, w = 0.03 * (r.mouth?.size ?? 1), H = new Heap(), line = (y0: number) => Array.from({ length: 9 }, (_, i): Spot => { const t = i / 8 * 2 - 1, p = h.front(t * w, y0 + 0.006 * t * t * (r.mouth?.smile ?? 0.3) * 3); return { p, out: unit(sub(p, h.at(0, 0.05, 0))) } }); const mid = line(0.036); band(H, mid, 0.0032 * K, 0.0022 * K)
  for (let i = 1; i < 8; i++) { const s = mid[i]; band(H, [-1, 0, 1].map((q) => ({ p: add(add(s.p, [0, q * 0.0085 * K, 0]), s.out, 0.0012 * K), out: s.out })), 0.0026 * K, 0.0024 * K) } f.patch({ region: f.region('trim', [0.03, 0.025, 0.02]), c: [0.03, 0.025, 0.02], rough: 0.9, stuff: 0, ...H.arrays }) // it goes with the skin
}
/** The teeth of a skull, for all to see. */
function grin(f: Figure, h: Head) { const { K } = h, c = light('#efe6cf'), T = { region: f.region('teeth', c), c, rough: 0.4 }, bow = (t: number) => -0.021 * K * t * t; f.patch({ ...T, ...teeth(h.at(0, 0.043, 0.0925), 0.03 * K, bow, -0.0135 * K, 8), bone: f.bone('head') }); f.patch({ ...T, ...teeth(h.jaw(0, 0.02, 0.089), 0.028 * K, bow, 0.0125 * K, 8), bone: f.bone('jaw') }) }
/** Lines of age: beside the eyes, on the forehead, from the nose to the mouth. */
function wrinkles(f: Figure, h: Head, much: number, skin: V3) {
  const { K } = h, H = new Heap(), c: V3 = [skin[0] * 0.62, skin[1] * 0.46, skin[2] * 0.42], line = (p: [number, number][], wide: number) => { const l = p.map(([x, y]): Spot => { const q = h.front(x, y); return { p: add(q, [0, 0, -0.0006 * K]), out: unit(sub(q, h.at(0, 0.09, 0))) } }); band(H, l, (t) => wide * K * Math.sin(Math.PI * Math.min(0.97, t * 0.94 + 0.03)), 0.0012 * K, { round: 1 }) }
  for (const x of [1, -1]) { for (let i = 0; i < 3; i++) line([0, 0.4, 0.75, 1].map((t): [number, number] => [x * (0.057 + 0.011 * t), 0.112 - i * 0.0075 + (1 - i) * 0.005 * t]), 0.0016 * much * 1.3); line([0, 0.3, 0.65, 1].map((t): [number, number] => [x * (0.0165 + 0.0145 * t + 0.003 * Math.sin(t * 3)), 0.071 - 0.034 * t]), 0.0024 * much * 1.3) } for (let i = 0; i < 3; i++) line(Array.from({ length: 9 }, (_, j): [number, number] => { const t = j / 8 * 2 - 1; return [t * (0.034 - 0.004 * i), 0.153 + i * 0.0085 + 0.0024 * Math.cos(t * 5)] }), 0.0017 * much * 1.3)
  f.patch({ region: f.region('skin', skin), c, rough: 0.6, stuff: STUFF.skin.id, last: 0, dim: false, ...H.arrays, bone: f.bone('head') })
}
