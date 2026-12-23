Little Kingdoms is finished. It's one file, `/home/micha/dev/game/game.html` (15 MB), and it plays offline when you open it from disk.

**Three kingdoms, unlocked in order**

| Kingdom | Waves | Its twist | Boss |
|---|---|---|---|
| Thistledown (river valley) | 12 | A mail train flattens anyone on its tracks | King Grumble, who calls in guards |
| Saffron Sands (desert) | 14 | Sandstorms move the road and uncover treasure chests | Queen Scarabet, who dives under the sand |
| Winterhold (snowy night) | 16 | Blizzards freeze towers far from a fire; tap the ice to break it | Jarl Grumble midway, then the frost dragon Old Rime |

- **Towers:** there are six, and at stage III each learns one of two crafts, so twelve in all. Each craft has its own look and effect. Some combine: chill foes and then blow them up, and they shatter.
- **Hero:** Dame Pommel leaps where you aim, stuns the crowd and holds the road for a few seconds. Time slows while you aim.
- **Enemies:** eight common kinds, including fliers and armoured foes, plus a few that appear in only one kingdom and the bosses.
- **Everything else:** a title screen, lessons during the first map, a field guide, pause, separate volumes for music and effects, three difficulties, stars, best scores and spoken lines.

**Testing**
- All 17 automated tests passed. They include computer-played wins on all three maps, though on the last two the computer got extra starting coins.
- After a final spacing change to the button key hints, I re-ran only the building and hero tests, and they passed.
- The final file opened offline at 60 fps in simulated computer, phone and TV setups. Play was started by mouse, touch and controller.

**Difficulty on Normal, from computer players that never use the hero**
- **Thistledown:** careful and careless players both won, keeping about 70–100% of their lives.
- **Winterhold:** a careful player just held on with about 40%, and a casual one lost about half the time.
- **Winterhold on Hard:** it beat the careful computer player both times, so expect to need the hero there.

No person has played it and I can't hear the sound, so try it on a real phone and listen to the music and voices. Difficulty is changed in Settings, not on the map screen.

The source is in `games/littlekingdoms`, and its `NOTES.md` explains where to change the balance.