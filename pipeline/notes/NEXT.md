# What is still open (December 2026)

For whoever goes on with the engine. **What is begun and not finished, with all its plans, is in [../handoff/README.md](../handoff/README.md): begin there.** How the engine is put together: [CONTRACT.md](CONTRACT.md). How it is measured: the README and `eval/`.

## Never tried
- A real phone, Safari on a real Mac, a real controller, a display that shows light brighter than white (HDR), online play between two homes. Everything ran in Chrome, without a graphics card, with that of a Mac in a data centre or with an NVIDIA card on Linux, which pretended to be those devices.
- The real Safari 27 was driven by a script on GitHub's virtual Macs. Menus, sound and rules run in it. Of pictures it says nothing: there it gives no page a card for WebGPU, and takes the one for WebGL2 away from pages of three.js as well. So the first look on an iPhone or a Mac of one's own is worth the most.
- **A second visit on a real Mac.** GitHub's virtual ones lose the graphics card again and again when macOS has kept the shaders of an earlier start (`tests/light.test.mjs`, a large place on high; `tests/part.mjs` repeats such a test without them). Whether a Mac on a desk does so too, nobody knows: open Last Light twice on high.
- Sound was measured (levels, onsets, pitch), never heard by anybody: music, effects and the spoken voices need a pair of ears.
- No person has played a game made with it from start to end.

## Known weak spots
- **Memory on phones.** Large realistic places take 1.2 to 1.5 GB in all on medium quality.
- **Slow phones.** With a processor four times slower than this computer's, most examples keep 60 pictures a second, but the slowest hundredth of them falls to 38 to 54 in `guns`, `dungeon` and `town` (31 December). The Playground has 0 or 1 late picture in 15 seconds since 1 January, 54 to 60 in its slowest hundredth, where it had 12. No single thing costs more than about 2 % there: what is left are many small steps. The Playground opens half a second later there than before it became a place (4.8 s instead of 4.2): it has more blocks, and each is made while it opens. In `guns` it is the moment a paper opens, while the game stands still.
- **Looks.** Crude hanging coats and bottle pieces, soft surfaces very close up.
- **Online.** `hero.part()` inside a rule lets the machines drift apart (`./geco net` finds it). Campaigns with several levels were never played online.
- **Tests.** Once in about seven runs on GitHub's Mac a picture taken in the very moment in which the card is lost on purpose came out dark (`tests/gpu.test.mjs`, WebGPU); 100 of 100 were right on a computer. `gh run rerun <run> --failed` repeats that one job; if it comes more often, look at `finished()` in `tools/browser.mjs`.
- **Small things.** The hero of a first-person replay has no weapon in hand; `vehicleControls('kart')` with `auto: false` has no accelerator button on phones.
- **Agents still read the engine.** The guide tells them not to, and yet they spend 20,000 to 65,000 tokens on `engine/`. In the last round they looked for: how creatures walk and are drawn (own shaders on them), moving ground under people, the exact rules of matches, sieges and races. Pages that answer those questions would save the most.

## What 52in1 asks of every game
Built in by now: challenges, clips for the title, the developer's page with sliders, controllers and what a DualSense can do more, words in many languages, and the sessions of the hub with rounds, ghosts and shared worlds (docs challenges, attract, dev, pads, words, 52in1).

## Ideas
- Kinds of games without a kit: fishing, kept animals and people with days, belt brawlers (`../handoff/next/`).
- Trials in other kinds of games: `eval/trials` holds eight more briefs (city, crawler, farm, platformer, puzzle, rhythm, squadron, tactics). Read what the agent wrote down in its `NOTES.md` under "traps": in the last round that led to a crash, invisible flames and furniture that vanished behind walls.
- Run the same brief several times: numbers from single runs swing by a third.

## How to run a trial
`node eval/run.mjs --arm engine --brief racer --label g1` clones what is committed, sets it up in a sandbox that shows the agent nothing else, and writes the numbers to `.eval/g1/`. With 30 GB of memory run at most three at a time.
