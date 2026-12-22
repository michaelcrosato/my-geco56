

##### read:squadron

1. [docs gap] 75% of all tokens were sent after the game already ran, every call carrying 390k-520k of finished work
EVIDENCE: Step 87 (call 32 of 75) is the first complete build that runs. The 43 calls after it sent 19.5M of 26.0M; calls 44-75 alone sent 15.0M, 470k each on average. The Task tool was available and never used. GUIDE.md now says every call resends the conversation, but its only remedy is bundling.
FIX: GUIDE 'How to work': once the first check says 'All good', give each polish round to a fresh helper agent (or a new conversation) with the game folder and ten lines of notes. Add `./geco brief <game>`: files with exports and sizes, scenes and params, controls, tests with last result, and the notes file, in under 2,000 tokens, so the helper need not read everything.
COST: 32 calls, 15.0M tokens. Estimate with a helper starting near 25k: 4-5M, so about 10M saved.

2. [docs gap] 184,000 characters of engine source read, because the docs do not answer the questions of a game that goes its own way
EVIDENCE: 16 commands despite 'Do not read engine/'. Questions:
- How far does the camera see, what lights space, how is the picture made: 14, 16, 17, 20, 26, 27, 33 (80k characters).
- Mouse, touch and pad steering with a camera of its own: 30, 31, 33 (31k).
- What g.model produces and how to put an own material on it: 28, 42 (26k).
- How to run many scripted flights: 31, 33, 98 (17k).
- Interface units, CSS classes, blur, fonts: 40, 42, 78, 139, 145 (16k).
- Own files and sounds: 39, 42, 44 (11k).
Today `./geco docs` still says 'Nothing about': view distance, draw distance, far plane, skybox, cubemap, environment map, pointer lock, vertex colors, load json, missile.
FIX: Add about 25 lines to /home/micha/dev/my-geco56/docs/engine.md, one question and one line each:
- `g.camera.three.near = 1; g.camera.three.far = 14000` (default 0.1 to 1200).
- Own camera with steering: `g.camera.follow(point, { mode: 'free', turn: true, pitchLimits: [-1e6, 1e6] })`, read `g.input.look`, move `g.camera.three` in g.frame.
- `g.model(fn).copy()` has attributes `color` and `gMat` (roughness, metal, glow); call the old onBeforeCompile first.
- `g.render.setEnvironment`, `sun`, `sunPower`.
- `g.assets.texture`, `json`, `bytes`.
- Theme CSS classes and the unit `u`.
Let the docs search accept synonyms and partial matches.
COST: 93k tokens of context, 6.0M sent (23% of the run).

3. [tool friction] `./geco play` hides type errors: one missing semicolon took seven calls
EVIDENCE: A line starting with `(window as any).RD = this` after a line without a semicolon was joined to it. 'The script stopped: TypeError: Cannot read properties of undefined (reading 'stage')' at 90 and 95, then chased at 99, 101, 103, 105, 107, 110, 112; explained at 114. Reproduced: the engine's own typecheck reports it in 0.4 s ('missions.ts:23:381 This expression is not callable. Type 'void' has no call signatures.'), but only `check` runs it. Still so today for play, shot, test and build. The message also gives no line of the script.
FIX: /home/micha/dev/my-geco56/tools/cli.mjs: run typecheck(game) beside buildGame in play, shot and test, and print the first three errors before anything else. For a stopped script print its line number and text, and the game line through the source map.
COST: 7 calls (36-42), 2.85M tokens (11%).

4. [missing feature] No flying combat: it wrote pilot, guns, lock-on, enemy minds, wingmen and cockpit display itself
EVIDENCE: sim.ts, pilot.ts, foes.ts, hud.ts, bot.ts (81, 83, 85, 95), after reading g.vehicle (8) and flying the ship in a spike (21, 23).
- The ship 'kills the drift' (engine/kit/vehicle.ts:510), ignores the drift action and has no roll; drifting was the game's idea.
- Vehicles have no guns, lock-on or lead mark.
- Today: `g.vehicle('ship', { brain: 'flyer' })` is accepted and silently ignored (e.brain undefined, three ships stood still for 15 s). With g.brain() afterwards one moved at 5 m/s.
- Today: every g.shoot shot is an entity and a draw call; 360 shots a second gave 524 draw calls and 5.7 ms per step.
FIX: - Ship and plane: hold drift to keep the velocity while the nose turns; a roll action.
- `v.arm('pulse' | {...})` with fire, next and lock-on missiles; HUD brackets, lead dot, edge arrows.
- Minds that really fly: fighter, bomber, sniper, drone, wingman.
- Draw shots without a model instanced.
- Honour `brain` on g.vehicle, or warn.
- A docs page 'flying'.
COST: 96.7k characters = about 54k of the 248k output tokens, 2.4M sent, plus most of the bot runs.

5. [tool friction] The script runner is too narrow, so it built seven runners of its own
EVIDENCE: - fly.mjs (99, used in 17 commands): missions x seeds x skill x difficulty in parallel, one line each.
- looks.mjs (134): every menu on every device.
- cards.mjs (147): clean pictures for the level cards.
- live.mjs, live2.mjs, live3.mjs (162, 202, 211): real mouse, touch and pad in real time.
- final.mjs (214): opens offline, no network requests.
It had to read tools/browser, cli and session first (31, 33, 98, 101). `--scene --seed --quality --params` exist, but neither `./geco help` nor the docs name them.
FIX: - play: `--each '[{"level":1},{"level":2}]' --seeds 1,2,3 --device desktop,phone`, in parallel, one line and labelled shots per run, `t.arg` in the script.
- `t.picture('card_1', { size: [512, 288] })` without HUD into the game's assets, or `image: 'auto'` for level cards.
- `--live` with t.key, t.mouse, t.touch, t.pad.
- build prints 'opened offline: ready in 1.7 s, 0 requests'.
- Document the existing flags.
COST: 24k characters written (13k tokens), 17k characters of tool source (0.5M sent), about 3 calls: roughly 1.8M.

