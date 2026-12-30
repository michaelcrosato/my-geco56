# `b-flesh`: bodies of one's own: g.body

The first version is in `main` (page bodies, example ball). This branch holds two more rounds, 21 commits: thin limbs stay whole, capes and skirts keep their shape, garments have no holes, mouths, hats and portraits, casts in a file of their own, bodies made in the middle of play. He was stopped while the last tests ran (characters, creatures, vehicles, hands, the rules of motion).

**Next**: merge the trunk, run those and bodies, stills, docs, hero, classes and words, look at the cast from behind while it runs, bring it home. Not looked at so far: WebGL2, phones, low quality, split screen, night, crowds.

## What was asked for

Read package H and the rules at the top of plans/wide.md, and in flows/flesh.js the first package from YOUR PACKAGE on: what decides whether it is good stands there and holds. Agents have no art team. Today a hero is one of 370 library people or a creature; whoever wants a frog in a waistcoat, a baker with a round belly, a robot of teapots or a knight with a moon for a head has nothing. g.body gives them that in ten to forty lines: smooth flesh with soft joins, clothes with folds and hems, hands that close, a face that blinks, looks, talks and feels, colours laid on like paint, a silhouette one knows from fifty metres. Because it hangs on the engine's own skeleton every move works on it (docs moves, heroes): it runs, dives, climbs, holds a lantern, sits, dances, and somebody else can seize or carry it. It works wherever a name of the library works: g.character, g.enemy, foes and crowds of kits, menus and pictures, players' choices, online. What exists: engine/render/sculpt.ts (surface nets), g.model (docs models), creatures (docs creatures: fourteen kinds in code), engine/char/**. Shapes are made in a thread beside the game (engine/core/aside.ts), in tenths of a second, kept between visits if that saves time. Read how the other lanes on bodies left engine/char first (git log); they own the moves, you own the flesh.

## What its builder said

**Lane b-flesh is finished.** `wt/b-flesh` is at 86a3552a, committed, with the newest trunk merged in.

**What is there now**
- `g.body('oda', { build: 'elder', voice: 'woman' }, (b) => { b.hair('bun').wear('dress', { pattern: 'dots' }).wear('apron') })` gives a name for `g.character`, brains, menus and online play.
- `game({ bodies: { quill: (b) => … } })` makes bodies before the game starts.
- `g.city({ folk: ['oda'] })` and `g.traffic({ folk })` put them in the streets.
- `hero.hold('shoulderL', parrot)` has 13 places and works for library people too.
- `./geco look my-game [body] [--moves wave]` shows a body from all sides.
- New: `docs/bodies.md` and the example `examples/ball`.

**How it was proven**
- After the merge 225 tests passed. After one last cloth change I reran only bodies and stills (14 passed) and `npm run check`. I did not run the whole suite.
- `./geco net`: 4 machines, 1,210 steps, no difference (before the last merge).
- Cost per body, measured in Node on a loaded machine: 130–205 ms for the finest level. Twenty bodies: ready after 4.8 s on the first visit, about 2 s later. One draw call each.
- The cast of eight ran, jumped, crouched and danced, driven by scripts, not by hand. I filmed six climbing.

**What deviates from the design**
- The engine has no look called "toy", so I looked at toon instead.
- `voice` in `g.body` takes only babble kinds. Recorded voices go through the character's `voice` or `cast`.
- Names of library models and creature kinds are refused, with advice.

**What is open**
- Single garments cannot be taken off (`wear('cape', false)`), because a body is one mesh.
- In crowds, faces and cloth stand still.
- Patterns zigzag slightly at shoulder seams close up.
- Skirts flare for a moment on a pull-up, and the long robe can gape briefly in a big stride.
- A giant hanging from a ledge lower than himself has his feet in the ground (the moves' lane).
- I saw split screen only while both players shared one view.

**For the lead**
- The docs answer for "dungeon" is three characters below its limit. The next line added to levels, characters, combat or ai breaks the test in `tests/docs-command.test.mjs`.
- I also changed shared files: `aside.ts`, `thread.ts`, `assets.ts`, `creature-mesh.ts`, `sculpt.ts`, `late.ts`, `studio.ts`, `stills.ts`, the traffic crowd and `tools/library.mjs`.

## What the first mender said

The second one took over from here.

**Lane b-flesh was not finished then.** Of the 15 faults, three are mended, three partly, nine not begun. The type check is clean. The body tests last passed before the skirt and depth work; `npm run check` has not run.

**Mended**
- **Thin limbs:** arms and legs get finer cells where they are thin, and stay whole down to `thick` 0.4 (ghost) and 0.3 (person). A ghost now has 37k triangles instead of 28k; at `thick` 0.4 it is 60k instead of 25k.
- **Capes:** they stay behind him at rest in all six outfits, and in run, sprint and jump. I have not looked at glide, roll, climb or sitting.
- **Round bodies:** they are modelled with their arms held further out, so no more webs.

**Partly mended**
- **Knees:** closed skirts cover them in crouch and pickup. The tunic still showed a patch of thigh; my last change for that is unseen. In the pull-up the umbrella is gone, but cloth still flaps for about 0.1 s. I changed that code again after filming it.
- **Hands in wide skirts:** hands now lie outside, but a held lantern still sits in the cloth.
- **Two words:** a cape's `color` is now its outside and `second` its lining, but the help text is not updated. `without('arms')` still takes the hands.

**Also mended:** dark blotches on cloth, hems that came off shirts, gaps at waists, and the robe's rope ends.

**Not begun**
- `bodies: CAST` stopping the game (rated "spoils it", so next)
- the library parrot and portraits
- one uniform for every name
- child faces
- silent mistakes
- hats
- mouths in speech
- `look` and `docs`
- `g.body` during play
- the "guessed" list and the docs page

**Shared files changed:** `creature-mesh.ts`, `merge.ts`, `gpu/shader.ts` and `gpu/surface.ts`. Hooks have a new, undocumented place, `clip`, which lets covered legs give way to the cloth over them.

**Not checked:** WebGL2, phone, low quality, split screen, night, bodies with `colors`, crowds, and speed in a game.

## What somebody found who knew only the docs

Not today, but it is close, and it is the most valuable thing I have used in Geco. With Pia, Brack, Crag and Odile as they are I would ship tomorrow: they look like people somebody designed, not like a kit, and their faces are the best part. What holds it back most is cloth and thin flesh in motion, seen from behind, where the player's eye rests all game long. The cape swings through its wearer, knees come through skirts, thin arms break into shards. Next come the trap with bodies: CAST, which stops the game of anybody who keeps a cast in its own file, and the bodies made from a name alone: one uniform for all, and children who look like small sulky adults. What still looks like a toy kit: tight trousers without a crease, the same shirt on everybody, one gait for grandmother and giant. Mend the first five faults and I would put these people on the cover of a game.

- **(spoils it)** Thin limbs fall apart. With build 'ghost' the forearm frays at thick 0.9, breaks at 0.8 and is a chain of loose shards at 0.65; the hand hangs in the air. With fat 0 the wrist is already cut through at 0.85. Under a sleeve one sees the hand hanging below an empty cuff. A thin horror is one of the first things anybody will make. Build 'person' stays whole down to 0.4, only rough. *Where: b-flesh: flesh of arms and wrists, options thick, fat, build 'ghost'* Idea: It looks as if a limb gets thinner than the grid that finds the surface. Make the grid finer along limbs, or lay thin limbs as rings along the bone and melt only the ends in. At the least hold the radius at what the grid can carry and say so.
- **(spoils it)** The cape goes through its wearer. Standing still, hips, shirt hems or armour poke through it in all six outfits I tried. When he starts to run (0.20 to 0.47 s), jumps, lands or glides, it swings into the body and is gone, so that one sees the bare waistcoat. This is the view from behind, which a player has all the time. *Where: b.wear('cape') on any body; seen worst with the third-person camera* Idea: Let the cape hang from the outermost layer under it (coat, armour, seat) and keep it outside a few capsules for back, seat and thighs. Never let it swing in front of the plane of the back, however hard he speeds up.
- **(spoils it)** A cast in a variable or a file of its own stops the game. game({ bodies: CAST }) and the short form { bodies } end with 'the moves of people are not in this build'. The advice speaks of an only-list nobody wrote, and following it (assets: ['data:body_f', 'data:body_m']) changes nothing. bodies: { ...CAST } works, and so does having a library person in the game. The guide itself tells us to use more files, so everybody with several bodies will meet this first. *Where: packing of the build, and the error in g.body* Idea: Pack the moves as soon as the word bodies stands among the options of game, whatever follows it. Make the assets list count here too, and let the error name the real cause and the cure that works.
- **(notable)** Round bodies tear. At fat 1, with thick 1.15 or with a bust and short legs, the upper arm grows into the trunk while the body is made. When the arm lifts, shreds of skin hang from it like a torn wing, and in the run one looks through a hole beside the armpit. Fat 1 alone is fine, 0.85 with normal arms too. *Where: options fat with thick or bust, best seen without sleeves* Idea: Make the flesh with the arms held away from the trunk, or keep arm and trunk as two shapes that melt only at the shoulder. As a last step drop triangles whose corners hang on arm and belly at once.
- **(notable)** Knees come through closed clothes. Whatever lifts a thigh to the waist (crouch, pickup) pushes the legs out between top and skirt of raincoat, dress, robe, gown and tunic; the walrus's knees sit in her tutu like two eggs. On a pull-up skirts and coats turn inside out like umbrellas for a moment. *Where: all garments with a skirt part, in crouch, pickup and pull-up* Idea: Let the thighs lift the upper rings of the skirt, not only the hem, and leave out the flesh and leggings that a closed garment covers. Limit how far a skirt may rise above the hip.
- **(notable)** Wide skirts swallow the hand and what it holds. In dress, gown and robe a lantern in the right hand is inside the skirt; only its wire handle sticks out. The walrus's umbrella and the Long One's lantern vanish as well, and the seated grandmother's fingers come through her apron. *Where: hold: { right } with dress, gown, robe, wide skirt* Idea: The body knows how wide its skirt is at the height of the hand: carry the arms that much further out, or bend the elbow and lift the thing in front as soon as something is held.
- **(notable)** The parrot of the docs does not work with the library's parrot. hold('shoulderR', 'bird_blue') leaves the bird lying at the middle of the world, and the captain's talk box and g.picture show only the bird, not him. The same with a prop of it and on library people. My own g.model parrot, a lantern and a creature sit well. *Where: Character.hold with a library model that has a skeleton; portraits* Idea: Give a held model with a skeleton its own bones under the hand, or take its resting shape as a plain model. A portrait should measure the person, not what he carries.
- **(notable)** Everybody made from a name alone wears one uniform. Of 36 names (twelve each of person, child and elder) all 36 have the same buttoned shirt, tight trousers and brown shoes, only dyed; the old women all have the same bun, the old men the same bald head. The docs promise 'somebody already'. A street of them looks like a toy kit. *Where: what g.body chooses when nothing is said* Idea: Draw a whole outfit from the name, eight to twelve for each build: dungarees, skirt and jumper, waistcoat, cardigan, shorts, with a pattern, a hat or glasses now and then. The garments are all there already.
- **(notable)** A child is a small adult. Build 'child' has a grown-up's brow, nose and jaw and a sulky look; my Pip in his raincoat looks like a young woman of one metre sixteen. The old, the fat and the odd have charm, the child, which should have the most, has the least. *Where: build 'child', its head and usual face* Idea: Larger skull, eyes lower and wider apart, short nose and chin, full cheeks, thin neck, soft high brows, and 'smile' as the usual face of a child.
- **(notable)** Several mistakes pass in silence. mood: 'banana', moves: { idle: 'idle_bananas' }, moves: { stand: 'idle_calm' }, tall: 30 and fat: 5 all end in 'No errors'. hero.part('banana') and part('forearmL'), a place that b.put knows, both give the middle of the body. *Where: options of g.body, Character.part* Idea: Type mood and the keys of moves as lists of words, check the clip names as play() does, name the sensible range of the numbers, and let part() know the places of b.put and refuse the rest.
- **(notable)** Hats do not close. The crown stands on the frog's eyeballs, and one looks under it into the sky, also in the example of the docs page. Rain hat and wizard's hat have no inside: beside the head two strips of sky shine through. *Where: b.wear('crown') on head 'frog'; 'rainhat' and 'wizard' on anybody, seen from the front or from below* Idea: Close every hat with a disc of its own colour just above the hair line. Fit the ring of a crown to the skull behind the eyes: smaller, tilted back, a little sunk in.
- **(small)** Mouths hardly move in speech. Hands and head talk with life, but in nine moments of a sentence her lips part by a hair, while the library person beside her clearly speaks. The giant, the stitched horror and the bearded captain show nothing at all. *Where: g.say with bodies of one's own* Idea: Two to three times the opening for speech, with the jaw and the beard going along; for a mouth that cannot open a nod or a tug at the stitches.
- **(small)** Two words do not mean what one reads. On a cape 'second' paints the whole outside and 'color' only lining and collar, so my prince's cape came out in the wrong colour. And b.without('arms') also takes the hands, even when b.hands('mitten') asks for them by name and 'hands' is a word of its own in the same list. *Where: b.wear('cape', { color, second }), b.without('arms')* Idea: color is the outside, second the lining, and the help for second says so. Keep hands that were asked for, or answer with an error.
- **(small)** Two helpers say something untrue. ./geco look shows the same neutral face for every mood: my cheerful child looked angry there, and I went looking for the fault in my code. ./geco docs BodyMaker.tail (also wings, horns, ears, beard, nose) answers that there is no such thing, although the page teaches them and they work; docs b.tail speaks about brains. *Where: tools: look, docs* Idea: Take the face picture with his mood, and add one small row: joy, rage, speaking. List the methods that come from a shared table as well, and let b. in docs mean the maker of bodies too.
- **(small)** Making a body in the middle of play is felt. g.body itself holds the game up for 36 to 87 ms each on this desktop, five at once for 337 ms, and the people then pop up half a second to 1.2 s later out of nothing. The page says a body is made beside the game. The first start of my scene took about 5.5 s against 2.5 s with library people (middle of three runs in turns, machine under load). *Where: g.body called while playing* Idea: Move the describing and packing into the thread as well, or spread it over frames. Show a coarse body or a puff until he is ready, and say on the page: name bodies in game({ bodies }), or call g.body ahead.

### Where he had to guess

- Cast in a file of its own: which type do I give it? 'GameOptions' does not exist, the page names none. I used NonNullable<Parameters<typeof game>[0]['bodies']>. One line in the docs would do.
- bodies: CAST failed with advice that led nowhere; I found the spread { ...CAST } by trying.
- 'Each place has its own zero' says nothing about where. I hung coloured balls on all sixteen places: shoulder, chest, back, belly and seat lie on the surface, head at its base, hand at the wrist, foot under the heel. That picture belongs on the page:
- Lengths of limbs for somebody made of parts (my kettle robot) stand nowhere. I measured them with part(), which first gave me wrong numbers in silence.
- m.rock stands on its base while ball and box are centred; the models page says all pieces are centred on the origin. My giant's shoulder rocks hovered because of that.
- Which idle and walk suit an elder, a giant, a sailor? 340 clips, no hint. The builds bring no gait of their own: all eight walk and run the same way . A default gait for each build would be a gift.
- mood: 'joy' is not in the list of the page (calm smile stern sad) but works; I learned the full list from docs Character.feel.
- What 'second' means on a cape: read twice, guessed wrong.
- How to hand the controls to another character while playing: the heroes page does not say; I found possess() in a list of members.
- check reports 'Unknown names' for g.character('m' + i) although g.body('m' + i) stands on the line above: a false alarm.
- The word 'calm' in mood: 'calm' packs the instruments of calm music into the game; ./geco build told me.
- I did not try recorded voices, online play or a real phone; the phone pictures come from the tool.

The mender has been through this list (`git log --no-merges origin/main..origin/wt/b-flesh`): check the serious points once more on the branch before you believe that they are gone.
