# The planned game API, by module

`g` is the Game. Names and shapes here are the contract between modules; authors may add options, not rename.
Already built: core (scenes, entities, events, timers, tweens, random), physics, render (looks, camera, lamps), batches, materials, props.

## input — engine/input/input.ts (plus keyboard, gamepad, touch, glyphs files beside it)
```ts
game({
  controls: { jump: true, attack: { pad: 'x', key: 'mouse0', label: 'Strike', icon: 'sword' }, map: { key: 'KeyM' } },   // or ['jump', 'attack']
  players: 1 | { min: 1, max: 4, bots: true, split: true },
})
```
- Every game always has a move stick and a look stick/mouse unless `controls: { move: false, look: false }`. Pointer games set `controls: { pointer: true }` (no sticks on touch; taps, drags, pinch instead).
- About 40 well-known action names carry sensible defaults (pad button, key, touch place, icon, label): jump attack heavy block roll dash sprint crouch interact fire aim reload next prev item special gas brake drift boost lookback honk skill1..4 map inventory build sell upgrade confirm cancel ready …. `true` or listing the name is enough. Clashing defaults are resolved automatically; an unknown name needs at least a label.
- `class Player { index; name; color; local; bot; device: 'keyboard'|'gamepad'|'touch'|'remote'|'bot'; input: Input; entity?: Entity; camera: CameraRig; score; data; think?: (p, dt) => void }`, `g.players: Player[]`, `g.player` (first local), `g.input` (= g.player.input).
- `class Input { move: {x,y} (raw stick, x right, y forward); dir: Vector3 (the same turned by that player's camera, on the ground plane, length 0..1); yaw; pitch (where the player's camera looks); down(a), pressed(a, within = 0 seconds), released(a), held(a) seconds, value(a) 0..1; pointer: { x, y (0..1), down, pressed, released, tap, dragX, dragY, zoom, ground: Vector3 (where it meets the world), over?: Entity }; rumble(strength, seconds); set({ move?, dir?, yaw?, pitch?, press?: string[], hold?: string[] }) for bots and tests }`
- Sampled once per step into a compact `InputFrame` (fixed-size, quantised) so that recording, bots, tests and online play all feed the same path. Camera yaw/pitch belong to the frame. `g.inputs.sample(player): Uint8Array`, `g.inputs.apply(player, bytes)`.
- Keyboard + mouse (pointer lock for third/first person, with a clean click-to-play and release), gamepads (hot-plug, dead zones, rumble, standard + common non-standard mappings), touch (floating stick on the left, look by dragging on the right, action buttons with icons laid out for thumbs, sized for the device, safe areas, never overlapping the HUD), TV remote (arrows + OK + Back). Several local players: gamepads one each, keyboard shared by two halves (WASD+… and arrows+…).
- `g.glyph(action, player?)` gives a small HTML chip for the device in use: a keycap, a coloured pad button, or the touch icon. Prompts change at once when the player switches device.
- Rebinding and sensitivity/invert are stored in `g.save.$controls`; the ui module draws the screen for them.

## ui — engine/ui/ui.ts (shell, hud, menus, dialogue, themes)
Shell, for free in every game: title screen over a live 3D backdrop, Play (or a list of modes/levels), How to play (from the controls, with glyphs), Settings (music, sound, quality, look sensitivity, invert, shake, controls), Credits (from the assets used), pause (Escape / Start / button), win and lose panels, fades between scenes, "rotate your phone" when needed, loading. All of it works with touch, mouse, keyboard, gamepad and TV remote, with sounds.
```ts
game({ menu: { modes: [{ id: 'cup', label: 'Grand Prix', text: '…', scene?: 'play', params?: {} }], levels: [{ id, label, text, locked?: (save) => boolean, scene?, params? }], options: { difficulty: { label, choices: ['Easy','Normal','Hard'], value: 'Normal' } }, howto: '…extra lines', backdrop?: (g) => void, credits?: '…' }, orientation: 'any'|'landscape'|'portrait' })
g.option('difficulty')            // the player's choice
g.win({ title?, text?, stats?: { Time: '1:23', Coins: 40 }, stars?: 0..3, next?: { label, scene?, params? }, delay? }); g.lose({ … }); g.pause(); g.resume()
g.hud.bar('health', { value: () => hero.hp, max: () => hero.maxHp, icon: 'heart', color, at: 'top-left' })   // smooth, with damage trail and low warning
g.hud.count('coins', { value: () => n, icon: 'coin', at: 'top-right', format? })  g.hud.text(id, { value, at, size })  g.hud.timer(id, …)
g.hud.goal('Relight the three beacons', () => `${n} / 3`)     g.hud.toast(text, { icon, kind })    g.hud.banner('Wave 3', 'Fliers incoming', seconds)
g.hud.boss(entity, 'Name')  g.hud.health(entity, { always? })  g.hud.marker(entityOrPlace, { icon, label, color, edge: true, distance: true }) → { remove() }
g.hud.minimap({ range, shape, icons: { enemy: 'red' }, at, north? })  g.hud.crosshair(kind)  g.hud.prompt(text, action)  g.hud.popup(at, '-20', { color, size, crit })
g.hud.slots(id, { items: () => […], selected, at: 'bottom' })   g.hud.html(id, '<b>…</b>', { at }) → HTMLElement   g.hud.hide(id) g.hud.show(id) g.hud.remove(id)
await g.say(who: Entity | string, 'text', { portrait?, voice?, seconds? })     await g.ask('Open the gate?', ['Yes', 'No'])  → index
await g.menu({ title, text, items: [{ id, label, text, icon, cost, locked, model?, image?, stats?: { Speed: 0.8 } }], columns?, cancel? }) → id    // shops, upgrades, character select with 3D previews; per player with { player }
g.ui.panel(html, { title }) → { close(), el }        g.ui.theme(name | tokens)
```
Themes (from `look`): clean storybook cinematic comic candy craft neon horror noir western scifi soft pixel tech. Each has its own fonts, frames, buttons, icons colour, motion. HUD anchors: top-left top top-right left right bottom-left bottom bottom-right center; items at one anchor stack, never overlap, and stay clear of notches, touch controls and TV overscan. Each split-screen player has their own HUD: `player.hud`.

