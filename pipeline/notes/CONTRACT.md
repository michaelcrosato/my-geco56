# How the engine is put together (for people and agents who work on the engine itself)

Geco is a 3D game engine whose users are AI agents, almost always Claude Opus. A game is one TypeScript file (or a few), built into ONE self-contained HTML file. Agents judge an engine by: how good the game looks, sounds and feels for how few tokens; how fast they learn it; and whether every mistake tells them how to fix it.

## Principles
1. **Great by default.** `g.world({ biome: 'meadow' })` or `g.character('knight', { control: true })` must look and feel finished with no options. Options change it; they never rescue it.
2. **One obvious way**, same words everywhere: `pos, rot, scale, size, r, h, color, mat, power, range, speed, seconds, at, on, tag, team, hp, name, label, icon, count, amount`. Seconds, metres, kilograms, radians. Yaw 0 looks along +Z. Y is up. Options objects, not long argument lists.
3. **Hard to misuse.** Every options object is an exported `interface XxxOptions` with a one-line JSDoc on every field (these become run-time checks AND the docs) and goes through `check(o, 'XxxOptions', 'g.thing')`. Unknown names go through `suggest`/`pickNamed`/`assets.need`. Every error says what, where and the fix: `fail(what, fix)`. Things that are legal but surely wrong call `warn(what, fix)`. Never fail silently, never let NaN through.
4. **Open underneath.** Return real objects with public three.js / Rapier / DOM handles. Features are plugins (`Plugin` in engine/game.ts); a game can replace any of them by name. No hidden globals.
5. **Deterministic rules.** Anything that affects play runs in `tick` / `update` at a fixed 60 steps per second, uses `g.rng` / `g.range` / `g.pick` and `g.time`, never `Date`, `performance.now`, `setTimeout`, frame time or DOM state. Anything for looks runs in `frame(dt)` and uses `fxRng`. Online play is lockstep: every machine runs the same steps from the same inputs, so a leak from frame code into the rules is a bug that breaks multiplayer.
6. **Works everywhere.** Phones (touch, small screens, notches, weak GPUs) and computers (windows of any size; keyboard and mouse, controllers). `g.render.quality` says what the device affords. Drawn with WebGPU; where a browser has none, `engine/gpu/webgl.ts` plays the same device with WebGL2. The code itself runs from Chrome 87, Safari 15, Firefox 100 on. No network, no eval, no workers from URLs. The page may be opened from file://.
7. **Budgets** on 'high' for a rich scene: under 250 draw calls, 1.5 M triangles, 4 ms of script per frame. On 'low': under 120 calls, 300 k triangles. No allocation in per-entity per-step code.