6. [docs gap] Reading a picture in a call of its own resends the whole conversation
EVIDENCE: Five calls contain nothing but Read of a picture: 37, 75, 117, 121, 182. In 16 other calls it sent the command and the Read in one message (90-92 and from 130 on) and the order held. Once the sheet command had failed and it saw the old picture (179-181). GUIDE.md does not mention the trick.
FIX: GUIDE: 'Send the command and the Read of its picture in one message; they run in order.' Repeat it after the printed path in play, shot, check and look. Delete the old picture before a run, so a failure cannot show a stale one.
COST: 5 calls, 1.78M tokens (7%).

7. [engine bug] On a phone no cutscene can be skipped
EVIDENCE: 202 'phone skip ... held true, film true'; test fails at 206; it reads engine/kit/story.ts at 208; 211: desktop released, phone still held. It added its own pointer listeners (214), for which check then scolds it. Reproduced today: finger held 1.6 s, still filming; key held, skipped. docs/story.md promises 'holding any button'. Skipping runs time 14 times faster, which a test in game time cannot see (210).
FIX: /home/micha/dev/my-geco56/engine/kit/story.ts line 35: count any finger on the screen as a held button, and make the 'Hold to skip' label itself a button. Add a phone test. Say in docs/story.md that skipping runs the scene at 14x.
COST: About 3 calls, 1.5M tokens. Affects every game with a cutscene.

8. [weak look] Outer space looks dim and always the same, and an own painted sky cannot be used
EVIDENCE: After the spike picture (23) it painted five nebulae offline (35), wrote its own sky dome with black hole and giant star (51) and tuned them (53-57). Rendered today with six tints: same cloud in the lower left corner, most of the frame near black; '#ff4020' turns olive, '#ffb040' green-yellow. `hdri` accepts only library names that carry light data.
FIX: - Space options: two or three gas colours that keep their hue, density, glow, dust lanes over the whole sphere, star { size, color, yaw, pitch }, hole { yaw, pitch }, seed; plus four or five named skies.
- `g.sky({ picture: 'my_sky' })` for a panorama or six faces, also used as light and haze.
COST: About 22k characters of own shaders (12k tokens, 0.7M sent), plus 42k characters of the sky source counted above.

9. [tool friction] The docs tool hides classes behind topic pages and fails on natural names
EVIDENCE: `docs Ui` (10 and 40), `Audio` (28), `Assets` and `Fx` (39) printed the topic page again, 22k characters in all. It then opened assets.ts, themes.ts and shell.ts (40, 42). The class entries exist in api.json (Ui 15, Audio 13, Assets 6) but cannot be reached. Still so today, also for Sky, Physics and Match. Today `g.hud.marker` and `g.render.toScreen` give 'Nothing about'; so do QualitySettings, AudioEngine, FxRecipe, ThemeName (27, 28, 39, 40), with no 'did you mean'. Output above 30,000 characters is cut to a 2 KB preview (17; the crawler run lost eight topics that way at step 4).
FIX: /home/micha/dev/my-geco56/tools/docs.mjs: lower-case name = page, capitalised = class; resolve g.part.method through the part's class; list members for g.hud, g.ui, g.assets; suggest the closest name; print union types. GUIDE: about six topics per command, several commands in one message.
COST: 9.4k tokens repeated (0.62M sent) plus 0.55M for the source it opened next: 1.2M.

10. [engine bug] Theme fonts are never packed, and other words pack sounds nobody plays
EVIDENCE: Fallback lettering seen at 123 and 135; 'The title font still isn't loading' (144), debugged at 145, fixed at 147 with assets: ['michroma']. Cause: tools/names.mjs has `title: none` and `base: EITHER`. Tested today: `theme: { title: 'bangers' }`, the example in docs/ui.md, and `theme: { base: 'scifi' }` both pack only outfit, with no warning. The other way round, 'lava' (a planet), 'mine', 'harbour', 'station', 'fan' packed eight ambiences (1.3 MB) that never play, and `assets: ['sky_*']` meant for its own files pulled in library skies (51, 53).
FIX: names.mjs: title -> font; base -> needs as well as surfaces; ambiences only from g.ambience and the ambience option. Report a theme font that is not in the file. docs/assets.md: everything in the game's assets folder is packed, do not list it.
COST: About 2 calls, 0.9M tokens. Wrong title lettering in any game that follows the docs example.

11. [docs gap] Nothing says that +X is on the LEFT of the usual camera
EVIDENCE: Title ships placed at +x (147) landed behind the logo. 150: 'The camera's +X runs left on screen, so the title ships need mirroring and Juno and Brick swap wings, with banking and rolls inverted'; patched at 151. Tested today: a box at x = +5 is drawn at 0.33 of the width. GUIDE says only 'yaw 0 looks along +Z'.
FIX: GUIDE, 'Places': 'Looking along +Z, +X is to the LEFT and right is -X; yaw grows to the left.' Repeat it in docs/camera.md.
COST: About 1.5 calls, 0.7M tokens; mirrored scenes in other games.

12. [weak look] Theme colours do not reach the panels, and menus blur away the scene behind them
EVIDENCE: 137: 'the menus are blue against a red game' and 'the hangar is hidden behind too much blur'. It read themes.ts (42) and wrote SKIN_CSS (141). Rendered today: scifi with accent #ff5a2e and dark red paper still has teal buttons, blue cards and light blue letters; engine/ui/themes.ts line 526 ff. has fixed colours, style.ts line 28 a 9u blur.
FIX: Derive button, card, panel, line and letter colours from accent, paper and ink, and check every theme for fixed colours. `g.menu({ veil: 0..1 })`, light by default with `live: true`.
COST: About 0.5M tokens; better menus in every recoloured game.

