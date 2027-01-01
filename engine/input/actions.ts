// What players can do, and which button does it on every device.
import { check, fail, suggest, warn } from '../core/errors'
import { t } from '../ui/lines'

export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'up' | 'down' | 'left' | 'right' | 'l3' | 'r3' | 'select' | 'back' | PadExtra
/** What only a DualSense has: a press on its pad, a swipe over it, and shaking it. */
export type PadExtra = 'touchpad' | 'swipe_left' | 'swipe_right' | 'swipe_up' | 'swipe_down' | 'shake'
export const PAD_EXTRAS: PadExtra[] = ['touchpad', 'swipe_left', 'swipe_right', 'swipe_up', 'swipe_down', 'shake']
export const PAD_BUTTONS: PadButton[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'up', 'down', 'left', 'right', 'l3', 'r3', 'select', ...PAD_EXTRAS]
export const isExtra = (b: PadButton) => (PAD_EXTRAS as PadButton[]).includes(b)
export interface ActionOptions {
  /** Controller button, by its place on an Xbox controller: 'a' is the bottom one on every controller. One, or a list. In a list also what only a DualSense has: 'touchpad' (pressing it), 'swipe_left', 'swipe_right', 'swipe_up', 'swipe_down' and 'shake'. */
  pad?: PadButton | PadButton[]
  /** Key or mouse button: 'E', 'Space', 'ShiftLeft', 'ArrowUp', 'mouse0' (left), 'mouse2' (right), 'mouse1' (middle), 'wheelup', 'wheeldown'. One, or a list. */
  key?: string | string[]
  /** What it does, in a word or two: shown in the help and on prompts. */
  label?: string
  /** Icon for the touch button. */
  icon?: string
  /** On touch: 'big' for a main thumb button, 'small' for the others, 'stick' to do it with the move stick (drive, sprint), false for no button. */
  touch?: 'big' | 'small' | 'stick' | false
  /** Can be pressed part way, as triggers can: read it with input.value(). Up to 4 actions. */
  analog?: boolean
  /** On touch, dragging off the button aims. Default true for fire, shoot, throw, cast and aim. */
  aim?: boolean
  /** On touch, a tap switches it on and the next tap off, and so does clicking a stick. For things held a long time. Default true for aim and crouch. */
  toggle?: boolean
  /** Seconds it is held until it is wound up all the way: input.charge() tells how far it is. Default 0.75. */
  charge?: number
  /** Keys when two people share the keyboard: those of the left one, those of the right one. Default: free keys on each half. */
  halves?: [string | string[], string | string[]]
}
export interface Action {
  name: string; label: string; icon: string
  /** Controller buttons. The first, also as pad, is the one shown. */ pads: PadButton[]; pad?: PadButton
  /** Keys and mouse buttons for someone with the keyboard to themselves. The first is the one shown. */ keys: string[]
  /** The same when two people share the keyboard: around W A S D, and around the arrows. */ left: string[]; right: string[]
  touch: 'big' | 'small' | 'stick' | false
  analog: boolean; aim: boolean; toggle: boolean
  /** Seconds until it is wound up. */ charge: number
  /** Rarely needed: kept away from the thumb on touch. */ quiet: boolean
  /** Pressed all the time: gets the corner under the thumb. */ lead: boolean
  /** The game chose the icon itself. */ ownIcon: boolean
  /** One of g.abilities in this scene: a large button that is never folded away. */ skill?: boolean
  /** On touch its button is there only while there is something to use. */ shy?: boolean
  /** Switched on with a tap, it goes off by itself when he does something else. */ brief?: boolean
  /** Held, it makes keys walk, which know only all or nothing. */ slow?: boolean
}