## Files
- `engine/game.ts` the Game class (`g`), scenes, loop, plugin hooks. `engine/core/*` errors, maths, time, entity, assets, save. `engine/gpu/*` the graphics card: `card.ts` (which one, and again after a loss), `gpu.ts` (one buffer for all things, bind groups, pipelines), `wgsl.ts` (#include, #if, values), `parts.ts` (the shader library: air, wind, sun, lamps, snow and rain …), `surface.ts` (the one shader of all built-in materials), `shader.ts` (hook, Shader), `pictures.ts`, `pack.ts` (textures packed by compute shaders), `shapes.ts`, `draw.ts`, `webgl.ts` (the stand-in). `engine/render/*` renderer, pipeline (shadows, HDR, AO, bloom, rays, focus, grade, in one recording), camera, materials, batching. `engine/physics/physics.ts` Rapier.
- `engine/play/*` hands that play for one person, with a person's buttons: `bot.ts` (errands, explore), `command.ts` (games of building), `shots.ts` (cameras of clips). `tools/pilot.js` is built on them, `engine/ui/attract.ts` plays the clips with them. A kit that knows good clips of itself offers them for games without a list: `g.attract.offer(() => [{ name, params, play }])`. In a clip `g.attract.now` is its name; it is a real round, not `g.demo`.
- One plugin per feature. It adds its methods to `g` in `install` and declares them with `declare module '../game' { interface Game { … } }`, each with a one-line JSDoc (the docs are generated from it). Options for `game({ … })` are added the same way to `interface GameConfig`.
- **When a round ends**: `engine/render/spent.ts` takes back every geometry, instanced mesh and drawn or computed texture that the next scene does not show. What is built once and kept may be sent again at any time; what lives in render targets is freed by whoever made it. An entity with something of its own to end has `_dispose()`. Notes about a player go into `p.data` under names that begin with `$`: they end with the round. `tests/rounds.test.mjs` plays every kit seven times: put new kits there.
- `engine/index.ts` exports the public API and registers plugins in order. Module authors: your plugin file already exists as a stub and is already registered. Do not edit index.ts, game.ts or another module's files; if you need a change there, say so in your report (small, clearly correct fixes to a file you depend on are allowed if nobody else is working on it: say which).
- `engine/needs/<module>.json` tells the build which library assets a feature needs: `{ "always": ["sfx:ui_click"], "words": { "meadow": ["model:tree_oak_1"] }, "icons": [] }`. A key in `words` is matched against every quoted word in the game's code. Keep `always` tiny.
- `./geco docs` prints every class, option list and type that can be reached from `g` (`tools/gen-schemas.mjs` walks the types; parts no game should see are listed in `INNER` there). Members without a comment appear by name and type only. Words people use for a thing go into `ALIKE` in `tools/docs.mjs`, their questions into `tests/docs-command.test.mjs`; the claims of `docs/engine.md` are tried in `tests/engine-page.test.mjs`.
- `docs/<topic>.md` what a game author reads with `./geco docs <topic>`: under 900 words, starts with the one-liner that covers most uses, then a table or short list of what exists, then two or three complete examples that are correct and look good, then pitfalls. Write for an expert who has never seen the engine: no marketing, no repetition of what the option docs already say.
- `examples/<name>/main.ts` small games or scenes that show a feature. They are also tests.
- `tests/<module>.test.mjs` node:test files. `import { play } from './harness.mjs'` runs a snippet of game code in the real browser. A test that looks at pixels must say so: `play(code, { sees: true, page: { width: 480, height: 270 } })`. Where there is no graphics card, all others get a WebGPU that takes every call and draws nothing (`tools/blind.js`): the rules, hooks, draw calls and triangles are the same there, but pictures and what is read back are black; their shaders are checked by a translator all the same (`tools/wgsl.mjs`). `tests/draw.test.mjs` really draws a little of everything on every machine and hears what the browser complains about: add new kinds of things to it. Wait for what you need (`waitForFunction`, a number of steps), never for a fixed time: `patience(ms)` gives slow machines longer.

## Tools while working
- `./geco shot <example> --at 0,2,5 [--device phone|portrait|tablet] [--quality low] [--eval "js expression"]` builds, runs that many seconds of game time and saves PNGs in `examples/<name>/dist/shots/`. LOOK at them with the Read tool, critically, as an art director would, and iterate until they are beautiful. Several people share this machine's GPU and CPU: keep runs short.
- `npm test` (or `./geco test --engine`, on a machine without npm) runs everything, `npm test -- sky fx` some groups, `--log` shows all they say. `GECO_GPU=software npm test` shows what a machine without a graphics card sees, `taskset -c 0-3` in front of it what a small one takes. `GECO_BROWSER=/usr/bin/google-chrome` tries another browser: Chrome and the headless shell of Playwright are not alike in everything.
- `node tools/rules.mjs` walks from everything that runs in steps to what no rule may look at: camera, `g.render.quality`, screen, clocks, the page, things as they are drawn (`tests/rules.test.mjs`). In a rule use `p.input.yaw`, `pitch` and `view`, `e.pos`, and `e._true()` before measuring a model. What a device keeps for itself while the page is open goes into `visit(g)` (core/save.ts), not into `g.session`. `./geco net <game>` finds the same while a game runs.
- `npm run gen` after changing any Options interface or public JSDoc (writes engine/generated). `npx tsc -p tsconfig.json` type-checks everything.
- Problems reported by the game are printed by the tools with file and line.
- three.js r188 for scene tree, maths, geometries and material classes (never its renderers), Rapier 0.21, TypeScript 7, esbuild. No new dependencies without saying why.

## The tools that play
- What runs in the page: `tools/pilot.js` (`t`), `hands.js` (real devices: `session.mjs` moves the browser's keyboard, mouse and fingers through `__gecoHand`, controllers are made in the page), `through.js` (`t.menus`, the way through every menu), `critic.js` (what `check` notes while it plays). `critic.mjs` makes sentences of that. All time passes through `window.__gecoRun(seconds)`: steps as fast as they go, or real time with `--real`.
- What a player would complain about belongs into the critic, if it can be known for sure. A new note gets a fact in `critic.js`, a sentence with its remedy in `critic.mjs`, and two lines in `tests/notes.test.mjs`: one game that deserves it, one like it that does not. Then `./geco check` on every example: a note that is wrong anywhere stays out.
- A kit with an action, a sound or an event of its own needs nothing here: what the engine asks for (`input.pressed('…')`) and sends is found by itself.

## The renderer
- Shaders are WGSL only. Nothing else in the engine calls WebGL. Everything a shader needs per thing lies in `Obj` (parts.ts); lamps are found by cells, so their number never changes a shader; depth runs from 1 near to 0 far (`behindDepth` gives metres); all passes of a view go into one recording, so a buffer that is written twice within it shows its last value in all of them.
- What only the card has (sheets, compute buffers) must come back after a loss: give a sheet `again`, or put it into the plugin's `card(g)`.
- Compute, storage buffers and indirect draws are fine where `g.render.gpu.card.kind === 'webgpu'`; without them the same thing must still be drawn, plainer.
- In play a shader is translated in the background and its thing appears when it is there: whatever may show up later in a scene should be in it from the start. `g.render.info.late` names those that were not.

## The page and how it starts
- One file, in the order in which it is needed (`tools/build.mjs`, `tools/page.mjs`): head · `#geco` with the loading screen · its program · list of assets · code · fonts, models, pictures · sounds · `page/end.html`. Small scripts in between tell `__gecoLoad.got(bytes)` how much is here. The engine runs while the rest is still arriving, and a game begins before its sounds have come: get a part with `await g.assets.bytes(kind, name)`, never by looking for its element. For the tools (`hold`) everything is there first.
- The first page is a program of its own (`engine/core/first.ts` and `first.css`, words in `words.ts`): it runs in browsers in which the engine does not, so nothing of the engine may be imported there. `Board` (`board.ts`) shows steps, words and percent on whatever has `data-load`, there and between two scenes. While a scene is built the page stands still: what has to move then must be an animation of `transform` or `opacity` that the browser had drawn once before.
- Whoever wants something in the head uses `Head` (`add`, `meta`, `first`): the later of two tags of one name takes the place of the earlier. What a game says in `game({ … })` is known to the build from `readConfig(entry)` in `tools/config.mjs`, which runs its files with stand-ins for all they import; `plain(value)` gives what can be written down.
- `tools/parts.mjs` knows why each asset is packed and what nobody ever used: commands leave a list of it in `.cache/used`. A new method of `g` goes into `engine/needs/physics.json`: under `air` if it never makes anything solid.

## Style
Compact, readable TypeScript in the style of the existing files: 2 spaces, no semicolons, single quotes, short names, comments only where the code cannot say it. No dead code, no TODOs, no placeholder features. Public JSDoc in plain words.
Do not commit; the integrator commits.

## Assets
`assets/catalog/<source>.json`: `{ "sources": { "<pack>": { "name", "author", "licence", "url" } }, "rigs": {…}, "assets": { "<kind>:<name>": AssetMeta } }`. `AssetMeta` is in engine/core/assets.ts. Kinds: model, clip, texture, material, hdri, sfx, music, ambience, font, flipbook, data. Names are lower_snake_case, unique within a kind, noun first then variant: `tree_oak_1`, `wall_stone_door`, `sword_iron`, `door_open_wood` (sfx). Files live under `assets/<kind>s/…` and are already optimised.
- Models: GLB, metres, +Y up, front faces +Z, origin where it touches the ground (modular pieces keep their snapping origin). No images inside: materials carry `extras.map/normalMap/ormMap/emissiveMap` naming `texture:` assets, and the meta lists them in `needs`. Meshopt compression + quantisation. Simplified versions as extra mesh nodes `<node>_lod1`, `<node>_lod2`.
- Meta: `size [w,h,d]`, `tris`, `col` (`box`, `cylinder`, `hull`, `mesh`, `trunk`, `none`), `type`, `style` (`hero` = painterly realistic proportions, `toy` = chunky), `tags`, `parts` (movable nodes), `rig`, `clips`.
- Clips: one GLB per move and skeleton family, `clip:<rig>/<name>`. `rigs.<rig>` = `{ base: ["idle", "walk", …], moves: { "<shared move name>": "<clip name>" } }`, so `play('attack')` works on every human skeleton.
- Materials: `texture:<name>/color`, `/normal`, `/orm` (R occlusion, G roughness, B metal) + `material:<name>` meta with `needs`, `tile` (metres per repeat), `metal`, `tags`.
- Sounds: MP3, trimmed, levelled. Music: MP3 with `loopStart`/`loopEnd`.

### Style families and names
- `hero`: painterly, realistic proportions, metre scale (Quaternius MegaKits, universal characters). Plain names: `tree_oak_1`, `barrel`, `ranger_f`.
- `toy`: chunky and round (KayKit, Kenney). Prefix `toy_`: `toy_tree_1`, `toy_knight`.
- `low`: simple flat-coloured low poly (older Quaternius packs). Prefix `low_`. Mixes with toy.
- `real`: photo-scanned (Poly Haven). Prefix `real_`.

### Shared move names (every human skeleton maps as many as it can in `rigs.<rig>.moves`)
idle idle_alert walk run sprint back strafe_left strafe_right crouch crouch_walk crawl jump fall land roll dodge slide climb climb_up swim swim_idle push carry ·
attack attack2 attack3 heavy spin stab punch punch2 kick block block_hit parry dash_attack throw · aim shoot reload rifle_aim rifle_shoot rifle_reload bow_aim bow_draw bow_shoot cast cast_big cast_loop summon ·
hit hit_big knockdown get_up stun die die2 · talk wave yes no cheer clap dance dance2 sit sit_idle stand_up sleep drink eat point salute bow laugh cry think angry scared phone guard lean ·
interact pickup chop mine dig hammer fish_cast fish_idle fish_reel water plant harvest work push_button drive · zombie_idle zombie_walk zombie_attack roar

### Interface variables (set on #geco by the ui module, used by everything drawn in HTML)
`--g-ink` text, `--g-paper` panel, `--g-line` borders, `--g-accent`, `--g-accent-ink` text on accent, `--g-good`, `--g-warn`, `--g-bad`, `--g-font`, `--g-title` (font), `--g-round` (radius), `--g-u` (one interface unit in px: about 1 on a laptop, grows with the window, larger on phones), `--g-top/right/bottom/left` (safe areas). Icons: `iconSvg(g, name)` from engine/ui/icons.ts.
Every class name of the engine begins with `ui-` or `geco-`, also small ones such as `ui-on` (`cls(word)` in engine/ui/ui.ts makes one of a word): a game's own HTML and ours never hit each other. Rules for plain elements stand in `:where(.ui-root)`, so that any class of a game wins. `tests/classes.test.mjs` reads all of them.

### Screens and rows (engine/ui/rows.ts, shell.ts, nav.ts)
- Every screen of sliders, choices, switches, buttons, keys and words is a list of `RowOptions`; `rowsOf(g, list, where)` checks it and writes the short forms out. `g.ui.sheet` opens one, the settings, the pause menu and the rules in the lobby are made of the same.
- A part of the engine adds to the settings with `g.ui.shell.more.push(row)` (its `group` is `game`, `sound`, `controls`, `picture` or a heading of its own) and to the pause menu with `g.ui.shell.halts.push({ ...row, order })`: Resume 0, Restart 10, the game's own 20, How to play 30, Settings 40, Quit 90. What `run` opens lies over the menu it was chosen in.
- What a button of a game runs goes through `shell.within(fn)`: on the title and in the pause menu it has the real save, and is at work until the last screen it opened has gone.
- A screen of another kind is a `Layer` given to `ui.nav.open`: `el`, `back`, `press`; `redraw` writes it anew when the words change (`g.ui.redraw()`), `own` ones lie over the pause menu, `player` ones in that player's part.
- `ui.swipes.note(el, away)` lets a finger send something away.
- Events: `pause` with the player who asked, also with `menu: false`; `unpause`; `option` (id, value) from a game's rows and rules, `setting` (name, value) from ours.

### Numbers, tools and what counts (engine/core/tune.ts, ui/dev.ts)
- `tuning` holds every number of `tune()`; a number is read through `tuning.value`, so `tuning.lend({ … })` puts the numbers of somebody else in place of this machine's, and `lend({})` those of the source. Online the host's differing numbers travel with every scene (`net.share`) and single changes as the event `$tune`, on the same step for all.
- **Whatever counts for others calls `g.dev.fair(true)`** before its scene begins and `g.dev.fair(false)` when it is over: numbers of the source, no tool, no page. A list of records asks `g.dev.touched`; the engine's own (`$won`, `$best`) do so in `shell.end`.
- `g.dev.places.push(() => [{ label, go }])` adds what can be begun to *Go to*: challenges, tracks, songs.
- `g.haste` is the speed of the tools, beside `g.speed` (the game's) and `g.hurry`; `g.work` the milliseconds of script of the last picture.
- A screen beside the running game: `ui.nav.share(layer, true)`. It then hears only arrows, Enter, Escape, Page Up and Down and Backspace, or the direction pad, Start and Select of a controller; all else stays with the game. `list({ free: true })` neither stops the game nor lets it go: whoever opens it says so with `ui.hold()`.
- Something that lies at the top edge above everything else says how high it is: `ui.inset = 20; ui.measure()`.

### Challenges (engine/kit/challenge.ts, challenge/table.ts, challenge/screen.ts, tools/dares.mjs)
- **A scene whose params name a challenge is that challenge**, whoever sends it there: `g._enter` asks `challenges.enters` first. So a card, "Again", a script, a clip, `--params` and the order that travels to the other machines of a session are all the same thing. Through a door (`g.go` in a rule) it goes along as `params.$challenge`.
- While somebody reads the cue, or waits for a round to begin, the world stands: for `g._still` steps only `net`, `challenge` and `input` tick, no timer, dice or body moves, and the scene begins at time 0. Online every machine waits the same number of steps.
- A kit that decides a round tells a challenge at once, before any show: `if (g.challenge) { g.win(); return }`. It also leaves out its opening and its countdown. `shell.end` hands `g.win` and `g.lose` to `challenges.ends`.
- The save is lent (`REACHED` in core/save.ts says what is somebody's play and what the device's setting), `g.dev.fair` is on, `shell.cast(people, bots)` seats exactly those who belong to it, `ui.waits()` is false.
- `challenge/table.ts` knows neither page nor picture: tools bundle it alone (`tableOf`, `VERBS`, `SPANS`; the words are those of 52in1). `new Challenges` reads it, and the build reads the same list with `readConfig`.
- **From outside** (52in1): `await g.challenges.stage({ id, seed, done })`, before the first scene in place of the title or at any time, sets one up without cue, panel and record, and ends when it stands; `go()` starts its clock, `stop()` calls time, `done(result)` comes once and always. `g.challenge.score` is how far they are.

### Controllers (engine/input/gamepad.ts, pads.ts, dualsense.ts, core/hub.ts)
- `PAD` numbers the buttons as the Gamepad API does; after the sixteen that all have come those of a DualSense (`PAD_EXTRAS`). Swipes and shaking are made into buttons by `Extras.feed`, so rules see them through actions like any other.
- A `Link` is one way to a DualSense: `HidLink` (WebHID, reports by `encode` and `decode`) or `HubLink` (52in1). `Extras` finds out which belongs to which gamepad, and tells it every frame what light and triggers should be; only changes are sent.
- In 52in1 nothing opens a device or asks for the microphone, and `gyro` and `accel` are read only where something needs them, for from then on the hub leaves the stick alone. `hubSettings()` is all there is of it for other parts; the mixer multiplies its volumes in.
- `devices.signs(pad)` says whose signs to draw; nothing reads `pad.family` for that.
