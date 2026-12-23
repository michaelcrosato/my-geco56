Sumo Skies is finished: `game.html` (11.8 MB) is in `/home/micha/dev/game`. It opens from disk and needs no network, except for online play.

**The idea that makes it its own:** dumplings fall from the sky, and eating them makes you bigger, stronger and harder to push. But heavy wrestlers crack the floor sooner and tip the drum, and a fully charged shove knocks a dumpling back out of you.

**What's in it**
- **Five islands:**
  - Blossom Ring: the rim crumbles away.
  - Thunder Drum: it tips to the heavy side and booms.
  - Glass Pond: slippery ice that cracks.
  - Bento Box: giant chopsticks steal the floor.
  - Koi Carousel: jump the sweeping pole.
- **Moves:** run, jump, dash, a shove you hold to charge, and a belly flop from the air.
- **Six pick-ups:** giant mochi, chili, storm fan, exploding melon, a daruma that bounces a blow back, and a cloud for extra jumps.
- **Ten animals:** each handles differently; two are unlocked by winning cups.
- **Ways to play:** everyone for themselves, two against two, online rooms with a code, and a Dojo that teaches every move in seven short lessons.
- **Around the match:** a lobby, scores between rounds, replays, a winner's celebration, rematch, pause, and settings including sound, music and effects.

**What I tested**
- All 12 automated tests pass, covering full matches won and lost, a rematch, every island and every pick-up.
- The file ran offline at about 60 frames per second in simulated computer, phone and TV setups, using mouse and keys, touch and a controller.
- A simulated online game stayed in step while players joined late, left, and the host dropped out.

**What I couldn't test**
- **Real devices:** I haven't run it on a physical phone, TV or controller, or online between two separate homes.
- **Sound:** I couldn't listen to it, so play a round with the volume up.
- **Balance:** I tuned it with computer players, not people. If matches feel too easy or too hard, change "Skill" in the lobby.

The source is in `games/sumo`, with a short `NOTES.md` for anyone who continues it.