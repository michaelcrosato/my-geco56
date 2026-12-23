
# farm (Dew Valley, t2)
scores {'looks': 8, 'motion': 7, 'play': 6, 'content': 8, 'sound': 7, 'interface': 6, 'devices': 5, 'soundness': 5}
Dew Valley looks and reads like a commercial farm game: a memorable tree at its centre, three real seasons, good writing, a kind ending and plenty to do. The first ten minutes let it down. On a keyboard the first conversation does not react to the key it asks for. On a phone every press of Use makes the farmer run away. The hero is stained red behind every post and plant, and the pond is a glass disc on a meadow.

By cause, seven of the 16 flaws are engine defaults and four are engine bugs. Four come from game code, mostly where the engine offered no good way, and one I could not trace. The first repairs should be:
- the use key in g.say
- a proper tap-to-walk that ignores touch buttons
- the red silhouette
- the order of height() and flat in the landscape
- a question before Restart

How I played: about 50 'do' commands on desktop, phone (landscape and portrait) and TV with a controller. I played the first two days by hand. I reached summer, autumn, the festival, the loss, the win, fishing and the shops by setting the farm's state or the hero's position from the console, so I cannot judge the balance of a full year. I did not catch a fish or complete a favour.

The game was built with a slightly older copy of the engine. The engine lines I cite come from the current engine, so those causes are still there. Sound was only measured, not heard: music and ambience play throughout, at an even level, and change with season and night. The game reported no errors. I changed nothing in the repo and closed the game.
best: The Dew Tree. It has its own face, grows in visible stages with a short cutscene (light column, ring of wet soil, 'The tree hums') and changes the daily chores. /tmp/arcade/fa-1797966030753.jpg; The title screen: a full showcase farm in the foreground, tree and mill behind, strong lettering and one clear button. It holds up on phone and TV. /tmp/arcade/fa-1797965593915.jpg, /tmp/arcade/fa-1797966256369.jpg; The end-of-year festival at night with lamps, villagers and tree. In the losing version snow falls over the farm and the text is kind and says what is kept. /tmp/arcade/fa-1797966140927.jpg; Three seasons that really differ in ground, trees, flowers, crops and music, and a lovely lamp-lit night. /tmp/arcade/fa-1797966087014.jpg, /tmp/arcade/fa-1797965829473.jpg; Writing with a voice: villagers with humour, favours that unlock rules (cheaper buildings, sprinklers, a cat that gathers dew), and an almanac that shows calendar, weather, places and moods on one page. /tmp/arcade/fa-1797966104252.jpg

1. [engine bug] On a keyboard the first conversation gets stuck. The prompt says 'E Talk to Old Wren', but E does not turn the pages. Only Space, Enter or a click do.
EVIDENCE: Desktop, first minute. Four presses of E left the same page up, and Space moved on at once: /tmp/arcade/fa-1797965688794.jpg, /tmp/arcade/fa-1797965705016.jpg. Same again in summer: /tmp/arcade/fa-1797966016007.jpg.
FIX: engine/input/devices.ts:45 turns KeyE into the menu key 'next', and engine/ui/talk.ts:126 reads on only for ok, back or other. While g.say is open, any key bound to the action that opened it (interact, confirm), and also 'next', must read on. Still so in the current engine. t.press('interact') sets the action directly, so the game's own tests passed: add a test that opens and finishes a talk with the real key shown in the prompt, on keyboard, pad and touch.

2. [game code] On a phone, pressing the big Use button also sends the farmer running several metres towards the button. She walks away from Wren in the middle of the talk and away from the plot she should till.
EVIDENCE: Phone. A press on Use at (784,330) moved the hero from (-0.8,-4.2) to (-4.3,-5.6), and a tap on the seed slot moved her on to (-7.3,-6.8): /tmp/arcade/fa-1797966322168.jpg. Running off during the talk: /tmp/arcade/fa-1797966291622.jpg, picture b.
FIX: The game wrote its own window pointerdown/pointerup listeners for 'tap the ground to walk there'. The event target is the canvas even when the finger is on an engine touch button. The docs only offer pointing without a stick (docs/controls.md: 'No stick on touch'), so there was no proper way. Offer it as an option, e.g. controls: { tapToWalk: true }: stick, buttons and ground taps together, with taps on buttons, stick and HUD already removed. `geco check` has a warning text for own pointer listeners (tools/cli.mjs FOREIGN); make it an error that names this option.

