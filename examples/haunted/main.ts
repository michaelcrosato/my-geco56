// A house at night, and in it a child whom nobody sees, except in mirrors and through cameras. The lodge with the monitors lies somewhere else entirely: the door in its wall opens in the library, the hatch in its floor under the
// ceiling of the banquet hall. Two players: one stays at the monitors and tells the other where she stands. The page about mirrors, cameras and portals: ./geco docs views
import { game, type Character, type Player } from 'geco'

const HOUSE = `
  ###########
  #1...#...2#
  #.A..+..B.#
  #d...#....#
  ##+#####+##
  #....#....#
  #.C..+..D.#
  #3...#...4#
  ###########`
const LODGE = `
  ######
  #wwww#
  #ss.d#
  #L.h.#
  ######`
const NAMES = { A: 'library_old', B: 'banquet', C: 'music', D: 'nursery' } as const
/** Seconds she stays in a room before its lamps go out. */
const PATIENCE = 26

game({
  title: 'Nobody There', tagline: 'The mirrors say otherwise.', look: 'horror', music: 'whispers_from_beyond', players: { min: 1, max: 2, split: true }, controls: { fire: { label: 'Photograph', icon: 'photo_camera' }, light: true, sprint: true },
  menu: { howto: 'Edith puts out the lamps of the house, room by room. You see her only in *mirrors* and on the *monitors*. Look where she stands, turn round and photograph her: [fire]. Three pictures, and she is at peace.' },
  play(g) {
    const house = g.level(HOUSE, { style: 'manor', rooms: NAMES, legend: { 1: 'mark', 2: 'mark', 3: 'mark', 4: 'mark', d: 'mark' } }), lodge = g.level(LODGE, { style: 'bunker', at: [70, 0], rooms: { L: 'radio' }, legend: { d: 'mark', h: 'mark', s: 'mark', w: 'mark' }, dress: 0.4 }), inside = lodge.rooms[0].center, spot = (key: string) => house.find(key)[0]
    const edith = g.character('real_waif', { pos: spot('D'), name: 'Edith', speed: 3.4, tag: 'edith' })

    // Each room has a mirror in its corner and a camera over the door, whose picture is on one of the televisions in the lodge.
    const rooms = Object.keys(NAMES).map((key, i) => {
      const it = house.roomAt(spot(key))!, c = it.center, m = spot(`${i + 1}`), tv = g.prop('real_television', { pos: [inside.x - 1.35 + (i % 2) * 0.9, i < 2 ? 1.72 : 1.05, lodge.rooms[0].min.z + 0.4], scale: 1.35, body: 'none' })
      return { it, tv, lit: true, mirror: g.mirror({ at: [m.x, m.z], yaw: Math.atan2(c.x - m.x, c.z - m.z), size: [1.1, 2.1], frame: 'gold', age: 0.12, shows: edith }), view: g.view({ from: [2 * c.x - m.x, 2.9, 2 * c.z - m.z], at: [c.x, 0.7, c.z], on: tv, look: 'night', fov: 75, shows: edith }) }
    }), glass = rooms.flatMap((r) => [r.mirror, r.view]), lit = () => rooms.filter((r) => r.lit)
    for (const y of [1.02, 1.69]) g.box({ size: [2, 0.05, 0.55], pos: [inside.x - 0.9, y, lodge.rooms[0].min.z + 0.4], mat: 'wood_dark' })
    // Three empty frames beside them, for the photographs: each is a camera that takes one picture.
    const album = [0, 1, 2].map((i) => { const at = [inside.x + 0.65 + i * 0.72, 1.55, lodge.rooms[0].min.z + 0.14] as const; g.box({ size: [0.62, 0.8, 0.03], pos: [at[0], at[1], at[2] - 0.02], mat: '#2a1c12', body: 'none' }); return g.view({ on: g.box({ size: [0.5, 0.68, 0.02], pos: [...at], mat: '#0b0a09', body: 'none' }), look: 'clean', size: 400, every: Infinity }) })
    for (const x of album) x.on = false; lodge.thing('clock')?.take()

    // The ways between the two places.
    const [door, back] = g.portal(null, null, { look: 'frame', size: [1.2, 2.2], color: '#3b2a1c' }), wall = (l: typeof house, side: number) => { const [d] = l.find('d'); return g.ray([d.x, 1.12, d.z], [side, 0, 0], { max: 3 }) }
    door.put(wall(lodge, 1)); back.put(wall(house, -1))
    const hall = rooms[1].it.center, [hatch] = lodge.find('h'), [, above] = g.portal({ at: [hatch.x, hatch.z], pitch: -Math.PI / 2 }, null, { look: 'frame', size: [1.3, 1.3], color: '#3b2a1c' }); above.put(g.ray([hall.x + 2.3, 1.5, hall.z + 1.2], [0, 1, 0]))

    // She walks from room to room, sings where she stands, and when her patience ends the lamps of that room go out.
    let room = rooms[3], stays = PATIENCE; const say = (sound: string) => g.sfx(sound, { at: edith, range: 16 }), light = (r: typeof room, on: boolean) => { r.lit = on; for (const l of house.lamps) if (l.room === r.it.id) l.on = on }
    const place = (r: typeof room) => { let p = house.random({ room: r.it }); for (let i = 0; i < 20 && !r.view.sees(p); i++) p = house.random({ room: r.it }); return p } // nowhere that the camera cannot see
    const next = (runs: boolean) => { room = g.pick(lit().filter((r) => r !== room)) ?? room; stays = PATIENCE; edith.goTo(place(room), { walk: !runs }).then(() => say('ghost_singing')) }
    g.update((dt) => {
      if (g.over || (stays -= dt) > 0) return; light(room, false); g.sfx('ghost_wind', { at: edith }); if (!lit().length) return g.lose({ by: 'the dark', tip: 'The monitors show in which room she is, the mirror there shows where.' }); next(false)
    })
    // Whoever photographs her sees her, for a moment. She runs, a room gets its light back, and the picture hangs in the lodge.
    let taken = 0; const caught = (by: Character) => {
      const face = edith.pos.clone().setY(0.85); const photo = album[taken].hides(by); photo.camera.look(by.eyes, face, 34); photo.take(); edith.safe = 3; edith.rooted = 0.6; edith.face(by); say('child_laugh'); for (const x of glass) x.forgets(edith)
      if (++taken === album.length) { edith.rooted = 9; g.after(1.6, () => g.win({ mood: 'calm', text: 'She only wanted somebody to look at her.' })); return }
      g.after(1.3, () => { for (const x of glass) x.shows(edith) }); const dark = rooms.find((r) => !r.lit); if (dark) light(dark, true); next(true)
    }
    const photograph = (hero: Character) => {
      if (g.over || hero.data.busy) return; hero.data.busy = true; g.after(1.2, () => { hero.data.busy = false }); g.sfx('camera_shutter', { at: hero }); const lamp = g.light({ pos: hero.eyes.addScaledVector(hero.aim, 0.5).setY(hero.pos.y + 2.1), color: '#e8f0ff', power: 3, range: 16 }); g.tween(lamp, { power: 0 }, 0.35).then(() => lamp.remove())
      const to = edith.pos.clone().setY(0.95).sub(hero.eyes), near = to.length() < 9 && to.angleTo(hero.aim) < 0.2 && g.physics.clear(hero.eyes, [edith.pos.x, 0.95, edith.pos.z], [hero, edith]), through = g.ray(hero.eyes, hero.aim, { max: 12, ignore: hero, through: true })?.entity === edith
      if ((near || through) && !(edith.safe > 0)) caught(hero)
    }
    g.update(() => { for (const p of g.players) if (p.input.pressed('fire') && p.entity) photograph(p.entity as Character) })

    const seat = (p: Player, i: number) => {
      const hero = g.character(i ? 'real_casual_m' : 'real_guard_m', { pos: lodge.find('s')[1 - i], rot: Math.PI, control: p, camera: 'first', speed: 3.6, hold: 'real_camera_photo' }); hero.torch({ on: false }); return hero
    }
    g.state = { edith, rooms, house, lodge, album, heroes: g.players.map(seat), taken: () => taken }; g.hud.crosshair('dot')
    g.hud.count('photographs', { value: () => taken, max: 3, icon: 'photo_camera', keep: true }); g.hud.count('lamps', { value: () => lit().length, max: 4, icon: 'fire', keep: true }); g.hud.goal('Find *Edith*: she shows in mirrors and on monitors only', { at: null })
  },
})
