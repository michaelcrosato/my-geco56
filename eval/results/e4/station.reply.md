**Last Light** is finished: `game.html` (21.5 MB) is in `/home/micha/dev/game`. It opened offline in the computer, phone and TV tests at 56–60 fps, with no errors and no network requests. Those tests used a simulated phone and TV, so try it on a real phone.

## The game
You wake at Vesper Station, Antarctica, on day 41 of the polar night. A kind voice on the radio keeps asking you to bring the lights up.

**Every light has a price.** The generator can power only one wing at a time, so choosing where the light goes also chooses what you meet:

| Creature | Rule | What works against it |
|---|---|---|
| **The Listener** | blind, hunts by sound | creep, hide in a locker and hold your breath, throw a bottle |
| **The Still** | move only in the dark | keep a light on them |
| **The Moth** | drawn to light | switch your flashlight off, or throw a flare as bait |

- **To find and use:** a heavy revolver with few rounds, limited batteries, and ten documents that tell the story.
- **Story and endings:** a mid-game twist and three endings; the title screen keeps track of which you've found.
- **Everything else you asked for:** checkpoints with Continue, three difficulty levels, how-to-play cards, pause, separate volume settings, captions for sounds, and a recorded voice cast.

## Testing
- **Automated tests:** all 13 pass, including one that plays the whole game from waking to an ending, plus one for each ending, each creature's rule, dying and continuing.
- **Worst bug found:** the Listener was too tall for the doors, so it had been stuck in one room all game. A test now guards against that.

## Worth knowing
- **Length is an estimate.** A scripted player that knows the shortest route needs about 4 minutes. With reading, sneaking and a few deaths I expect 10–15 for a first playthrough, but no person has timed it.
- **Difficulty is judged from scripted players.** On Normal they died one to three times each, without shooting, hiding or using bottles and flares. If it feels too hard or too easy, the creature numbers are together at the top of `foes.ts`.
- **There's a small bug in the engine.** `engine/ui/grave.ts` asks for a sound wave called `triangle`, but the engine calls it `tri`, so the closing sound on dark endings fails. I worked around it in the game and left the engine unchanged.

The source is in `games/last-light`, with a short `NOTES.md` for anyone who continues it.