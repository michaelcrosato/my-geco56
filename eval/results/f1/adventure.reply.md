Emberfall is finished: `game.html` (21.4 MB) is in the folder you start in, and it runs offline when opened from disk. The last build opened at desktop, phone and TV sizes with no errors or network requests, at 57–60 frames per second on this machine.

**The game**
- **Story:** you play Wren, carrying the last ember through an autumn valley. You relight three beacons in any order, then face Morrow, the keeper who put them out.
- **Fire is your ally:** enemies are made of ash and take more damage in firelight, so lighting a brazier with your sword changes a fight. Hits, parries and close dodges heat your blade until a heavy attack bursts into flame.
- **The sky clears** with every beacon you light. Each beacon also gives you a new power.
- **Enemies:** there are five regular kinds and an optional elite. Morrow has three phases, and in the second he snuffs the arena's fires and can barely be hurt until you relight them.
- **Off the path:** six hidden relics and four carved stones that tell Morrow's story. Enemies drop cinders, which buy upgrades at the campfires that serve as checkpoints.
- **Menus and sound:** title screen, how to play, pause, separate volume settings, three difficulties, win and lose screens, recorded voices and music that follows the danger.

**What I tested**
- An automated test plays the whole game from the first fire to the win, with its health topped up as it goes. Other tests cover dying and retrying, upgrades, relics and guarded beacons.
- On Normal, a simple bot that never dodged beat Morrow in one of three tries.
- I also ran the built file in real time with simulated touch and a simulated controller.

**Worth knowing**
- **Play time:** the bot needs just over 6 minutes on the direct route, skipping the intro and side areas. I expect 10–15 minutes for a first playthrough, but no person has timed it.
- **Real devices:** I haven't tried it on a physical phone, TV or controller.
- **Build warning:** the build tool says the controller stick doesn't move the player on TV. It only waits 14 seconds and the intro is still playing then; the stick worked in my own run once the intro was skipped.

The source and tests are in `games/emberfall`.