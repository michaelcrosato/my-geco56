**Last Light** is finished: `game.html` in this folder is one 37 MB file that runs offline with everything inside. All 16 of my automated tests pass, including one that walks the whole game from the bed to the sunrise. The file also opened offline and played with no errors at 55–59 fps with mouse and keys, touch, and a controller. Those were simulated devices on this computer, not a real phone or TV.

## The game
You are Vik, the electrician on an Arctic ice station, on the morning the sun is due back after 116 days. Marit talks you through it over the intercom.

The torch is the core of it, because the three creatures want opposite things from you:

| Creature | Hunts by | What saves you |
|---|---|---|
| **The Listener** | sound; it is blind | sneaking, lockers, thrown bottles |
| **The Moth** | light | torch off, or a flare thrown elsewhere |
| **The Still** (your frozen crew) | moves only when unlit or unseen | keeping your torch on them |

- **Progress:** the station opens up as you restore the generator, open a safe and cut the greenhouse lamps. Each step costs you something: restoring the power also thaws the crew.
- **Story:** there are 12 papers, a tape, a radio call and recorded voices. Pay attention to what Marit repeats.
- **Endings:** there are four, and the title screen tracks which ones you've seen.
- **The rest:** checkpoints, Continue, three difficulty levels, and separate volume settings for music, effects and voices.

## What I couldn't check
- **Length:** my test bot, which knows the way, finishes in about 4½ minutes. I expect 10–15 for a first playthrough with reading, hiding and getting lost, but no person has timed it.
- **Sound:** I checked that sounds and voices play when they should, but I can't hear them. Listen to the mix once with headphones.
- **File size:** 37 MB is fine opened from disk, but slow to load on a phone over a weak connection.

The source is in `games/last-light`, and `NOTES.md` there explains how it fits together and which engine bugs I worked around. I didn't change the engine itself.