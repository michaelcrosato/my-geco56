Turbo Tides is finished: `game.html` is in `/home/micha/dev/game`, one 17 MB file that runs offline. I played it through scripts and an emulated phone. Nobody has played it by hand on a real phone or TV, or listened to the sound.

**The idea:** every track has a shortcut that the tide opens and floods. A clock at the top of the screen and arrow signs at the entrance show when it's safe. One item, the Tide Bell, turns the tide on the spot.

| Track | Setting | Hazard | Shortcut |
|---|---|---|---|
| Sunfish Bay | tropical beach | crabs crossing the road | sandbar |
| Neon Harbour | flooded city at night | laser gates that swap sides | old canal |
| Cinder Caldera | volcano | a dragon dropping fireballs | causeway through lava |

- **Racers:** there are eight, each with their own handling, special trait and recorded voice lines. The computer drivers drift, use items, make mistakes and judge the tide. In most test races the top places were within a few seconds of each other.
- **Racing:** drifting charges a three-stage boost. There are 12 items, ramps, boost pads, and pearls that make you faster until you're hit.
- **Modes:** Tide Cup with points and a podium, Single Race, Time Trial against your own ghost, a short Driving School, and split screen for two.
- **Extras:** pearls also buy kart colours in a paint shop.

**Testing:** all eight automated tests pass, including a full cup through to the podium. I also opened the finished file offline in Chrome and raced with the keyboard, a simulated controller and simulated touch. It ran at about 55–60 frames per second on this computer with no errors.

- **Build warning:** the build tool prints "did not move the player". It stops checking while karts are still held at the countdown; they drove normally in my browser runs.
- **Split screen on a phone:** I only tested two players with computer-driven karts. The on-screen buttons control player one only, so I expect player two needs a controller or keyboard.
- **Try first:** check how it runs on your phone, and whether the Normal rivals feel right. Easy and Hard are in Settings.

The source is in `games/turbo-tides`, with a `NOTES.md` for anyone who continues it.