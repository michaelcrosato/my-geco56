# Last Light
Three creatures, three senses, one torch. The Listener hunts sound (sneak, bottles, lockers), the Moth hunts light (torch off, flares), the Still move only while unlit or unseen (torch on, flares). What saves you from one calls another.

- `data.ts`: numbers `N`, the map, what lies where, papers, endings, tips. `lay()` in `station.ts` puts small things on whatever furniture stands at a cell.
- `station.ts`: the whole round: intercom lines `SAID`, aims, power, safe and telephone, breaker, snowcat, core lab, fire. `creatures.ts`: the three minds. `dawn.ts`: the drive south and the ending panel. `models.ts`: own models.
- Way through: torch, fuse (bunkroom), generator, key (safe 2410, rings the telephone), battery (workshop), breaker (greenhouse), yard, fuel (garage), snowcat. Then drive (Headlights), lever (Company), or valve and flare: 80 s back round through the station (First Light, or Last Light when the clock runs out).
- Marit's repeated lines are the same text on purpose: the same recording, "the same breath in the same place".

Traps found:
- Placing a wall device takes away furniture behind other walls too: use `device()` and `hide()` in `station.ts`, never `g.device` / `g.hide`.
- Creatures are made 0.05 s after the scene. Made with it, "Continue" removes the dead before the first physics step, and that crashes. `s.dead` remembers them.
- Words in quotes pull library assets of that name into the build ('lab' cost 5 MB).
