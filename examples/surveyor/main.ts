// The last blank sheet in the atlas: an island of four kilometres with a burning mountain, a canyon and nobody's name on anything. Fly over it, land, walk, glide, and put five places on the map.
import { game, vehicleControls, type Game, type MapPlace, type Player, type Vehicle } from 'geco'

type XZ = [number, number]
// ---- the island ----
const near = (x: number, z: number, [cx, cz]: XZ, r: number) => Math.max(0, 1 - Math.sqrt((x - cx) ** 2 + (z - cz) ** 2) / r), ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t) }
const FIRE: XZ = [560, -620], CAPE: XZ = [-420, -1330], STRIP: XZ = [60, 1200], HOB: XZ = [-930, -300], GATE: XZ = [-150, -262], REEF: XZ = [1290, 560]
/** The canyon runs from the foot of the mountain to the west coast: how far a place is from its middle, and how far down it one has come. */
const canyon = (x: number, z: number) => { const t = Math.min(1, Math.max(0, (260 - x) / 1700)); return [Math.abs(z - (-330 + t * 520 + Math.sin(t * 9) * 150)), t] }
/** The height of a place: x, z, and what nature would have put there. All else follows from it: rivers, woods, beaches, the map. */
function island(x: number, z: number, wild: number) {
  let y = wild * 0.9; const [d, t] = canyon(x, z), table = ease(near(x, z, [-560, -40], 1050) * 2.1); y += table * (74 - y * 0.35) // high ground in the west
  if (x < 320) y -= (y - (26 - t * 24)) * ease((74 - d) / 46) * ease(table * 3)
  const c = near(x, z, FIRE, 860), rim = 0.875; y += c < rim ? c ** 2.1 * 470 : rim ** 2.1 * 470 - ease((c - rim) / 0.07) * 58 // the mountain, ever steeper, with a crater in its top
  return y + ease(near(x, z, CAPE, 260) * 1.6) * Math.max(0, 44 - y) // and a cape for the light
}

// ---- what somebody has left there ----
const lighthouse = (g: Game) => g.model((m) => {
  m.paint('#f3eee0'); m.lathe([[4.2, 0], [3.7, 1], [2.6, 17], [3.3, 17.6], [3.3, 18.2], [0, 18.2]], 20); m.paint('#c8402c'); for (const y of [4, 11]) m.lathe([[3.55 - y * 0.075, y], [3.3 - y * 0.075, y + 3.4]], 20)
  m.paint('#2b2f36', 'metal'); m.around(10, 3.1, () => m.cylinder(0.05, 1.1).at(0, 18.7)); m.around(8, 1.75, () => m.cylinder(0.07, 2.6).at(0, 19.5)); m.lathe([[2.3, 20.8], [1.4, 21.9], [0.2, 22.6], [0, 23.4]], 16); m.paint('#ffe9a8', 'glow'); m.ball(0.9).at(0, 19.5); m.paint('#5a3a24', 'wood'); m.box(1.3, 2.3, 0.4).at(0, 1.15, 4)
})
const gate = (g: Game) => g.model((m) => { m.paint('#7d776c', 'stone'); for (const s of [-1, 1]) { m.box(1.7, 7.4, 1.5, 0.3).turn(0, s * 0.12, s * 0.05).at(s * 3.4, 3.7); m.box(2.3, 0.8, 2.1, 0.25).at(s * 3.4, 0.2) } m.box(10.4, 1.4, 1.7, 0.35).at(0, 7.9); m.box(7.6, 0.8, 1.3, 0.25).at(0, 9); m.paint('#e8c65a', 'glow'); m.ring(0.62, 0.1).turn(Math.PI / 2).at(0, 7.95, 0.92) })
const wreck = (g: Game) => g.model((m) => { // ribs, a keel, some planks and a rag of sail
  m.paint('#4a3525', 'wood'); m.box(0.7, 0.9, 25, 0.1).at(0, 0.3); for (let i = 0; i < 11; i++) { const z = i * 2.2 - 11, w = 3.6 * Math.sqrt(Math.max(0.12, 1 - (z / 14) ** 2)), h = 3.6 + Math.abs(z) * 0.14 - (i % 4 === 2 ? 1.6 : 0); m.both(() => m.tube([[0.2, 0.4, z], [w * 0.75, 1, z], [w, 2.3, z], [w * 0.98, h, z]], 0.17)) }
  m.paint('#6d5139', 'wood'); for (let i = 0; i < 7; i++) if (i !== 3) m.both(() => m.box(0.14, 0.42, 21 - i * 0.8, 0.03).at(2.1 + i * 0.22 - (i > 4 ? (i - 4) * 0.12 : 0), 0.9 + i * 0.46)); m.paint('#8a6a4a', 'wood'); for (let i = 0; i < 5; i++) m.box(5.4 - i * 0.3, 0.12, 0.6, 0.02).at(0, 2.7, -4 - i * 0.7)
  m.paint('#5a4230', 'wood'); m.cylinder(0.24, 9).turn(0.5, 0, 0.16).at(0.4, 5, 1.6); m.paint('#d9cfb8', 'cloth'); m.box(3.4, 2.6, 0.05).turn(0.5, 0.1, 0.2).at(1.4, 6.6, 3.4)
})

