# What is still open (December 2026)

For whoever goes on with the engine. How it is put together: [CONTRACT.md](CONTRACT.md). How it is measured: the README and `eval/`.

## Never tried
- A real phone, a real TV, Safari, a real controller, online play between two homes. Everything ran in Chrome on one computer that pretended to be those devices.
- Sound was measured (levels, onsets, pitch), never heard by anybody: music, effects and the spoken voices need a pair of ears.
- No person has played a game made with it from start to end.

## Known weak spots
- **Memory on phones.** Large realistic places take 1.2 to 1.5 GB in all on medium quality.
- **Weak phones.** Kart races and open worlds go over the number of draw calls that `check` recommends.
- **Looks.** Striped shadows on some doors, crude hanging coats and bottle pieces, soft surfaces very close up; crowds of large foes overlap on boards, and an open building ring hides a part of the road.
- **Online.** `hero.part()` inside a rule lets the machines drift apart (`./geco net` finds it). Campaigns with several levels were never played online.
- **Small things.** The hero of a first-person replay has no weapon in hand; `vehicleControls('kart')` with `auto: false` has no accelerator button on phones.
- **Agents still read the engine.** The guide tells them not to, and yet they spend 20,000 to 65,000 tokens on `engine/`. In the last round they looked for: how creatures walk and are drawn (own shaders on them), moving ground under people, the exact rules of matches, sieges and races. Pages that answer those questions would save the most.

## Put off until the first games of my-game-matrix are in (23 December 2026)
- **One memory limit for all runs.** `tools/room.mjs` keeps its list of open games in the temp folder. Runs that each have a temp folder of their own do not see each other's games, and each may always open its first. A folder that all runs of a user share (`XDG_RUNTIME_DIR`, `/tmp`) would do.
- **What 52in1 asks of every game**: sessions, challenges and moments, clips for the attract mode, a dev mode with sliders, languages, extras of the DualSense. Every game builds them anew. `words` in `menu` already replaces the texts of the engine, and `AIHub.send` could carry the online play of `engine/net`.

## Ideas
- Trials in other kinds of games: `eval/trials` holds eight more briefs (city, crawler, farm, platformer, puzzle, rhythm, squadron, tactics). Read what the agent wrote down in its `NOTES.md` under "traps": in the last round that led to a crash, invisible flames and furniture that vanished behind walls.
- Run the same brief several times: numbers from single runs swing by a third.

## How to run a trial
`node eval/run.mjs --arm engine --brief racer --label g1` clones what is committed, sets it up in a sandbox that shows the agent nothing else, and writes the numbers to `.eval/g1/`. With 30 GB of memory run at most three at a time.
