The game is finished: `game.html` is one 12 MB file that runs offline when opened from disk. The build check opened it offline at phone, computer and TV sizes; it ran at about 60 frames a second with no errors or network requests.

**The idea:** tiny kingdoms on a tabletop, defended by teddy bears, are attacked by things from under the bed.

| Map | Waves | Twist | Boss |
|---|---|---|---|
| Buttercup Vale | 12 | Tap the toll gate to shut the road for a while | The Sock King |
| Snowglobe Pass | 14 | Throw the die on the frozen lake and foes fall through | Old Mitten |
| Candlewick Peak | 16 | A giant candle spits wax on your towers; tap them to scrape it off | Grand Button, then Emberwing |

- **Towers:** there are six: archers, teddies who block the road, a cannon, a mage, a snow globe and a honey pot that earns coins. After the second stage, each takes one of two paths.
- **Hero ability:** you aim and throw Captain Button's giant die, and the number rolled sets how hard it hits. You can tap to aim or drag it straight from its button.
- **Foes:** there are 12 regular kinds, including fliers, armoured ones, healers and ones that split, plus the four bosses.
- **Menus and help:** there is a title screen, how to play, first-map lessons, a field guide, pause, and separate volumes for overall sound, music, effects and voices. There are also three difficulty levels, star ratings, and win and lose screens with replay.

**Testing:** all 13 automated tests pass, including winning all three maps on Normal. I also played it by script with touch, keyboard and controller-style input.

**Difficulty:** nobody human has played it, so the balance comes from computer players:
- **First map:** a clumsy one wins it on Easy and Normal.
- **Third map:** ones that build without a plan and rarely use the die or scrape off wax lose on Normal, while a careful one wins.
- **Third map on Hard:** my careful one lost every time, so it may be too tough. To soften it, lower `peak` under `TOUGH` in `games/little-kingdoms/data.ts`, then rebuild with `./geco build little-kingdoms --out game.html`.

The source is in `games/little-kingdoms`, with a short `NOTES.md` for anyone who continues it.