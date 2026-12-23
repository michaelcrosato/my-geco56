Turbo Tides is finished: `game.html` in the project folder is one 8.4 MB file that runs offline. It opened and drove without errors or network requests as a computer, a phone and a TV with a controller, at about 60 fps. Those were simulated screens on this machine, not a real phone or TV.

**The idea:** the sea takes part in the race. The tide turns about every 25 seconds: low tide opens a shortcut, and high tide floods it and sends surf over the road that boosts you. A gauge on screen shows the countdown.

| Track | Setting | Hazards | Shortcut |
|---|---|---|---|
| Coral Cove | sunny beach | giant crabs crossing the road | sandbar |
| Cinder Caldera | volcano at night | falling rocks that leave fires | causeway over a lava lake |
| Neon Harbour | flooded neon city | a Kraken that slams the road at high tide | canal |

- **Racers:** eight sea animals, each with their own kart, stats and spoken lines. The computer drivers drift, use items, take shortcuts and make mistakes.
- **Items:** twelve, including a big wave that sweeps the road and a moon pearl that turns the tide at once.
- **Modes:** a three-race cup with a podium, single races, and time trials with medals and your own ghost. Two players can race split-screen in the cup and single races.
- **Menus:** title, how to play, pause, settings (including sound, music and effects), win and lose screens, and play again.

All 11 automated tests pass, including one that wins the whole cup using only the player's own buttons. A strong test driver came 1st to 4th on Normal and won every cup race on Easy.

**Not checked:**
- I couldn't listen to the music, voices and effects, so check the volume balance.
- No person has judged how the drifting feels.
- I didn't race on Hard.

The source is in `games/turbo-tides`, with a `NOTES.md` for whoever continues. `games/lab` is my leftover test folder and can be deleted.