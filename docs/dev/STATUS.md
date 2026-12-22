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

## State on 22 Dec 2026, 09:05
Merged on main: input, ui, sky, world, fx, creature, ai, vehicle/track/racing, plus all three asset pipelines (models, characters, materials) and the patches they left. All tests pass except the type check (g.sfx/g.music are missing until audio is merged). GUIDE.md and examples/starter exist (the guide shows the starter's code: keep them the same). `./geco check` shows labels above pictures, says each mistake once, reports phone numbers.
Still in worktrees: `.wt/audio` (mod/audio), `.wt/net` (mod/net), `.wt/level` (mod/level). Merge with /tmp/claude-1000/s/794481970017/scratchpad/mergemod.sh <name>, then commit.sh "<message>" (does npm run gen). net conflicts with my `hurry` in engine/game.ts and tools/browser.mjs; net left a first-person split-screen patch.
Reports of all agents: read them from the workflow journal (scratchpad/reports/*.md), they list "needs" for the integrator. Done from those lists: everything for input, ui, sky, world, fx, ai, creature, vehicle, models, characters, materials except: fx needs `node pipeline/fx-needs.mjs` after audio; doors/lids helper (`prop.open()` from the catalogue's hinge/slide/press); half-size textures on low quality; compile shaders behind the loading screen; torch too bright close to walls; walk along `far`/`path` in roll/slide clips; `feel('talk')` while g.say runs; origin of water animals; asset words by context (weather: 'snow' must not pack the snow material, pressed('fire') not the fire ambience).

## Next
1. Merge audio, net, level; run all tests; look at every example.
2. The list above.
3. Trial runs with fresh agents on other briefs; read transcripts; fix friction in guide, errors, tools.
4. The five briefs with the engine arm; blind judges; my own playing. Improve and repeat until clearly better AND fewer tokens.
5. Clean clone on an empty HOME without Node; CI green; README; final report with evidence. Say in the report: KayKit and Quaternius MegaKits came through itch.io's free download pages (its robots file disallows robots there; both CC0 by their authors); 17 creatures from OpenGameArt were removed because that site refuses AI agents; Freesound CC0 previews were allowed by its robots file.

## Decisions
- three r188 WebGLRenderer (WebGL2) not WebGPU: phones, TVs, headless. Own HDR pipeline. Rapier compat with wasm pulled out and gzipped. Lockstep netcode. esbuild, TS 7 for checks, typescript5 only for gen-schemas.
- Asset styles: hero (Quaternius MegaKits, plain names), toy_ (KayKit, Kenney's official GitHub kits), low_, real_ (Poly Haven).
- Source rules: robots.txt is obeyed. kenney.nl and opengameart.org refuse Claude agents, itch.io disallows /*/download/ for robots: do not use them. The Quaternius MegaKits, UAL and base characters had already been fetched through itch.io's free download page before that rule was noticed (CC0, author's own page); say so in the final report.
- Commit as Michael <michael.crosato@gmail.com> with the Co-Authored-By line for Claude Opus 5.6.
- Keep commands under a minute where possible; run independent ones in parallel; never print ps with full command lines.