/** The five places without a name, and what the log will say of them. */
const PLACES = [
  { name: 'Marigold Reef', icon: 'sailboat', at: REEF, r: 55, text: 'So this is where she went.' },
  { name: 'Old Mole Light', icon: 'lighthouse', at: CAPE, r: 45, text: 'Somebody still winds the lamp.' },
  { name: 'Cinder Mouth', icon: 'volcano', at: FIRE, r: 130, text: 'Boots: ruined. View: worth it.' },
  { name: 'The Sunday Gate', icon: 'gate', at: GATE, r: 40, text: 'It opens on nothing at all.' },
  { name: 'Hob\u2019s Acre', icon: 'house_simple', at: HOB, r: 45, text: 'One sheep, one kettle, no neighbours.' },
]
const RUMOURS = ['Pilots talk of a *light* on a cape in the north', 'Somebody\u2019s *chimney* smokes on the high ground in the west', 'A ship went missing off the *east* coast', 'The road from the airstrip must lead *somewhere*']

game({
  title: 'The Last Blank Map', tagline: 'Five places without a name. A small red plane.', look: 'storybook', theme: { accent: '#ffb52e' }, music: { play: { style: 'folk', mood: 'bright' } }, players: { max: 2, split: true },
  controls: vehicleControls('plane', { move: true, look: true, jump: true, sprint: true, interact: true, map: true, call: { key: 'KeyC', pad: 'y', label: 'Whistle', icon: 'bell' } }),
  menu: { howto: 'Nobody has drawn this island yet. Fly until something looks odd, land beside it and walk up to it: then it is on the map. [map] opens the map, and a click on it leads you there.' },
  play(g, { time = 8, weather }: { time?: number | string; weather?: string }) {
    const S = g.state, west: XZ = [STRIP[0] - 150, STRIP[1]], world = S.world = g.world({ biome: 'island', size: 4000, seed: 'skerry', time, weather, height: island, flat: [{ at: FIRE, r: 58 }, ...[-170, -85, 0, 85, 170].map((x) => ({ at: [STRIP[0] + x, STRIP[1]] as XZ, r: 46, height: 7 }))], paths: [[west, [STRIP[0] + 150, STRIP[1]]], [west, [-300, 760], [-760, 330], [HOB[0], HOB[1] + 26]]], width: 9 })
    g.water({ kind: 'lava', area: { at: FIRE, r: 48 } }); world.clear(FIRE, 74)
    const places: MapPlace[] = S.places = PLACES.map((p) => g.map.place(p.name, p.at, { r: p.r, icon: p.icon, text: p.text })); g.hud.minimap({ range: 260 })

    // The five places.
    const top = g.groundAt(...CAPE) + 19.5; lighthouse(g).put({ pos: CAPE, body: 'static' }); gate(g).put({ pos: GATE, rot: 1.2, body: 'static' }); wreck(g).put({ pos: [REEF[0], -0.6, REEF[1]], rot: [0.06, 0.7, 0.24], body: 'static' })
    const lamp = g.light({ pos: [CAPE[0], top, CAPE[1]], toward: [CAPE[0], top - 5, CAPE[1] + 50], color: '#ffe2a0', power: 9, range: 260, cone: 0.3, glow: true }); g.frame(() => { lamp.dir.set(Math.sin(g.time * 0.7), -0.1, Math.cos(g.time * 0.7)).normalize() })
    const home = g.level('\n#=##+##\n=.B...#\n#.....=\n##=#=##', { style: 'house', at: HOB, rooms: { B: 'living' }, outside: { walls: 'logs', roof: 'thatch', door: '#a8452f', sign: 'Hob', chimneys: 1 } }), { x, z } = home.entrance
    g.creature('sheep', { pos: [x + 5, z + 4], brain: 'wander' }); const hob = g.character('monk', { name: 'Hob', pos: [x + 2, z + 1.5], rot: 0.5 }); g.use(hob, { label: 'Talk', run: () => g.say(hob, 'A map? Put me down as *Hob\u2019s Acre*, then. And if you see a light on the north cape: that is nobody. I have asked.') })

    // A plane for each, and a way to have it back from anywhere.
    const planes = S.planes = g.players.map((p: Player, i) => {
      g.character(i ? 'mage_f' : 'ranger_f', { control: p, pos: [west[0] + 32 + i * 5, west[1] + 8], rot: Math.PI / 2, skills: ['glide', 'wall', 'ledge'] })
      const plane = g.vehicle('plane', { style: 'prop', color: ['#d8402c', '#2f7fd0'][i], driver: false, speed: 78, pos: [west[0] + 22 + i * 18, west[1]], rot: Math.PI / 2 }); g.use(plane, { label: 'Fly', r: 5, when: () => !plane.rider, run: (who) => plane.enter(who) }); return plane
    }) as Vehicle[]
    g.update(() => g.players.forEach((p, i) => {
      const e = p.entity, plane = planes[i]; if (!e || e === plane || !p.input.pressed('call')) return; const [spot] = world.spots(1, { near: e.pos, r: 45, from: e.pos, room: 6, apart: 0 })
      if (!spot || plane.dist(e) < 30) g.hud.toast(spot ? 'It is right there' : 'No room for a plane here'); else { plane.reset(spot, Math.atan2(e.pos.x - spot.x, e.pos.z - spot.z)); g.fx('dust', spot, { scale: 4 }); g.sfx('human_whistle', { at: e }); g.hud.toast('Down it comes', { icon: 'check' }) }
    }))
    g.on('found', () => { if (places.every((p) => p.found)) g.after(4, () => g.win({ title: 'The map is finished', text: 'Five names, and every one of them yours.', stars: 3, best: { Time: g.time } })) })
    g.hud.goal('Put *five places* on the map', { at: null, value: () => `${places.filter((p) => p.found).length} / 5` }); g.hud.hint('Your plane is on the strip: [interact] to climb in'); g.after(26, () => g.hud.hint('[interact] climbs out, up here as well: then hold [jump] and glide', { once: 'glide out' }))
    RUMOURS.forEach((r, i) => g.after(70 + i * 75, () => { if (places.filter((p) => p.found).length < 2 + i) g.hud.toast(r, { icon: 'map', seconds: 5 }) })); g.sky.set({ time: 17.5 }, 900) // the day goes by while one looks round
  },
})