## audio — engine/audio/audio.ts
`g.sfx(name, { at?: Place|Entity, volume?, pitch?, vary?, loop? }) → { stop(fade?), set({ volume, pitch }) }` library or synthesised (`'synth:laser'`, or your own recipe `{ wave, freq, to, seconds, noise, … }`), small random variation, voice limits, distance and panning, muffling behind walls (cheap). `g.music(name | null, { fade, volume, from? })` crossfades, loops seamlessly at the track's loop points; `g.music.mood(0..1)` ducks/filters/adds a percussion layer for tension. `g.ambience(name | [names] | null)`. `g.audio.reverb('none'|'room'|'hall'|'cave'|'outdoor')`, `g.audio.duck(seconds)`, volumes from settings, unlock on first gesture, pause when hidden. `game({ music: { title: 'x', play: 'y' }, sounds: { click: 'ui_soft' } })`. Interface sounds and footsteps by surface are automatic.

## fx — engine/fx/fx.ts
`g.fx(name, at, { scale, color, dir, on, amount, seconds, loop }) → { stop() }`, about 60 presets that look current: explosions (small, big, cartoon, magic), fire, smoke, steam, dust (land, step, skid), sparks, hit (slash, blunt, magic), blood (red, green, off by default in soft looks), muzzle, shell, splash, ripple, bubbles, rain hit, snow puff, leaves, petals, feathers, confetti, fireworks, coins, sparkle, heal, levelup, buff aura, shield, portal, teleport, lightning, frost, poison, dust motes, fireflies, embers, magic trail, energy charge, shockwave, ground crack, warp, stars, glitch…. `g.fx.define(name, recipe)`. `g.trail(entity, { color, width, seconds, from?, to? })` ribbons (sword arcs, tyres, projectiles); `g.decal(name | texture, at, { size, normal, seconds, color })` (blob shadow, scorch, blood, footprints, tyre marks, magic circle, target ring); `g.beam(from, to, { color, width, seconds })`; `g.ghost(entity, { color, seconds })` after-images; `g.shockwave(at, …)`.
Screen: `g.shake(0..1)`, `g.flash(color, amount, seconds)`, `g.slowmo(scale, seconds)`, `g.hitstop(seconds)`, `g.rush(0..1)`, `g.explode(at, { r, damage, push, from, fx, sfx })` (damage falls off, pushes bodies and characters).

## sky — engine/world/sky.ts
`g.sky({ time: 'dawn'|'morning'|'noon'|'afternoon'|'golden'|'sunset'|'dusk'|'night'|'midnight' | hour, weather: 'clear'|'fair'|'cloudy'|'overcast'|'fog'|'rain'|'storm'|'snow'|'blizzard'|'dust'|'ash', clouds?: 0..1, stars?, moon?, planets?: [...], haze?: 0..2, tint?, sunYaw?, hdri?: name, space?: true, indoor?: true | color, cycle?: minutes per day, wind?: 0..2 }) → Sky` with `set(o, seconds)` to change smoothly. Beautiful volumetric-looking clouds baked into a cube map, sun disc, moon, stars and Milky Way, aerial perspective that matches the sky's own colours, lightning, precipitation with splashes and accumulation. Sets sun, air, environment light and the wind globals. `g.sky()` alone is a lovely afternoon.

