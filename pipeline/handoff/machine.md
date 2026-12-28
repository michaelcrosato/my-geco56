# The machine you work on

`node tools/doctor.mjs` says what draws the pictures; `nproc` and `free -g` say how much there is of the rest.

## With a graphics card ("drawing with nvidia …")
The engine is worked on here since 28 December 2026.
- **Look for yourself.** Every tool draws with the card, at any quality: `./geco shot towers --at 3 --quality high`, `./geco play`, `node tools/strip.mjs --yard <station>`. Nobody has to be asked for a picture, and none waits for GitHub's Mac. What earlier sessions wanted to see on a real card and could not is listed in [look-at.md](look-at.md).
- **Measure here**, when nothing else runs and the display is awake: `node tools/bench.mjs kart --parts` tells what each part of a picture costs, `node tools/speed.mjs kart` what a player feels.
- **At most three agents build or test games at the same time** on 30 GB of memory: a running game takes 1 to 3 GB of it, and 0.5 to 1.3 GB on the card. Nine at once filled it, and the system ended the program with all of them in it. Whoever only reads and writes does not count.
- **The whole suite** (`npm test`) takes about 11 minutes. The lead runs it while nobody else tests: some tests look at the clock.
- **What others see** has to be tried on purpose now: `GECO_GPU=software npm test -- <group>` is a machine without a card, `--quality low --device phone` a weak phone, `node tools/speed.mjs kart --device phone --slow 4` how fast it is there, `node tools/others.mjs firefox kart` another browser. GitHub does the rest for every push: everything without a card, a part of it on a Mac, four games in Firefox.

## Without one (a machine in the cloud)
- **Four cores are the limit, not the number of agents**: `nice -n 5` before every heavy command, one browser at a time. More than about six agents that test at once make each other wait and run out of memory. Let GitHub run the suite.
- What wants to be seen on a real card goes into [look-at.md](look-at.md), one line each: example, parameters, moment, what to look for.