3. [engine default] The hero turns flat pink-red wherever something stands in front of her: a lamp post, a fence slat, a plot edge, a crop, a notice board, a well roof. It looks like a rendering fault and happens all the time, even in the final cutscene.
EVIDENCE: Whole body painted over a notice board: /tmp/arcade/fa-1797966242863.jpg. Over the well roof: /tmp/arcade/fa-1797966091944.jpg. Red legs behind a lamp: /tmp/arcade/fa-1797965925508.jpg. Pink feet in the first seconds and in portrait: /tmp/arcade/fa-1797965655062.jpg, /tmp/arcade/fa-1797966329076.jpg. In the festival film: /tmp/arcade/fa-1797966140927.jpg.
FIX: engine/char/character.ts:322-325 adds hiddenBody (engine/char/merge.ts:74) for every player seen from above, in the player's colour, wherever the depth test fails. Show it only when most of the body (chest and head rays) has been covered for about 0.2 s, never for thin things or for feet, and never during g.cutscene. Fade it in. Use a soft neutral tone or an outline in single player and keep the player colour for games with several players.

4. [engine bug] The mill pond is not a pond. A clear, hard-edged disc of water lies on the meadow, with grass, flowers and leaf litter going on underneath and a loud web of foam flickering over it. Yet fishing and one villager's whole story live here.
EVIDENCE: Autumn: /tmp/arcade/fa-1797966100302.jpg. Spring, with the foam web coming and going: /tmp/arcade/fa-1797966207056.jpg. Measured ground: -0.49 in the middle of the pond with the water at -0.35, so 14 cm deep, although the game dug 2 m.
FIX: engine/world/land.ts runs the game's height() first (line 76) and then levels every `flat` site to its average height (line 79), so the site named at the pond filled the pond in again. Run height() after the flats, or stop with a message when a flat undoes more than 0.5 m of it. Also let g.water({ area }) on a landscape dig its own basin, bend the shore, paint mud and a wet bank, and clear grass and flowers from the bed. Let `check` report water shallower than 0.4 m or a rim that hangs over the ground.

5. [engine default] 'Restart' in the pause menu, one step below 'Resume', acts at once without asking. The day's work is gone, although the farm is meant to be kept.
EVIDENCE: With a controller I meant to open How to play, landed on Restart and was thrown back to 6:00 of the same day, the talk with Wren undone: /tmp/arcade/fa-1797966382410.jpg, pictures pause, how, back. The same on desktop: /tmp/arcade/fa-1797966242863.jpg.
FIX: engine/ui/shell.ts:376 calls go() directly. Ask 'Start again? What you did since … is lost' when the round is older than about 30 seconds. When a game writes g.save during play, name the button after what it does ('Back to this morning') or move it to the end of the list. The same goes for 'Try again' beside 'One more year' on the result screen, where nobody can tell the two apart.

6. [engine default] On phone and TV the small flowers are big flat white and yellow X shapes, as if someone had stuck plasters on the grass. They stand in the foreground of the opening picture.
EVIDENCE: TV: /tmp/arcade/fa-1797966386685.jpg, bottom left. Phone: /tmp/arcade/fa-1797966307756.jpg. On desktop the same place has proper daisies: /tmp/arcade/fa-1797965655062.jpg.
FIX: engine/world/grass.ts:53: from the second detail level on, 'flower' and 'daisy' are petals(4, …) without a heart, and lower quality uses that level right in front of the camera. Keep the full flower within about 15 m on every quality and draw fewer of them, or give the simple one five or six petals and a heart. Add a close-up of the ground on low quality to the engine's own picture tests.

