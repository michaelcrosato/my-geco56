Turbo Tides is finished: `game.html` (19.6 MB, everything inside) is in `/home/micha/dev/game`. I opened the final file offline on simulated computer, phone and TV set-ups. It ran at about 60 frames per second with no errors and no network requests.

**The idea of its own: the tide.** It turns several times a race and changes the track:
- **Low tide:** the shortcut is dry, marked by a green arrow.
- **Rising tide:** a wave rolls up from behind. Hop or drift as it reaches you and you surf it; miss it and you lose speed.
- **High tide:** the shortcut floods, and a fast surf lane opens on the road.

**What's in it**
- **Tracks:**

| Track | Setting | Hazard | Shortcut |
|---|---|---|---|
| Coconut Cay | sunny beach | giant crabs | sandbar across the bay |
| Neon Harbour | city at midnight | laser gates | dry canal |
| Cinder Reef | volcano at dusk | a kraken that slams the road | old lava road |

- **Racers:** eight animals, each with their own handling, favourite item and recorded voice lines. The computer drivers drift, use items and shortcuts, and make mistakes.
- **Items:** twelve, including a Tide Bell that calls a wave and Ink that splatters screens.
- **Ways to play:** a three-race cup with a podium, single races, and time trials against your ghost. One player, or two in split-screen.
- **Rewards:** winning the cup turns that racer's kart gold.
- **Menus:** title screen, how to play, pause, and separate sound, music and effects settings.

**Testing:** all 10 automated tests passed, including one that plays the whole cup through to the podium. After a last podium tweak I re-ran only the cup test, which passed. In simulated races on Normal, a good driver usually came first to third, often within a couple of seconds of the nearest rival.

**Not tested on real hardware:**
- Nobody has played it with real hands, a real phone or a real TV, so drift feel and speed on older phones are worth a quick try.
- I checked that sounds and voices play, but couldn't listen to the mix.
- Phones must be held sideways; upright, the game asks you to turn it.

The source is in `games/turbo-tides`, and nearly all the balance numbers are in `data.ts`.