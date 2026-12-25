// Tools for whoever judges a move or builds one: slow motion, one step at a time, the skeleton, start again here, the next body, and the
// numbers of the feel. Each has a key, a controller button and a touch button; all are in Settings as well, also from the pause menu.
import type { ControlsOptions, Game } from 'geco'
import { WORDS, type Word } from 'geco/char/motion/law'
import { another, BODIES } from './bodies'
import { skeleton } from './bones'
import { feel, recall } from './feel'
import type { Body } from './keys'
import type { Place } from './yard'

export const TOOLS = {
  again: { label: 'Start again here', icon: 'restart', key: 'KeyR', pad: 'left', touch: 'small' }, slow: { label: 'Slow motion', icon: 'turtle', key: 'KeyT', pad: 'up', touch: 'small' }, step: { label: 'One step', icon: 'steps', key: 'KeyF', pad: 'right', touch: 'small' },
  bones: { label: 'Skeleton', icon: 'skeleton', key: 'KeyB', pad: 'down', touch: 'small' }, body: { label: 'Next body', icon: 'user', key: 'KeyN', pad: 'select', touch: 'small' },
} satisfies ControlsOptions
type Tool = keyof typeof TOOLS

const SPEEDS = [1, 0.5, 0.25, 0.1], names = Object.keys(TOOLS) as Tool[]

export function tools(g: Game, place: Place) {
  const spots = place.stations.map((s) => place.start(s.id)); let speed = 1, health = 1, jumps = 1, still = false, steps = 0, pressed = '', since = 0, mark = place.start(), show: ReturnType<typeof skeleton> | undefined
  const me = () => g.player.entity as Body, skills = () => (me() as unknown as { skills: Record<string, unknown> }).skills, sets: Record<string, boolean> = {}, pace = (v: number) => { speed = g.speed = v; if (still) { still = false; g.pace = undefined } }, bones = (on: boolean) => { if (on === !!show) return; show?.remove(); show = on ? skeleton(g, place) : undefined }
  const wound = (v: number) => { health = v; if (v < 1 || me().maxHp) { me().maxHp = 100; me().hp = 100 * v } }
  const change = (i: number) => { const old = me(), { pos, yaw } = old, cam = g.player.camera, look = cam.yaw; g.state.body = i; old.remove(); another(g, { pos: [pos.x, pos.y, pos.z], rot: yaw, control: true, skills: true }); Object.assign(skills(), sets); me().jumps = jumps; wound(health); cam.yaw = look; cam.cut(); if (show) { bones(false); bones(true) } }
  recall(g.save.feel); g.onEnd(() => { g.pace = undefined })

  // One step: the first press stops the world, each further press lets it go on for a sixtieth of a second, held for eight a second.
  // What is held or tapped meanwhile counts for that step, so one can see what a press does from the first picture on.
  const freeze = () => {
    still = true; steps = 0; since = 0; pressed = ''; let was = ~0, tapped = 0, held = 0; const I = g.inputs, p = g.player, has = (bits: number, name: string) => (bits >>> I.index.get(name)! & 1) === 1
    g.pace = async (real) => {
      if (g.paused) return 1; I.devices.begin(); const now = new DataView(I.sample(p).buffer).getUint32(0, true), fresh = now & ~was; was = now; tapped |= now; held = has(now, 'step') ? held + real : 0
      for (const n of names) if (n !== 'step' && has(fresh, n)) act[n](); if (!still) return 1
      if (!has(fresh, 'step') && held < 0.4) return 1; if (held >= 0.4) held -= 0.125
      const hold = [...I.index.keys()].filter((n) => has(tapped, n) && !names.includes(n as Tool)), first = hold.find((n) => !p.input.down(n)); if (first) { pressed = first; since = 0 } since++; steps++; tapped = 0
      p.input.set({ hold, yaw: p.camera.yaw, pitch: p.camera.pitch }); await g._tick(); p.input.free(); return 1
    }
  }
  const act: Record<Tool, () => void> = { again: () => place.begin(mark), slow: () => pace(still ? speed : SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]), step: freeze, bones: () => bones(!show), body: () => change(((g.state.body ?? 0) + 1) % BODIES.length) }
  g.update(() => {
    for (const n of names) if (g.input.pressed(n)) act[n]()
    // He starts again at the last station he came by.
    const h = me(); if (h.grounded) for (const b of spots) if (Math.hypot(b.pos[0] - h.pos.x, b.pos[2] - h.pos.z) < 2.2) mark = b
  })
  g.hud.text('tools', { at: 'top', size: 'small', value: () => still ? `Step ${steps}${pressed ? ` · ${since} since [${pressed}]` : ''} · [step] one more · [slow] go on` : speed < 1 ? `Speed ${speed}` : '' })

  // The same in the settings. They stay open for the whole visit, so they ask for whoever plays now.
  const rows = g.ui.shell.more; rows.length = 0; if (g.demo) return; const yes: [boolean, string][] = [[true, 'On'], [false, 'Off']]
  rows.push({ icon: 'user', label: 'Body', pick: { list: BODIES.map(([name], i) => [i, name]), get: () => g.state.body ?? 0, set: change } }, { icon: 'turtle', label: 'Speed', pick: { list: SPEEDS.map((s) => [s, s === 1 ? 'Normal' : `× ${s}`]), get: () => speed, set: pace } }, { icon: 'heart', label: 'Health', pick: { list: [[1, 'Full'], [0.4, 'Hurt'], [0.12, 'Hardly alive']], get: () => health, set: wound } }, { icon: 'skeleton', label: 'Skeleton', text: 'Bones, holds, reasons', pick: { list: yes, get: () => !!show, set: bones } },
    ...(Object.keys(WORDS) as Word[]).filter((w) => skills()[w]).map((w) => ({ icon: 'person_simple_run', label: `Moves: ${w}`, pick: { list: yes, get: () => !!skills()[w], set: (v: boolean) => { skills()[w] = sets[w] = v } } })),
    { icon: 'feather', label: 'Jumps in the air', pick: { list: [[1, 'None'], [2, 'One'], [3, 'Two']], get: () => jumps, set: (v) => { me().jumps = jumps = v } } }, { icon: 'steps', label: 'Step by step', text: 'Each press is 1/60 s', go: () => { g.resume(); freeze() } }, { icon: 'restart', label: 'Start again here', go: () => { place.begin(mark); g.resume() } }, { icon: 'sliders', label: 'Feel', text: 'All its numbers, as sliders', go: () => feel(g) })
}
