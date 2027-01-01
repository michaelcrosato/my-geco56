// What people see and hear of abilities: buttons under the thumb or in a row at the bottom, the mark on the ground, strength that gathers, and a dial for every
// power that somebody has. It only looks at what the rules say and decides nothing.
import { Color, Vector3, type Mesh } from 'three'
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import type { RecipeOptions } from '../../audio/dsp'
import type { Effect } from '../../fx/effects'
import type { Decal } from '../../fx/decals'
import type { Entity } from '../../core/entity'
import type { Hud } from '../../ui/hud'
import type { CameraRig } from '../../render/camera'
import { clamp, damp, fxRng, toColor, yawOf } from '../../core/math'
import { cue, dress, type Round, type TouchButtonOptions } from '../../input/touch'
import { radiusOf } from '../../ai/body'
import { tallness } from '../../ui/hud'
import { playerOf } from '../person'
import { bearers, WANE, type Power } from '../status'
import type { Aiming } from './aim'
import { veil } from './veil'
import type { Caster, PlayerAbility } from '../ability'
import { num, say, shown, texts } from '../../ui/lines'

/** Words that a game can change with menu: { words: { cancel: '…', letgo: '…' } }. */
export const WORDS = texts({ cancel: 'Cancel' /* button: never mind, the ability is not used, max 12 */, letgo: 'Let go' /* beside a button that is held down: what to do now */ })
/** An ability is there again; time goes slower for whoever aims; the mark has jumped to somebody; wound up as far as it goes. */
const READY: RecipeOptions = { volume: 0.09, room: 0.1, layers: [{ body: 'bar', freq: 784, seconds: 0.2, ring: 0.5 }, { body: 'bar', freq: 1175, delay: 0.06, seconds: 0.35, ring: 0.7 }] }
const SLOW: RecipeOptions = { volume: 0.16, layers: [{ wave: 'noise', filter: 'band', cutoff: 1900, cutoffTo: 280, q: 0.9, seconds: 0.32, attack: 0.02, fade: 2 }, { wave: 'sine', freq: 196, to: 88, curve: 1, seconds: 0.36, fade: 2, volume: 0.7 }] }
const SNAP: RecipeOptions = { volume: 0.08, layers: [{ body: 'bar', freq: 1180, seconds: 0.07, ring: 0.2, hit: 0.0009 }, { wave: 'sine', freq: 590, seconds: 0.04, fade: 4, volume: 0.5 }] }
const FULL: RecipeOptions = { volume: 0.22, room: 0.12, layers: [{ body: 'bell', freq: 1046, seconds: 0.4, ring: 0.35 }, { wave: 'saw', freq: 262, to: 523, curve: 2, seconds: 0.12, fade: 3, filter: 'low', cutoff: 3200, volume: 0.5 }] }
/** Strength that gathers: it rises for just as long as that takes. */
const winding = (seconds: number): RecipeOptions => ({ volume: 0.2, layers: [{ wave: 'saw', freq: 92, to: 370, seconds, attack: seconds * 0.6, hold: seconds * 0.4, fade: 0, filter: 'low', cutoff: 420, cutoffTo: 2600, q: 1.6, unison: [3, 0.14] }, { wave: 'noise', filter: 'band', cutoff: 500, cutoffTo: 4200, q: 1.8, seconds, attack: seconds * 0.8, hold: seconds * 0.2, fade: 0, volume: 0.5 }] })