## world — engine/world/world.ts (terrain, biomes, grass, water, scatter)
`g.world({ biome, size = 200, seed, hills = 0..2, water?: level | false, time, weather (passed to sky), trees = 1, grass = 1, flat?: [{ at, r }], paths?: [points…], edge?: 'cliffs'|'water'|'mountains'|'forest'|'none', height?: (x, z) => metres, details? }) → World` with `height(x,z)`, `normal`, `slope`, `surface(x,z)` ('grass','rock','sand','snow','path','water','mud'), `random(o)` a free spot, `clear(at, r)`, `path(points, { width, mat })`, `flatten(at, r, height?)`, `spots(n, { apart, from, near water? })`. Biomes: meadow forest pinewood autumn jungle swamp desert canyon savanna beach island snow tundra volcano alien moon farmland graveyard wasteland mushroom crystal cherry. `g.scatter(names, { count, area?, r?, from?, avoid?, scale?: [a,b], on?: surface, tag?, body?, seed? })`, `g.grass({ … })`, `g.water({ level, area?, kind: 'lake'|'ocean'|'river'|'lava'|'slime', waves })` with depth colour, foam at shores, refraction, reflections of the sky, buoyancy `g.water.height(x, z)`; edges of the world keep players in without invisible walls being felt.

## level — engine/world/level.ts (built places)
`g.level(rows: string[] | string, { cell = 4, style, legend: { 'E': (at, cell) => …, 'B': 'barrel' }, floor2?: … })` builds from an ASCII map: `#` wall, `.` floor, `+` door, `~` water, `^` stairs up …, chooses the right wall, corner, T and doorway pieces itself, adds floors, ceilings (optional), light and props by style; returns `{ cells, at(col,row), find('P'), rooms, size }`. Styles: dungeon castle crypt cave temple sewer mine house tavern village scifi station lab spaceship office city warehouse school hospital blocks platformer toy. `g.dungeon({ style, rooms, seed, size })` generates one. `g.city({ blocks, style, seed })`, `g.building({ style, size, floors })`, `g.track({ points, width, style, … }) → Track` (road mesh, kerbs, barriers, scenery hooks, `at(t)`, `nearest(pos)`, banking, bridges), `g.village({ … })`, `g.arena({ shape, r, style })`, `g.fence(points, name)`, `g.stairs`, `g.platform({ move: [points], seconds })`, `g.door(o)`.

## char — engine/char/character.ts, anim.ts, controller.ts, creature.ts
`g.character(model, { control?: true | Player, camera?: CameraMode | CameraOptions, speed, run, jump, hp, team, hold?: { right, left, back }, tall, brain?, … }) → Character extends Entity`: capsule controller (slopes, steps, moving platforms, coyote time, jump buffer, variable jump), automatic movement animation (idle, walk, run, sprint, strafe, crouch, jump, fall, land, swim, climb), leaning, foot planting, look-at, hit flash and flinch, death falls. `play(move, { speed, loop, upper, fade, at: [[0.3, fn]] }) → Promise`, `move(dir, run?)`, `jump()`, `dash()`, `hold(slot, model)`, `wear(part, on)`, `strike({ … })`, `say()`, `ragdoll()`, `emote`.
`g.creature(spec, options)` grows a smooth, animated creature from a short description: `{ body: 'round', kind: 'panda', legs: 2|4|0|6, arms, ears, tail, horns, wings, eyes, colors… }`, with 20 named kinds.

## ai — engine/ai/ai.ts
`g.brain(e, 'melee'|'ranged'|'charger'|'swarm'|'guard'|'flee'|'wander'|'boss'… | { … })`, `e.goTo(place, { speed, near })`, `e.chase(target)`, `e.wander(r)`, `e.patrol(points)`, `e.stop()`; `g.nav` (path finding over whatever was built, several storeys), `g.path(a, b)`; senses (sight cone, hearing `g.noise(at, loudness)`), attack slots so groups take turns, separation; `g.waves([{ enemies: { name: count }, every, delay }], { spawn, onWave, onClear })`.

## vehicle — engine/kit/vehicle.ts and racing.ts
`g.vehicle(model | { … }, { kind: 'kart'|'car'|'bike'|'truck'|'boat'|'hover'|'plane'|'heli'|'ship'|'tank', control?, power, grip, drift… }) → Vehicle` arcade handling that feels great at once; skids, engine sound, smoke, wheels, body roll. `g.race({ track, laps, racers: […] }) → Race` (countdown, positions, laps, AI drivers with personalities, rubber band, results).

## net — engine/net/net.ts
`game({ players: { max: 4, online: true } })` adds "Play online" to the title: create a room (4-letter code, link, QR) or join. Lockstep over WebRTC data channels, host orders the inputs, late join by replay, leaver becomes a bot, desync check. Game code does not change: read `g.players`. `g.net.status`, `g.net.host`. `./geco net <game>` tests it.

## kits — engine/kit/*.ts
combat (weapons, projectiles `g.shoot`, melee arcs, pickups `g.pickup`, `g.interact`, inventory), shooter (first-person arms and guns), defense (paths, towers, waves, build pads), grid (tactics and puzzle boards, drag and drop), quests/dialogue, spawners, checkpoints, day cycle, economy.
