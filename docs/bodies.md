# Bodies: people, beasts and odd ones of your own
> `g.body('baker', (b) => { b.wear('chef').wear('apron') })` makes somebody nobody else has and gives back his name, which works wherever a library person's does.

```ts
import { game, type Bodies } from 'geco'
const CAST = {                                   // or exported from a file of its own
  oda: [{ build: 'elder', voice: 'woman', mood: 'smile' }, (b) => {
    b.skin({ color: '#e8b795', age: 0.8 }).nose('potato').hair('bun', '#e4e2e6')
    b.wear('dress', { color: '#5d5a86', pattern: 'dots', sleeves: 1.9 }).wear('apron', '#efe6d2').wear('glasses')
  }],
  quill: (b) => { b.head('frog').skin({ color: '#5fa048', belly: '#dfe0a4' }).wear('tailcoat', '#6a2440').wear('crown') },
  moon: [{ build: 'ghost', arms: 1.2 }, (b) => {
    b.head('none').wear('robe', '#2b2f55').hands('claw')
    b.put('head', (m) => { m.paint('#ffe9a8', 'glow'); m.ball(0.16).at(0, 0.16) })
  }],
} satisfies Bodies
game({ title: 'Bodies', controls: ['jump', 'sprint'], bodies: CAST, play(g) {
  g.sky({ time: 16 }); g.plane({ size: 60, mat: '#8fa86b' })
  const oda = g.character('oda', { pos: [2, 3], name: 'Oda' }), hero = g.character('quill', { control: true, skills: true })
  g.character('moon', { pos: [-2, 5] }); hero.hold('shoulderL', 'bird_blue'); g.say(oda, 'Mind the *third* step.')
} })
```
**Say nothing and it is somebody already**: skin, face, hair and outfit come from the name (or `seed: 7`), always the same; what you say replaces it. A shirt goes under a coat by itself.

**Look at them**: `./geco look my-game` shows everybody from all sides, running, crouching, his faces; `./geco look my-game oda --moves wave` one.

## How he is built
`build`: person hero child toy elder dwarf giant ghost, each with a walk of its own. As shares of 1: `head neck trunk legs arms shoulders hips hands feet thick`; `tall` in metres; `fat muscle bust hunch` 0 to 1. Moves still fit.

`moves: { idle: 'idle_calm', walk: 'walk_drunk' }`: how he stands and goes; `voice`, without a recording: woman man child elder giant robot critter; `mood`, his usual face: calm smile joy stern sad rage shock dazed.

## Parts
All take a kind, a colour or options: `b.hair('bob', 'red')`, `b.hair({ long: 1.4 })`.

- `skin`: `color`, `of` (skin fur scales wet stone wood metal cloth glow …), colours `belly spots`, `blush age` 0 to 1, `freckles: true`
- `head`: egg round long square heart pear, frog cat dog bear pig mouse bird lizard skull, none; `wide high deep jaw chin cheeks brow`
- `eyes`: round dots buttons slits glow cat goat none; `size apart up lids lashes tilt count`
- `nose`: usual button long hook potato flat pointed none. `brows`: soft thick thin bushy stern none
- `mouth`: usual small wide grin stitched none; `lips smile teeth: 'gap' 'buck' 'fangs' 'sharp'`
- `ears`: round pointed cat dog bear pig mouse rabbit fins none
- `hair`: short crop swept spiky curly bob long bun ponytail braids afro rim mohawk none; `long full`
- `beard`: full long goatee moustache handlebar braided stubble
- `hands`: four three mitten paw claw hook none. `feet`: bare paw webbed claw hoof peg none. One side: `{ left: 'hook' }`
- `tail`: cat fox lizard devil rabbit pig. `wings`: bat bird fairy. `horns`: ram bull devil unicorn antlers

Whoever has no human skin wears nothing by himself.

## Clothes
`b.wear(kind, colour or options)`: `color second trim metal`, `pattern`: stripes hoops checks tartan dots diamonds patches, `print` (its size), `of` (wool silk leather rubber …), `long sleeves wide open folds side size`. On a cape `second` is the lining.
- **Above**: shirt tshirt blouse jumper hoodie tunic dress gown robe waistcoat jacket tailcoat coat raincoat cape apron armour
- **Below**: trousers shorts breeches leggings skirt dungarees shoes boots wellies trainers clogs slippers pointed heavy
- **Small things**: scarf shawl ruff tie bowtie belt sash gloves glasses monocle patch bag satchel
- **Hats**: cap flatcap beanie straw top bowler cowboy tricorne captain chef crown wizard helmet viking hood rainhat headscarf beret santa party

`b.bare('top', 'legs', 'feet', 'hair')` takes off what the name gave.

## Your own parts
- `b.put(place, (m) => …)` sets pieces of `g.model` (docs models) on him; `{ soft: true }` lets them bend with the skin.
- `b.add('back').ball(0.14).at(0, 0.1).color('#777')` melts more flesh in: `ball limb box ring`, `blend`, `carve`.
- `b.without('trunk', 'arms')` leaves flesh out; hands you ask for stay.

Places and their zeros: `top face chest back belly seat shoulder` on the skin, `head` where the neck ends, `neck hips` in the middle, `arm forearm hand thigh shin` in the joint they hang from, `foot` on the ground; limbs mean both sides, or one with `L`, `R`. x to his left, y up, z ahead, in metres of somebody 1.8 m tall: upper arm 0.24, forearm 0.25, thigh 0.4, shin 0.46.

## Good to know
- Picks: `picks: { hero: { items: [{ id: 'quill', model: 'quill' }] } }`. `other.possess(g.player)` hands the controls over.
- One of many: `g.character('oda', { colors: { top: 'red' } })`. Crowds: `g.city({ folk: ['oda', 'quill'] })`. Picture: `g.picture('oda', { feel: 'joy' })`.
- `hero.hold(place, thing)`, for everybody: `right left back head face chest shoulderL shoulderR hips footL footR`; a library name, `g.model` or an entity.
- Hair and cloth swing; faces blink, speak, feel: `oda.feel('joy')`.
- Whom you know ahead belongs into `bodies`: ready at the start. Somebody new in play is there at once, coarse for half a second. Each is one draw call.
- Other clothes in play: a second body, `oda_ball`, put where the first stood.
- A whole game: `examples/ball`.
