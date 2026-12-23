Turbo Tides is finished: `game.html` (14.9 MB) is in `/home/micha/dev/game`, with everything it needs inside.

**What makes it its own:** the tide changes the track while you race.
- **Low tide:** each track's shortcut is open, marked by green arrows. Taking it saves about two seconds.
- **High tide:** the shortcut floods and a big wave rolls round the track from behind. Press drift as it reaches you to surf it on a board; miss it and you get swamped.

**What's in it**
- **Three tracks:** Coral Quay (a sunny atoll with road-crossing crabs), Cinder Caldera (a volcano with erupting vents) and Neon Undertow (a drowned city with lightning gates).
- **Eight racers:** each has their own handling, a perk and spoken lines. The computer drivers drift, use items, surf, take shortcuts and make mistakes.
- **Items and pearls:** there are eleven items, including a Moon Shell that calls the wave. Pearls make you faster and buy new boards.
- **Ways to play:** the three-race cup with podium, single races, time trials against your own ghost, and two-player split screen, with three difficulty levels.

**What I tested**
- All 11 automated tests pass, including a whole cup played through to the podium, a win, a loss and a retry.
- I opened the finished file offline and drove it with mouse and keyboard, simulated touch and a simulated controller. It ran at 60 fps with no errors and no network requests.
- In simulated races, weak drivers win on Easy and finish around third or fourth on Normal. On Hard, even a strong driver placed anywhere from first to fifth.

**What to know**
- I couldn't listen to it, so the music, effects and voices only have automated checks behind them. Give the volume balance a quick listen.
- It hasn't run on a real phone, TV or controller. The 60 fps was measured on this computer's strong graphics card, so an older phone may be slower.
- The engine's own build check reports that it can't get past the title with mouse or touch, and that the left stick doesn't move the kart. Its script gets stuck on the "Rivals" button, and on a controller you accelerate with the right trigger. My own runs got into a race and drove with all three.

The source and notes for changing it later are in `games/turbo-tides`.