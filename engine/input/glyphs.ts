// Small pictures of keys, buttons and gestures, always for the device in the player's hands.
import type { Game } from '../game'
import type { Player } from './input'
import type { Devices } from './devices'
import { isExtra, type Action, type PadButton } from './actions'
import type { PadFamily } from './gamepad'
import { hasIcon, iconSvg } from '../ui/icons'
import { fail, suggest } from '../core/errors'
import { ICONS } from './icons'
import { say, shown, t, texts } from '../ui/lines'

const INK = '#1a202c', DARK = '#232a36'
const svg = (box: string, body: string, cls = '') => `<svg viewBox="${box}"${cls && ` class="${cls}"`} aria-hidden="true">${body}</svg>`
const own = (name: string) => ICONS[name] && svg('0 0 256 256', `<path fill="currentColor" d="${ICONS[name]}"/>`)
/** The picture of an action: the engine's own for its own names, the library's for a name the game chose. Undefined when there is none. */
export function iconHtml(g: Game, name: string, ours = false): string | undefined {
  if (/^\d$/.test(name)) return `<em>${name}</em>`
  return (ours && own(name)) || (hasIcon(g, name) ? iconSvg(g, name) : own(name)) || undefined
}

// ---- chips ----
const safe = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const key = (text: string) => `<kbd class="geco-key${text.length > 1 ? ' ui-wide' : ''}">${safe(text)}</kbd>`
/** Four keys as they lie on the keyboard: up above left, down, right. */
const cluster = (t: string[]) => svg('0 0 66 44', t.map((k, i) => {
  const x = i ? (i - 1) * 22 + 1 : 23, y = i ? 23 : 1, cap = `<rect x="${x}" y="${y}" width="20" height="20" rx="4.6" fill="#b9c2d2" stroke="#141924" stroke-opacity=".55"/><rect x="${x + 0.5}" y="${y + 0.5}" width="19" height="16.6" rx="4.2" fill="#fff"/>`
  return `${cap}<text x="${x + 10}" y="${y + 13}" font-size="12" font-weight="800" text-anchor="middle" fill="${INK}">${safe(k)}</text>`
}).join(''), 'geco-keys')
const LEFT = 'M12 3.5A9.5 9.5 0 0 0 3.5 13v2.4H12z'
/** What is filled in on the picture of a mouse. */
const MOUSE: Record<string, string> = {
  mouse0: LEFT, mouse2: 'M14 3.5a9.5 9.5 0 0 1 8.5 9.5v2.4H14z', mouse1: 'M13 6a2.6 2.6 0 0 1 2.6 2.6v4.3a2.6 2.6 0 0 1-5.2 0V8.6A2.6 2.6 0 0 1 13 6z',
  wheel: 'M13 5.2l4.4 5.2H8.6zM13 20.2l4.4-5.2H8.6z', wheelup: 'M13 6l5 6.4H8z', wheeldown: 'M13 18.4L18 12H8z',
  look: 'M5.4 17l4.4-4v8zM20.6 17l-4.4-4v8zM13 9.2l3.4 3.6H9.6zM13 24.8l3.4-3.6H9.6z', drag: LEFT + 'M5.4 23l3.8-3.4v6.8zM20.6 23l-3.8-3.4v6.8z',
}
/** Left and right, for games seen from the side. */
const SIDES = '<b class="geco-tap"><svg viewBox="0 0 32 32"><path fill="currentColor" d="M12 6v20L2 16zM20 6v20l10-10z"/></svg></b>'
const mouse = (part: string) => {
  const mark = MOUSE[part] ? `<path fill="${INK}" d="${MOUSE[part]}"/>` : `<text x="13" y="22" font-size="12" font-weight="800" text-anchor="middle" fill="${INK}">${+part.slice(-1) + 1}</text>`
  return svg('0 0 26 34', `<rect x="2" y="2" width="22" height="30" rx="11" fill="#fff" stroke="${INK}" stroke-width="2.6"/>${mark}`, 'geco-mouse')
}
/** Cross, circle, square and triangle. */
const SHAPES: Record<string, string> = {
  a: '<path d="M9 9l14 14M23 9L9 23" stroke="#8ab4ff"/>', b: '<circle cx="16" cy="16" r="8" stroke="#ff7b86"/>',
  x: '<rect x="8.6" y="8.6" width="14.8" height="14.8" stroke="#f2a3dc"/>', y: '<path d="M16 7.4l9 15.4H7z" stroke="#5fe3b4"/>',
}
const NAMES: Record<PadFamily, Record<string, string>> = {
  xbox: { lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', a: 'A', b: 'B', x: 'X', y: 'Y' }, playstation: { lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2' },
  // The same places carry other letters on Nintendo controllers.
  nintendo: { lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', a: 'B', b: 'A', x: 'Y', y: 'X' },
}
const ARMS: Record<string, string> = { up: 'M12 3h8v9l-4 4-4-4z', down: 'M12 29h8v-9l-4-4-4 4z', left: 'M3 12v8h9l4-4-4-4z', right: 'M29 12v8h-9l-4-4 4-4z' }
const disc = (inside: string) => svg('0 0 32 32', `<circle cx="16" cy="16" r="14" fill="${DARK}" stroke="#fff" stroke-opacity=".85" stroke-width="1.6"/>${inside}`)
const lines = (d: string, width = 2.6) => `<path d="${d}" stroke="#fff" stroke-width="${width}" stroke-linecap="round" fill="none"/>`
const cross = (...lit: string[]) => svg('0 0 32 32', `<path fill="${DARK}" stroke="#fff" stroke-opacity=".85" stroke-width="1.6" stroke-linejoin="round" d="M11 2h10v9h9v10h-9v9H11v-9H2V11h9z"/><path fill="#fff" d="${lit.map((x) => ARMS[x]).join('')}"/>`)
/** The left or the right stick; with an arrow on it when it is pressed. */
const stick = (letter: string, click = false) => { const y = click ? 20.2 : 16, r = click ? 7.8 : 8.6; return disc(`<circle cx="16" cy="${y}" r="${r}" fill="#fff"/>${click ? '<path fill="#fff" d="M16 11.2l4.6-4.7h-2.9V4.2h-3.4v2.3h-2.9z"/>' : ''}<text x="16" y="${y + 4.2}" font-size="${click ? 11.4 : 12}" font-weight="800" text-anchor="middle" fill="${INK}">${letter}</text>`) }
/** The pad for fingers: pressed, or swiped over one way; and shaking the whole controller. */
const PADS: Record<string, string> = {
  touchpad: '<circle cx="16" cy="15" r="3.6" fill="#fff"/>', swipe_left: '<path fill="#fff" d="M7 15l6-5v3.4h11v3.2H13V20z"/>', swipe_right: '<path fill="#fff" d="M25 15l-6-5v3.4H8v3.2h11V20z"/>',
  swipe_up: '<path fill="#fff" d="M16 7l5 5.6h-3.4V22h-3.2v-9.4H11z"/>', swipe_down: '<path fill="#fff" d="M16 23l5-5.6h-3.4V8h-3.2v9.4H11z"/>',
}
export function padChip(b: PadButton | 'start', f: PadFamily): string {
  if (b === 'shake') return svg('0 0 32 32', `<path fill="${DARK}" stroke="#fff" stroke-opacity=".85" stroke-width="1.5" d="M11 10h10c3 0 4 7 4 11 0 3-3 3.500-5 0h-8c-2 3.500-5 3-5 0 0-4 1-11 4-11z"/>${lines('M4 9c-1.500 3-1.500 6 0 9M28 9c1.500 3 1.500 6 0 9', 2)}`)
  if (PADS[b]) return svg('0 0 32 32', `<rect x="2" y="5" width="28" height="20" rx="5" fill="${DARK}" stroke="#fff" stroke-opacity=".85" stroke-width="1.6"/>${PADS[b]}`)
  if (b in ARMS) return cross(b)
  if (b === 'l3' || b === 'r3') return stick(b === 'l3' ? 'L' : 'R', true)
  if (b === 'start') return disc(f === 'nintendo' ? lines('M9 16h14M16 9v14', 3.4) : lines('M9 11h14M9 16h14M9 21h14'))
  if (b === 'select') return disc(f === 'nintendo' ? lines('M9 16h14', 3.4) : f === 'playstation' ? lines('M10 22V11M16 22V8M22 22V11') : `<path d="M8 8h11v9H8zM13 13h11v9H13z" fill="${DARK}" stroke="#fff" stroke-width="2"/>`)
  if (f === 'playstation' && SHAPES[b]) return svg('0 0 32 32', `<circle cx="16" cy="16" r="14.6" fill="${DARK}"/><g fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${SHAPES[b]}</g>`)
  return `<b class="geco-pad ${b.length === 1 ? `ui-${f} geco-${b}` : b[1] === 't' ? 'ui-trigger' : 'ui-bumper'}">${NAMES[f][b]}</b>`
}
const finger = (name: string, cls = '') => `<b class="geco-tap ${cls && `ui-${cls}`}">${own(name)}</b>`
const pinch = `<b class="geco-tap">${svg('0 0 32 32', '<path fill="currentColor" d="M19 4h9v9l-3.3-3.3-5.7 5.7-2.4-2.4 5.7-5.7zM13 28H4v-9l3.3 3.3 5.7-5.7 2.4 2.4-5.7 5.7z"/>')}</b>`

/** What else buttons do in menus: change a value, put it back, turn to the page before and the next. */
const TURNS: Record<string, [keys: string[], pad: (f: PadFamily) => string]> = { turn: [['←', '→'], () => cross('left', 'right')], undo: [['X'], (f) => padChip('x', f)], prev: [['Q'], (f) => padChip('lb', f)], next: [['E'], (f) => padChip('rb', f)] }
/** Things every game has, beside its own actions. */
const EVERY = ['move', 'look', 'ahead', 'pause', 'ok', 'back', 'tap', 'alt', 'zoom', 'pan']
/** The chip for an action on the device a player holds, without its frame. */
function chip(d: Devices, name: string, p: Player, tall = false): string {
  const menu = name[0] === '$'; if (menu) name = name.slice(1) // what a button does in menus, also where the game has an action of that name
  const { kind, keys } = d.seat(p), half = keys || 'keys', fam = d.signs(d.padOf(p)), a = menu ? undefined : d.inputs.actions.find((x) => x.name === name)
  if (menu && t.rtl) name = { prev: 'next', next: 'prev' }[name] ?? name // there the page before lies on the right
  if (menu && TURNS[name]) return kind === 'gamepad' ? TURNS[name][1](fam) : kind === 'touch' ? '<i></i>' /* a finger needs none */ : TURNS[name][0].map((k) => key(k.length > 1 || k < 'A' || k > 'Z' ? k : d.keys.name(`Key${k}`))).join('')
  if (a) {
    if (kind === 'gamepad') return a.pads.length ? padChip(a.pads[0], fam) : ''
    if (kind === 'touch') return a.touch === 'stick' && d.inputs.usesMove ? finger('move') : a.touch ? `<b class="geco-tap">${iconHtml(d.g, a.icon, !a.ownIcon) ?? `<em>${safe(shown(a.label)[0])}</em>`}</b>` : finger('tap')
    const typed = a[half].find((c) => !c.startsWith('mouse')); return keyChip(d, d.mouseIdle && typed ? typed : a[half][0])
  }
  if (!EVERY.includes(name)) fail(`g.glyph('${name}'): the game has no action called "${name}".`, `${suggest(name, [...d.inputs.index.keys(), ...EVERY])} Add it in game({ controls: { ${name}: true } }).`)
  const flat = d.inputs.sideways(p); if (name === 'ahead') { const b = d.view.ahead(p) ?? 'r3'; return kind === 'gamepad' ? padChip(b as PadButton, fam) : kind === 'touch' ? finger('tap') : keyChip(d, b) }
  // On Nintendo controllers the button marked A is the one on the right.
  const [ok, back] = fam === 'nintendo' ? ['b', 'a'] as const : ['a', 'b'] as const
  if (kind === 'gamepad') return { move: stick('L'), look: stick('R'), pause: padChip('start', fam), ok: padChip(ok, fam), back: padChip(back, fam), tap: padChip('a', fam), alt: padChip('b', fam), zoom: padChip('lt', fam) + padChip('rt', fam), pan: stick('R') }[name]!
  if (kind === 'touch') return { move: flat ? SIDES : finger('move'), look: finger('swipe'), pause: finger('pause'), ok: finger('tap'), back: finger('back'), tap: finger('tap'), alt: finger('tap', 'hold'), zoom: pinch, pan: finger('swipe') }[name]!
  // The keys they walk with: the ones used last, or the ones the game left free.
  const { up, left, down, right } = d.keys.walk, n = half === 'right' || (half !== 'left' && (d.keys.arrows && left?.[1] || !left?.[0])) ? 1 : 0, walk = [up, left, down, right].map((k, i) => d.keys.name(k?.[n] /* a game that is only pointed at has no keys to walk */ || ['KeyW', 'KeyA', 'KeyS', 'KeyD'][i]))
  return { move: flat ? key(walk[1]) + key(walk[3]) : tall ? cluster(walk) : `<span class="geco-row">${walk.map(key).join('')}</span>`, look: mouse('look'), pause: key(d.keys.name('Escape')), ok: key(d.keys.name(half === 'left' ? 'Space' : 'Enter')), back: key(d.keys.name('Escape')), tap: mouse('mouse0'), alt: mouse('mouse2'), zoom: mouse('wheel'), pan: mouse('drag') }[name]!
}
const keyChip = (d: Devices, code?: string) => !code ? '' : /^(mouse|wheel)/.test(code) ? mouse(code) : key(d.keys.name(code))
/** A chip that stands by itself and stays as it is. */
export const framed = (html: string) => `<span class="geco-glyph">${html}</span>`
const inner = (html: string, label: string) => html || `<b class="geco-tap"><em>${label.slice(0, 1)}</em></b>`
/** A chip that follows the player: it changes by itself when they pick up another device. */
export function glyph(d: Devices, name: string, p: Player, tall = false) { return `<span class="geco-glyph" data-g="${name}" data-p="${p.index}"${tall ? ' data-tall' : ''}>${inner(chip(d, name, p, tall), name)}</span>` }
/** Redraws every chip on the page. */
export function refresh(d: Devices) {
  for (const e of document.querySelectorAll<HTMLElement>('.geco-glyph[data-g]')) {
    const p = d.g.players[+(e.dataset.p ?? 0)] ?? d.g.player, html = inner(chip(d, e.dataset.g!, p, e.dataset.tall !== undefined), e.dataset.g!); if (e.innerHTML !== html) e.innerHTML = html
  }
}

/** One line of the How to play screen. */
export interface HelpRow {
  /** Action, or 'move', 'look', 'tap', 'zoom' … */ action: string
  /** What it does. */ label: string
  /** HTML chip for the device in use. */ glyph: string
  /** How, in words, where the picture alone does not say it. */ how?: string
}
/** What a thumb does in a vehicle. Only games that drive have these in the list for translators. */
const DRIVING = texts({
  steer: 'Steer' /* what the keys or the stick do: in a vehicle */, aloneleft: 'It drives by itself: slide on the left side to steer, pull back to brake', aloneright: 'It drives by itself: slide on the right side to steer, pull back to brake',
  holdleft: 'Hold the left side to drive, slide to steer, pull back to brake', holdright: 'Hold the right side to drive, slide to steer, pull back to brake',
})
/** Where fingers stroke over the picture instead of pushing a stick. */
const STROKES = texts({ lanes: 'Swipe left, right, up and down' /* with a finger, on a phone */, free: 'Slide your thumb left and right, swipe up and down' /* with a finger, on a phone */, tap: 'Tap to jump' /* with a finger, on a phone */ }), BY_STROKES = /^(jump|slide|crouch|roll|up|down|rise|dive)$/
export function help(d: Devices, p: Player): HelpRow[] {
  const { usesMove, usesPointer, usesLook, aimed, actions, settings } = d.inputs, { kind, keys, strokes } = d.seat(p), cam = p.camera, turns = d.view.turns(p), touch = kind === 'touch', drives = d.drives && usesMove
  const rows: HelpRow[] = [], { lefty } = settings, add = (action: string, label: string, how?: string) => { rows.push({ action, label, glyph: glyph(d, action, p, true), how: touch ? how : undefined }) }
  // Under a thumb a vehicle holds the pedal itself, unless it flies or was told not to. The title does not know it yet.
  const v = p.entity as any, alone = v?.flies ? false : v?.automatic ?? d.inputs.actions.find((a) => a.name === 'gas')?.touch !== 'stick'
  if (usesMove) add('move', drives ? say(DRIVING.steer) : t`Move` /* what the keys or the stick do: walk about */, strokes ? say(STROKES[strokes]) : drives ? say(DRIVING[`${alone ? 'alone' : 'hold'}${lefty ? 'right' : 'left'}`]) : lefty ? t`Drag on the right side` /* with a finger, on a phone */ : t`Drag on the left side` /* with a finger, on a phone */)
  if (d.inputs.taps) add('tap', t`Walk there` /* what a click or a tap on the ground does */, t`Tap the ground`)
  if (usesPointer) {
    add('tap', t`Select` /* what a click or a tap on a thing does */, t`Tap` /* with a finger */)
    if (cam?.o.pan || turns) add('pan', cam.o.pan ? t`Move the view` : t`Turn the view`, t`Drag` /* with a finger */)
    if (cam?.o.zoom) add('zoom', t`Zoom` /* what the mouse wheel does: nearer and farther */, t`Pinch` /* with two fingers */)
  } else if (usesLook && (turns || (aimed && d.view.aims(p))) && (kind !== 'keyboard' || keys === 'keys')) add('look', turns ? t`Look` /* what the mouse or the right stick does: turns the view */ : t`Aim` /* what the mouse or the right stick does */, lefty ? t`Drag on the left side` : t`Drag on the right side`)
  if (d.view.ahead(p) && (kind !== 'keyboard' || keys === 'keys' && d.mouseIdle /* with a mouse in the hand nobody needs it */)) add('ahead', t`Look ahead` /* a button: the view comes round behind who is played */, lefty ? t`Tap twice on the left side` /* with a finger, on a phone */ : t`Tap twice on the right side` /* with a finger, on a phone */)
  for (const a of actions) {
    // What the stick does by itself is not worth a line.
    if (kind === 'gamepad' && !a.pads.length || touch && (!a.touch || strokes && BY_STROKES.test(a.name) || (drives && a.touch === 'stick' && (a.name === 'gas' || a.name === 'brake')))) continue
    add(a.name, a.label, a.touch === 'stick' && usesMove ? t`Push the stick all the way` : undefined)
  }
  add('pause', t`Pause` /* what the key does: the game stands still */); return rows
}
/** What a key or button is called and looks like, for the settings screen. */
export function bindingHtml(d: Devices, a: Action, slot: 'key' | 'pad', p: Player) {
  const pad = d.padOf(p); return (slot === 'pad' ? a.pads.filter((b) => !isExtra(b) || pad && (b === 'touchpad' ? pad.family === 'playstation' : d.extras.of(pad))).map((b) => padChip(b, d.signs(pad))) : a.keys.map((c) => keyChip(d, c))).map(framed).join(' ')
}
