*Last Light* is finished: `game.html` in `/home/micha/dev/game` is one 24.8 MB file with everything inside. The build check opened it offline as a computer, phone and TV. It ran at 52–60 fps with no errors or network requests, and mouse and keys, touch, and controller all worked.

**The game**
- You wake as the night engineer on an Antarctic station, 82 days before the next sunrise. A colleague, Mara, guides you by radio, and she is not what she seems.
- It runs in four parts: restore the station's power, go down to the drill shaft, come back up in the dark, then get out onto the ice.

**Three creatures, each hunting by one sense**

| Creature | How it finds you | How you deal with it |
|---|---|---|
| The Listener | Hears you, has no eyes | Crouch, hide in a locker, throw a can, wind up the gramophone, or stand by the generator |
| Moths | Come to light | Put your lamp out, or throw a flare |
| The frozen crew | Move only in the dark | Keep your lamp on them |

Light saves you from one and calls another, so batteries, flares and the few revolver rounds are real choices.

**Also in the game**
- Voiced radio and tape lines, 12 papers to read, a station plan and a noise meter.
- Three difficulty levels, checkpoints with Continue, and separate volumes for music, effects and voices.
- Four endings, each with its own short film, except that The Long Night borrows the film of whichever way you leave.

**Testing**
- All 12 automated tests pass. They include one complete run to the best ending, all four endings, dying and retrying, and continuing a saved game.
- That complete run took about 6 minutes knowing every step. I estimate 12–15 minutes for a first playthrough, but no person has played it yet.
- Difficulty is the other thing only a person can judge. A test player that never hid or fired a shot survived the station parts on Normal but died in the drill shaft, the hardest stretch. If that feels too harsh, Easy softens it.

The source is in `games/last-light`, with a short `NOTES.md` for anyone who continues it.