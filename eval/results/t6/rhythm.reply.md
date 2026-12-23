Moth Parade is finished: `game.html` (24.9 MB) sits in the folder you started me in. It opened from disk with no network requests or errors at computer, phone and TV sizes, at about 60 fps.

**The game**
- **Songs:** there are six original songs, each with its own place:

| Song | Place |
|---|---|
| Paper Lanterns | an old street at dusk |
| Lily Waltz | a pond |
| Glowcap Groove | a mushroom wood |
| Thirteen O'Clock | inside a clock tower |
| Wires in the Rain | a storm |
| The Moon Is a Door | above the clouds |

- **Notes:** the charts are made from each song's own tune and drums, in three levels. You play taps, ribbons to hold, twins, cocoons to tap open, and candles you must not touch.
- **The parade:** the moths you see are both your health and your score multiplier. Good notes bring more moths and light up the place you fly through. When none are left, you lose.
- **Special power:** golden notes fill a moon. Moonrise doubles your points and protects the parade for a while.
- **Coming back:** there are ratings, records and streaks, and new moths to unlock.
- **Two players:** a duel (against a friend or the computer), or together with one on the tune and one on the drums.
- **Getting started:** there is a lesson of under a minute, pause, and separate sound settings. A short tap test sets the delay of a screen or loudspeaker.

**What I tested**
- All 12 automated tests pass, including full songs won, lost and played by two.
- In a real browser, key presses and touches landed within about 6 ms of their notes. Controller presses were usually about 5 ms off, with a few up to 36 ms.
- The recorded tunes sit within about 3 ms of the charts for nearly every note.

**What I couldn't check**
- **By ear:** I checked the songs only by measurement (levels, balance, timing), so listen to them yourself.
- **Real devices:** everything ran in Chrome on this computer with emulated touch and controller. I haven't tried it on a physical phone, TV or controller, or in Safari.

The source is in `games/moth-parade`, and `NOTES.md` there explains how to change songs, charts or difficulty.