interface Cell extends Round { box: HTMLElement }
interface Row { c: Caster; hud: Hud; cells: Map<string, Cell>; /** It holds only what is carried and counted, in a calm picture: it stands in a corner, and rests like counts and bars. */ rests: boolean }
/** What is seen of one who aims. */
interface Sight { aim: Aiming; main: Decal; reach?: Decal; feet: Map<Entity, Decal>; at: Vector3; yaw: number; ok: boolean; /** Light on its rim, and how much of it. */ wall?: Mesh; k: { value: number }; /** The camera leans over to it, until this is called. */ lean?: () => void; /** The camera that looks over his shoulder meanwhile, so that he does not stand before it. */ over?: CameraRig; had?: Entity | 'place'; color: Color; pin?: HTMLElement; hud?: Hud; html: string }
interface Wind { a: PlayerAbility; /** Behind his shoulder or in his eyes the picture draws in meanwhile, until this is called. */ draws?: () => void; fx?: Effect; sound?: { stop(fade?: number): void }; full: boolean; next: number; big: number }
/** All dials of one body on one display: in a corner of it, or over the head. */
interface Bunch { hud: Hud; el: HTMLElement; over: boolean; dials: Map<Power, HTMLElement> }
/** Degrees that the cameras at eye level see. */
const EYES = { first: 74, third: 58 }
const NO = new Color('#ff4a35'), _v = new Vector3(), _c = new Color(), _h = { h: 0, s: 0, l: 0 }, div = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e }
const esc = (s: string) => shown(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export class Display {
  private rows = new Map<Player, Row>(); private sights = new Map<Caster, Sight>(); private winds = new Map<Caster, Wind>(); private bunches = new Map<string, Bunch>(); private asks = new Map<Caster, Hud>()
  /** Was it there when somebody looked last? */ private there = new WeakMap<PlayerAbility, boolean>(); private faces = new Map<string, string | undefined>(); private sounds = new Map<number, RecipeOptions>(); private now = 0; private no = -9; private why = ''; private known = new Map<string, number>(); /** The light on a mark has its shader before somebody aims. */ private ready = false; /** Has anybody abilities in this scene? */ private used = false
  /** What goes once it has faded, and when. */ private due: { at: number; go: () => void }[] = []
  constructor(readonly g: Game, readonly casters: ReadonlySet<Caster>, /** Those that somebody can use just now. */ readonly live: (p: Player) => Caster | undefined) {}
  private word(k: keyof typeof WORDS): string { return (this.g.ui.shell.o.words as Record<string, string> | undefined)?.[k] ?? say(WORDS[k]) }
  /** Several people at one picture, where everybody has a colour. */ private get many() { return this.g.players.filter((p) => !p.bot).length > 1 }
  /** Of marks and strength: that of the player, or the one with which the display points something out. Never the red of what is about to hurt. */
  private hue(c: Caster): string { if (this.many || !c.mine) return c.p.color; const own = getComputedStyle(this.g.root).getPropertyValue('--g-hot').trim(), { h, s } = toColor(own || '#ffc34d', _c).getHSL(_h); return !own || s > 0.5 && (h < 0.05 || h > 0.93) ? '#ffc34d' : own }

  /** Somebody has got abilities, or more of them: the buttons under the thumbs change with it. */
  given(c: Caster) {
    this.used = true; this.off(c.p); this.skills(); if (c.mine && !this.ready && [...c.list.values()].some((a) => a.o.aim)) { this.ready = true; void this.g.prepare(() => veil(new Color(), { value: 0 })) } if (c.mine) for (const { name, o: { text, label, icon } } of c.list.values()) if (text) { const a = this.g.inputs.actions.find((x) => x.name === name)!; this.g.ui.lore.set(`ability:${name}`, { title: label ?? a.label, text, icon: icon ?? a.icon }) }
  }
  private skills() { const all = new Set<string>(); for (const c of this.casters) if (c.mine) for (const a of c.list.keys()) all.add(a); this.g.inputs.devices.skills(all) }
  clear() { for (const p of [...this.rows.keys()]) this.off(p); for (const s of this.sights.values()) this.fade(s); this.sights.clear(); for (const w of this.winds.values()) this.let(w); this.winds.clear(); this.bunches.clear(); this.asks.clear(); this.due = []; this.used = false; this.skills() }
  frame(dt: number) {
    if (!this.g.hud || !this.used && !bearers.size && !this.bunches.size && !this.due.length) return; this.now += dt; for (const r of this.g.render.rigs) r.three.updateMatrixWorld() // words over things go by where the camera is now
    if (this.used && !this.g.demo) for (const p of this.g.players) if (p.local && !p.bot) this.buttons(p, this.live(p))
    // Also for whoever has just been taken out of the world: what they aimed at goes with them.
    for (const c of new Set([...this.casters, ...this.sights.keys(), ...this.winds.keys(), ...this.asks.keys()])) { if (c.mine) this.asking(c); this.sight(c, dt); this.wind(c, dt) } this.powers()
    if (this.due.length) this.due = this.due.filter((x) => { if (x.at > this.now) return true; x.go() })
  }

  // ---- the buttons ----
  /** Takes the row away; whoever still needs one gets a new one with the next picture. */
  private off(p: Player) { const r = this.rows.get(p); if (r) { r.hud.remove('$abilities'); this.rows.delete(p) } }
  private build(c: Caster, rests: boolean): Row {
    const { g } = this, { p } = c, { hud } = p, el = hud.html('$abilities', `<div class="geco-kit${rests ? ' geco-few' : ''}"></div>`, { at: rests ? 'bottom-right' : 'bottom', plate: false }), kit = el.firstElementChild!, cells = new Map<string, Cell>()
    for (const a of c.list.values()) {
      const box = div('geco-cell', `<div class="geco-btn ui-skill"></div><small>${g.ui.glyph(a.name, p)}</small>`), btn = box.firstElementChild as HTMLElement, seat = g.inputs.devices.seat(p); let out = false
      // A click is a press of its key. Pulled out of it with the mouse the mark goes along; let go back on it means never mind.
      btn.addEventListener('pointerdown', (e) => { if (e.button) return; e.stopPropagation(); out = false; seat.clicks.set(a.name, true) }); btn.addEventListener('mousedown', (e) => e.preventDefault()) /* no text is marked; whoever prevents pointerdown hears no more of the mouse until it is let go */; btn.addEventListener('pointerleave', () => { out = true }); btn.addEventListener('pointerup', () => { if (out && c.now === a) seat.off = true })
      kit.append(box); cells.set(a.name, { a: g.inputs.actions.find((x) => x.name === a.name)!, el: btn, box, look: {}, uses: 0, html: '' })
    }
    if (rests) hud.stir('$abilities', 7); const row = { c, hud, cells, rests }; this.rows.set(p, row); return row
  }
  /** How a button looks just now. */
  private look(c: Caster, a: PlayerAbility): TouchButtonOptions {
    const { o } = a, spent = a.stock < 1, never = o.every === Infinity, every = never ? 1 : o.every || 1, mine = c.now === a, cross = mine && !!c.aim && (c.aim.stays || c.aim.by === 'point' && c.p.device === 'touch')
    return { show: a.on, ready: spent ? never ? 0 : Math.round((1 - a.left / every) * 240) / 240 : a.can === true || mine ? undefined : 0, left: spent && !never && a.left > 0.05 ? Math.ceil(a.left) : 0, count: a.most > 1 ? a.stock : undefined,
      charge: mine && o.charge ? a.charge : !spent && !never && a.stock < a.most ? Math.round((1 - a.left / every) * 120) / 120 * 0.99 : undefined, icon: cross ? 'close' : o.icon, label: cross ? this.word('cancel') : o.label, image: cross ? undefined : this.face(a) }
  }
  private face(a: PlayerAbility): string | undefined {
    const { face } = a.o; if (!face) return; const key = JSON.stringify(face); if (!this.faces.has(key)) { this.faces.set(key, undefined); this.g.herd.likeness(face, { size: 192, view: 'face', background: this.g.ui.current.stage }, (src) => { this.faces.set(key, src) }) } return this.faces.get(key)
  }
  private buttons(p: Player, c?: Caster) {
    const { g } = this, touch = p.device === 'touch' ? g.inputs.devices.touchOf(p) : undefined, { pulls } = g.inputs.devices.seat(p), rests = !!c && p.hud.calm && [...c.list.values()].every((a) => a.o.every === Infinity); let row = this.rows.get(p)
    if (row && (touch || row.c !== c || row.hud !== p.hud || row.rests !== rests || row.cells.size !== c.list.size)) { this.off(p); row = undefined } if (!touch && !row && c?.list.size) row = this.build(c, rests); if (rests && row && p.hud.hunted) p.hud.stir('$abilities', 2.5)
    // Whoever is in another body, or shares this screen, may lack what somebody else has.
    if (touch) for (const x of g.inputs.actions) if (x.skill && !c?.list.has(x.name)) touch.look(x.name, { show: false }); if (!c) return
    for (const a of c.list.values()) {
      if (a.pull) { const from = a.pull.from ?? c.who, was = pulls.get(a.name); if (!was || was.from !== from || was.reach !== a.pull.reach) pulls.set(a.name, { reach: a.pull.reach, from }) }
      const look = this.look(c, a), b = row?.cells.get(a.name), is = a.on && a.stock > 0, was = this.there.get(a); if (is !== was) this.there.set(a, is)
      if (b) { let other = b.uses !== a.uses; for (const k in look) if ((look as any)[k] !== (b.look as any)[k]) other = true; if (other) { b.look = look; b.uses = a.uses; dress(g, b); if (rests) p.hud.stir('$abilities', 5) } b.box.hidden = !a.on; b.el.classList.toggle('ui-on', c.now === a) } else touch?.look(a.name, look)
      // There again after a while: one sees and hears it. What is back in no time at all needs no bell.
      if (is && was === false && (a.o.every ?? 0) >= 2.5 && !g.over) { this.cue(c, a.name, 'ready'); g.sfx?.(READY, { bus: 'ui' }) }
    }
  }
  private cue(c: Caster, name: string, what: 'no' | 'ready') { const b = this.rows.get(c.p)?.cells.get(name); if (b) cue(b.el, what); else this.g.inputs.devices.touchOf(c.p)?.cue(name, what) }
  /** Not now: the button shakes its head, and says why if there is a reason. Whoever hammers it hears it once. */
  refuse(c: Caster, a: PlayerAbility, why: string) {
    const { g, now } = this; if (this.rows.get(c.p)?.rests) c.p.hud.stir('$abilities', 4); if (now - this.no > 0.22) { g.ui.sound('ui_error', { volume: 0.7 }); c.p.input.rumble(0.22, 0.08); this.cue(c, a.name, 'no') }
    if (why && (why !== this.why || now - this.no > 0.9)) { this.why = why; const at = c.aim && !c.aim.ok ? c.aim.at : c.who ?? c.p.input.pointer.ground; c.p.hud.popup(at, why, { color: 'var(--g-warn)' }) } this.no = now
  }
  /** g.aim asks for a place: what for, and a way out of it. */
  private asking(c: Caster) {
    const { ask, p } = c, had = this.asks.get(c); if (had && (!ask || had !== p.hud)) { had.remove('$aim'); this.asks.delete(c) } if (!ask || this.asks.has(c)) return
    const el = p.hud.html('$aim', `<div class="geco-ask">${ask.o.text ? `<span>${esc(ask.o.text)}</span>` : ''}<button type="button">${this.g.ui.glyph('back', p)} ${esc(this.word('cancel'))}</button></div>`, { at: 'bottom', plate: false })
    el.querySelector('button')!.addEventListener('click', () => { this.g.inputs.devices.seat(p).off = true }); this.asks.set(c, p.hud)
  }

  // ---- the mark ----
  private fade(s: Sight) { s.lean?.(); if (s.over && !s.over.rival) s.over.duel = 0; s.wall?.removeFromParent(); s.main.remove(0.16); s.reach?.remove(0.16); for (const d of s.feet.values()) d.remove(0.16); s.pin?.remove() }
  private sight(c: Caster, dt: number) {
    const { g } = this, { aim, p } = c, { mine } = c; let s = this.sights.get(c); if (s && s.aim !== aim) { this.fade(s); this.sights.delete(c); s = undefined } if (!aim) return
    const round = aim.shape === 'circle', wide = round ? aim.r : aim.shape === 'line' ? aim.w / 2 : aim.half > 1.5 ? aim.r : aim.r * Math.sin(aim.half) + 0.1, level = p.camera.mode === 'third' || p.camera.mode === 'first'
    if (!s) {
      const color = toColor(aim.o.color ?? this.hue(c), new Color()), mark = (name: string, w: number, l: number) => { const d = g.decal(name, [aim.at.x, aim.at.y, aim.at.z], { seconds: 0, rot: 0, glow: 1 }); d.w = w; d.l = l; d.color.copy(color); return d }
      s = { aim, main: mark(`aim_${aim.shape}`, wide, round ? aim.r : aim.r / 2), feet: new Map(), k: { value: 0 }, at: aim.at.clone(), yaw: yawOf(aim.way.x, aim.way.z), ok: true, color, html: '' }; s.main._a = aim.half; if (round && mine && aim.who && aim.reach < 60 && !this.many) { s.reach = mark('aim_reach', aim.reach, aim.reach); s.reach.opacity = 0.55 }
      if (round && mine && level) g.render.pipeline.late.add(s.wall = veil(s.main.color, s.k)); this.sights.set(c, s); if (mine) { s.hud = p.hud; s.hud.float(s.pin = div('ui-pin geco-pin')); s.pin.dataset.world = s.pin.dataset.off = ''; g.sfx?.(SLOW, { bus: 'ui' }) }
    }
    // It glides to where the rules have it: those take fewer steps while time goes slower.
    const { main, at } = s, k = 1 - Math.exp(-26 * dt), back = mine && g.inputs.devices.seat(p).back; if (at.distanceToSquared(aim.at) > 400) at.copy(aim.at); else at.lerp(aim.at, k); let turn = (yawOf(aim.way.x, aim.way.z) - s.yaw) % (Math.PI * 2); if (turn > Math.PI) turn -= Math.PI * 2; else if (turn < -Math.PI) turn += Math.PI * 2; s.yaw += turn * k
    if (round) main.pos.copy(at); else { const from = aim.who ? aim.who.drawnAt : aim.start; main.pos.set(from.x + Math.sin(s.yaw) * aim.r / 2, from.y + 0.1, from.z + Math.cos(s.yaw) * aim.r / 2); main.rot = s.yaw }
    main.pos.y += 0.25; main._deep = Math.max(1.4, aim.r * 0.4); g.fx.system.decals.settle(main); main._b = c.now?.o.charge ? c.now.charge : 0
    // Seen from above the camera leans over to it, so that a narrow picture shows it too. Not for a mouse: the place under it would run away.
    const lean = mine && !!aim.who && !back && /^(top|iso)$/.test(p.camera.mode) && (aim.by !== 'point' || p.device === 'touch'); if (lean !== !!s.lean) { s.lean?.(); s.lean = lean ? p.camera.hint({ at: [0, 0, 0], r: 1e5, look: at, share: 0.35 }) : undefined }
    if (mine && p.camera.mode === 'third') (s.over = p.camera).duel = 1
    if (s.wall) { s.wall.position.set(at.x, at.y - 0.15, at.z); s.wall.scale.set(aim.r, clamp(aim.r * 0.4, 0.6, 1.2), aim.r); s.k.value = damp(s.k.value, 1, 14, dt) * main.opacity }
    if (s.reach) { s.reach.pos.copy(aim.who ? aim.who.drawnAt : aim.start); s.reach.pos.y += 0.25; s.reach._deep = 2.5; g.fx.system.decals.settle(s.reach) }
    if (aim.ok !== s.ok) { s.ok = aim.ok; if (!aim.ok && mine) p.input.rumble(0.12, 0.05) } main.color.lerp(aim.ok ? s.color : NO, 1 - Math.exp(-18 * dt)); main.opacity = damp(main.opacity, back ? 0.2 : 1, 20, dt)
    if (!mine) return
    // Whom it would strike.
    const on = aim.ok && !back ? aim.caught.slice(0, 12) : []; for (const [e, d] of s.feet) if (!on.includes(e)) { d.remove(0.12); s.feet.delete(e) } for (const e of on) if (!s.feet.has(e)) { const d = g.decal('halo', e, { seconds: 0, size: 2 * Math.min(1.6, radiusOf(e) + 0.4), glow: 1.4 }); d.color.copy(s.color); s.feet.set(e, d) }
    if (aim.snapped !== s.had) { if (aim.snapped && aim.t > 0.05) { g.sfx?.(SNAP, { bus: 'ui' }); p.input.rumble(0.14, 0.04) } s.had = aim.snapped }
    // Beside it: how many it catches, why it cannot go there, and for whoever does it for the first times what to do.
    const icon = c.ask?.o.icon, n = on.length, fresh = (this.known.get(c.now?.name ?? '') ?? 0) < 2, tip = !fresh ? '' : aim.stays ? g.ui.glyph('tap', p) : aim.t > 0.35 ? `${p.device === 'touch' ? '' : g.ui.glyph(c.now!.name, p)} ${esc(this.word('letgo'))}` : ''
    const html = `${!aim.ok ? `<b class="ui-bad">${aim.why ? esc(aim.why) : g.ui.icon('close')}</b>` : n > 1 ? `<b>${icon ? g.ui.icon(icon) : ''}${num(n)}</b>` : icon ? `<b>${g.ui.icon(icon)}</b>` : ''}${aim.ok && tip ? `<span>${tip}</span>` : ''}`; if (html !== s.html) s.pin!.innerHTML = s.html = html
    // Below the mark for whoever looks from above; at eye level that is where the hero stands, so over it.
    const { area } = s.hud!, q = g.render.toScreen(_v.copy(round ? at : aim.at).setY(at.y + (level ? 1.7 : round ? -0.35 - aim.r * 0.55 : -0.3)), Math.min(p.view, g.render.rigs.length - 1)); s.pin!.classList.toggle('ui-high', level); s.pin!.style.visibility = q.front && html && !back ? '' : 'hidden'
    s.pin!.style.transform = `translate3d(${(q.x - area.l).toFixed(1)}px,${clamp(q.y - area.t, 60, area.b - area.t - 40).toFixed(1)}px,0)`
  }
  /** It has been done once more by hand. */ done(name: string) { this.known.set(name, (this.known.get(name) ?? 0) + 1) }

  // ---- strength that gathers ----
  private let(w: Wind) { w.draws?.(); w.fx?.stop(0.12); w.sound?.stop(0.07) }
  private wind(c: Caster, dt: number) {
    const { g } = this, { who, now: a, p } = c, k = a?.o.charge ? a.charge : 0; let w = this.winds.get(c); if (w && (w.a !== a || !k)) { this.let(w); this.winds.delete(c); w = undefined } if (!a || k < 0.05) return
    if (!w) {
      const seconds = Math.round(a.o.charge! * 20) / 20, big = who ? clamp(tallness(who) / 1.8, 0.5, 2.6) : 1; let r = this.sounds.get(seconds); if (!r) this.sounds.set(seconds, r = winding(seconds)); const color = this.hue(c)
      this.winds.set(c, w = { a, big, fx: who && g.fx?.('charge', who, { on: who, color, scale: 0.3 * big, sfx: false }), sound: g.sfx?.(r, { at: who, vary: 0 }), full: false, next: 0, draws: c.mine && p.camera.mode in EYES ? p.camera.hint({ at: [0, 0, 0], r: 1e5, fov: 0.9 * (p.camera.o.fov ?? EYES[p.camera.mode as 'first']) }) : undefined })
    }
    if (w.fx) { w.fx.scale = w.big * (0.3 + 0.55 * k); w.fx.amount = 0.35 + 0.65 * k } if (k < 1) return
    // Full: a flash, a note, a jolt in the hand, and from then on everything trembles a little.
    if (!w.full) { w.full = true; g.sfx?.(FULL, { at: who }); (who as any)?.flash?.('#ffffff', 0.7, 0.18); if (c.mine) { p.camera.shake(0.16); p.input.rumble(0.55, 0.13) } }
    if (who && !g.paused && who.parent === undefined) { const by = 0.014 * w.big; who._ob.position.x += (fxRng.next() - 0.5) * by * 2; who._ob.position.z += (fxRng.next() - 0.5) * by * 2 }
    if ((w.next -= dt) < 0) { w.next = 0.22; if (c.mine) { p.camera.shake(0.045); p.input.rumble(0.16, 0.12) } }
  }

  // ---- what is left of a power ----
  private powers() {
    const { g } = this, used = new Set<string>(), views = g.render.rigs.length
    for (const e of bearers) {
      const q = playerOf(e), list = e.powers.filter((p) => p.o.dial ?? !!q); if (!list.length || !e.alive) continue
      // Whoever the camera follows alone finds it on their display, everybody else over their heads.
      const own = !!q?.local && !q.bot && (views > 1 || !this.many) && q.camera.mode !== 'group'; for (const hud of own ? [q!.hud] : g.hud.each()) {
        const key = `${e.id}|${g.ui.huds.indexOf(hud)}|${own}`; used.add(key); let b = this.bunches.get(key)
        if (!b) { const el = div(own ? 'geco-powers' : 'ui-pin geco-powers ui-over'); if (own) hud.html('$powers', '', { at: 'top-left', plate: false }).append(el); else { el.dataset.world = el.dataset.off = ''; hud.float(el) } this.bunches.set(key, b = { hud, el, over: !own, dials: new Map() }) }
        this.fill(b, list); if (b.over) { const p = e.drawnAt, view = hud.player ? Math.min(hud.player.view, views - 1) : 0, s = g.render.toScreen(_v.set(p.x, p.y + tallness(e) + 0.12, p.z), view); b.el.style.visibility = s.front ? '' : 'hidden'; b.el.style.transform = `translate3d(${(s.x - hud.area.l).toFixed(1)}px,${(s.y - hud.area.t).toFixed(1)}px,0)` }
      }
    }
    for (const [k, b] of this.bunches) if (!used.has(k)) { this.fill(b, []); this.bunches.delete(k); this.due.push({ at: this.now + 0.3, go: () => { if (b.over) b.el.remove(); else if (!this.bunches.has(k)) b.hud.remove('$powers') } }) }
  }
  private fill(b: Bunch, list: readonly Power[]) {
    for (const [p, el] of b.dials) if (!list.includes(p)) { b.dials.delete(p); el.classList.add('ui-gone'); el.addEventListener('animationend', () => el.remove(), { once: true }) }
    for (const p of list) {
      const { o } = p; let el = b.dials.get(p); if (!el) { b.dials.set(p, el = div('geco-dial', `<u></u>${this.g.ui.icon(o.icon ?? 'sparkle')}<s></s>`)); if (o.color) el.style.setProperty('--d', o.color); b.el.append(el) }
      const k = o.seconds ? p.left / o.seconds : o.uses ? p.uses! / o.uses : 1, part = clamp(k).toFixed(3); if (el.dataset.k !== part) { el.dataset.k = part; el.style.setProperty('--k', part) } el.classList.toggle('ui-ends', p.left < WANE)
      const n = p.uses === undefined ? '' : num(p.uses), s = el.lastElementChild!; if (s.textContent !== n) { s.textContent = n; if (n && el.dataset.n) cue(el, 'ready'); el.dataset.n = n }
    }
  }
}