13. [missing feature] The engine's hull builder is not offered in g.model
EVIDENCE: models.ts (49) starts with its own loft() ('skins a body through cross-sections'), used 24 times, plus wing (15) and pipe (31) helpers. engine/kit/garage/bodyshop.ts has a better loft(slices, { cap, arc, part }), used 71 times for the engine's own vehicles, but Maker lacks it.
FIX: Add `m.loft([{ z, w, h, y, n }, ...], { cap })` to Maker in engine/render/sculpt.ts, with a ship or boat example in docs/models.md, and a flat `m.wing(outline, thick)`.
COST: Few tokens; a strong lever for own ships, boats, cars, fish and weapons.

14. [missing feature] Distant sounds stay silent whatever `range` says
EVIDENCE: 192-198: explosion_big was heard at 0.15; raising range from 900 to 3200 changed nothing, so it dropped `at` and set the volume by hand. engine/audio/mixer.ts `fall`: loudness is about near / distance, and range only cuts it off; at 100 m with a near radius of 5 m it is 0.06 even with range 3200.
FIX: Let the near radius grow with range (for example range / 12), or add a `near` option, and say so in SfxOptions.
COST: Parts of 3 calls, about 0.5M tokens.

15. [tool friction] Scripts do not wait for scenes that load their own data
EVIDENCE: 53 'Cannot read properties of undefined (reading 'ship')', 55 'no V 246'; solved at 57 by adding a 900 ms real-time wait to its scripts. Tested today: a scene awaiting createImageBitmap and 300 ms is still unfinished after t.wait(10), because game time runs faster than real time.
FIX: tools/pilot.js start(): if the scene returned a promise, give it up to a second of real time before going on; or state the workaround in docs/testing.md.
COST: 2 calls, 0.53M tokens.

16. [engine bug] The engine's own flying controls use Ctrl, which with W closes the browser tab
EVIDENCE: Step 21 and today: vehicleControls('ship') and ('heli') bind down to ControlLeft, ('plane') binds brake to it, and all three trigger the engine's own warning 'Ctrl + W closes the browser tab'. W is the forward stick.
FIX: engine/kit/vehicle.ts, vehicleControls: down on KeyC, plane brake on KeyX; drop ControlLeft. Add a test that no preset causes a warning.
COST: Almost no tokens; costs a player the game.

17. [tool friction] Small frictions
EVIDENCE: - `./geco new` leaves the starter's test, so the first check of a new game fails with 'the beacon can be lit' (51).
- The note about own listeners points to 'line 468 of the code', counted over all files joined, without a file name (214).
- g.tween has `step`, but it guessed `update` (124).
FIX: Write a neutral first test in `new`. Give file:line in these notes. Accept `update` and `onUpdate` as names for `step`.
COST: Under one call in this run.

18. [misleading guide] The notes overrate pictures: text output is what fills the context
EVIDENCE: Fit over the three t1 runs: a picture costs width x height / 750 tokens (factor 1.03-1.04), 1.5k-2.1k each. tools/sheet.mjs says one token per 330 pixels, STATUS.md 'about 4k each, the largest part'. Share of tokens sent: pictures 6% here, 9% platformer, 13% crawler; command output, docs and source 47%, 38%, 44%. It rebuilt 2000 px sheets with ffmpeg because it needed 'to judge it at full size' (119, 120, 170, 194).
FIX: Correct both notes. Do not shrink sheets further; put the effort into docs, source reading and command output.
COST: None directly; it sets the order of work.

19. [performance] Already fixed since this run (checked)
EVIDENCE: 57-74: ring triangles (600k for one gate) and crease shading (16.3 s for all ships) hung a run and led to an offline bake (ao.mjs, 203 KB shade.ts). Today the same ships shade in 1.0 s, and endless scripts are stopped. Voices (22, 24, 46: its own Kokoro set-up, 97 lines) are on branch mod/voice.
FIX: Nothing more for shading. When merging voices, keep the radio case in mind: many short lines, speakers without a character, a face beside the text.
COST: Was 5 calls, 1.4M tokens.


##### read:crawler

1. [missing feature] No player for action games and no batch runner: the agent built its own bot and balancing loop
EVIDENCE: Step 95 writes /tmp/bot.js (5.6 KB: leaves red marks, fights, finds paths, uses things, plays whole floors), then patches it in 108, 111, 114, 117, 151, 159, 166, 188, 192. About 94 runs in 95, 108-117, 141-201, 241. t.fight and t.goTo were no use: the autopilot only reads brain.busy, so it ignores g.telegraph marks, and goTo does not fight on the way. The bot ignored bosses left in state 'wait', so every boss number from 95 to 176 was wrong. 179: 'I'll stop guessing and measure'. 181: 'my earlier numbers were wrong'.
FIX: 1) Autopilot.fight and the 'fighter' bot leave live telegraphs of other teams (t.has(pos)). goTo gets { fight: true }. 2) t.explore({ until, choose }): fights what it can reach, takes pickups, uses each g.use thing once, answers menus, visits the rooms of a level, goes to the exit, and stops with a reason when stuck. 3) ./geco play game --auto --seeds 1-8 --scene floor --params '{}' prints one line per seed (won, time, killed by, stuck at) and one per enemy type (seconds fought, damage each way). That table shows a boss taking 0 damage at once.
COST: 22 of 73 API calls, 8.1M of 20.9M tokens (39%). Estimated saving 4 to 5M.

