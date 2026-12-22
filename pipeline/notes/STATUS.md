# Status and plan (kept by the integrator; delete when the engine is done)

## Goal (the owner's words, condensed)
General-purpose 3D game engine for AI agents (almost always Opus 5.6). Every game ships as ONE self-contained HTML file. Agent-only: build, run, see, play, test without a human. Great looks, characters, animation, effects, sound for free. Any genre, phones/computers/TVs, touch/keyboard+mouse/controllers, 1 or several players, one screen or online. One short guide, every mistake says how to fix it. Open underneath. One-command setup on a clean machine. Commit and push as you go (github.com/michaelcrosato/my-geco56, branch main, public).
**Done when the final message shows evidence that:** (1) fresh Opus 5.6 agents, given only the engine, tools and guide, each built a polished game in a different genre, five in all, and I played and looked at every one; (2) compared with fresh agents building from the same briefs without the engine, results are clearly better and took fewer tokens (until true: improve and rerun); (3) a clean clone passes all tests.

## Evaluation
- Briefs (do not tune the engine to them): eval/briefs/{adventure,racer,station,defense,brawl}.md. Runner: `node eval/run.mjs --arm baseline|engine --brief X --effort high --label L` (bwrap sandbox, `claude -p --safe-mode`, stream.jsonl + usage.json in .eval/<label>/<arm>-<brief>/). The engine arm clones the committed repo, removes eval/, runs ./setup, and adds one sentence: read GUIDE.md first.
- Baseline label base1 (effort high, no engine): about 44 to 54 min, 283k to 348k output tokens, 8M to 15M total tokens, $10 to $13 each. They are VERY good: Nintendo-like kart racer with 8 hand-made sea animals and portraits; a tabletop tower-defense diorama; hex-island sumo brawler with online rooms; an adventure with downloaded models, cutscenes, 3-phase boss. That is the bar. Weak spots seen: some bugs (adventure camera stuck after skipping the intro, overlapping hints in brawl), synthesised audio, about 250 to 330 KB of source per game (quarter rendering, quarter UI, rest rules/audio/input/tests).
- Baseline table (label base1, output tokens / total tokens / $ / minutes): adventure 297k / 15.3M / 12.91 / 54; brawl 283k / 8.3M / 10.14 / 44; defense 310k / 12.9M / 12.10 / 50; racer 348k / 13.9M / 13.25 / 53; station 378k / 27.2M / 17.50 / 75. Copies in eval/results/base1/. station (Last Light): 18 areas, 14 notes, 3 creatures with crossing rules, 3 endings, photo-real materials: superb.
- Judge tool: `node eval/arcade.mjs open|do|close` plays any HTML game in real time (keys, mouse, touch, pad, sound analysis); rubric in eval/JUDGE.md.
- Then: blind judges (fresh agents) compare each pair by playing them; I also play and look at all.
- Use other briefs than these five for tuning (platformer, farm, dungeon crawler, fishing, space shooter, puzzle, city builder, rhythm …).

## State on 22 Dec 2026, 10:25
**Everything is merged on main**: input, ui, sky, world, fx, creature, ai, vehicle/track/racing, level, audio, net, all assets, plus my own kits (combat, shooter, defense, grid, story, match). `npm test`: 20 of 20 groups pass (137 s). Pushed. Merged worktrees are deleted; only `.wt/voice` is left.
- GUIDE.md (about 2,400 tokens) shows examples/starter/main.ts word for word (a test checks that); after changing the starter copy it in. tests/docs.test.mjs type-checks every sample and runs whole ones.
- Agents' first instinct was to read the engine's source (150k tokens). The guide now says not to; docs show return types (`./geco docs g.dungeon`), classes (`docs Maker Piece Character`), several topics at once; `./geco find a, b, c`; `--out file.jpg`; `--limit seconds`.
- Clean machine test: `scratchpad/clean/run.sh '<command>'` runs a clone in bwrap with an empty HOME, no Node, no Chrome (`/tmp/claude-1000/s/794481970017/scratchpad/clean/repo` is an old clone: delete and clone again). `./setup` took 10 s there.