7. [engine default] The run-down farmhouse, the first building a player sees, is a pale, flat, almost untextured block. At night it glows as if it had no light on it. Mended, the same house is beautiful.
EVIDENCE: Before, by day and night: /tmp/arcade/fa-1797965848245.jpg, /tmp/arcade/fa-1797965829959.jpg. After mending: /tmp/arcade/fa-1797966000053.jpg.
FIX: The game calls home.tint('#7d7a72', 0.5). engine/render/chunks.ts:137 mixes that colour over the finished, lit pixel, which removes texture and shading and ignores the night. Make tint() work on the surface colour before lighting (multiply, brightness kept) and keep the mix over the light for a separate flash(). Better still, add entity.wear(0..1) for dirt, moss and faded paint: 'old and later repaired' is something many games want.

8. [engine bug] Round signs over villagers are blank. The 'has something to say' sign is a white icon on a cream disc, so players see an empty white button floating over Wren.
EVIDENCE: /tmp/arcade/fa-1797965914326.jpg over the bench, /tmp/arcade/fa-1797966307756.jpg, /tmp/arcade/fa-1797966016007.jpg.
FIX: engine/ui/style.ts:304 fixes the icon colour of .w-mark .dot to #fff whatever `color` the game passes. Choose dark or white ink by the brightness of the colour, in g.hud.marker and wherever else a game's colour lies behind an icon.

9. [engine default] Signs pile up and get in the way. Wren carries two coins on top of each other (goal and exclamation mark), signs lie on the clock, the goal text and the tree bar, and they stay over a speaker's head during the talk.
EVIDENCE: Double coin in the first picture of play: /tmp/arcade/fa-1797965655062.jpg. On the HUD: /tmp/arcade/fa-1797965807169.jpg (top left), /tmp/arcade/fa-1797965913611.jpg, /tmp/arcade/fa-1797966291622.jpg. During talk: /tmp/arcade/fa-1797965695131.jpg.
FIX: g.hud.marker should merge signs on the same spot (the newest or most urgent wins), keep the area of the HUD panels free and slide along their edge, and hide signs while g.say, g.ask or a menu is open. `check` can count pictures in which a sign covers HUD text.

10. [engine default] Trees at the edge of the picture turn into a big cloud of dots with a hard pink ball inside, and can take a third of the screen at the farm gate, where the player passes every day.
EVIDENCE: /tmp/arcade/fa-1797965779961.jpg by day, /tmp/arcade/fa-1797965807169.jpg at night, and on the phone /tmp/arcade/fa-1797966322168.jpg, picture slot.
FIX: engine/world/flora.ts:347-351 thins out crowns with dots near the camera and the hero. With the high iso view, fade a crown that reaches into the picture from the near side as a whole, down to trunk and shadow, with smoothed dots, and hide the inner filling ball with it. For 'iso' and 'top', let g.world keep tall trees off the camera side of paths and flat sites, or document an option for it.

11. [game code] The first lesson runs against the clock. The dew that Wren explains dries at 10:00, about 33 seconds after the start. Whoever looks around first hears 'the sun has drunk the last drops' and then gets a lesson about dew that is gone.
EVIDENCE: First morning: the dew dried while I was still walking up to Wren, and she then says 'Gather some now': /tmp/arcade/fa-1797965688794.jpg, /tmp/arcade/fa-1797965726209.jpg.
FIX: GUIDE.md, point 4 ('It teaches by playing'), needs one more line: no clock, enemy or loss until the player has done the first lesson once. A helper would make it the default: g.lesson([...steps]) that holds the game's own clock (g.sky's cycle and a g.day value) until each step is done. `check` could play an idle first minute and report what was lost.

