**Last Light is finished.** It's one file, `/home/micha/dev/game/game.html` (about 37 MB), and it runs offline when opened from disk.

## The game
You wake on Halden Station in Antarctica, 61 days after the last sunset. A woman called Ingrid talks to you over the radio and keeps asking you to bring the lights back. The papers you find explain why that is a bad idea.

**Each creature treats light and sound differently:**
- **The Still** freeze while light is on them, and move in the dark or behind your back.
- **The Moth** is drawn to light. It eats the station's lamps for good, then comes for your torch. Switch the torch off or throw a flare.
- **The Listener** has no eyes and hunts by sound. Crouch, throw a bottle, or hide in a locker and hold your breath.
- A fourth creature appears only in the final chase.

The systems feed each other: every lamp the Moth eats is one less holding the Still in place.

**There are three endings:** trust the voice, drive away early, or blow up the borehole and run for the snowcat. The title screen keeps track of which ones you've found.

## What I tested
- **Tests:** all 9 automated tests pass, covering each creature's rules, all three endings, and dying and trying again.
- **Full playthroughs:** a scripted player won the game on foot in each of its last four runs, with no deaths. One of them finished on 2 health, so the last stretch is tight.
- **Devices:** the final file opened offline as computer, phone and TV with a controller, at about 60 frames per second and with no errors. These were simulated on this machine, not real devices.

## Worth knowing
- **Length is an estimate.** The scripted player, which knows the route and the safe code, needs about 3½ minutes. I expect 10 to 15 for a first playthrough with reading, searching and sneaking, but nobody has played it fresh.
- **File size:** the title took 3 to 5 seconds to appear here, and an older phone may take longer. Most of the size is the station's surface textures.
- **Too dark or too hard?** Settings has brightness and difficulty options.

The source is in `games/last-light/`, and `NOTES.md` there explains how it fits together.