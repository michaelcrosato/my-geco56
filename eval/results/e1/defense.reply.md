**Little Kingdoms** is finished: `game.html` in `/home/micha/dev/game` is one file (15.8 MB) that runs offline. In Chrome with real key presses and emulated touch it ran without errors or network requests, at about 60 fps on this computer.

**The idea:** the kingdoms are dioramas in wooden frames on a toymaker's table, and the foes climb out of a tipped biscuit tin. The hero ability is the *King's Die*, a giant die you aim and throw. You always see which of its six faces comes next, so the choice is when to use it.

| Map | Waves | Twist | Boss |
|---|---|---|---|
| **Applebury** | 12 | Raise the drawbridge to send foes the long way round and drop whoever is standing on it | King Grumbold |
| **Frostmere** | 14 | The lake freezes into a shortcut; shells and the die crack the ice under them | Hoarfang |
| **Cinderhold** | 16 | Hot vents speed towers up, but eruptions knock them out unless a frost tower is near | Cinderwing, a flying dragon |

- **Towers:** six kinds, each splitting into two final forms. They include guards who block the road and a windmill that only earns gold.
- **Foes:** 13 kinds plus a splitting blob, including fliers, armoured foes, healers and the three bosses.
- **Choosing:** building and upgrading opens a tray of cards showing price, effect and reach, and time slows while it is open.
- **Also in:** first-map lessons, a field guide, three difficulties, stars and records, pause, and separate volume for music, effects and voices.

**Difficulty**, from computer players at the normal setting:
- **Applebury:** a careful newcomer won every run, and one building at random won about half.
- **Cinderhold:** the careful newcomer won 2 of 5, and one that aims its towers at the boss won 5 of 5.

**Not fully checked:**
- All 11 automated tests passed. After the last small change (a shorter opening camera glide) I re-ran all but the full wins on maps 2 and 3 and a check of the wave and tower counts.
- I couldn't listen to the sound, hold a real phone or plug in a controller. Controller play was tested with simulated input, so try those three first.

The source is in `games/little-kingdoms`, with every balance number in `data.ts`.