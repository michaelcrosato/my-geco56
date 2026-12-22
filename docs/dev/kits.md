# Models: how they stand, how held things point, how kits fit together

(Being written by the model library's author; the conventions below are already true for every model in assets/models except characters and creatures.)

## Everything
Metres. +Y up. The front faces +Z. The origin is where the thing touches the ground, except:
- `mount: 'wall'`: the origin is on its back, which is flat against z = 0; it sticks out towards +Z.
- `mount: 'ceiling'`: the origin is where it hangs from.
- `kit` pieces keep the origin that makes them snap (below).
- held things (`type: 'weapon'` or `hold`): the origin is the grip.

## Held things
As a person who looks along +Z would hold them out in front, with the fist at the origin:
- blades, axes, hammers, staffs, tools: the shaft runs along +Y, the cutting edge or the head faces +Z.
- guns, crossbows, wands that shoot: the barrel points along +Z, up is +Y. `muzzle: [x, y, z]` is the end of the barrel.
- bows: limbs along ±Y, the string on the -Z side, the arrow leaves along +Z. Arrows and bolts: the tip points along +Z, origin in the middle.
- shields: the front faces +Z, the strap is at the origin.
`tip: [x, y, z]` is the far end of a blade, for trails. `hold` is 'one', 'two', 'bow', 'gun', 'long' (a gun for two hands), 'shield' or 'book'.