12. [game code] The night report is a wall of text in one line of small print on a black screen, with one lonely card to press. Results of the day, what grew, what was built and who went hungry all run together. This is the moment a farm game should celebrate.
EVIDENCE: /tmp/arcade/fa-1797965996775.jpg, picture a. The first night, with '1 thirsty plants did not grow': /tmp/arcade/fa-1797965844938.jpg.
FIX: The game squeezed a report into g.menu({ text, items: [one] }) because there is nothing better. Add g.report({ title, rows: [{ icon, label, value, kind }], next }) with rows that count up one by one with sounds, over a picture of the world instead of black, plus a small plural helper. Let g.menu warn when it has a single item and more than about 120 letters of text.

13. [engine default] Conversations have no staging. The camera stays far off, the hero often shows her back or covers the speaker, and the faces are a few pixels high. All closeness comes from the small portrait.
EVIDENCE: Controller: Wren completely hidden behind the hero while she speaks: /tmp/arcade/fa-1797966382410.jpg, pictures c, d, x. Desktop: /tmp/arcade/fa-1797965695131.jpg.
FIX: When g.say has an entity as speaker and the game uses an iso, top or third camera, move in gently (about 40 percent closer, both people in the upper half, box below), step the hero aside if she covers the speaker, and turn both to each other. Give it back afterwards. Switch off with { camera: false }.

14. [engine bug] Buttons inside the How to play text sit too low, hang below the line and touch the next word. The W A S D block runs into the Q below it. On a phone the last row is cut off at the edge.
EVIDENCE: /tmp/arcade/fa-1797965643204.jpg. Phone size: /tmp/arcade/fa-1797966263263.jpg.
FIX: engine/ui/style.ts:117 centres .ui-key for prompts, not for running text. In .ui-text and how-to pages, align it to the height of the letters, scale it to about 1.3 lines and add space on both sides. Give the W A S D block its real height in the grid. Test it with three buttons in one sentence on desktop and phone.

15. [game code] In the great final scene the camera has no regard for what stands before it. A cow fills the corner of the winning shot and corn hides the villagers in the losing one.
EVIDENCE: Win: /tmp/arcade/fa-1797966186694.jpg, pictures b, c, d. Loss: /tmp/arcade/fa-1797966140927.jpg, pictures d, e, f.
FIX: The game drops the animals at random places in front of the lens. During g.cutscene, camera.shot should test the lines from the lens to its target and to the people near it, then lift or shift the shot, and fade creatures and plants closer than about 4 m. t.shot sheets should include one picture from the middle of every cutscene so the author sees it.

16. [unknown] The farmer can get wedged at the farm gate. Between the fence and the pegged-out plot for the crate she runs on the spot against thin posts and string that look passable.
EVIDENCE: Spring 1: several holds of W and D left her at (-12.59, -7.80) while two hours passed: /tmp/arcade/fa-1797965776145.jpg, /tmp/arcade/fa-1797965806875.jpg.
FIX: I did not trace which collider holds her; the plot is the game's own g.model with the default body. Small open frames should collide only with their posts, or let people step through, and characters should slide off corners. `check` could walk a bot between neighbouring solid things and list gaps narrower than a person where it gets stuck.

# platformer (Windup, t2)
scores {'looks': 8, 'motion': 7, 'play': 7, 'content': 8, 'sound': 6, 'interface': 6, 'devices': 7, 'soundness': 7}
Windup is the rare agent-made platformer I would show to a friend. It has a clear idea (the spring is clock, health and fuel), a charming heroine, five courses that differ in look and machinery, and a real finale.

**How I played:** I used well over 40 commands on desktop, phone (sideways and upright) and TV with a controller. By hand I played openings, posts, falls, losses, the boss room and all the menus. I did not finish a course by hand. To see the later courses to the end I replayed the game's own recorded test runs in real time, and those won all five. The touch tool has one finger, so running and jumping together on touch is untested. I could measure sound but not judge the music.

