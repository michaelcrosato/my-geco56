**Last Light** is finished: `/home/micha/dev/game/game.html`, one 22 MB file that runs offline.

**Story:** You are Ellis Marsh, waking in isolation at Vigil Station, Antarctica, on night 61 of the polar night. Juno talks you through it over the radio, until you open the door to her room.

**What sets it apart: light is a budget.** After you start the generator, the breaker board can power only two of the station's four wings. Power opens doors, charges your torch and hides the sound of your steps, but it also thaws things you would rather leave frozen.

**Three creatures that want opposite things from you:**
- **The Listener** has no eyes and hunts by sound. Crouch, hide in a red locker, or throw a flare to lead him away.
- **The Frozen** stand still until light touches them, so you walk past with the torch off.
- **The Pale** comes in the dark. Only holding your beam on it drives it off, and that drains the battery.

**Also in the game:**
- Three endings, tracked on the title screen
- 15 rooms, eight papers and a tape to find, and 36 recorded voice lines
- A map with a task list
- Checkpoints with Continue, and three difficulty levels
- Separate volume settings for music, effects and voices

**Tests:**
- All 14 automated tests pass. They cover all three endings from wake-up to end screen, each creature's behaviour, dying and retrying, and phone layouts.
- The final file ran at 53–60 fps in emulated computer, phone and TV sessions, with no errors and no network requests.

**What I could not test:**
- **Play length:** the 10 to 15 minutes is my estimate. A test script that knows the way and skips the reading needs about 3 minutes.
- **Sound:** I checked that sounds and voices play, but could not judge the mix by ear.
- **Finale difficulty:** simulated players who used the beam, flares and gun survived 5 of 6 runs. Those who only ran died every time. You may want to tune this after watching a real person play.
- **Real hardware:** I have not run it on an actual phone, TV or controller.

The source is in `games/last-light/`, with a short `NOTES.md` for anyone who continues it.