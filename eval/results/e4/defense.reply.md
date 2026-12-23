**Little Kingdoms** is finished: `game.html` (12 MB) opens straight from disk and needs no network. In the final check it opened offline as computer, phone and TV at 60 fps with no errors. All 13 of my tests pass, including full wins on every map (the third on Easy) and a loss when nobody builds.

**The idea:** the kingdoms sit on a real tabletop. Raiders are mice, dust bunnies, tin beetles and spilled jam, and your towers are cotton reels, teacups and ice cream. A huge cat called Marmalade watches from behind the table.

| Map | Setting | Twist | Waves |
|---|---|---|---|
| Honeymead | meadow | a gate by the bridge that you drop to bunch raiders up | 12 |
| Frosthollow | snowy night | raiders take a short cut over a frozen lake, and you can break the ice under them | 13 |
| Cinderpaw | volcano | the cat pins your towers with her paw, then reaches down the road as the last boss | 15 |

- **Towers:** there are six kinds, and each splits into one of two forms at level three. Some work together: chilled raiders shatter under blasts.
- **Hero:** you aim Sir Pip, a chick in a thimble helmet. Time slows while you aim, then he leaps in, stuns raiders and holds the road.
- **Enemies:** ten kinds of raider, including fliers and armoured ones, plus three bosses.

**Difficulty on Normal**, measured with computer players:
- **First map:** careful play wins without losing a heart. A careless one won most runs but lost one early.
- **Third map:** good towers alone now lose in most runs. Adding Sir Pip wins with about 12 of 16 hearts.
- **Hard:** the third map beat even my best computer player, so it may be too harsh.

**Not checked:**
- **Sound:** I couldn't listen to the music, effects or Sir Pip's voice lines, only confirm they are in the file.
- **Real devices and people:** phone, TV and controller were simulated, and no person has played it yet.

The source is in `games/little-kingdoms`. If a map feels too easy or too hard, change the `TOUGH` line at the end of `data.ts`, then rebuild with `./geco build little-kingdoms --out game.html`.