**What holds it back** is mostly readability:
- Winding at a post buries her under a pile of 'Golden!' texts.
- Her shadow does not show where she will land.
- The background competes with the play layer on TV and phone.
- Banners and small messages cover the action and the hints.

**Engine bugs:** two are plain bugs in the current code.
- Key caps in sentences hang below the line (`engine/input/style.ts`).
- Picture settings changed in play survive into the title, which turns grey after a loss (`renderer.prepare()`).

**The biggest engine gap** is that there is no side-on platformer kit. The author wrote physics, camera, hints and platforms from scratch, and most of the game-side flaws come from there. A tested kit with a drop shadow, depth fade, a closer camera, sideways controls and a hint strip would prevent about half of this list.

One thing I left out: the level cards sit off-centre on a sideways phone in this build, but the current engine already centres them.
best: The core idea works. The spring is clock, health and fuel at once, shown by a coil dial that visibly unwinds while the picture drains of colour below 6 s.; Five courses that look and play differently: bench, clock case with boards that flip on the beat, boiler with steam and pistons, saw mill with belts and stamps, night shelf with a cat chase and boss. Each builds on its own machines (/tmp/arcade/wi-1797965852061.jpg, wi-1797965915686.jpg, wi-1797965962439.jpg, wi-1797965997494.jpg).; The heroine is a real character: tin body, turning key, squash on take-off and landing, and separate poses for glide, dash, slide, stun and winding. The title screen is of commercial quality (/tmp/arcade/wi-1797965593053.jpg).; The move set is generous. Code has coyote time, input buffer, corner correction and ledge pull-up. Dash into jump, wall kick and glide chain well in play.; Marmalade's chase, with red paw marks that warn before the slam, is a strong last course. The win brings dawn light into the room (/tmp/arcade/wi-1797966141000.jpg).; Good reasons to return: three stars, jewels that open coats and lengthen the spring, a ghost option, and continuing from the last post after a loss.; Pause, settings, how to play and results all work with keys, touch and controller, and button pictures change with the device.

1. [game code] Standing at a winding post, the main action of the game, buries the heroine. Dozens of 'Golden!' texts pile into an unreadable clump and a white-gold fire hides her completely for as long as she stands there.
EVIDENCE: Every post on every course once the spring is full. /tmp/arcade/wi-1797965718857.jpg (q), /tmp/arcade/wi-1797966024853.jpg (c1), /tmp/arcade/wi-1797966394215.jpg (caught2 to caught4).
FIX: The rules fire 'gold' again each time the spring drops a hair below its cap and refills (sim.ts, winding posts), and stage.ts answers with g.fx('levelup') plus g.hud.popup each time. The engine lets them stack: hud.ts popup() keeps up to 40 live and never merges, while the mixer already merges repeated sounds. Do the same for pictures: the same popup text on the same entity within about 0.6 s restarts the live one, and the same g.fx name at the same place within its own lifetime is refreshed, not added. Warn once: 'popup "Golden!" was called 30 times in 1 s: fire it on the change, not every step'.

2. [engine default] In the air her shadow does not show where she will land. It lies to one side and behind her, and on high jumps it leaves the platform and vanishes. Judging landings is the whole skill of a platformer.
EVIDENCE: The Workbench, plain jump to the left: shadow about a body width to the right in frames 1 to 4, gone in 5 to 9: /tmp/arcade/wi-1797966320667.jpg. Also /tmp/arcade/wi-1797965693362.jpg (b, c).
FIX: Only the slanted sun casts a shadow. Give every airborne controlled hero, and any entity with an option such as shadow: 'drop', a soft round shadow straight below on the first surface under it, shrinking with height. Turn it on by default for camera mode 'side' and for games that move the camera themselves, and add a line to docs/camera.md.

