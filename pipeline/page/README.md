# geco56's page at 52in1.com/lab

The page itself lives with that site. Here is what the engine made for it:

- `terrarium/` the scene of its picture: five glass boxes, each with the world of one game of round f2, and the gecko. `node pipeline/page/render.mjs <folder>` draws it and prints where the boxes are.
- `firefly-supper/` the whole game in 27 lines that the page shows and lets people play: `./geco build pipeline/page/firefly-supper --out firefly-supper.html`.
