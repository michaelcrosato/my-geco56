**Little Kingdoms** is finished: `game.html` in this folder is one 14.4 MB file that runs offline. I opened the final build as a computer, a phone and a TV with a controller. It ran at about 60 fps with no errors and made no network requests. All of this was in simulated devices on this computer, so try it on a real phone and TV before you share it.

## The game
| Map | Waves | Its twist | Final boss |
|---|---|---|---|
| Buttercup Vale | 12 | Drop the toll gate and foes on foot bunch up behind it | King Grumble |
| Frosthollow | 14 | Foes cut across a frozen lake; land the hero on it and they all go under | Old Frostjaw |
| Emberpeak | 16 | Hot vents make towers a third stronger, but the volcano buries towers and you dig them out | Cinderwing |

- **Towers:** there are six: Archers, Cannon, Stargazer, Snow Globe, Beehive and Market. Each ends in a choice between two very different forms, each with one more upgrade. For example, bees become armour-piercing Hornets or a Honey Pot that slows foes and earns extra coins.
- **Hero:** Sir Pip, a tiny knight, leaps wherever you aim, stuns whoever he lands on and holds the road for seven seconds.
- **Foes:** nine regular kinds plus an armoured flier and the three bosses.
- **Everything else you asked for:** it has a title screen, short lessons during the first map, how-to-play cards, pause, sound settings, and win and lose screens with a replay button. I also added a field guide, recorded voices, stars and three difficulty levels.

## Testing
- **Tests:** all 11 passed, including touch and controller play and a full win on every map. After that I only enlarged two key labels, then re-ran the touch and controller tests and rebuilt the file.
- **Difficulty:** I tuned it with two computer players, not people. On Normal, the "newcomer" won every run of the first map and 2 of 5 on the third. The "experienced" one won 4 of 5 on the third. Real first-timers may find it harder.
- **Hard:** the experienced computer player lost all three of its Hard runs on Emberpeak. I eased the final boss afterwards but didn't re-test Hard, so I can't promise that map is winnable there.

The source is in `games/little-kingdoms`. All the map, foe and wave numbers are in `data.ts`, and tower prices and strengths are in `towers.ts`.