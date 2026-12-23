`game.html` (21.7 MB) is finished in the folder you started in. It has everything inside and runs offline: when opened from disk it made no network requests and raised no errors.

## The game
You are Wren, waking on *Last Light*, a research station 1,012 metres down, at the depth where daylight ends. A friendly voice on the intercom tells you what to do.

Three creatures each answer to something different, so whatever helps against one provokes another:

| Creature | Drawn by | What works |
|---|---|---|
| **Sleepers** (the crew) | light | torch off, step aside, or throw a flare for them to follow |
| **The Sounder** (blind) | sound | crouch, stand still, hide in a locker, ring a distant intercom; rivets only drive it off |
| **The Murk** | darkness | turn round and hold your light on it |

- **Exploring:** the station opens up through a fuse hunt, restored power and Voss's key. There are nine notes and voiced dialogue.
- **Endings:** there are four, including one you'll regret.
- **Saving:** progress is kept as you go. After dying or finishing you can continue from the last save.
- **Menus:** title, how to play, pause, difficulty, and separate volume for music, effects and voices.

## What I tested
- **Automated tests:** all 10 pass. They cover both halves of the story, three of the four endings, each creature's rule, and dying then continuing. The fourth ending is the reactor ending without rescuing Teo, and I didn't play it through.
- **Fair play:** a bot that follows the rules without cheating finished on Easy and Normal in the final version. On Hard it escaped some runs and died in others.
- **Devices:** I checked the screens on computer, phone (both ways up) and TV. A simulated Xbox controller worked in the finished file for the menus, moving, looking, taking items and pausing.

## What only a person can judge
- **Length:** 10 to 15 minutes is my estimate. The bot, which knows the route and skips the notes, takes about 5.
- **Sound and scares:** I couldn't listen to the mix or judge how frightening it feels.
- **Real hardware:** it ran at about 55–60 frames per second here, but on a strong graphics card. I haven't tried a real phone or a physical controller.

The source is in `games/last-light/`, with a short `NOTES.md` for anyone who continues it.