2. [docs gap] Reading the docs is the largest single block of context, and the tool wastes part of it
EVIDENCE: Steps 2-11: 151k characters = 66k tokens (2.2 characters per token), sent again about 69 times. Step 4: eight topics plus 'docs g' made 33 KB; the agent's shell cuts at 30k and showed 2 KB, so 7 and 8 read it again. Step 5: one unknown word ('game') voided a list of 12 names; still so today. Steps 10-11: 'Nothing about' LevelRoom, MenuItem, TextOptions, MinimapOptions, which led to source reading in 25 and 31. Other runs guess PanelOptions, WinOptions, BannerOptions. The guide's advice to ask for several topics at once runs into the limit: levels combat ui characters ai creatures models testing is 30,746 characters today.
FIX: docs.mjs: answer every known name in a list and put 'no X, did you mean HudXOptions / XItemOptions' beside the rest; accept 'game' in lists. Stop at 28,000 characters on a topic border and print the command for the remainder. Print the shared EntityOptions once instead of under every maker. Halve 'docs g' (14.8k characters). In GUIDE.md give a reading list per kind of game with sizes, at most 25k characters.
COST: 4.6M tokens (22%) for docs, plus 1 lost call and 0.7M of follow-up source reading. Estimated saving 1.5 to 2M.

3. [tool friction] One script, one run, one sheet: the agent wrapped play, test and picture joining in its own scripts
EVIDENCE: Step 64 par.sh (copies the game, runs scripts in parallel with a time limit, trims logs) is used in 30 batches. Step 173 tests.sh does the same for tests. Python joins sheets in 84, 129, 131, 207, 232, 237. 55 pictures were read in 25 calls, often 3 to 5 single sheets at once (76-80, 145-148, 220-222, 226-228). Three hand-made scripts per device in 123, 135, 213: play takes one --device, only shot takes a list.
FIX: ./geco play game a.js b.js c.js --device desktop,phone,portrait: one build, pages in one browser, a pool sized to the machine, a time limit each, only log lines and errors printed, all shots on ONE labelled sheet. --out per process (added since) still gives one picture per script.
COST: Pictures: 92k tokens, 2.7M (13%); about 1.5M at today's sheet width. One sheet per round would save roughly another 0.7M and 5 calls (about 1.8M).

4. [engine bug] Scripted presses leak through menus and conversations, so tests show bugs that players never see
EVIDENCE: Steps 141 and 151: click('A Wrapped Gift'): 'no such button. Buttons on screen: none'. 158: 'the same press also selected the first item'. 149: 'pressing Use twice opened two loops'. Reproduced on HEAD 7dd4af1: t.use('shop') opens g.menu and picks item one in the same step; five t.press('interact') start five conversations. With real keys: one press leaves the menu open, and the talk starts once. The agent shipped solo() around its shop, camp and fire handlers and a 0.12 s delay for nothing.
FIX: engine/ui/nav.ts tick(): ignore the step in which the top layer was opened (tried in a copy: t.use then t.click works). engine/kit/combat.ts: no g.use while g.ui.busy, also for forced input, as real input already behaves.
COST: Part of 3 to 4 calls, about 1M tokens, and it hits every test of a shop or dialogue.

5. [engine bug] g.ghost() on any library character draws a black hole with a white glare
EVIDENCE: Steps 124, 125, 132 (blamed on the relic in 134), 216, 218 'black cut-out with a white halo', 220 (five variants tried), 224 'The ghost effect is broken', replaced by its own ribbons in 225. Still broken on HEAD for toy_, hero, low_ and toon_ people. docs/fx.md recommends exactly this call for dashes, and both platformer trials use it.
FIX: engine/fx/ghosts.ts copy(): it also copies the shadow-only body ('shade', layer 1), which has no normals, so normalize(0) gives NaN. Skip meshes without geometry.attributes.normal or not on layer 0. Tried in a copy: clean cyan after-images on all four kinds. Add a picture test with a character.
COST: About 4 calls, 1.5M tokens and 7 pictures; ugly in every game with a dash.

6. [engine bug] ./geco check sometimes hangs when the game does not start
EVIDENCE: Step 61: a wrong pad name; check printed the error and then sat until the agent's own 'timeout 100' (100 s). In 63 it builds its own runner 'with a time limit' and does not use check again until 204. On HEAD: 2 of 6 checks of such a game hung until killed, the others took 1.3 to 1.6 s.
FIX: tools/cli.mjs: visits still running after the first failure reopen a browser through openGame's retry. End with process.exit(process.exitCode ?? 0) after closeBrowser() (tried: 2.0 s), or start one visit first and the other three when it is ready. Drop the stray 'failed' lines.
COST: 100 s here, and the main tool avoided for 43 calls.

7. [docs gap] Engine source opened nine times: the questions the docs left open
EVIDENCE: 25, 31 (21k characters): fields of Dungeon, LevelRoom, Door, Lamp, Telegraph. 44, 51: does strike/shoot call hit when damage is 0, and before or after the harm. 45, 46: what the end panel's buttons do when a round ends in another scene. 51: pace, device, touch button, popup. 83, 95: why *words* vanish in toasts. 98, 103: order of hurt(). 198: kinds of level cells. 231, 237: starting the browser, what closes a dialogue. Answered now: g.dungeon returns, GoOptions, HudPopupOptions, TouchButtonOptions. Still missing on HEAD: LevelRoom.center, max, kind, cells; Door.close, auto, look; Lamp (gives 2.6k characters of unrelated hits); CellKind values; strike({ damage: 0 }) never calls hit.
FIX: gen-schemas: list public members without a comment too, and spell out unions such as CellKind. Lamp: pos, power, color, range. combat.md: 'hit runs only when harm was done; for your own damage rules use the incoming event', or call hit for 0 as well. ui.md: again restarts the same scene with the same params; next: { scene }.
COST: 27k tokens, 1.6M with re-sending (7.7%).

