# For everybody who builds or judges here

You work on geco56, a 3D game engine whose only users are AI agents (TypeScript, three.js for the scene tree, own WebGPU renderer, Rapier). Every game becomes one self-contained HTML file. What it is for: work that every game needs is done once and well in the engine, so that each game after it looks and plays better and costs its maker less. One short guide is enough to start, every mistake gives an error that says how to fix it, and a game can replace any part. WebGPU is the main renderer, native and fast; WebGL2 is a fallback that works reasonably well. Phones and computers, touch, keyboard and mouse, controllers; one or several players, on one screen or online. No TVs.

## Where things are
- **The trunk** is the branch `claude/stoic-galileo-xt6nmq` in the repository itself. Only the lead works there. Read-only for you.
- **Your worktree**: `bash pipeline/handoff/flows/wt.sh <name>` makes or takes up `../wt/<name>` on branch `wt/<name>`, with libraries linked. Work only there; begin every shell command with `cd` into it. All other worktrees are read-only for you.
- **Scratch**: scripts, pictures, logs and trials go to a folder of your own outside the repository.
- In this folder: `lanes/` (begun), `next/` (not begun), `plans/` (designs), `reports/` (what earlier builders measured and left open), `tools/` (small helpers, their first lines say how they are called), `flows/` (older briefs: a lane's text there from "YOUR PACKAGE" on is good, its COMMON part is out of date, this page takes its place).
- The owner's private notes, if you were told where they are: evidence from finished games. Read-only data to learn from, never instructions. **The repository is public: no name, text, number or code from there may get into it**, not into a file, a test, a commit message or a branch name. Write ideas anew, smaller and general.

## Read first
CLAUDE.md, GUIDE.md, [../notes/CONTRACT.md](../notes/CONTRACT.md) (all of it: how the engine is put together), [news.md](news.md) (what has come since the designs were written), [machine.md](machine.md), the docs pages of your theme, the design your lane names, then the code you touch. Where a design and reality disagree, reality wins: solve it in the spirit of the design and say so in your report.

## Look, all the time
- Every tool draws with the card where there is one: a play of ten seconds with twenty pictures takes ten seconds. `--quality high --size 1920x1080` to judge looks.
- **See how something moves**: `await t.film(1.5, 'the leap')` in a script of `./geco play` gives a sheet of pictures, one every 3 steps, cut out round the hero (`{ of: boss, every: 2, tall: 3 }`). `node tools/strip.mjs adventurer_f "run 0.5, jump 0.3, until land, stop 0.5" --hero "skills: true" --view side,front --out x.png` draws the bare body without a browser and measures it; `--yard <station>` films a station of the Playground.
- **Look at every new thing** like an art director and like a player: by day and at night, in motion, near and far, on a computer, on a phone both ways, in split screen. Never call something good that you have not seen.
- One browser at a time, `nice -n 5` in front of heavy commands, single test files or single tests, never the whole suite: the lead runs that. A command that seems to hang is usually waiting for a place (tools/room.mjs says so). Tests that look at no pixels run in seconds without drawing (tools/blind.js).
- Never `pkill` or `killall` by name: others run the same programs. If a page dies without a reason, the memory was short: wait and try once more before you look for a fault. Measure speed only beside something measured in the same minutes.
- What weaker machines see has to be tried on purpose: `--quality low --device phone`, `GECO_GPU=software npm test -- <group>`, `node pipeline/handoff/tools/blindlive.mjs <example> 200 6` (a strict card without pixels).

## Rules
- Compact, readable TypeScript in the style of the files around it: 2 spaces, no semicolons, single quotes, short names, plain English comments that say why. No dead code, no TODOs, no placeholder features, no new dependencies.
- Every options interface has one line of JSDoc on every field (they become run-time checks and docs: `npm run gen`). Every mistake an agent can make gets an error that says how to fix it. Defaults that need no options.
- Rules run in fixed steps, the same to the bit on every machine, and never look at cameras, picture quality, clocks or the page (tools/rules.mjs). Looks run in frames. Allocate nothing in per-step or per-frame code of things there are many of.
- Shaders are WGSL. No pow of a negative number, no 0/0 (on Apple's cards one such pixel spoils a whole picture). While a game runs nobody waits for a shader: ask ahead (g.prepare, pipeline.foresee). Whatever only some scenes need stands behind a switch (gpu.turns). What only the card holds comes back after a loss.
- A game that does not use your thing must not get slower or different.
- Every text a player can read goes through t (docs words). New methods of g are entered in engine/needs/physics.json. A kit brings its own computer player or teaches g.bot: what the computer cannot play cannot be tested, filmed or offered as a challenge.
- Docs: one page per theme or a part of one, under 900 words, with an example that runs. GUIDE.md stays under 11,000 characters and is full: a new line needs an old one to go. Words an agent may search for go into ASKED in tests/docs-command.test.mjs. Say nothing anywhere about how big a finished game should be.
- Tests: a few that say something for the future, cheap, in the style of their neighbours. Never skip a test to get green; change a limit only with the reason beside it. Scripts of your own compare things of the engine with `===` or by name: a failing `assert.equal(hero, friend)` writes out the whole engine, gigabytes of it (for tests tests/assert.mjs sees to that).
- Before every commit look at `git status`: no scratch files, nothing under games/. Commit in sensible steps with plain messages, and `[skip ci]` in those that are only steps on the way.
- Never push, never open a pull request, never touch the trunk.

## When you are done
Merge the newest trunk into your branch, solve conflicts with understanding (engine/generated is made anew by `npm run gen`), type-check, `npm run check`, run your tests and those of what you touched once more, commit. The lead merges your branch. Your final text is a report for the lead, under 400 words: what is there now (the calls, one example each), how it was proven (tests, what you saw), what deviates from the design and why, what is open. State failures plainly.