3. [engine default] On TV and phone the background is as sharp, bright and saturated as the play layer, so platforms, cogs, saws and the small heroine sink into jars, pipes and gears. In the Clock Case, gold wheels you ride stand before gold wheels you cannot touch.
EVIDENCE: TV, quality 'low': /tmp/arcade/wi-1797966275900.jpg (2, 3, 7) and /tmp/arcade/wi-1797966239351.jpg. Phone: /tmp/arcade/wi-1797966191511.jpg (3, 4, 6). The desktop picture with blur is clearly easier to read: /tmp/arcade/wi-1797965893271.jpg.
FIX: QUALITIES.low in engine/render/pipeline.ts has dof: false, so the blur the game relies on to separate layers disappears on weak devices. When a game sets dof and the quality cannot do it, replace it with something nearly free: fade colours beyond the focus range towards the haze (less saturation and contrast by depth) in the material shader. Make that depth fade a default of the 'side' camera at every quality. Let ./geco check compare the hero's contrast with what is behind it on the phone and TV pictures and warn when it is low.

4. [engine bug] Key caps and controller buttons inside sentences hang below the line. In two-line hints they touch the second line, and they look like a layout mistake in the first tutorial texts a player reads.
EVIDENCE: /tmp/arcade/wi-1797966424699.jpg ('Press [Space] again'), /tmp/arcade/wi-1797965632154.jpg (cap touches the second line), and the engine's own How to play panel: /tmp/arcade/wi-1797965669574.jpg (howto), /tmp/arcade/wi-1797966252439.jpg (4).
FIX: engine/input/style.ts gives .g-glyph vertical-align: -.36em. That suits pictures, whose baseline is their bottom edge. A cap with text takes its baseline from the text, so it is pushed down another third of a line. Use vertical-align: middle, or give the wrapper a baseline at its bottom edge, and add a picture test with [jump], [move] and a pad button inside a two-line sentence.

