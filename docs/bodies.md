# Bodies: people, beasts and odd ones of your own
> `g.body('baker', (b) => { b.wear('chef').wear('apron') })` makes somebody nobody else has and gives his name back, which works wherever that of a library person does.

```ts
import { game } from 'geco'
game({ title: 'Bodies', controls: ['jump', 'sprint'], play(g) {
  g.sky({ time: 16 }); g.plane({ size: 60, mat: '#8fa86b' })
  g.body('oda', { build: 'elder', voice: 'woman', moves: { idle: 'idle_calm' }, mood: 'smile' }, (b) => {
    b.skin({ color: '#e8b795', age: 0.8 }).nose('potato').hair('bun', '#e4e2e6')
    b.wear('dress', { color: '#5d5a86', pattern: 'dots', sleeves: 1.9 }).wear('apron', '#efe6d2').wear('glasses')
  })
  g.body('quill', (b) => { b.head('frog').skin({ color: '#5fa048', belly: '#dfe0a4' }).wear('tailcoat', '#6a2440').wear('crown') })
  g.body('moon', { build: 'ghost', arms: 1.2 }, (b) => {                    // a head of your own
    b.head('none').wear('robe', '#2b2f55').hands('claw')
    b.put('head', (m) => { m.paint('#ffe9a8', 'glow'); m.ball(0.16).at(0, 0.16) })
  })
  const oda = g.character('oda', { pos: [2, 3], name: 'Oda' }), hero = g.character('quill', { control: true, skills: true })
  g.character('moon', { pos: [-2, 5] }); hero.hold('shoulderL', 'real_lantern_oil'); g.say(oda, 'Mind the *third* step.')
} })
```
**Say nothing and it is somebody already**: skin, hair, face and clothes come from the name (or `seed: 7`), always the same. Order does not matter: a shirt goes under a coat by itself.

**Look at them**: `./geco look my-game` shows every body from all sides, close by, in a T, running and crouching; `./geco look my-game oda --moves wave` one.

## How he is built
`build`: person hero child toy elder dwarf giant ghost. On top, all as shares of 1: `head neck trunk legs arms shoulders hips hands feet thick`; `tall` in metres; `fat muscle bust hunch` 0 to 1. The bones follow, so moves still fit.

`moves: { idle: 'idle_calm', walk: 'walk_drunk' }`: how he stands and goes; `voice`, without a recording: woman man child elder giant robot critter; `mood`, his usual face: calm smile stern sad.

## Parts
All take a kind, a colour or options, in this order, each may be left out: `b.hair('bob', 'red')`, `b.hair({ long: 1.4 })`.

| | |
|---|---|
| `skin` | `color`, `of`: skin fur scales wet stone wood metal cloth glow …, `belly spots blush freckles age` |
| `head` | egg round long square heart pear · frog cat dog bear pig mouse bird lizard skull · none; `wide high deep jaw chin cheeks brow` |
| `eyes` | round dots buttons slits glow cat goat none; `size apart up lids lashes tilt count` |
| `nose` `brows` | usual button long hook potato flat pointed none · soft thick thin bushy stern none |
| `mouth` | usual small wide grin stitched none; `lips smile teeth: 'gap' 'buck' 'fangs' 'sharp'` |
| `ears` | round pointed cat dog bear pig mouse rabbit fins none |
| `hair` | short crop swept spiky curly bob long bun ponytail braids afro rim mohawk none; `long full` |
| `beard` | full long goatee moustache handlebar braided stubble |
| `hands` `feet` | four three mitten paw claw hook none · bare paw webbed claw hoof peg none; one side: `{ left: 'hook' }` |
| `tail` `wings` `horns` | cat fox lizard devil rabbit pig · bat bird fairy · ram bull devil unicorn antlers |

Whoever has no human skin wears nothing by himself.

## Clothes
`b.wear(kind, colour or options)`: `color second trim metal`, `pattern`: stripes hoops checks tartan dots diamonds patches, `print` (its size), `of` (wool silk leather rubber …), `long sleeves wide open folds side size`.
- **Above**: shirt tshirt blouse jumper hoodie tunic dress gown robe · waistcoat jacket tailcoat coat raincoat cape apron armour
- **Below**: trousers shorts breeches leggings skirt dungarees · shoes boots wellies trainers clogs slippers pointed heavy
- **Small things**: scarf shawl ruff tie bowtie belt sash gloves glasses monocle patch bag satchel
- **Hats**: cap flatcap beanie straw top bowler cowboy tricorne captain chef crown wizard helmet viking hood rainhat headscarf beret santa party

`b.bare('top', 'hair')` takes off what the name gave.

## Your own parts
- `b.put(place, (m) => …)` sets pieces of `g.model` (docs models) on him; `{ soft: true }` lets them bend with the skin.
- `b.add('back').ball(0.14).at(0, 0.1).color('#777')` melts more flesh in: `ball limb box ring`, `blend`, `carve`.
- `b.without('trunk', 'arms', …)` leaves flesh out: somebody made of teapots.

Places: `head top face neck chest back belly hips seat`, and `shoulder arm forearm hand thigh shin foot`: both sides, or one with `L`, `R`. Each has its own zero, x to his left, y up, z ahead; limbs hang down from theirs. Sizes are metres of somebody 1.8 m tall.

## Good to know
- For menus and choices name them in `game({ bodies: { quill: (b) => …, oda: [{ build: 'elder' }, (b) => …] } })`; then `picks: { hero: { items: [{ id: 'quill', model: 'quill' }] } }`.
- Colours of one of many: `g.character('oda', { colors: { top: 'red', hair: '#333' } })`. Crowds: `g.city({ folk: ['oda', 'quill'] })`.
- `hero.hold(place, thing)` works for everybody: `right left back head face chest shoulderL shoulderR hips footL footR`; a model, `g.model` or an entity.
- Hair, skirts, capes, tails swing; faces blink, look, speak: `oda.feel('joy')`.
- A body is made beside the game in a tenth of a second or two and kept in the browser. Each is one draw call.
- A whole game of it: `examples/ball`.
