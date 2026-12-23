**Sumo Skies is finished.** It's one 11.6 MB file, `game.html`, in the folder you started me in. It opens from disk, and only online play uses the network.

## The game
- **The idea:** dumplings fall from the sky. Eating makes your animal rounder, heavier and stronger, but slower, and thin ice breaks sooner under heavy feet. A fully charged shove knocks a dumpling back out.
- **Moves:** run, jump, dash and a chargeable shove. Pressing shove in the air does a belly flop.

| Island | What changes during the round |
|---|---|
| Blossom Ring | The edge crumbles away piece by piece |
| Glacier Pond | The ice breaks underfoot and snowballs roll through |
| Thunder Drum | It tips towards the heavy side, and its beat throws everyone into the air |
| Lantern Night | Spinning bamboo poles to jump, then falling edges |

- **Pick-ups:** six: dumpling, chili, lucky balloon, thunder drum, stone daruma and shaved ice.
- **Animals:** ten, each handling differently. Eight are open from the start; a tanuki and a dragon unlock after one and three tournament wins.
- **Match:** lobby, rounds, scores between rounds, a podium ceremony and a rematch. You can also play in pairs, choose from three computer skill levels, or learn every move in the one-minute Dojo.

## What I tested
- **Final file:** it opened offline at computer, phone and TV sizes, at 58–60 fps on this machine. Mouse and keyboard, touch and controller each started a game and moved the player.
- **Automatic tests:** all seven pass, including a full match, a rematch and the Dojo.
- **Online:** simulated games stayed identical on every machine, even when someone joined late or the host left.

## What to know
- **Not tried on real devices:** I had no real phone, TV or controller, and no real internet connection between homes.
- **Sound:** I checked that sounds and music play, but couldn't listen to them.
- **Online delay:** in the simulation, guests felt about 0.4 seconds between pressing a button and seeing it happen. Playing on one screen will feel sharper.
- **Difficulty:** I set it using a simple scripted player that never dodges. It won only about one round in eight on Easy, and I made Easy a little gentler after that. If it still feels too hard, that's quick to change.

The source is in `games/sumo`, with a short `NOTES.md` for whoever works on it next.