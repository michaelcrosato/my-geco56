Sumo Skies is finished: `game.html` is one 13 MB file in this folder that opens from disk and makes no network requests offline. All 13 of my automated tests pass, including one that wins a full match and starts a rematch, and one that completes the training.

## The game
Everything turns on **weight**. Rice balls make you big and hard to push, but every island feels it.

- **Islands:** there are four, and each changes as the round goes on.
  - *Blossom Ring* falls away piece by piece.
  - *Old Mossback* is a giant turtle who leans towards the heavy side.
  - *Frostbite Pond* cracks under heavy feet.
  - *Thunder Drums* has bouncing drums and a spinning beam to jump.
- **Animals:** there are eight, each with its own weight, speed, shove and jump. Winning matches against the computer unlocks hats.
- **Pick-ups:** there are six: rice ball, chilli, rescue balloon, spring glove, iron belly and boom melon.
- **Knocked out?** You ride a little cloud round the edge and blow puffs at whoever is left.
- **A full match:** lobby, spoken announcer, scores between rounds, sudden death, a podium with prizes, and a rematch. Training is five short lessons.

## What I checked
- **In a real browser:** the title appears in about 2 seconds and the game ran at 60 frames a second at both computer and phone screen sizes, on this machine's fast graphics card. I played it with keyboard and mouse, simulated touch, a simulated controller, and two people sharing one keyboard.
- **Online:** four simulated machines stayed exactly in step, including someone joining late and the host leaving.
- **Balance:** rounds between computer players average about 17 seconds, and wins are spread across the animals.

The build tool prints "W and D did not move the player". It presses the keys during the opening bow, when nobody can move; I measured movement separately and it works.

## What I could not check
- **Sound:** I confirmed that the sounds and music play, but I couldn't listen to the mix.
- **Real devices:** I had no physical phone, TV or controller.
- **Online over the internet:** rooms use free public services to connect players, and I only tested on simulated connections. Try one room with a friend first. When opened from a file, everyone opens the same file and types the room code.

The source is in `games/sumo-skies`, with a short `NOTES.md` for anyone who continues it.