/** Controller buttons, keys, label, icon, touch place, extras. Buttons after a slash are only used when those before it are taken. */
type Row = [string, string, string, string, ('big' | 'small' | 'stick')?, string?]
export const KNOWN: Record<string, Row> = { /* what a button does, also on a small round button of a phone, max 14 */
  jump: ['a', 'Space', t`Jump`, 'jump', 'big'],
  attack: ['x / rb', 'mouse0 KeyJ / KeyF', t`Attack`, 'sword', 'big', 'lead'],
  heavy: ['y / rt', 'mouse2 KeyK / KeyR KeyG', t`Heavy attack`, 'mallet'],
  punch: ['x / y', 'mouse0 KeyJ / KeyF', t`Punch`, 'fist', 'big', 'lead'],
  kick: ['b / y', 'mouse2 KeyK / KeyG', t`Kick`, 'boot'],
  shove: ['x / rb', 'mouse0 KeyJ / KeyF', t`Shove`, 'push', 'big', 'lead'],
  slam: ['y / rt', 'mouse2 KeyK / KeyG', t`Slam`, 'mallet'],
  melee: ['r3 / b x', 'KeyV / KeyF', t`Melee`, 'fist'],
  fire: ['rt / rb', 'mouse0 KeyJ / KeyF', t`Fire`, 'crosshair', 'big', 'analog aim lead'],
  aim: ['lt / lb', 'mouse2 KeyK / KeyQ', t`Aim`, 'aim', 'small', 'analog aim toggle'],
  shoot: ['b / rt', 'mouse0 KeyJ / KeyF', t`Shoot`, 'ball', 'big', 'aim lead'],
  throw: ['rt / rb lb', 'mouse0 KeyJ / KeyG KeyF', t`Throw`, 'throw', 'big', 'aim lead'],
  grenade: ['rb / lb down', 'KeyG / KeyT', t`Grenade`, 'bomb', 'small', 'aim'],
  flare: ['lb / down rb', 'KeyG / KeyT', t`Flare`, 'flare'],
  cast: ['rb / y', 'mouse2 KeyK / KeyQ KeyR', t`Cast`, 'wand', 'small', 'aim'],
  reload: ['x / b', 'KeyR', t`Reload`, 'reload'],
  block: ['lb / lt', 'KeyF KeyL / KeyQ KeyC', t`Block`, 'shield'],
  hook: ['rb / lt lb', 'KeyR / KeyQ KeyG', t`Hook`, 'hook', 'big'],
  flask: ['up / y', 'KeyQ / KeyH KeyR', t`Drink`, 'flask'],
  roll: ['b / rb', 'Space / ShiftLeft KeyC KeyX', t`Roll`, 'roll'],
  dash: ['b / rb', 'ShiftLeft / KeyC KeyX KeyQ', t`Dash`, 'wind'],
  slide: ['b / r3', 'KeyC / KeyX', t`Slide`, 'wind'],
  sprint: ['l3 / lb', 'ShiftLeft', t`Sprint`, 'run', 'stick'],
  crouch: ['r3 / b', 'KeyC / KeyZ KeyX', t`Crouch`, 'crouch', 'small', 'toggle'],
  rise: ['a / rb', 'Space', t`Rise`, 'jump', 'big'],
  dive: ['b / lb', 'ShiftLeft / KeyC', t`Dive`, 'dive', 'big'],
  up: ['a / rb', 'Space', t`Up`, 'jump', 'big'],
  down: ['b / lb', 'ShiftLeft / KeyC', t`Down`, 'dive', 'big'],
  interact: ['x / y b rb up', 'KeyE / KeyF KeyG', t`Use`, 'hand'],
  grab: ['x / rb b', 'KeyE / KeyF', t`Grab`, 'grab'],
  drop: ['down / b', 'KeyG / KeyX', t`Drop`, 'drop'],
  place: ['a / x', 'Space', t`Place`, 'check', 'big'],
  next: ['rb / right', 'wheeldown KeyE / KeyX', t`Next`, 'next'],
  prev: ['lb / left', 'wheelup KeyQ / KeyZ', t`Previous`, 'prev'],
  swap: ['y / lb', 'KeyQ / KeyX Tab', t`Swap`, 'swap'],
  item: ['y / lb x', 'KeyE KeyQ / KeyF KeyR', t`Item`, 'package'],
  special: ['y / rb lb', 'KeyQ / KeyR KeyX', t`Special`, 'sparkle'],
  heal: ['up / y', 'KeyH / KeyQ', t`Heal`, 'heal'],
  hide: ['b / x', 'KeyF / KeyC', t`Hide`, 'hide'],
  lock: ['r3 / l3', 'Tab mouse1 / KeyT', t`Lock on`, 'scan'],
  light: ['up / down', 'KeyF / KeyL KeyT', t`Light`, 'torch', 'small', 'quiet'],
  battery: ['down / left', 'KeyB / KeyN', t`Battery`, 'battery', 'small', 'quiet'],
  gas: ['rt a', 'KeyW ArrowUp', t`Drive`, 'gauge', 'stick', 'analog'],
  brake: ['lt b', 'KeyS ArrowDown', t`Brake`, 'brake', 'stick', 'analog'],
  drift: ['rb / lb x', 'Space / ShiftLeft', t`Drift`, 'tire', 'big'],
  boost: ['a / x y', 'ShiftLeft / KeyF', t`Boost`, 'rocket', 'big'],
  honk: ['l3 / down', 'KeyH', t`Horn`, 'horn', 'small', 'quiet'],
  lookback: ['r3 / down', 'KeyC / KeyB', t`Look back`, 'back', 'small', 'quiet'],
  skill1: ['x', 'Digit1', t`Skill 1`, '1'], skill2: ['y', 'Digit2', t`Skill 2`, '2'], skill3: ['rb / b', 'Digit3', t`Skill 3`, '3'], skill4: ['lb / rt', 'Digit4', t`Skill 4`, '4'],
  journal: ['up / select', 'KeyJ / KeyN', t`Journal`, 'paper', 'small', 'quiet'],
  inspect: ['down / l3', 'KeyY / KeyT', t`Look at it`, 'eye', 'small', 'quiet'],
  lean_left: ['l3', 'KeyQ / KeyZ', t`Lean left`, 'left', 'small', 'quiet'], lean_right: ['r3', 'KeyE / KeyX', t`Lean right`, 'right', 'small', 'quiet'],
  map: ['select / up', 'KeyM', t`Map`, 'map', 'small', 'quiet'],
  inventory: ['up / select down', 'KeyI / KeyB', t`Bag`, 'bag', 'small', 'quiet'],
  view: ['select / r3', 'KeyV / KeyB', t`Camera`, 'eye', 'small', 'quiet'],
  taunt: ['down / up', 'KeyT / KeyG', t`Taunt`, 'smile', 'small', 'quiet'],
  build: ['y / x', 'KeyB', t`Build`, 'hammer'],
  sell: ['x / lb', 'KeyX / KeyV', t`Sell`, 'coins'],
  upgrade: ['y / rb', 'KeyU / KeyE', t`Upgrade`, 'up'],
  rotate: ['rb / lb', 'KeyR', t`Rotate`, 'rotate'],
  undo: ['lb / b', 'KeyZ Backspace', t`Undo`, 'back'],
  hint: ['up / y', 'KeyH', t`Hint`, 'hint', 'small', 'quiet'],
  speed: ['rb / select', 'KeyF / KeyG', t`Speed`, 'forward'],
  skip: ['select / y', 'KeyN / KeyG', t`Skip`, 'skip'],
  confirm: ['a / x', 'Enter Space', t`OK`, 'check', 'big'],
  cancel: ['b / y', 'KeyX Backspace mouse2', t`Cancel`, 'close'],
  ready: ['a / y x', 'Enter Space', t`Ready`, 'check', 'big'],
  restart: ['select / up', 'KeyR / KeyT', t`Restart`, 'restart', 'small', 'quiet'],
  pass: ['a / x', 'Space / KeyE', t`Pass`, 'pass', 'big'],
  walk: ['', 'KeyZ / KeyX', t`Walk`, 'run'],
}
/** What hero stands for: all that a character does by itself. Controller buttons, keys, touch place and extras where it wants others than those above. */
const HERO: Record<string, [pads: string, keys: string, touch: Action['touch'], extra: string]> = {
  jump: ['a', 'Space', 'big', ''], roll: ['b / rb', 'KeyQ mouse2 / KeyX', 'big', ''], crouch: ['lt / r3 lb', 'KeyC / KeyX', 'small', 'toggle brief'],
  interact: ['x / y rb up', 'KeyE / KeyF KeyG', 'small', 'shy'], sprint: ['rt / l3 lb', 'ShiftLeft', 'stick', 'analog'], walk: ['', 'KeyZ / KeyX', false, 'slow'],
}
/** hero written out: its actions stand where it stood in the list, each as the game says if the game says something of it. */
function heroic(o: Record<string, any>): Record<string, any> {
  if (typeof o.hero !== 'boolean') fail(`controls.hero is ${JSON.stringify(o.hero)}.`, "It is the word for all that a character does by itself: hero: true. Change a button of it by its name beside it: { hero: true, roll: 'rb' }, or leave one out: { hero: true, crouch: false }.")
  const out: Record<string, any> = {}; for (const n in o) if (n !== 'hero') out[n] ??= o[n]; else if (o.hero) for (const a in HERO) out[a] = o[a] ?? true
  return out
}
/** One word for several actions that belong together: what a bag needs, whose slots a thumb taps, and what setting things down does, which must leave the button for using things to its hero. */
const SETS: Record<string, Record<string, true | ActionOptions>> = { bag: { inventory: true, next: { touch: false }, prev: { touch: false }, item: true }, placing: { item: true, rotate: true, undo: true, cancel: { pad: 'down' } } }
function several(o: Record<string, any>): Record<string, any> { const out: Record<string, any> = {}; for (const n in o) if (n in SETS && typeof o[n] === 'boolean') { if (o[n]) for (const a in SETS[n]) out[a] ??= o[a] ?? SETS[n][a] } else out[n] ??= o[n]; return out }
// Other words for the same things: what they are like, and what is said of them.
const SAME: Record<string, [string, string]> = { /* what a button does, also on a small round button of a phone, max 14 */
  dodge: ['roll', t`Dodge`], use: ['interact', t`Use`], act: ['interact', t`Act`], sneak: ['crouch', t`Sneak`], run: ['sprint', t`Run`], parry: ['block', t`Parry`], push: ['shove', t`Push`], bomb: ['grenade', t`Bomb`], pickup: ['grab', t`Pick up`], nitro: ['boost', t`Nitro`],
  shield: ['block', t`Shield`], scan: ['lock', t`Scan`], swing: ['attack', t`Swing`], hit: ['attack', t`Hit`], camera: ['view', t`Camera`], emote: ['taunt', t`Emote`],
}
for (const [n, [like, label]] of Object.entries(SAME)) { const [pads, keys, , ...rest] = KNOWN[like]; KNOWN[n] = [pads, keys, label, ...rest] }

