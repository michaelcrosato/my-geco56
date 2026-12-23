**Last Light is finished: `game.html` in `/home/micha/dev/game` is one 28.6 MB file that runs offline.**

You are Kit, the electrician at Vesper Station in the Antarctic, waking from a fever in the middle of the polar night. The whole game turns on light, and each creature treats it differently:

| Creature | What it wants | How you survive |
|---|---|---|
| **The still ones** (the crew) | Light holds them; in the dark they walk | Keep your torch on them, throw a flare, or spend two bullets |
| **Reyk**, the blind driller | He hunts by sound | Sneak, throw a bottle the other way, or hide in a locker and hold your breath |
| **The Moth** | It comes to light and drinks it, and the lamps die around it | Put your torch out and wait, or lure it off with a flare |

- **Trade-offs:** the torch that stops the crew calls the Moth, and a gunshot calls Reyk.
- **Story:** you restore power, cross ten rooms and read eight papers. A voice on the radio guides you, and it is not what it seems.
- **Endings:** there are four, and the title screen keeps track of the ones you have found.
- **Extras:** there are three difficulty levels, checkpoints, and Continue from the title screen. Sound, music and effects have separate volume settings.

**What I tested**
- All 11 automated tests pass. They play to three of the four endings from start to finish; I only checked the closing scene of the fourth.
- The final file opened offline at 55–60 fps in simulated computer, phone and TV setups, using mouse and keyboard, touch and a controller.
- I also ran a scripted player that can be hurt. In the last three full runs it finished with no deaths, no deaths and one death.

**What I couldn't confirm**
- **Length:** the scripted player knows the way and finishes in five to six minutes. I expect 10 to 15 for a first playthrough, but no person has timed it.
- **Sound:** I couldn't listen to the sound or the voice acting, so play a few minutes with headphones.
- **Real devices:** I didn't have a physical phone or TV to try it on. At this file size, an older phone may take a while to load it.

The source is in `games/last-light`, with a short `NOTES.md` for anyone who wants to change it.