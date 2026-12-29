// A dead metro station, the same station as it was, and a tunnel in which one wants to know what lies behind the next bend. The page about it: ./geco docs levels
import { game } from 'geco'

const MAP = `
  ##################
  #...x#...........#
  #....+..S.P......#
  #....#...........#########
  ######~~~~~~~~~~~G~~~~~~~#
  ########################~#
  #~~~~~~~~~~~~~~C~~~~~~~~~#
  #~#####+##################
  #~#..........#
  #~#..F....B..#   ##################
  #~################....#...........#
  #~~~~~~~~~~~:E>>##....+.....p.....#
  ##################K...#...........#
                   ######~~~~~~~~~~~#
                   ##################`

game({
  title: 'Behind the Bend', tagline: 'The last train left in 1961. You can still hear it.', look: 'horror',
  controls: { interact: true, light: true, sprint: true, flare: true, blink: { label: 'Close your eyes', icon: 'eye_closed', key: 'Q', pad: 'y' } },
  menu: { howto: 'With [blink] you close your eyes. In some places it is 1961 when you open them. What lives down there keeps away from light: from your torch, and longer from a [flare].' },
  play(g) {
    const s = g.state, l = g.level(MAP, {
      style: 'metro', seed: 9, light: 0.8, legend: { G: { door: 'tunnel', says: 'Locked, since 1961' }, C: 'carriage', S: 'mark', x: 'mark', B: 'mark', E: 'mark' },
      // One station at two times. What lies behind its doors and is drawn alike comes along: the ticket office.
      rooms: { p: { theme: 'platform', sign: 'ELM ROW', wear: 0 }, K: 'tickethall', P: { twin: 'p', wear: 1, light: 0.3 }, F: 'stores' },
    }), at = (c: string) => l.find(c)[0]
    const hero = g.character('real_casual_f', { pos: at('S'), rot: Math.PI / 2, control: true, camera: 'first', speed: 3.4, hp: 100 }); hero.torch({ power: 0.6, battery: 300 })
    const flares = g.supply('flare', { count: 1, max: 4 }); flares.drop(at('F'), 3); g.pickup({ shape: 'battery', pos: at('B') })
    g.ambience('subway_station', { volume: 0.4 }); g.every(47, () => g.sfx('subway', { at: at('E'), volume: 0.5 }))

    g.update(() => { if (g.input.pressed('blink') && !l.cross(hero, { look: 'dark' })) g.hud.toast('Nothing here remembers you') })
    g.paper({ at: at('x'), title: 'To whoever comes after me', text: 'The key to the *tunnel* always hung in here.\n\nClose your eyes, and you can see it.', look: 'note', then: () => { if (!s.key) g.hud.goal('*Close your eyes*: [blink]', { at: null }) } })
    g.pickup({ shape: 'key', pos: at('K'), get: () => { s.key = true; l.unlock('tunnel'); g.hud.goal('Back to your own time, and into the *tunnel*', { at: l.at(17, 4) }) } })
    g.zone({ pos: l.at(19, 4), r: 2.5, once: true, enter: () => g.hud.goal('Find out where it *leads*', { at: null }) })

    // It keeps to the dark, and runs from a light for as long as that burns.
    const it = g.character('real_crawler', { pos: l.at(9, 6), hp: 140, team: 'foe', tag: 'enemy', name: 'the last passenger', brain: { kind: 'melee', damage: 34, light: 'flee', roam: 5 } })
    g.update(() => g.dread(1 - hero.dist(it) / 14)); hero.on('death', () => g.lose({ tip: 'It runs from a flare. Throw it ahead of you, not behind.' }))
    g.zone({ pos: l.at(14.5, 11), r: 2.6, enter: () => g.win({ text: 'Daylight, and a meadow. Below you a train pulls in, on time.', mood: 'calm' }) })
    g.hud.goal('The gate to the *tunnel* is locked. Look round the ticket office', { at: at('x') })
  },
})