**Running**
- Agent a23e2cb30e41237f0 builds spoken dialogue (Kokoro-82M, Apache-2.0) in `.wt/voice`, branch mod/voice: `g.say(who, 'text', { voice: 'nova' })` gets a recorded voice at build time; tools/voice; cast in game(); `as: 'radio'`. Merge when it reports: `scratchpad/mergemod.sh voice`, then `scratchpad/commit.sh "message"` (does npm run gen), run all tests, add its line to GUIDE.md.
- Three trial runs, label t1, briefs in eval/trials (platformer bqcz6jnuy, squadron bljkoj4rl, crawler bv35govf3): results in `.eval/t1/engine-*/usage.json`, transcript digest: `node eval/digest.mjs .eval/t1/engine-crawler --from 60`. They run on an older commit.

**Trial results so far (label t1, effort high)**: platformer "Windup": 173k output, 13.0M total (12.45M of it cache reads over 98 turns, 360k cache writes), $8.84, 36.5 min, 18.5 MB file. Superb looks (own tin hero, workshop, five courses, ghost, stars); played its title, menu and first course: works. Output is 45% below the baselines, but the total is only average: **next lever is total tokens** = turns x context. Ideas: fewer and shorter turns (guide: bundle commands, one `check` per round), smaller docs and tool outputs, smaller pictures by default (sheet 1536 px wide costs about 1,600 tokens; agents read 43 pictures), no reading of examples and tools. Its title took about 5 s to appear: look at start time of big files (music decoding?).

**Found in the trials and already fixed**: ring triangles, model shading time (17 s to 0.3 s), endless scripts, pad 'back', numeric music mood, effect names, 'incoming' event for armour, tree limbs before the camera, fight camera.

## Next
1. When the trials finish: read digest and reply.md, play each game (`node eval/arcade.mjs open x <file>`), look at pictures, compare tokens (baseline: about 280k to 380k output, 8M to 27M total). Fix friction and weak looks. Run another round (farm, puzzle, or the same briefs) until games are clearly polished with fewer tokens.
2. Merge voice. Possible extras: tower defence for several people online (g.picker/g.wheel read only g.input), walk along `far`/`path` in roll/slide clips, softer dithering at shadow edges.
3. The five briefs with the engine arm (`node eval/run.mjs --arm engine --brief adventure|racer|station|defense|brawl --effort high --label e1`), then blind judges per eval/JUDGE.md (A/B in random order, eval/arcade.mjs) and my own playing of all five. Improve and rerun until clearly better AND fewer tokens.
4. Clean clone: all tests in the clean sandbox; CI green (`gh run list`); README with evidence; final report. Say in it: KayKit and Quaternius MegaKits came through itch.io's free download pages (its robots file disallows robots there; both are CC0 by their authors); 18 creatures from OpenGameArt were removed because that site refuses AI agents; Freesound CC0 previews were allowed by its robots file; nobody has listened to the music and sounds; untested on real phones, TVs, Safari hardware, and between two home networks.

## Decisions
- three r188 WebGLRenderer (WebGL2) not WebGPU: phones, TVs, headless. Own HDR pipeline. Rapier compat with wasm pulled out and gzipped. Lockstep netcode. esbuild, TS 7 for checks, typescript5 only for gen-schemas.
- Asset styles: hero (Quaternius MegaKits, plain names), toy_ (KayKit, Kenney's official GitHub kits), low_, real_ (Poly Haven).
- Source rules: robots.txt is obeyed. kenney.nl and opengameart.org refuse Claude agents, itch.io disallows /*/download/ for robots: do not use them. The Quaternius MegaKits, UAL and base characters had already been fetched through itch.io's free download page before that rule was noticed (CC0, author's own page); say so in the final report.
- Commit as Michael <michael.crosato@gmail.com> with the Co-Authored-By line for Claude Opus 5.6.
- Keep commands under a minute where possible; run independent ones in parallel; never print ps with full command lines.
