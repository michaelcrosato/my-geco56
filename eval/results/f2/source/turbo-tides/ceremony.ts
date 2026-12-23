// After a cup: a sandbar at sunset, three steps, a trophy, and whoever earned them.
import { type Game } from 'geco'
import { HEROES, COURSES } from './data'

const nth = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`
export function ceremony(g: Game, p: any) {
  const name: string = p.name ?? 'Tide Cup', list: any[] = p.standings ?? HEROES.map((h, i) => ({ name: h.name, points: 40 - i * 4, place: i + 1, color: h.color, player: i === 1 })), who = (s: any) => HEROES.find((h) => s.name === h.name || s.name.endsWith(` ${h.name}`)) ?? HEROES[0]
  g.world({ biome: 'beach', size: 150, seed: 11, time: 'sunset', flat: [{ at: [0, 20], r: 15 }], paths: false, landmarks: false, grass: 0.4 } as any); g.music({ style: 'funk', seed: 8, tempo: 112 }); const base = g.groundAt(0, 20)
  const heights = [1.9, 1.3, 0.85], xs = [0, 3.4, -3.4], tones = ['#ffcf3f', '#d4dce8', '#e09a5c']
  g.model((m) => {
    m.paint('#ecca86', 'clay'); m.cylinder(7.4, 0.5, { top: 6.9, sides: 32 }).at(0, 0.1)
    xs.forEach((x, i) => { m.paint('#f0d596', 'clay'); m.cylinder(1.75, heights[i], { top: 1.55, sides: 22 }).at(x, 0.3 + heights[i] / 2); m.paint(tones[i], 'gloss'); m.cylinder(1.62, 0.14, { sides: 22 }).at(x, 0.32 + heights[i]); m.paint('#fff6e4', 'gloss'); m.ball(0.42).scale(1, 1, 0.35).at(x, 0.35 + heights[i] * 0.5, -1.68) })
    m.both(() => { m.paint('wood'); m.cylinder(0.11, 5.4).at(6.6, 2.6, 1.2); m.paint('lamp'); m.ball(0.34).at(6.6, 5.4, 1.2) })
    m.paint('#ff5a4a', 'cloth'); m.plate([[-6.6, 5], [6.6, 5], [6.6, 3.9], [-6.6, 3.9]], 0.06).at(0, 0, 1.25); m.paint('#fff6e4', 'cloth'); for (let k = 0; k < 9; k++) m.plate([[-0.6, 0], [0.6, 0], [0, -0.8]], 0.05).at(-6 + k * 1.5, 3.95, 1.2)
  }).put({ pos: [0, base, 20], body: 'none' } as any)
  g.light({ pos: [0, base + 6.5, 11], color: '#ffe0b8', power: 7, range: 26 } as any); g.light({ pos: [7, base + 4, 13], color: '#ffb0c8', power: 3, range: 18 } as any)
  const cup = g.model((m) => { m.paint('#ffcf3f', 'gold'); m.lathe([[0.34, 0], [0.36, 0.08], [0.12, 0.2], [0.1, 0.5], [0.42, 0.72], [0.56, 1.1], [0.6, 1.34], [0.52, 1.34], [0.36, 0.84], [0, 0.78]]); m.both(() => m.ring(0.26, 0.05).turn(1.5708).at(0.68, 1.08, 0)); m.paint('#8fe8ff', 'gloss'); m.ball(0.3).at(0, 1.5, 0) })
  const bodies = list.map((s, i) => { const h = who(s), top = i < 3, x = top ? xs[i] : [5.6, -5.6, 7.2, -7.2, 8.6][i - 3] ?? 9, z = top ? 20 : 17.6 + (i % 2) * 0.7, y = top ? base + 0.4 + heights[i] : g.groundAt(x, z); const e: any = g.creature(h.kind, { pos: [x, y, z], physics: 'none', tall: top ? 1.7 : 1.45, name: h.name, color: h.color, hat: i === 0 ? 'crown' : h.hat } as any); e.yaw = Math.PI; if (top) e._ob.visible = false; else g.after(0.4 + i * 0.1, () => { e.rest = 'clap'; void e.play('clap', { loop: true }) }); return e })
  const film = (on: boolean) => { (g as any).filming = on; g.emit('filming', on) }; film(true)
  const title = (small: string, big: string) => { const e = g.hud.html('stage', `<div class="tt-stage"><small></small><b></b></div>`, { at: 'bottom', plate: false } as any); e.querySelector('small')!.textContent = small; e.querySelector('b')!.textContent = big }
  const me = list.filter((s) => s.player).sort((a, b) => a.place - b.place)[0], many = list.filter((s) => s.player).length > 1
  g.camera.look([0, base + 3, 6], [0, base + 2, 20], 46); let look: { from: [number, number, number]; at: [number, number, number] } | undefined = { from: [0, base + 3, 6.5], at: [0, base + 1.9, 20] }, spin = 0, t0 = 0
  g.frame((dt: number) => { if (look) g.camera.look(look.from, look.at, 44); else { spin += dt; const a = Math.sin(spin * 0.35) * 0.55; g.camera.look([Math.sin(a) * 12, base + 3.4 + Math.sin(spin * 0.4) * 0.5, 20 - Math.cos(a) * 12], [0, base + 2.2, 20], 46) } })
  void (async () => {
    title(name, 'And the winners are…'); g.sfx('cheer', { volume: 0.4 } as any); await g.wait(1.8)
    for (let i = Math.min(2, list.length - 1); i >= 0; i--) {
      const e = bodies[i], x = xs[i], y = e.pos.y; e._ob.visible = true; look = { from: [x * 1.2 + 1.1, y + 1.3, 15.2], at: [x, y + 0.75, 20] }; e.pos.y = y + 3; void g.tween(e.pos, { y }, 0.4, { ease: 'in' }).then?.(() => { g.fx('land', [x, y, 20], { scale: 1.6 }); void e.play(i ? 'cheer' : 'dance', { loop: true }); g.fx('confetti', [x, y + 2.4, 19.5], { scale: 1.4 }) })
      title(`${nth(i + 1)} · ${list[i].points} points`, list[i].name); g.sfx(i ? 'applause' : 'cheer'); if (i === 0) { g.music.stinger('win'); cup.put({ pos: [x - 1.0, y, 19.4], body: 'none', scale: 1.15 } as any); g.after(0.7, () => { void g.speak('Announcer', 'We have a champion!') }) } await g.wait(i ? 2.1 : 3)
    }
    look = undefined; title(name, `${list[0].name} wins!`); g.every(1.4, () => g.fx('confetti', [g.range(-6, 6), base + 5, 19], { scale: 1.5 })); g.every(2.2, () => g.fx('fireworks', [g.range(-16, 16), base + 13, 46], { scale: 1.5 })); await g.wait(4)
    film(false); if (!me) return; g.hud.remove('stage'); const lvl = String(g.option('difficulty') ?? 'Normal'), best = (g.save.cups ??= {}); if (!best[lvl] || me.place < best[lvl]) g.save.cups = { ...best, [lvl]: me.place }
    // The button on the panel starts the cup again, not this scene.
    const G = g as any; G.sceneName = p.again ?? 'play'; G.sceneParams = p.params ?? {}
    const scores = list.map((s, i) => ({ name: s.name, color: s.color, place: s.place, score: s.points, me: s.player, portrait: bodies[i] }))
    if (many) g.win({ title: `${me.name} wins!`, text: me.place > 1 ? `Best of you two, ${nth(me.place)} in the ${name}` : `Champion of the ${name}`, scores } as any)
    else if (me.place <= 3) g.win({ title: me.place === 1 ? 'Champion of the tides!' : `${nth(me.place)} in the ${name}`, text: `${COURSES.length} races, ${me.points} points`, scores, stars: 4 - me.place } as any)
    else g.lose({ title: `${nth(me.place)} in the ${name}`, text: `The top three stand on the sand. You missed it by ${Math.max(1, list[2].points - me.points + 1)} points.`, scores } as any)
  })(); void t0
}
export const STAGE_CSS = `.tt-stage{display:grid;justify-items:center;gap:4u;font-family:var(--g-title);color:#fff;text-shadow:0 3u 0 #0007,0 0 14u #0008;text-align:center;margin-bottom:18u}.tt-stage small{font-size:20t;color:#ffe38a}.tt-stage b{font-size:46t;line-height:1}`
