Emberfall is finished: `game.html` in this folder (15 MB) has everything inside and opens straight from disk with no network. I could only test on this machine with simulated phone and TV screens, so try it once on a real phone, especially an older one.

**The game**
- **Look:** the valley starts as grey ash. Every fire you light brings colour back around it, and each beacon sends a wave of colour across its whole region.
- **Main rule:** fire strips ash armour. You can burn it off with a charged heavy attack, or lure the enemy into the light of a fire you lit. The boss is built around this.
- **World:** a ruined village hub leads to a flooded chapel, a burnt wood and a high ridge, in any order, each with its own challenge. After that comes the guardian's crater.
- **Enemies:** masked soldiers, hounds, fire-throwing casters and armoured brutes, plus a pack leader and a knight as minibosses. The guardian, Vaelgrim, has three phases.
- **Rewards:** each beacon grants a new power, five relics and twelve sparks are hidden off the path, and you can buy upgrades at fires.
- **Around the game:** voiced story scenes, three difficulties, checkpoints, Continue from the title, and a star rating at the end.

**What I tested**
- **Automated tests:** all nine pass, including one that plays the whole game on foot from start to ending. They also cover dying and retrying at the boss, and Continue.
- **Length:** that direct run took 9:20 with no exploring, so I expect 10–15 minutes for a first playthrough. No person has timed it.
- **Finished file:** it opened offline without errors in simulated computer, phone and TV setups, at about 60 frames per second. Mouse and keyboard, touch and controller all worked.

**Known limits**
- **Phone load:** the engine's checker says the phone version draws more objects at once than it recommends. If it stutters, lower Quality in Settings.
- **After Continue:** a few decorative effects, such as some smoke, may not show if you had already lit a beacon. This is a quirk in the engine that I couldn't track down. The brazier and beacon fires aren't affected, because I draw those separately.

The source is in `games/emberfall`; its `NOTES.md` explains what each file does.