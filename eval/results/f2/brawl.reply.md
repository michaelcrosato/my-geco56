*Sumo Skies* is finished: `game.html` (11.9 MB) is in the folder you started in and runs offline when you open it from disk.

**What makes it its own game:** weight. Dumplings and knock-offs fatten you, so you're harder to push and shove harder, but you're slower. The islands feel it too: the drum leans, the ice cracks sooner and the whale tips. A full-power shove knocks a dumpling back out of whoever it hits.

- **Moves:** run, jump, dash and a shove you hold to charge. Shoving in mid-air is a belly flop, and two shoves that meet clash.
- **Five islands:**
  - Mochi Meadow crumbles from the edge.
  - Thunder Drum sends out booms you have to jump.
  - Slip Pond is thin ice.
  - Lazy Susan is a turning dinner table swept by chopsticks.
  - Grandpa Whale rolls over in his sleep.
- **Eight animals:** each has its own weight, speed, jump and small talent. Hats unlock as you play.
- **Six pick-ups:** dumpling, hot chili, storm fan, lucky cloud, hot potato and snow cone.
- **Around the match:** a lobby, scores between rounds, a crowned winner and a rematch. There is also a two-minute dojo that teaches the controls, 2 vs 2 teams, three difficulty levels, pause, and separate volumes for music, effects and voices.

**What I checked**
- **Offline file:** it opened and played at 60 fps with no errors in simulated computer, phone and TV setups, using mouse and keys, touch and a controller.
- **Tests:** all 8 automated tests pass, including whole matches won and lost, the full dojo and every pick-up.
- **Difficulty:** the same computer stand-in won most rounds on Easy, about a third on Normal and about a fifth on Hard.
- **Online:** three to four simulated players stayed in step on every island, including when someone left, joined late or the host dropped out.

**What I couldn't check**
- I tested on simulated devices, not a real phone or TV.
- I couldn't hear the sound, so give the music and voices a listen.
- Online play was only tested between simulated machines here, so try one room with a friend first. Everyone needs the same copy of the file. In the test, a button press took about a quarter of a second to show for guests.

The source is in `games/sumo`, with a short `NOTES.md` for anyone who continues it.