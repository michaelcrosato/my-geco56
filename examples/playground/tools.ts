// Tools for whoever judges a move or builds one: slow motion, one step at a time, the skeleton, start again here, the next body, and the
// numbers of the feel. Each has a key, a controller button and a touch button; all are in Settings as well, also from the pause menu.
import type { Character, ControlsOptions, Game } from 'geco'
import { skeleton } from './bones'
import { feel, recall } from './feel'
import type { Body } from './keys'
import type { Place } from './yard'

export const TOOLS = {
  again: { label: 'Start again here', icon: 'restart', key: 'KeyR', pad: 'left', touch: 'small' }, slow: { label: 'Slow motion', icon: 'turtle', key: 'KeyT', pad: 'up', touch: 'small' }, step: { label: 'One step', icon: 'steps', key: 'KeyF', pad: 'right', touch: 'small' },
  bones: { label: 'Skeleton', icon: 'skeleton', key: 'KeyB', pad: 'down', touch: 'small' }, body: { label: 'Next body', icon: 'user', key: 'KeyN', pad: 'select', touch: 'small' },
} satisfies ControlsOptions
type Tool = keyof typeof TOOLS

/** Whom the yard has been tried with: a woman, a man, a toy, an animal, and somebody made of a few balls. */
const BODIES: [string, (g: Game, o: { pos: [number, number, number]; rot: number; control: true; skills: true }) => Body][] = [
  ['Adventurer', (g, o) => g.character('adventurer_f', o).wear('cape', false)], ['Her brother', (g, o) => g.character('adventurer_m', o)], ['Toy knight', (g, o) => g.character('toy_knight', o)], ['Fox', (g, o) => g.creature('fox', { ...o, tall: 1.3 })],
  ['Bean', (g, o) => g.model((m) => {
    m.paint('#2f86dd', 'cloth'); m.ball(0.36).scale(1, 1.25, 0.9).at(0, 0.85, 0); m.paint('#ffd9b0'); m.ball(0.29).at(0, 1.42, 0.02); m.paint('#23405f', 'gloss'); m.both(() => m.ball(0.045).at(0.1, 1.47, 0.27)); m.paint('#ffb400', 'cloth'); m.lathe([[0, 0.3], [0.16, 0.26], [0.3, 0.05], [0.33, 0], [0.28, 0]]).at(0, 1.5, 0)
    for (const [n, s] of [['l', 1], ['r', -1]] as const) { m.part('leg_' + n, [s * 0.15, 0.5, 0], () => { m.paint('#23405f', 'cloth'); m.capsule(0.09, 0.46).at(s * 0.15, 0.3, 0); m.ball(0.12).scale(1, 0.7, 1.4).at(s * 0.15, 0.08, 0.05) }); m.part('arm_' + n, [s * 0.36, 1.08, 0], () => { m.paint('#2f86dd', 'cloth'); m.capsule(0.08, 0.5).at(s * 0.42, 0.86, 0); m.paint('#ffd9b0'); m.ball(0.09).at(s * 0.43, 0.6, 0) }) }
  }).put(o)],
]
const SPEEDS = [1, 0.5, 0.25, 0.1], names = Object.keys(TOOLS) as Tool[]

export function tools(g: Game, place: Place) {
  let who = 0, speed = 1, still = false, steps = 0, pressed = '', since = 0, mark = place.start(), show: ReturnType<typeof skeleton> | undefined
  const me = () => g.player.entity as Body, pace = (v: number) => { speed = g.speed = v; if (still) { still = false; g.pace = undefined } }, bones = (on: boolean) => { if (on === !!show) return; show?.remove(); show = on ? skeleton(g, place) : undefined }
  const change = (i: number) => { const old = me(), { pos, yaw } = old, cam = g.player.camera, look = cam.yaw; who = i; old.remove(); BODIES[i][1](g, { pos: [pos.x, pos.y, pos.z], rot: yaw, control: true, skills: true }); cam.yaw = look; cam.cut(); if (show) { bones(false); bones(true) } }
  recall(g.save.feel); g.onEnd(() => { g.pace = undefined })

  // One step: the first press stops the world, each further press lets it go on for a sixtieth of a second, held for eight a second.
  // What is held or tapped meanwhile counts for that step, so one can see what a press does from the first picture on.
  const freeze = () => {
    still = true; steps = 0; since = 0; pressed = ''; let was = ~0, tapped = 0, held = 0; const I = g.inputs, p = g.player, has = (bits: number, name: string) => (bits >>> I.index.get(name)! & 1) === 1
    g.pace = async (real) => {
      if (g.paused) return 1; I.devices.begin(); const now = new DataView(I.sample(p).buffer).getUint32(0, true), fresh = now & ~was; was = now; tapped |= now; held = has(now, 'step') ? held + real : 0; if (has(fresh, 'slow')) { pace(speed); return 1 }
      if (!has(fresh, 'step') && held < 0.4) return 1; if (held >= 0.4) held -= 0.125
      const hold = [...I.index.keys()].filter((n) => has(tapped, n) && !names.includes(n as Tool)), first = hold.find((n) => !p.input.down(n)); if (first) { pressed = first; since = 0 } since++; steps++; tapped = 0
      p.input.set({ hold, yaw: p.camera.yaw, pitch: p.camera.pitch }); await g._tick(); p.input.free(); return 1
    }
  }
  const act: Record<Tool, () => void> = { again: () => place.begin(mark), slow: () => pace(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]), step: freeze, bones: () => bones(!show), body: () => change((who + 1) % BODIES.length) }
  g.update(() => {
    for (const n of names) if (g.input.pressed(n)) act[n]()
    // He starts again at the last station he came by.
    const h = me(); for (const s of place.stations) { const b = place.start(s.id); if (Math.hypot(b.pos[0] - h.pos.x, b.pos[2] - h.pos.z) < 2.2 && h.grounded) mark = b }
  })
  g.hud.text('tools', { at: 'top', size: 'small', value: () => still ? `Step ${steps}${pressed ? ` · ${since} since [${pressed}]` : ''} · [step] one more · [slow] go on` : speed < 1 ? `Speed ${speed}` : '' })

  // The same in the settings. They stay open for the whole visit, so they ask for whoever plays now.
  const rows = g.ui.shell.more; rows.length = 0; const yes: [boolean, string][] = [[true, 'On'], [false, 'Off']], skills = () => (me() as unknown as Character).skills
  rows.push({ icon: 'user', label: 'Body', pick: { list: BODIES.map(([name], i) => [i, name]), get: () => who, set: change } }, { icon: 'turtle', label: 'Speed', pick: { list: SPEEDS.map((s) => [s, s === 1 ? 'Normal' : `× ${s}`]), get: () => speed, set: pace } }, { icon: 'skeleton', label: 'Skeleton', text: 'Bones, holds, and why a move does not start', pick: { list: yes, get: () => !!show, set: bones } },
    ...(['wall', 'ledge', 'glide', 'pound', 'slide', 'stomp'] as const).map((k) => ({ icon: 'person_simple_run', label: `Skill: ${k}`, pick: { list: yes, get: () => !!skills()[k], set: (v: boolean) => { skills()[k] = v } } })), { icon: 'restart', label: 'Start again here', go: () => { place.begin(mark); g.resume() } }, { icon: 'sliders', label: 'Feel', text: 'The numbers of walking, turning and jumping', go: () => feel(g) })
}
