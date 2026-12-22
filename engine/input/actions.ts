import { check, fail } from '../core/errors'
export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'up' | 'down' | 'left' | 'right' | 'l3' | 'r3' | 'select'
export interface ActionOptions {
  /** Controller button. */
  pad?: PadButton
  /** Keyboard key or mouse button by its code: 'Space', 'KeyE', 'mouse0' (left), 'mouse2' (right), or a list. */
  key?: string | string[]
  /** What it does, in a word or two: shown in the help and on prompts. */
  label?: string
  /** Icon for the touch button. */
  icon?: string
  /** 'big' for the main thumb button, false for no touch button. */
  touch?: 'big' | 'small' | false
  /** Can be pressed part way, as triggers can. */
  analog?: boolean
}
export interface Action { name: string; pad?: PadButton; keys: string[]; label: string; icon: string; touch: 'big' | 'small' | false; analog: boolean }
type Row = [PadButton | undefined, string, string, string, ('big' | 'small' | false)?, boolean?]
/** Names the engine already understands: pad button, keys, label, icon, touch size, analog. */
export const KNOWN: Record<string, Row> = {
  jump: ['a', 'Space', 'Jump', 'jump', 'big'], attack: ['x', 'mouse0 KeyJ', 'Attack', 'sword', 'big'], heavy: ['y', 'mouse2 KeyK', 'Heavy attack', 'hammer'], fire: ['rt', 'mouse0 KeyJ', 'Fire', 'crosshair', 'big', true], aim: ['lt', 'mouse2 KeyK', 'Aim', 'eye', 'small', true],
  block: ['lb', 'KeyF', 'Block', 'shield'], roll: ['b', 'ShiftLeft KeyC', 'Roll', 'roll'], dash: ['b', 'ShiftLeft', 'Dash', 'dash'], sprint: ['l3', 'ShiftLeft', 'Sprint', 'run', 'small'], crouch: ['r3', 'KeyC ControlLeft', 'Crouch', 'crouch', 'small'], interact: ['x', 'KeyE', 'Use', 'hand'],
  reload: ['x', 'KeyR', 'Reload', 'reload', 'small'], next: ['rb', 'KeyE', 'Next', 'next', 'small'], prev: ['lb', 'KeyQ', 'Previous', 'prev', 'small'], item: ['y', 'KeyQ', 'Item', 'bag'], special: ['rb', 'KeyQ', 'Special', 'star'], lock: ['r3', 'Tab mouse1', 'Lock on', 'target', 'small'], light: ['up', 'KeyF', 'Light', 'torch', 'small'],
  gas: ['rt', 'KeyW ArrowUp', 'Drive', 'gas', 'big', true], brake: ['lt', 'KeyS ArrowDown', 'Brake', 'brake', 'small', true], drift: ['rb', 'Space', 'Drift', 'drift', 'big'], boost: ['a', 'ShiftLeft', 'Boost', 'flame'], honk: ['l3', 'KeyH', 'Horn', 'horn', 'small'], lookback: ['r3', 'KeyC', 'Look back', 'back', 'small'],
  skill1: ['x', 'Digit1', 'Skill 1', 'one'], skill2: ['y', 'Digit2', 'Skill 2', 'two'], skill3: ['rb', 'Digit3', 'Skill 3', 'three'], skill4: ['lb', 'Digit4', 'Skill 4', 'four'], map: ['select', 'KeyM', 'Map', 'map', 'small'], inventory: ['up', 'KeyI', 'Bag', 'bag', 'small'], build: ['y', 'KeyB', 'Build', 'build'], sell: ['x', 'KeyX', 'Sell', 'coin', 'small'], upgrade: ['y', 'KeyU', 'Upgrade', 'up', 'small'],
  confirm: ['a', 'Enter Space', 'OK', 'check', 'big'], cancel: ['b', 'KeyX Backspace', 'Cancel', 'close', 'small'], ready: ['a', 'Space Enter', 'Ready', 'check', 'big'], throw: ['rt', 'mouse0 KeyJ', 'Throw', 'throw', 'big'], grab: ['x', 'KeyE', 'Grab', 'hand'], kick: ['b', 'KeyK', 'Kick', 'kick'], pass: ['a', 'Space', 'Pass', 'pass'], shoot: ['b', 'mouse0 KeyJ', 'Shoot', 'ball', 'big'], rotate: ['rb', 'KeyR', 'Rotate', 'rotate', 'small'], taunt: ['up', 'KeyT', 'Taunt', 'smile', 'small'], speed: ['rb', 'KeyF', 'Speed', 'forward', 'small'], swap: ['lb', 'KeyQ', 'Swap', 'swap', 'small'], restart: ['select', 'KeyR', 'Restart', 'rotate', 'small'],
}
/** Turns the controls option into a full list, moving clashing buttons to free ones. */
export function resolveActions(o: Record<string, any>): Action[] {
  const out: Action[] = [], pads = new Map<string, Action>(), keys = new Map<string, Action>()
  const spare: PadButton[] = ['a', 'x', 'b', 'y', 'rb', 'lb', 'rt', 'lt', 'up', 'right', 'down', 'left', 'r3', 'l3', 'select'], spareKeys = ['KeyE', 'KeyF', 'KeyQ', 'KeyR', 'KeyC', 'KeyV', 'KeyX', 'KeyZ', 'KeyT', 'KeyG', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6']
  const names = Object.keys(o).filter((n) => !['move', 'look', 'pointer'].includes(n) && o[n] !== false && o[n] !== undefined)
  for (const n of names) {
    const v = o[n], opt: ActionOptions = v === true ? {} : typeof v === 'string' ? { pad: v as PadButton } : check(v, 'ActionOptions', `controls.${n}`), k = KNOWN[n]
    if (!k && !opt.label && v === true) opt.label = n[0].toUpperCase() + n.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase()
    if (typeof opt.pad === 'string' && !spare.includes(opt.pad)) fail(`controls.${n}: there is no controller button "${opt.pad}".`, `Use one of: ${spare.join(', ')}.`)
    out.push({ name: n, pad: opt.pad ?? k?.[0], keys: opt.key ? (Array.isArray(opt.key) ? opt.key : [opt.key]) : k ? k[1].split(' ') : [], label: opt.label ?? k?.[2] ?? n, icon: opt.icon ?? k?.[3] ?? n, touch: opt.touch ?? k?.[4] ?? 'small', analog: opt.analog ?? k?.[5] ?? false })
  }
  // What the game asked for wins; defaults give way.
  const asked = (a: Action, f: 'pad' | 'key') => { const v = o[a.name]; return f === 'pad' ? typeof v === 'string' || !!v?.pad : !!v?.key }
  for (const pass of [true, false]) for (const a of out) {
    if (asked(a, 'pad') === pass && a.pad) { if (pads.has(a.pad)) a.pad = spare.find((p) => !pads.has(p) && !out.some((b) => b !== a && b.pad === p)); if (a.pad) pads.set(a.pad, a) }
    if (asked(a, 'key') === pass) { a.keys = a.keys.filter((k) => !keys.has(k)); if (!a.keys.length) { const s = spareKeys.find((k) => !keys.has(k) && !out.some((b) => b.keys.includes(k))); if (s) a.keys = [s] } for (const k of a.keys) keys.set(k, a) }
  }
  for (const a of out) if (!a.pad) { a.pad = spare.find((p) => !pads.has(p)); if (a.pad) pads.set(a.pad, a) }
  return out
}
