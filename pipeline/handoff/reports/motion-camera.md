# What the builder of `motion-camera` reports

Package 10, camera and controls, is finished on wt/motion-camera (15a72f5, clean, types pass).

**Done**
- **Camera** (new `engine/render/behind.ts`): everything section 14 promises. Where closing up would end on top of him, it goes over the top at its distance. `OPERATOR` holds its numbers, as sliders in the playground.
- **`controls: ['hero']`**: section 11's layout. RT sprints as far as it is pulled. On touch: Jump, Roll, Crouch; Use appears only with something to use. A tapped crouch ends with a leap, slide or sprint.
- **`tools/thumbs.mjs` and `strip.mjs --by pad|touch|keys`**: press through emulated devices. At stations, left now counts from `face`.

**Measured, old to new**

| | old | new |
|---|---|---|
| three jumps, aim up and down | 1.30 m | 0.68 m |
| small room, turning | 5.1 rad/s | 1.45 |
| small room, hidden | 30 % | 3 % |
| small room, pictures inside walls | 34 | 0 |
| `lower`, most against him | 63 m/s | 23 |
| cliff, jerk (95 in 100) | 837 m/s² | 39 |

- My camera laid over the five sibling branches: it turns by itself at most 1 rad/s (95 in 100). Only the rope station had pictures inside something (3).
- All ten stations of my branch: controller and thumbs make the same moves as the script and end within 0.6 m. Keys do too, except `target`: eight directions are too few.
- Cost: about 44 µs a picture in the open (before 24), 150 in a small room.

**Tests**
- motion-camera 8, new, without a browser.
- In the browser, all pass: input 35, yard 10, face 24, combat 25, ability 15, crowd 17, pads 8, docs 39, critic 16, commands 12.
- `./geco check playground`: no errors, four notes.
- I did not run the whole suite.

**Other than planned**
- The rim still sprints past 1.32 of the stick's radius; at .9 a full push would always sprint.
- New key Z: keys can now tiptoe and walk.
- `physics.ts`: thin roofs from 1.4 m stop the camera.
- 13 recorded runs written anew: rules identical to the bit, only the picture part differs.

**Open**
- Nobody has played it with a real controller, phone or graphics card.
- Single cuts remain: 82 m/s once in `ring` on wt/motion-world.
- Against a wall in a small roofed room he is hidden 3 to 6 % of the time.
- The locked view reaches 4.9 rad/s when he runs past the target.

**For the integrator**
- `tools/strip.mjs` will conflict with air, walls and hands.
- After merging: `npm run gen`, then `RECORD=all node --test tests/motion-face.test.mjs`; air, hands and habits recorded anew too.
- The camera reads only `cue.on`, `tall` and `landing`, so new moves must set them.
- Use shows on touch only after the `usable` event.
- The lawn's card says "a little push", which no key can do.