const list = (s: string) => s.split(' ').filter(Boolean)
const SPARE_KEYS = list('KeyE KeyF KeyQ KeyR KeyC KeyV KeyX KeyZ KeyT KeyG KeyB KeyH Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9').concat(list('KeyN KeyM KeyU KeyI KeyO KeyJ KeyK KeyL Comma Period Slash'))
const SPARE_PADS = list('a x b y rb lb rt lt up right down left r3 l3 select') as PadButton[]
/** The two halves of a keyboard, handiest keys first. */
export const HALF = {
  left: list('Space KeyF KeyG KeyE KeyQ KeyR KeyC KeyV ShiftLeft KeyT KeyX KeyB KeyZ Tab Digit1 Digit2 Digit3 Digit4 Digit5'),
  right: list('Enter ShiftRight Slash Period Comma KeyL KeyK KeyM KeyJ KeyP KeyO KeyI KeyN KeyU Digit0 Digit9 Digit8'),
}
const NUMPAD = list('Numpad0 NumpadDecimal Numpad1 Numpad2 Numpad3 Numpad5 Numpad4 Numpad6')
export const WALK = { left: list('KeyW KeyA KeyS KeyD'), right: list('ArrowUp ArrowLeft ArrowDown ArrowRight') }

// ---- key names ----
const CODES = new Set([
  ...list('Space Enter Tab Backspace Delete Insert Home End PageUp PageDown CapsLock ShiftLeft ShiftRight ControlLeft ControlRight AltLeft AltRight ArrowUp ArrowDown ArrowLeft ArrowRight'),
  ...list('Comma Period Slash Semicolon Quote BracketLeft BracketRight Backslash Minus Equal Backquote NumpadAdd NumpadSubtract NumpadMultiply NumpadDivide NumpadDecimal NumpadEnter'),
  ...list('mouse0 mouse1 mouse2 mouse3 mouse4 wheelup wheeldown'), ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => 'Key' + c), ...[...'0123456789'].flatMap((c) => ['Digit' + c, 'Numpad' + c]), ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
])
const WORDS: Record<string, string> = {
  shift: 'ShiftLeft', ctrl: 'ControlLeft', control: 'ControlLeft', alt: 'AltLeft', return: 'Enter', spacebar: 'Space', del: 'Delete', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  click: 'mouse0', mouse: 'mouse0', lmb: 'mouse0', leftmouse: 'mouse0', leftclick: 'mouse0', rmb: 'mouse2', rightmouse: 'mouse2', rightclick: 'mouse2', mmb: 'mouse1', middlemouse: 'mouse1', middleclick: 'mouse1',
  ' ': 'Space', ',': 'Comma', '.': 'Period', '/': 'Slash', ';': 'Semicolon', "'": 'Quote', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', '-': 'Minus', '=': 'Equal', '`': 'Backquote',
}
/** Steps after which a button that a tap switches on has been held: then it lets go like any other. */
export const LONG = 18
/** Reads 'E', 'space' or 'KeyE' into the code the browser uses. */
export function keyCode(name: string, where: string, free = false): string {
  if (CODES.has(name)) return name
  const low = String(name).toLowerCase(), short = low.length > 1 ? low.replace(/[\s_-]+/g, '') : low
  if (/^(esc|escape|pause)$/.test(short)) { if (free) return 'Escape'; fail(`${where}: Escape always opens the pause menu.`, 'Choose another key. (With menu: false it is yours.)') }
  if (/^(meta|cmd|command|win|super|os)/.test(short)) fail(`${where}: "${name}" belongs to the operating system.`, 'Choose another key, such as ShiftLeft.')
  const hit = /^[a-z]$/.test(short) ? 'Key' + short.toUpperCase() : /^\d$/.test(short) ? 'Digit' + short : WORDS[short] ?? [...CODES].find((c) => c.toLowerCase() === short)
  return hit ?? fail(`${where}: there is no key called "${name}".`, `${suggest(name, CODES)} Letters are 'E' or 'KeyE', mouse buttons 'mouse0' (left), 'mouse1' (middle), 'mouse2' (right).`.trim())
}

// ---- sharing the buttons out ----
/** What only somebody on their feet does, and what only wheels, wings and keels do. */
export const FEET = ['jump', 'dash', 'roll', 'crouch', 'sprint', 'attack', 'heavy', 'block', 'lock'], WHEELS = ['gas', 'brake', 'drift', 'boost', 'lookback', 'honk', 'item', 'up', 'down']
type Owners = Map<string, Action>
/** Gives each action the first free button it likes. Only when all of them are taken does an earlier one that has other choices step aside. */
function share(actions: Action[], likes: (a: Action) => string[], owner: Owners) {
  const place = (a: Action, seen: Set<string>): boolean => {
    const free = likes(a).find((k) => !owner.has(k)); if (free) { owner.set(free, a); return true }
    return likes(a).some((k) => {
      const o = owner.get(k)!; if (seen.has(k)) return false
      seen.add(k); if (!actions.includes(o) || !place(o, seen)) return false
      owner.set(k, a); return true
    })
  }
  for (const a of actions) place(a, new Set())
}
/** The buttons an action got, in the order it likes them. */
function owned(a: Action, owner: Owners, order: string[] = []) {
  const at = (k: string) => { const i = order.indexOf(k); return i < 0 ? 99 : i }
  return [...owner].filter(([, x]) => x === a).map(([k]) => k).sort((x, y) => at(x) - at(y))
}

/** What the player changed in the settings. */
export interface Bindings { keys?: Record<string, string[]>; pads?: Record<string, PadButton[]> }
/** What an action would like: wanted buttons, and those to fall back on. asked: the game or the player said so, and it stays. */
interface Wish { wanted: string[]; other: string[]; asked: boolean }
const many = <T>(x: T | T[] | undefined): T[] => x === undefined ? [] : Array.isArray(x) ? x : [x]
const wish = (said: string[], row = ''): Wish => { const [wanted, other = ''] = row.split('/'); return said.length ? { wanted: said, other: [], asked: true } : { wanted: list(wanted), other: list(other), asked: false } }

/** Turns the controls option into a full list in which no two actions share a button, unless the game asked for that or they are never live together. */
export function resolveActions(o: Record<string, any>, uses: { move: boolean; pointer: boolean; taps?: boolean; /** The game has menus of its own: Escape is free. */ free?: boolean }, mine: Bindings = {}): Action[] {
  const out: Action[] = [], pads = new Map<Action, Wish>(), keys = new Map<Action, Wish>(), hero = o.hero === true; if (o.hero !== undefined && !(o.hero && typeof o.hero === 'object') /* that is an action of the game's own */) o = heroic(o)
  if (Object.keys(SETS).some((n) => typeof o[n] === 'boolean')) o = several(o)
  for (const n of Object.keys(o)) {
    const v = o[n], where = `controls.${n}`; if (n === 'move' || n === 'look' || n === 'pointer' || n === 'tapToWalk' || v === false || v === undefined) continue
    if (n === 'pause' || n === 'menu') { warn(`${where} is not needed.`, uses.free ? "With menu: false listen for it: g.on('pause', (player) => …) hears Escape, P and Start." : 'Every game has a pause menu already: Escape, Start or the pause button opens it.'); continue }
    const opt: ActionOptions = v === true ? {} : typeof v === 'string' ? (PAD_BUTTONS.includes(v as PadButton) ? { pad: v as PadButton } : { key: v }) : check(v, 'ActionOptions', where)
    if (typeof opt !== 'object') fail(`${where} is ${JSON.stringify(v)}.`, `Use true, a button such as 'x', a key such as 'KeyE', or { key, pad, label, icon, touch }.`)
    if (opt.charge !== undefined && !(opt.charge > 0)) fail(`${where}: charge is ${opt.charge}.`, 'It is the seconds until it is wound up all the way: { charge: 0.75 }.')
    let [padRow, keyRow, label, icon, touch, extra = ''] = (KNOWN[n] ?? []) as [string, string, string, string, Action['touch'], string?]; if (hero && HERO[n]) [padRow, keyRow, touch, extra] = HERO[n]
    const changed = { pads: mine.pads?.[n]?.filter((b) => PAD_BUTTONS.includes(b)) ?? [], keys: mine.keys?.[n]?.filter((c) => CODES.has(c)) ?? [] }
    const saidKeys = many(opt.key).map((x) => keyCode(x, where, uses.free)), saidPads = many(opt.pad).map((b) => b === 'back' ? 'select' : b) /* the button left of Start has had many names */
    for (const p of saidPads) if (!PAD_BUTTONS.includes(p)) fail(`${where}: there is no controller button "${p}".`, `Use one of: ${PAD_BUTTONS.join(', ')}. Start always opens the pause menu.`)
    if (saidPads.length && saidPads.every(isExtra)) fail(`${where}: only a DualSense has "${saidPads[0]}".`, `Give it a button that every controller has as well: pad: ['b', '${saidPads[0]}'].`); saidPads.sort((x, y) => +isExtra(x) - +isExtra(y)) // the one that everybody has is shown
    for (const c of saidKeys) {
      if (c.startsWith('Control')) warn(`${where} uses the Ctrl key.`, 'Ctrl + W closes the browser tab, and no page can prevent it. Use KeyC or ShiftLeft.')
      if (uses.move && /^(KeyA|KeyD|ArrowLeft|ArrowRight)$/.test(c)) warn(`${where} takes ${c}, so that key no longer walks.`, 'Choose another key, or set controls: { move: false } if the game has no moving about.')
    }
    const a: Action = {
      name: n, label: opt.label ?? label ?? n[0].toUpperCase() + n.slice(1).replace(/([A-Z\d]+)/g, ' $1').toLowerCase(), icon: opt.icon ?? icon ?? n, ownIcon: !!opt.icon,
      pads: [], keys: [], left: [], right: [], touch: opt.touch ?? touch ?? 'small',
      analog: opt.analog ?? extra.includes('analog'), aim: opt.aim ?? extra.includes('aim'), toggle: opt.toggle ?? extra.includes('toggle'), charge: opt.charge ?? 0.75, quiet: extra.includes('quiet'), lead: extra.includes('lead'),
      ...(extra.includes('shy') && { shy: true }), ...(extra.includes('brief') && { brief: true }), ...(extra.includes('slow') && { slow: true }),
    }
    out.push(a); pads.set(a, wish(changed.pads.length ? changed.pads : saidPads, padRow)); if (a.slow) pads.get(a)!.asked = true /* a stick walks as it is pushed */; keys.set(a, wish(changed.keys.length ? changed.keys : saidKeys, keyRow))
  }
  // keep: buttons that mean something else in this game, so nothing gets them by itself. Only confirm may, for it means the same as a click.
  // yields: names out of hero that choose after the game's own ones, so that aim, fire and attack have their usual places beside it.
  const assign = (field: 'pads' | 'keys', wishes: Map<Action, Wish>, spare: string[], keep: string[], yields: string[]) => {
    const owner: Owners = new Map(), open = (a: Action, l: string[]) => l.filter((k) => a.name === 'confirm' || !keep.includes(k)), turn = (a: Action) => !hero || !HERO[a.name] ? 1 : yields.includes(a.name) ? 2 : 0, free = out.filter((a) => !wishes.get(a)!.asked).sort((a, b) => turn(a) - turn(b)), likes = (a: Action) => { const w = wishes.get(a)!; return open(a, [...w.wanted, ...w.other]) }
    for (const a of out) if (!free.includes(a)) { a[field] = wishes.get(a)!.wanted as any; for (const k of a[field]) if (!owner.has(k)) owner.set(k, a) }
    const deal = (l: Action[], owner: Owners) => { share(l, likes, owner); share(l.filter((a) => !owned(a, owner).length), (a) => open(a, spare), owner); for (const a of l) for (const k of open(a, wishes.get(a)!.wanted)) if (!owner.has(k)) owner.set(k, a); for (const a of l) a[field] = owned(a, owner, likes(a)) as any }
    // Where people get into something and out again, nobody walks and drives at once: feet keep their usual buttons, whatever the same ones do at the wheel.
    // What is used out of a bag or set down is used on foot, though a kart has a button by the name of item as well; and what climbs and descends rolls aside too.
    const flies = out.some((a) => a.name === 'up'), legs = out.some((a) => a.name === 'interact') && (flies || out.some((a) => a.name === 'gas')) ? free.filter((a) => FEET.includes(a.name) && !(flies && a.name === 'roll')) : [], kept = out.some((a) => a.name === 'inventory' || a.name === 'rotate'), wheel = ({ name }: Action) => WHEELS.includes(name) && !(kept && name === 'item')
    // What a bag and setting things down need has the places that it has without a wheel, beside attack and block: else it would take the buttons of these, which are only dealt out after it.
    const bar = legs.length && kept ? free.filter((a) => !legs.includes(a) && !wheel(a)) : []; if (bar.length) { deal(free.filter((a) => !wheel(a)), new Map(owner)); for (const a of bar) for (const k of a[field]) if (!owner.has(k)) owner.set(k, a) }
    deal(free.filter((a) => !legs.includes(a) && !bar.includes(a)), owner)
    if (legs.length) { const theirs: Owners = new Map(); for (const a of out) if (!legs.includes(a) && !wheel(a)) for (const k of a[field]) if (!theirs.has(k)) theirs.set(k, a); deal(legs, theirs) }
  }
  // In pointer games the bottom button and the left mouse button point and click, and the wheel zooms.
  assign('pads', pads, SPARE_PADS, uses.pointer ? ['a'] : [], ['crouch', 'interact', 'sprint']); assign('keys', keys, SPARE_KEYS, uses.pointer ? ['mouse0', 'wheelup', 'wheeldown'] : uses.taps ? ['mouse0'] : [], ['walk'])
  const bare = out.filter((a) => !a.pads.length && !a.slow).map((a) => a.name)
  if (bare.length) warn(`There is no controller button left for ${bare.join(', ')}.`, 'A controller has 15 buttons. Combine some actions: one interact action can do different things in different places.')
  for (const a of out) a.pad = a.pads[0]
  // Only four can be pressed part way: beside aim, fire and two pedals a sprint is all or nothing.
  if (hero && out.filter((a) => a.analog).length > 4) for (const a of out) if (a.name === 'sprint') a.analog = false
  // On touch, next goes round and round, so previous would only be in the way.
  const back = out.find((a) => a.name === 'prev'); if (back && o.next && o.prev === true) back.touch = false
  halve(out)
  for (const a of out) { const h = typeof o[a.name] === 'object' ? (o[a.name] as ActionOptions).halves : undefined; if (!h) continue; [a.left, a.right] = h.map((k) => many(k).map((x) => keyCode(x, `controls.${a.name}.halves`))) }
  return out
}
/** The action that matters most comes first: it gets the best place everywhere. */
export const byWeight = (actions: Action[]) => [...actions].sort((a, b) => weight(a) - weight(b))
/** On touch the button pressed most, attack or fire, sits in the corner, whatever the list says first. */
export const byThumb = (actions: Action[]) => { const all = byWeight(actions); return [...all.filter((a) => a.lead && a.touch === 'big'), ...all.filter((a) => !(a.lead && a.touch === 'big'))] }
const weight = (a: Action) => a.touch === 'big' ? 0 : a.touch === 'stick' ? 3 : a.quiet ? 2 : a.touch === false ? 4 : 1

/** Finds everyone who shares a keyboard keys on their own half: those an action has already, then the handiest that are left. */
function halve(actions: Action[]) {
  const order = byWeight(actions)
  for (const half of ['left', 'right'] as const) {
    const owner: Owners = new Map(), near = [...WALK[half], ...(half === 'left' ? HALF.left : HALF.right.slice(0, 5))], own = (a: Action) => a.keys.filter((k) => near.includes(k))
    share(order.filter((a) => own(a).length), own, owner); share(order.filter((a) => !owned(a, owner).length), () => HALF[half], owner)
    order.forEach((a, i) => { a[half] = owned(a, owner, HALF[half]).slice(0, 1); if (half === 'right' && NUMPAD[i] && !WALK.right.includes(a.right[0])) a.right.push(NUMPAD[i]) })
  }
}
