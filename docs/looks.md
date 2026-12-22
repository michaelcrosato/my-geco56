# Looks: the art direction
> `look: 'storybook'` sets light, colour, effects, outlines, fonts and menus together. Pick it first.

| look | feels like |
|---|---|
| natural | clean, sunny, true to life |
| storybook | warm, soft, saturated: adventure, farming, cosy |
| cinematic | contrast, teal shadows, warm light: action, drama |
| toon | cel shading with ink lines: brawlers, comics |
| candy | bright and glossy: party, puzzle, casual |
| diorama | a model on a table, shallow focus: strategy, builders |
| neon | night, glow and haze: cyberpunk, arcade racing |
| horror | dark, cold, grainy |
| noir | black and white |
| dusty | sun-bleached: westerns, wastelands |
| frost | crisp, pale, blue |
| scifi | cool and precise |
| dream | hazy pastels, strong glow |
| clay | matte, soft shadows, calm |
| retro | chunky pixels, few colours |
| blueprint | white lines on blue |

- **Fine changes**: `post: { bloom: 0.9, saturation: 1.1, vignette: 0.4 }` in `game()`, or `g.render.pipeline.post.bloom = 0.9` while playing. All numbers: `./geco docs PostSettings`.
- **Change while playing**: `g.look('horror')` for a nightmare, back with `g.look('storybook')`.
- **What makes a picture good**: one strong light direction (`g.sky({ time: 'golden' })`), a clear subject in front of a calmer background, two or three main colours plus one accent for what matters (enemies, goals, pickups), something moving everywhere (grass, water, flags, dust), and variety in the size of things.
- Judge pictures small, as on the check sheet: can you tell the player, the danger and the goal apart at once?
