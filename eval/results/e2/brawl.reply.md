Sumo Skies is finished: `game.html` in `/home/micha/dev/game`, one 12.8 MB file that runs offline when opened from disk.

**The idea:** your belly is your health, your strength and your weight. Every blow knocks rice balls out of you, and anyone can eat them to grow. Heavy wrestlers are harder to move, but they also tip and crack the islands.

**What's in it**
- **Wrestlers:** eight animals, each with their own look, handling and one speciality. For example, Hopper jumps about twice as high and Hoot can glide back from a fall.
- **Moves:** run, jump, dash and a shove you hold to wind up. Pressing shove in the air does a belly flop.
- **Islands:**
  - Cherry Dohyo crumbles from the rim.
  - Old Man Turtle leans to the heavy side and sneezes.
  - Glacier Pond cracks under big bellies.
  - Festival Drum spins under a sweeping beam.
- **Pick-ups:** seven, from a giant mochi to a lucky balloon that saves you from one fall.
- **Match:** lobby, rounds, scores between rounds, a podium and a rematch where the champion wears a crown. You also climb sumo ranks between matches.
- **Learning and settings:** a playable dojo teaches the moves, and there is a How to play page. Pause, volume, music and effects settings are included.

**What I tested**
- All 10 automated tests pass, including full matches on every island.
- The final file ran at about 60 frames per second with mouse and keys, with touch, and with a simulated controller at TV size. There were no errors.
- Two browsers on this computer joined a real online room by code and played. Simulated games with lag, dropouts and late joiners stayed in step.

**Worth knowing**
- **Build warning:** the engine's build check says "NOT past the title" for computer and phone. Its script presses the wrong button in the lobby. I clicked through the same file myself and both start normally.
- **Not tried on real hardware:** phones and controllers were simulated, and I couldn't listen to the sound, only confirm that it plays.
- **Online delay:** a guest's button presses take about 0.3 seconds to show at typical internet lag, so local play feels sharper.

The source is in `games/sumo`, with a short `NOTES.md` for anyone who continues it.