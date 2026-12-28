# What is still open (December 2026)

For whoever goes on with the engine. **Unfinished work of the last session, with all its plans, is in [../handoff/README.md](../handoff/README.md): begin there.** How the engine is put together: [CONTRACT.md](CONTRACT.md). How it is measured: the README and `eval/`.

## Never tried
- A real phone, Safari on a real Mac, a real controller, a display that shows light brighter than white (HDR), online play between two homes. Everything ran in Chrome, without a graphics card, with that of a Mac in a data centre or with an NVIDIA card on Linux, which pretended to be those devices.
- The real Safari 27 was driven by a script on GitHub's virtual Macs. Menus, sound and rules run in it. Of pictures it says nothing: there it gives no page a card for WebGPU, and takes the one for WebGL2 away from pages of three.js as well. So the first look on an iPhone or a Mac of one's own is worth the most.
- Sound was measured (levels, onsets, pitch), never heard by anybody: music, effects and the spoken voices need a pair of ears.
- No person has played a game made with it from start to end.

## Known weak spots
- **Memory on phones.** Large realistic places take 1.2 to 1.5 GB in all on medium quality.
- **Looks.** Crude hanging coats and bottle pieces, soft surfaces very close up. A level that stands on a landscape is a bare box from outside: no roof, no front (lane `w-houses`).
- **Online.** `hero.part()` inside a rule lets the machines drift apart (`./geco net` finds it). Campaigns with several levels were never played online.
- **Small things.** The hero of a first-person replay has no weapon in hand; `vehicleControls('kart')` with `auto: false` has no accelerator button on phones.
- **Agents still read the engine.** The guide tells them not to, and yet they spend 20,000 to 65,000 tokens on `engine/`. In the last round they looked for: how creatures walk and are drawn (own shaders on them), moving ground under people, the exact rules of matches, sieges and races. Pages that answer those questions would save the most.

## What 52in1 asks of every game
Built in by now: challenges, clips for the title, the developer's page with sliders, controllers and what a DualSense can do more, words in many languages, and the sessions of the hub with rounds, ghosts and shared worlds (docs challenges, attract, dev, pads, words, 52in1).

## Ideas
- Kinds of games without a kit: endless runners, farms and life, belt brawlers (`../handoff/plans/kits-three.md`).
- Trials in other kinds of games: `eval/trials` holds eight more briefs (city, crawler, farm, platformer, puzzle, rhythm, squadron, tactics). Read what the agent wrote down in its `NOTES.md` under "traps": in the last round that led to a crash, invisible flames and furniture that vanished behind walls.
- Run the same brief several times: numbers from single runs swing by a third.

## How to run a trial
`node eval/run.mjs --arm engine --brief racer --label g1` clones what is committed, sets it up in a sandbox that shows the agent nothing else, and writes the numbers to `.eval/g1/`. With 30 GB of memory run at most three at a time.
