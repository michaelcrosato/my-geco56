import { game, type Game } from 'geco'
import { Display } from './display'
import { Hands } from './hands'
import { endPage, pausePage, titlePage, valleysPage, type Page } from './pages'
import { pilot } from './pilot'
import { CSS } from './style'
import { Tray, type News } from './tray'
import { TRIALS, VALLEYS } from './valleys'
import { View } from './view'

const HOURS = [4.7, 6.4]                          // from the first door to the last, on the clock of the sky

/** One valley. `front`: our title lies over it, and it plays by itself. */
function carry(g: Game, p: { valley?: string; two?: boolean; pilot?: boolean }, front = false) {
  const s = g.state, id = p.valley, clip = !!g.attract.now, small = !!g.challenge
  const valley = (id && TRIALS[id]) || VALLEYS.find((v) => v.id === (id ?? g.save.last)) || VALLEYS[0], two = !!p.two
  let view: View, page: Page | undefined, over = 0
  const hour = () => HOURS[0] + (HOURS[1] - HOURS[0]) * (tray.houses.length ? tray.awake / tray.houses.length : 0.4)
  const news = (what: News, at: { x: number; z: number }, n: number) => {
    view.news(what, at, n)
    if (what === 'wake') { g.sky.set({ time: hour() }, 3); g.music.mood(tray.awake / tray.houses.length); if (tray.open) g.music.stinger('discovery') }
    if (what === 'home') { g.sky.set({ time: 7.6 }, 2.6); g.sfx('rooster_crow', { delay: 1.3 }); g.music.stinger('win') }
  }
  const tray = new Tray(valley, news)
  g.sky({ time: hour(), weather: 'clear', motes: 'snowflakes', moteAmount: 0.4 })
  g.plane({ size: 70, pos: [0, -2.6, 0], mat: 'planks_oak', body: 'none' })
  view = new View(g, tray); view.aside = front ? 1 : 0
  g.music({ style: 'winter' }); g.music.mood(0)

  const doors = { go: (valley: string, two: boolean) => { g.go('play', { valley, two }) } }
  const title = () => g.go('title')
  const pause = () => {
    if (front || clip || small || page || tray.sun.home) return
    g.paused = true; const on = () => { page = undefined; g.paused = false }
    const open = () => { page = pausePage(g, { on, again: () => { on(); g.restart() }, title: () => { on(); title() }, valleys: () => { page = valleysPage(g, two, { go: (v, both) => { on(); doors.go(v, both) } }, open) } }) }
    open()
  }
  const hands = new Hands(g, two, pause), drive = front || clip || p.pilot ? pilot(tray, { speed: front ? 1.7 : 2.8, thorough: front || id === 'field' }) : undefined
  if (front) titlePage(g, doors)
  else if (!clip && !small) { const d = new Display(g, tray, hands, two, pause); g.frame(() => d.frame()) }
  const roll = g.sfx('cart_wheels_loop', { loop: true, volume: 0 })

  g.update((dt) => {
    hands.step()
    if (drive) tray.step(dt, ...drive())
    else {
      const c = Math.cos(view.turn), n = Math.sin(view.turn), x = hands.wish.x, z = -hands.wish.y      // from the screen to the tray, which may be turned
      tray.step(dt, x * c - z * n, x * n + z * c)
    }
    Object.assign(s, { awake: tray.awake, green: tray.green, time: tray.time, dips: tray.dips, home: tray.sun.home > 0 })
    const v = tray.sun.under || tray.sun.home ? 0 : Math.hypot(tray.sun.vx, tray.sun.vz); roll.set({ volume: Math.min(0.7, v / 6), pitch: 0.8 + v / 9 })
    if (tray.sun.home > (small ? 0.4 : 3.2) && !over++) finish()
  })
  g.frame((dt) => view.frame(dt))
  s.tray = tray

  function finish(): void {
    if (small) { g.win(); return }
    if (clip || front) return
    const suns = 1 | (tray.time <= valley.rooster ? 2 : 0) | (tray.green >= 0.97 ? 4 : 0), next = VALLEYS[VALLEYS.indexOf(valley) + 1]
    if (!g.dev.touched) { g.save.suns[valley.id] = (g.save.suns[valley.id] ?? 0) | suns; g.save.times[valley.id] = Math.min(tray.time, g.save.times[valley.id] ?? Infinity); g.save.last = (next ?? valley).id }
    page = endPage(g, { valley, time: tray.time, green: tray.green, dips: tray.dips, suns, best: g.save.times[valley.id] }, { next: next && (() => doors.go(next.id, two)), again: () => g.restart(), title })
  }
}

game({
  title: 'Carry the Morning', tagline: 'A small sun, a sleeping valley, and a tray to tip.', look: 'diorama',
  theme: { base: 'storybook', accent: '#f08a2c', paper: '#fff1d2', title: 'lilita', font: 'nunito', css: CSS },
  brief: 'A calm, warm puzzle game for all ages. The player tips a wooden tray with a snowy toy valley on it; a small round sun rolls over it, melts the snow and wakes the houses. The tone is that of a picture book.',
  menu: false, controls: false, physics: false, assets: ['!swat', '!storm', '!ice', '!snow', '!break', '!crack', '!gate', '!thud'],
  save: { suns: {} as Record<string, number>, times: {} as Record<string, number>, last: 'dell' },
  page: { about: 'Tip a tray, roll a small sun, wake a valley.', icon: 'sun', color: '#141a38' },
  loading: { tips: ['Ice melts where the sun leans on it.', 'Cats love what is warm.', 'A weathercock turns *before* the wind comes.'] },
  challenges: [
    { id: 'wake-the-street', verb: 'steer', seconds: 10, goal: 'Roll past all seven doors', params: { valley: 'street' }, score: (g) => g.state.awake, target: 7, label: 'doors' },
    { id: 'into-the-bowl', verb: 'steer', seconds: 9, goal: 'Bring the sun into the bowl', params: { valley: 'bowl' }, tip: 'Around the ponds, not through them' },
    { id: 'over-thin-ice', verb: 'escape', seconds: 6, goal: 'Get off the ice before it breaks', params: { valley: 'ice' }, lost: (g) => g.state.dips > 0 },
    { id: 'through-the-ice', verb: 'escape', seconds: 9, goal: 'Melt both walls and get out', params: { valley: 'gate' } },
    { id: 'hold-it-level', verb: 'balance', kind: 'hold', seconds: 12, goal: 'Keep the sun out of the water', params: { valley: 'storm' }, lost: (g) => g.state.dips > 0 },
    { id: 'green-fields', verb: 'solve', kind: 'most', seconds: 45, target: 70, goal: 'Melt as much snow as you can', params: { valley: 'field' }, score: (g) => Math.floor(g.state.green * 100), label: 'percent' },
  ],
  attract: [
    { name: 'the first doors', params: { valley: 'dell' }, seconds: 10, caption: 'What the sun passes *wakes up*' },
    { name: 'thin ice', params: { valley: 'thinice' }, seconds: 9, skip: 0.5, caption: 'Thin ice holds for a *moment*' },
    { name: 'the cat', params: { valley: 'cats' }, seconds: 9, skip: 6, caption: 'Cats love what is *warm*' },
    { name: 'sunrise', params: { valley: 'dell' }, seconds: 9, skip: 13, caption: 'And then it is *morning*' },
  ],
  dev: { 'Wake everybody': (g) => { for (const h of (g.state.tray as Tray).houses) h.awake = true } },
  play: (g, p) => carry(g, p),
  scenes: { title: (g) => carry(g, {}, true) },
})
