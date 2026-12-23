Tidewater is finished: `game.html` is one 19.7 MB file with everything inside. It opened offline without errors or network requests in the engine's computer, phone and TV tests, at 54 to 59 frames per second. Those tests ran on this machine with simulated touch and controller. I haven't tried it on a real phone or TV, and I could only confirm that sounds play, not judge how they sound.

**The idea: the tide runs the town**
- Ships and fishing boats only sail at high water.
- On the last evening of each season, a spring tide floods the low ground. It soaks homes, but a flooded field then yields double.
- Sea walls keep the water out, so you choose what to protect and what to let flood.

**What's in it**
- **Building:** 17 things to build, plus a tool to clear them. Roads turn into bridges over water, huts grow into cottages and townhouses once people have what they need, and Undo works for a full game day.
- **Daily life:** people walk to work, shop, go to school and visit the tavern. Carts move goods between buildings, and the ferry brings new settlers.
- **Day and season:** the town changes from morning to night, with lit windows and lamps, and through four seasons with snow in winter.
- **Events:** floods, fires where you ring the bell for a bucket crew, a Lantern Festival, and orders from overseas.
- **Goals:** ten steps, from the first hut to a lighthouse and a stormy finale, with free play afterwards.
- **Winning and losing:** you lose after too many evenings in debt, or if everyone leaves. After most losses you can go back a few days.
- **Menus and saving:** title screen, how to play, pause, sound settings and three difficulty levels. The town saves by itself, and there's a separate Free play mode.
- **Voices:** the harbourmistress and a ship's captain speak their lines with recorded voices.

**How it was tested**
- All 10 automatic tests pass: playing the full game to a win, losing, undo, flooding, saving, and building by mouse, touch and controller.
- A scripted player following a sensible plan won on every difficulty, in roughly 33 to 40 minutes at normal speed. A person will probably take longer, though there's a 3× speed button.

The source is in `games/tidewater/`; `NOTES.md` there says what each file does.