8. [engine bug] level.free() says yes behind the outer walls
EVIDENCE: Runs stuck in 114, 188, 192 ('no way to stairs', 'free here false'). 194: 'the engine counts the space past the walls as floor', so a teleport or leap throws the hero out of the level. Its safety net then jammed the bots (195, 197 'My new safety net is what's jamming them'), 198 and 201 repair it. Sampled on HEAD in four styles: 10 to 15% of all points called free lie on the outer side of wall cells.
FIX: Mark the far side of outer walls as solid in the level's space grid, so that free(), random() and nav agree. Add level.inside(p) and level.nearest(p, r) (closest standing place), and let steered characters that end up outside return to their last floor by themselves.
COST: 5 calls (58-62), about 2M tokens, shared with balancing.

9. [engine bug] In a conversation the E key does nothing, and a tap beside the box does nothing
EVIDENCE: Steps 233, 236: on the phone 'tapping the middle of the screen didn't dismiss the dialogue ... a stuck first line would lock out phone players'; two calls to find out that only the box counts. Tested on HEAD with real input: E opens the talk but never continues it; Enter, Space and F do; a click outside the box does not. The shipped game has the E fault and nobody noticed.
FIX: engine/ui/talk.ts: the layer ignores the menu move 'next', which is what E sends; add m === 'next' to the moves that read on (tried in a copy: works). Let a tap or click anywhere continue while a talk is on top. Say so in story.md.
COST: 2 calls, 0.9M tokens; a fault in every game with g.use + g.say.

10. [engine bug] Emphasised words in toasts are invisible in 9 of 16 looks
EVIDENCE: Pictures 76, 77, 91: '      In the dark, blows hurt more.' The word *Dim.* is missing. 83 and 95 search ui.ts and style.ts and override it with theme.css. Contrast measured on HEAD: 1.0 to 1.6 in natural, toon, candy, diorama, dusty, frost, dream, clay; unreadable in storybook too.
FIX: engine/ui/style.ts: .ui-toast{--em:var(--g-strong)}; tried in a copy: 3.5 or better in all looks. Let the check's audit report text with contrast under 2.5.
COST: About 0.3M tokens; quality of most games.

11. [weak look] From above, front walls swallow a strip of floor with the enemies and warnings on it
EVIDENCE: 33: 'the tall front walls block the view'; 34-37 compare styles, wall heights and cameras. Pictures 76, 77, 132, 208: a black band of 15 to 20% of the screen, marks cut off, the next room showing. On HEAD the hero now shows through; enemies and telegraphs still do not.
FIX: g.level and g.dungeon under a 'top' or 'iso' camera: draw walls on the camera's side only 0.4 m high (option cut: true by default there), draw telegraphs over walls, and fade rooms the player is not in.
COST: 3 to 4 calls, about 0.7M tokens; the look of every crawler.

12. [tool friction] The icon search given in the docs finds no icons
EVIDENCE: ui.md says './geco find icon boat'. Step 40 follows it for 39 words with --kind icon: all empty. 44: 'nothing for bell bone'. 46, 50, 59 use Python over assets/icons.json instead (46 printed 14k characters). On HEAD 'find icon boat' lists sounds and a ship, no icon, and 'find icon moth --kind icon' finds nothing.
FIX: cli.mjs find: a leading word icon, sound or model sets --kind, as font and music already do. The new comma list is good; show it in ui.md: ./geco find --kind icon bell, bone, candle.
COST: 2 calls and 7k tokens of output, about 0.7M.

13. [missing feature] No way to film a boss entrance
EVIDENCE: Pictures 76 and 216: the camera shows a wall and the top of a helmet. 72, 219 (ceiling: false leaves beams and an open blue sky, picture 221), 225, 231 move the shot by hand. The result films the boss from the ceiling (picture 227).
FIX: g.camera.portrait(entity, { seconds, side }): finds a free place in front of the face, sizes the shot to the body, hides ceilings and walls between. ceiling: false should also drop the beams and keep the indoor sky. Warn when camera.shot starts or ends inside something solid.
COST: 3 to 4 calls, about 1.3M tokens.

14. [missing feature] Marked, stoppable attacks exist only for bosses, and there are no status effects
EVIDENCE: foes.ts (24 KB) uses no brain at all. It rebuilds marks that vanish on stun, rush along a line until a wall, hop, landing place, bolt, limit of attackers. core.ts rebuilds burn, chill, freeze, stun with tint, effect and timing, scattered coins with a magnet, and fight rooms that lock until cleared (83: x.pen).
FIX: brain: { attacks: ['cone', 'charge', 'leap', { kind: 'ring', r: 6, hole: 2 }] } for any kind, each with its ground mark, cancelled by stun. e.afflict('burn' | 'freeze' | 'stun' | 'slow', { seconds, damage }). level.hold(room, until). g.loot(at, { coin: 12 }).
COST: Roughly 10 to 15k tokens of code, sent again 50 times: about 0.6M.

15. [tool friction] t.fight stands still before a wall, and g.path to a chest is null
EVIDENCE: 25: t.fight('enemy') waits 60 s, 'this never happened: beat Character "enemy"'. HEAD: the nearest enemy has no way to it, the hero stands 8.9 m away for the whole time, others could be reached. 95: first balance batch without a single relic, because g.path(hero, chest) is null although t.goTo(chest) arrives. 98 and 108 write front() around it.
FIX: fight and nearest-by-tag choose what can be reached; if nothing can, fail at once with the reason ('behind the locked door gold'). g.path to an entity ends beside it, as goTo does.
COST: 2 to 3 calls, about 0.7M, and it pushed the agent to write its own bot.

16. [missing feature] The shipped file cannot be tried with real keys, pad and touch
EVIDENCE: 232 writes a 3.7 KB browser script (offline, false gamepad, touch events, frame rate, network log) for game.html, 237 a variant. Scripted play cannot show the E key or tap faults.
FIX: ./geco try game.html: offline, from the title into play with real key, pad and touch events, continue the first dialogue, move, pause; reports errors, network requests, frames per second and start time on one sheet. eval/arcade.mjs has most of it.
COST: 2 calls, 0.9M tokens.

17. [tool friction] check only saw the camp
EVIDENCE: 204 and picture 210: random play opened a card menu and stayed in it from 6 s to 14 s; no floor, no fight. Two of three notes were false: 'Not found yet' and 'Enter Select' overlap only because the audit counts cards scrolled out of view. --scene and --params work in check but neither the help nor testing.md says so.
FIX: Random play leaves a menu after 2 s and uses the auto-player where there are enemies. Document check --scene floor --params '{"test":4}'. Audit: skip text clipped by a scrolling parent.
COST: The reason why check ran only twice; hard to put in tokens.

18. [weak look] Dusk dyes everything magenta
EVIDENCE: Picture 78: crimson ground in the autumn camp. 83-88 try four biome and hour pairs, and the agent leaves dusk for night. 89-95 try five settings of the final picture because storybook makes torch-lit rooms orange. HEAD: dusk is pink-red seen from above in natural, storybook and cinematic.
FIX: Sky preset dusk (and sunset): bluer, weaker ambient light, red only near the horizon. Storybook indoors: warmth near 0 and cool shadows, close to what the agent ended with (warmth -0.12, shadows [0.14, 0.22, 0.55], split 0.42).
COST: 3 to 4 calls, about 1M tokens.

19. [weak look] Timed subtitles cover the stick and buttons on phones
EVIDENCE: Pictures 124, 125: Nan's line lies over the stick, Weapon and Attack. Same on HEAD in both phone positions with g.say(who, text, { seconds }). The check did not report it.
FIX: On touch place .ui-sub above the touch controls or at the top, at most as wide as the gap between them. Audit subtitles against touchRects as well.
COST: Small in tokens; every game with radio lines or barks.

20. [performance] t.wait() draws a full picture every time
EVIDENCE: 185: eight runs at once hit the 45 s cap; 187: 'Eight parallel browsers starve each other'. Measured alone on HEAD: 300 x wait(0.1) takes 632 ms, one wait(30) 216 ms, until() 250 ms for the same 30 s of play. shot() draws by itself anyway.
FIX: pilot.js wait(): run(seconds, false). Limit parallel pages in the tool.
COST: One wasted batch (0.4M tokens); bots run about 2.5 times faster.

21. [tool friction] Small traps
EVIDENCE: 169: a test that imports the game's own file ends in a raw stack, 'they cannot import the engine itself'; same on HEAD. 72: g.prop('rock_flat') fails although world.md lists it (only g.scatter grows it). 151, 159, 161, 201: warning that g.sfx('hit') is called on every step, although the engine's hit effects play it and the counter never resets. 166, 173: '1 s of play in 17.5 s', because time restarts with each scene. HEAD: play | head -3 ends in a 20-line EPIPE stack.
FIX: Let tests import game files, with 'geco' resolved to the running engine. Error for grown plants: 'use g.scatter("rock_flat", { count: 1 })'. Count skipped sounds per second. Report total time played. Exit quietly on EPIPE.
COST: About 1.5 calls, 0.5M tokens.


##### read:platformer

1. [engine bug] Several plays at once, as the new guide asks, can break each other: build overwrites the HTML file in place
EVIDENCE: t1 steps 71-74: five looks ran one after another 'only because they share an output file', so the agent wrote look.sh and play.sh, which copy the game to games/_wu* (steps 74, 82). --out has since fixed the picture path, but not the shared dist/<game>.html. Measured on the current engine: 6 plays at once, 5 rounds: 6 of 30 fail after 120 s with 'no start: page.waitForFunction: Timeout 120000ms exceeded' and the misleading 'The game did not start. Fix: Correct the error above.' 3 at once: 0 of 24. In t2 platformer step 43, 2 of 5 parallel plays did not return within 120 s and the agent blamed 'the win screen'. This race is the likely cause, but their output was never read.
FIX: tools/build.mjs:132-133: write html and map to `${file}.${process.pid}`, then renameSync. Tested: 0 of 30 fail. Also, when a page never gets ready, say 'the browser did not load the game in time, run it again' instead of 'Correct the error above'. This and the other fixes marked 'in the patch' are in /tmp/claude-1000/s/794481970017/scratchpad/windup-review-794/fixes.patch. It applies to HEAD a05a6d1, and 20 of 20 test groups pass with it.
COST: t1: 1 call, 0.27M tokens, about 1.9k characters of shell. Each hit now: 120 s plus 1-3 calls (0.3-0.9M) and a wrong diagnosis.

2. [tool friction] One wrong option per run, and wrong options inside lists are not noticed at all
EVIDENCE: Steps 61, 64, 65: 'wave cannot be triangle', then 'vent: sfx should be string, got false', then 'light should be {...}, got false'. Each needed its own build and run; at step 65 the agent wrote a `for i in 1 2 3 4 5 6` sed loop. All these mistakes (15 by type check) were already in the files of step 54. Inside a sound's `layers` nothing is checked: { layers: [{ wave: 'triangel', frq: 300 }] } passes silently today. In t2 step 43 a wrong `repeat` there gave only 'PAGE ERROR ... createBuffer ... frames provided (0)'.
FIX: engine/core/errors.ts check(): in check, shot and play (tool flag `lenient`) report a wrong option, leave it out and go on; also check the entries of lists. In the patch. Tested on the real step 54 code: one 9 s check reports 13 problems (prints 8, then '5 more') and still makes the picture sheet; the t2 case now says 'repeat: unknown option slower. Choose one of: count, every, random, pitch, fade'. Raise the limit of 8 printed problems. Accept false for sfx, light and shake in g.fx.define, as g.fx already does.
COST: 2 avoidable calls, 0.53M tokens (steps 54-65 with the hang below: 4 calls, 1.06M).

3. [engine bug] The title takes the camera away from a game that moves its own camera
EVIDENCE: Steps 93-106. The demo run played, but the title stood still on an empty workbench without the hero (picture of step 96). `./geco docs demo backdrop title camera` answered 'Nothing about', so the agent read engine/ui/shell.ts (98, 99), tried a plugin (101), then an invisible 'lens' box with g.camera.follow (103). Still so on HEAD: shell.aim() overrides g.camera.look() on every frame.
FIX: In shell.aim: if the game calls g.camera.look on every frame, keep its view and only add the offset for the lettering. In the patch, tested: the title then follows the running toy with no code in the game. Add to docs/ui.md: 'Behind the title the engine films your hero; a camera you move yourself on every frame is kept.'
COST: 4 calls, 1.23M tokens; about 2-3 of them avoidable (0.6-0.9M).

4. [docs gap] 94k tokens of docs and searches before the first line of the game: 35% of the whole run
EVIDENCE: Steps 3-24 and 52: 18 topic pages (58k characters), 50 option lists (about 65k), `docs g` (14k), find and look (33k), 66 music tracks (10k). Characters, levels, creatures, combat, story and physics (19k characters) were read and not used. The option lists came in five rounds because the pages do not show them. Option lists are typical at 2.0-2.2 characters per token.
FIX: 1) Guide: 'Do not look option lists up in advance: one check names every wrong option' (true once finding 2 is in and helpers are typed, see below). 2) `docs g` as an index of names by topic, about 4k characters instead of 14.8k. 3) A guide row for games with their own rules and hero: read models, fx, ui, audio, sky, controls, testing; skip the rest. 4) PropOptions and ShapeOptions repeat 2,034 characters of entity and body options: write '+ all of EntityOptions, BodyOptions'. find a, b, c is already 4.5 times shorter now.
COST: 4.5M tokens carried through later calls; 1-1.5M looks avoidable (estimate).