5. [engine default] Small messages cover other text. 'Jewel 1 of 3' lands on the hint you are reading, and on an upright phone 'Mouse wound 1 of 3' covers part of the spring dial, the most important number in the game.
EVIDENCE: Clock Case: /tmp/arcade/wi-1797965852061.jpg (2, 6). Boiler: /tmp/arcade/wi-1797965915686.jpg (5, 6). Upright phone: /tmp/arcade/wi-1797966211971.jpg (b).
FIX: hud.ts layout() moves toasts below the 'top' stack using that stack's own box, but the game's hint is absolutely positioned inside a box of size 0, so the engine sees nothing there. Measure what is really drawn (union of the children's rectangles) for g.hud.html items, let toasts avoid the corner stacks on narrow screens too, and warn when an html item has no size but visible children. Also offer g.hud.hint(text), a tutorial strip with its own place, so games stop building one.

6. [engine default] Big name banners cover the action while it is running. 'Marmalade' hides one of the three keys and the shelf below it for over two seconds while the first paw slam is already coming. 'RUN!' covers the jump line at the start of the chase.
EVIDENCE: /tmp/arcade/wi-1797966041258.jpg (1 to 3: she is hit under the banner), /tmp/arcade/wi-1797966137787.jpg (6, 7), /tmp/arcade/wi-1797965997494.jpg (3).
FIX: .ui-banner sits at 24% of the height with letters up to 104 units, whatever is going on. If the player has control, show the banner large for about 0.6 s, then shrink it to a strip at the top edge. Keep it off the hero and marked targets by using their screen positions. Document g.hud.banner(..., { hold: true }), which stops play while it shows, for boss entrances.

7. [engine bug] After a loss the title screen comes back grey and dark. The warm first impression is gone until another round is played.
EVIDENCE: Lose, choose Menu: /tmp/arcade/wi-1797966050613.jpg against the first start /tmp/arcade/wi-1797965593053.jpg. Measured on the title: saturation 0.53 and vignette 0.61, instead of about 1.08 and 0.26.
FIX: The game lowers g.render.pipeline.post while the spring runs out. When a scene changes, renderer.prepare() resets only flash and rush. Restore the whole post block from the look and the game's own settings in prepare(), as is done for sky and lights, and cover it with a test: change post in play, go to the title, compare.

8. [game code] The heroine is tiny: about 9% of the picture height in normal play, less in the boss room, about 35 pixels on a phone held sideways. Her fine animation, face and key are hardly seen outside the title.
EVIDENCE: /tmp/arcade/wi-1797966318786.jpg, boss room /tmp/arcade/wi-1797966013747.jpg, phone /tmp/arcade/wi-1797966165799.jpg.
FIX: The game wrote its own camera, 11.6 to 18 m tall for a 1.5 m toy, and only makes it 6% closer on wide phones. ./geco check should measure the controlled hero in the pictures it takes and warn below about 12% of the height on desktop and 15% on a phone. The 'side' camera should take `tall` (metres of view), rooms and zones, so that games use it and get a closer view on small screens by default.

9. [game code] The cat falls apart as a creature. When you stop at a post during the chase she hangs in the air beside the shelf with dangling legs. In the boss fight her paw is a banded orange tube that drops from the ceiling while she sits elsewhere with both arms at her sides.
EVIDENCE: Floating: /tmp/arcade/wi-1797966394215.jpg (caught2 to caught4). Paw: /tmp/arcade/wi-1797966013747.jpg (3 to 6, 11), /tmp/arcade/wi-1797966209019.jpg (8).
FIX: The creature is moved by hand with no ground under her, and the paw is a separate model. Give g.creature a reach(place, { limb, warn, seconds }) move that stretches her own arm to a point, with the ground mark and the hit built in, and document it in docs/creatures.md as the way to make giant foes. Let ./geco check flag creatures on screen whose feet touch nothing while they play a standing or running move.

10. [game code] Knock out the matchbox and the pile of books it carried stays hanging in the air.
EVIDENCE: The Workbench at about 80 m, after the first dash lesson: /tmp/arcade/wi-1797965710840.jpg (d1, d2).
FIX: courses.ts places the books as a fixed block above a breakable one. In ./geco check, remove each breakable thing once and report static things that then rest on nothing: 'books at [76, 6.6] float once matchbox is broken'. Add a line to docs/levels.md: what stands on something breakable needs a second support, or falls.

11. [game code] If she misses a turning gear she drops through the wheel, visible between the spokes, as if it were painted on glass.
EVIDENCE: Gears after the first matchbox: /tmp/arcade/wi-1797965710840.jpg (e).
FIX: The game's own physics treats a gear as a top edge only. The agent wrote about 350 lines of platform physics because the engine offers no side-on mover: docs/camera.md has one row for 'side' and docs/levels.md one word, 'platformer'. Ship a tested side-on kit: a hero locked to a plane with jump, double jump, glide, dash, wall and ledge moves, plus one-way, moving, turning, belt, crumbling and bouncing platforms whose bodies match what is seen. Passing in front of or behind a thing must be a choice made in the options.

12. [game code] The Paint box, the reward for all jewels, shows no paint. Every open coat has the same palette icon and every locked one the same gem, so there is nothing to want.
EVIDENCE: /tmp/arcade/wi-1797966060646.jpg (coats), /tmp/arcade/wi-1797966398986.jpg.
FIX: Menu items accept model: () => object and draw it turning in 3D, but docs/ui.md only shows a library name, and an own button on the title needs private parts (the game pushes into shell.items and reads shell.kept). Add a public menu.items and a ready wardrobe, for example menu: { skins: [{ id, label, model, need }] }, with live previews and saving. Show the function form in docs/ui.md, and warn when three or more cards of one menu share the same icon.

13. [engine default] The first hint shows W, A, S and D in a game that only goes left and right, and the touch stick has up and down arrows. Neither mentions that the arrow keys work.
EVIDENCE: /tmp/arcade/wi-1797966440734.jpg, /tmp/arcade/wi-1797966476958.jpg (play).
FIX: g.glyph('move') always draws all four keys and the stick always four arrows. Add controls: { move: 'sideways' }, set by itself with the 'side' camera: the glyph becomes A D or the left and right arrows, whichever was used last, the touch stick becomes a wide two-way pad, and How to play follows.

14. [game code] The clock, star time, jewels and cog count stand on the bare picture. Over bright windows, jars and passing cogs the small line cannot be read, and cogs in the world look like part of the display.
EVIDENCE: /tmp/arcade/wi-1797965802397.jpg (6, 10), /tmp/arcade/wi-1797965978075.jpg (2, 6), /tmp/arcade/wi-1797966275900.jpg (6: a saw behind the jewels).
FIX: g.hud.html puts raw HTML on the picture with no backing. Give html items the theme's plate by default, with plate: false to opt out, as the built-in counters should have. Let ./geco check measure text contrast in the HUD over several moments of play and name the worst item.

15. [engine default] Text breaks badly. Level cards read 'Not run yet · Star / time 0:48.0 · / Jewels 0/3' in tiny type, and hints leave one word alone on the last line ('cat.', 'spring.', 'quick.').
EVIDENCE: /tmp/arcade/wi-1797965604294.jpg, /tmp/arcade/wi-1797966239351.jpg (levels), /tmp/arcade/wi-1797966027696.jpg, /tmp/arcade/wi-1797965710840.jpg (m3).
FIX: Set text-wrap: balance on card texts, hints, toasts, banners and html items, and break first at ' · '. Give level items a facts field, such as { Best: '0:21.5', Star: '0:48', Jewels: '1/3' }, drawn as short rows, with best results filled in from what g.win was given.

16. [game code] In the boss room a wound key looks the same as an unwound one, so you cannot tell which of the three is left, and nothing points to it.
EVIDENCE: Two of three keys wound, all three look alike: /tmp/arcade/wi-1797966041258.jpg (4 to 6), /tmp/arcade/wi-1797966013747.jpg (7 to 10).
FIX: Let g.hud.goal take the things it is about: g.hud.goal('Wind the keys', { of: keys, done: (k) => k.data.wound }). The engine then marks the ones still open, points to them at the edge of the screen, dims finished ones and shows 2 / 3. Name it in docs/ui.md as the normal way to show objectives.

17. [engine default] The dash trail is a row of nearly solid golden copies, joined by fire when she is golden. It is brighter than she is and hides her, enemies and platform edges at the fastest moments.
EVIDENCE: /tmp/arcade/wi-1797966239351.jpg (p3), /tmp/arcade/wi-1797965997494.jpg (4, 8, 11), /tmp/arcade/wi-1797966211971.jpg (a).
FIX: g.ghost should start copies at about 35% strength, fade each older one further, draw them behind the hero, and cap the light added where copies overlap so that they never outshine their owner.

18. [game code] Star times ask for nothing. The recorded all-jewel runs that ship with the game finish in 21 to 29 s, while the stars are given at 48 to 58 s, so the time star comes almost by itself.
EVIDENCE: Results of the recorded runs: 0:21.5 against 0:48 (/tmp/arcade/wi-1797965829394.jpg), 0:21.3 against 0:55, 0:25.5 against 0:50, 0:28.9 against 0:58, 0:21.2 against 0:52. The author's reply says the times are estimates and nobody has played it.
FIX: Let ./geco play and the tests report the best time per level beside its star time, and warn when a star time is more than about 1.6 times the best known run. Add to docs/ui.md or GUIDE.md: set the time star at 1.3 to 1.5 times your best recorded run, and offer a harder medal above it.

19. [game code] The Workbench repeats itself. The same jars, bottles, leaning pencils and tool shadows pass for 280 metres with no landmark to say how far you have come.
EVIDENCE: All twelve pictures of the course: /tmp/arcade/wi-1797965802397.jpg.
FIX: The backdrop is scattered from one short list along the whole length. Offer a backdrop helper for side-on courses that takes sections, each with its own landmark, light and set of props, and never repeats a large prop within two screens. Let ./geco check take five pictures along a long course and warn when they look nearly the same.