5. [engine bug] check can hang for ever when a game does not start
EVIDENCE: Step 54: check ran into the 120 s limit; steps 55-61 went on ps, TaskStop and a rerun: '`check` waited forever'. Reproduced: 1 of 12 on the engine of the run, 2 of 35 on the current one. Cause, proven with log lines: the first page fails, cli.mjs closes the browser, a parallel visit takes 'browser has been closed' for a crash, and openGame starts a second browser that nobody closes, so node never exits.
FIX: tools/browser.mjs: closeBrowser(true) from cli.mjs's finally sets a flag; openGame does not retry after it. In the patch: 0 of 60 hang. Better still: open the computer first and the other three devices only if it starts; that also stops the same error being printed four times.
COST: 2 calls, 0.53M tokens and more than 2 minutes.

6. [docs gap] Nothing shows how to type g in a second file, so agents write any and lose the type check
EVIDENCE: Step 54: `type G = any` in three files, `play(g: any`, `} as any)`. GUIDE.md and docs/*.md never mention the exported type Game (docs/engine.md only says a game may have many files). With Game put in at step 54, one type check lists 15 errors, among them every wave, sfx and light mistake that cost steps 61-65. The other two t1 games have 55 and 84 `as any`.
FIX: Guide, 'How it works': "Other files: `import { THREE, type Game } from 'geco'`, `export function town(g: Game) { … }`. Leave out `any`: then one check names every wrong option at once." Let check add a note when g is typed any.
COST: The same 2-3 calls as finding 2 (0.5-0.8M tokens), for one line in the guide.

7. [missing feature] No tool proves the shipped file, so agents write their own browser tests at the end
EVIDENCE: Steps 155 and 158: real.mjs and load.mjs, 3.5k characters of Playwright, to open game.html offline, click and tap Play, press real keys and measure start time and fps ('to title 13514 ms' with three runs at once, then 5.4 s alone). The squadron run did the same (step 214), and both t2 runs (platformer 94, 98; farm 114-117).
FIX: `./geco build game --out game.html` opens the file from disk with the network off, in real time on computer and phone, presses Play with a real click and touch, holds a move key for 3 s and prints one line: 'Opened offline: title after 2.8 s, 59 fps, no errors, no requests', plus one picture.
COST: 2 calls, 0.74M tokens.

8. [missing feature] Cards and choices cannot say what the save knows (best time, rubies, why it is locked)
EVIDENCE: Step 109 changed the CARDS array while the title was up; no effect, because options are copied at the start. Steps 115 and 117 read shell.ts; step 119 writes into the private `g.ui.shell?.o?.levels?.[i].text`. Paint jobs became choices named 'Copper (10 rubies)' with a message after the start, because SettingOptions.choices cannot be locked and `locked` of menu.picks items is only a string or boolean.
FIX: Let text, note and locked be `(save) => …` in LevelOptions, ModeOptions, picks items and setting choices, as LevelOptions.locked already is. Let g.win({ best: { Time: 24.6 } }) keep the record per level and show it on the card. In docs/ui.md: skins and unlocks belong in menu.picks (3D preview, lock text).
COST: 2 calls, 0.65M tokens, and a weaker unlock screen in the game.

9. [docs gap] Option lists name types that cannot be looked up, and near names answer 'Nothing about'
EVIDENCE: Step 18 printed `wave?: Wave` without its values, so the agent guessed 'triangle' (it is 'tri'). Step 52 asked for FxRecipe: 'Nothing about "FxRecipe"', although FxRecipeOptions exists and says that sfx is a string; the next step wrote sfx: false. Same for LookName, HtmlOptions, MenuConfig, TintLike, BannerOptions, LookOptions. In api.json 50 type names used in option lists (Tint 61 times, Place 59, HudAnchor 8, Wave, SkyTime, BodyKind, MusicStyle, PadButton …) lead nowhere; `docs Wave` lists Character.play instead.
FIX: gen-schemas: put aliases into api.json; print short unions in place (`wave?: 'sine' | 'tri' | 'square' | …`) and let `./geco docs Wave` list the values. In docs.mjs use closest() on type names: 'FxRecipe → FxRecipeOptions'. For several words without a full match, show the lines that contain most of them instead of the topic list.
COST: Root cause of two of the three error rounds: about 0.5M tokens.

10. [engine bug] t.view() and shot --view lose against a game that moves its own camera
EVIDENCE: Step 82 asked for four close-ups with t.view(); the picture (step 83) shows the normal game camera in all four. The agent added `if (g.state.free) return` to the game's own camera code (step 87) and ran it again. Confirmed on HEAD: 0.1 s after t.view([1.5, 1.6, 4]) the camera is back at z 20.
FIX: Hold the view until t.view() is called without arguments: rig.held makes g.camera.look() a no-op meanwhile. In the patch, tested. Do the same for follow() and for shot --view.
COST: 1 call and one useless sheet, 0.29M tokens.

11. [docs gap] The testing page hides three things: scripts start in the play scene, --params exists, a level started by script does not count
EVIDENCE: Step 82: click('Play') → 'no such button. Buttons on screen: none' on two devices; again in t2 platformer step 72 in two scripts. look.sh was written twice (67, 74) to start a level and take pictures at set times, which `./geco shot windup --at 1.5,6 --params '{"level":2,"auto":true}'` already does, but neither the help nor docs/testing.md names --params. A win after t.start('play', { level: 1 }) is not stored (g.save stays {}): the next level stays locked, so a test cannot prove unlocking, and the win panel shows no Next.
FIX: docs/testing.md: 'Scripts start in the play scene; `await t.start("title")` shows the title. --params \'{"level":3}\' starts a level, in shot and play too.' Add to the click error: 'This is the scene "play"; the title is t.start("title")'. Let t.start with a level of menu.levels go the way the menu does (shell.begin).
COST: Part of 2-3 calls, about 0.3M tokens; recurs in t2.

12. [missing feature] No sheet of all panels and levels: agents script the tour by hand
EVIDENCE: 24 script files (t1-t6, p1-p9, end, look.sh, play.sh …), 12.8k characters, written only to look and verify; steps 82-97, 109-122 and 124-149. check shows the title and the first level, but not level cards, how to play, settings, pause, win, lose or the other levels. After the code was written came 33 of the 52 calls, at 263-373k tokens each: 10.25M of 12.8M.
FIX: `./geco tour game [--device phone]`: one labelled sheet with title, modes and levels, how to play, settings, every level at its start and after 5 s, pause, win and lose. Name it in the guide as the second look after check.
COST: Estimate: 2-3 calls, 0.6-0.9M tokens per game, and flaws such as the ones under 'weak look' get seen.

13. [docs gap] An own effect made of `rate` layers dies after half a second without a word
EVIDENCE: Vents and flames were defined with rate layers, kept, and ended with stop(). Step 141: 'a real unfairness: the flame has gone out while the vent still burns'. effects.ts:124 takes 0.5 s when neither loop nor seconds is given. FxOptions.seconds says 'Default until stop()', which is only true for effects made to last; docs/fx.md does not say it for g.fx.define.
FIX: Warn in g.fx.define when every layer has a rate and there is neither loop nor seconds: 'runs for half a second. Fix: loop: true until stop(), or seconds: 3'. One line in docs/fx.md next to the honey example.
COST: 1 call, 0.35M tokens (step 142); it nearly shipped as an unfair hazard.

14. [missing feature] A hero built with g.model cannot be steered by the engine, and side-scroller moves are missing
EVIDENCE: The guide says to build the most looked-at things yourself, but control: true works only for characters, creatures and vehicles; `docs "wall jump"` and 'own model as player' find nothing. Step 27: sim.ts, 24.9k characters, with its own movement, coyote time, wall jump, glide, ledge boost, movers and hazards, plus its own camera (docs/camera.md gives 'side' only distance and lead). It also wanted rules it could search with a bot, which the engine cannot offer either. A ghost of the best run exists only in g.race.
FIX: Let any entity be steered: `g.model(…).put({ control: true, jump: 2.4, jumps: 2, dash: true, glide: 1.4, wall: true, plane: 'x' })` on the character's mover, with events (jump, land, dash, glide, wall) for its own animation. Give 'side' a dead zone in height and a look-ahead by speed. Offer g.race's ghost for any entity.
COST: About 15k tokens of code, carried through 42 calls: 0.6M; more for a game that does not need its own simulation.

15. [weak look] On phones level cards sit off centre, a banner covers messages, and touch labels are cut
EVIDENCE: Picture of step 91 and tests on HEAD at 844 px: five level cards fill x 14 to 690 of 844. With a clock at 'top' the toast slides under the banner (fixed at 16% height) and cannot be read. The label 'Jump, glide' shows as 'Jump,' (the agent renamed it in step 94); 'Dash through' shows as 'Dash'.
FIX: engine/ui/style.ts:151 `justify-content: safe center` instead of flex-start (in the patch; five cards centred, nine still scroll). Put the banner below the toasts, or let toasts wait while it shows. Let check note a touch label that is cut.
COST: No tokens; visible in every game with five or more levels on a phone.
