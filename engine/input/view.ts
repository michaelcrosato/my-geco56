// How the player's hand moves the picture: looking around, zooming, sliding over a map, aiming from above, and the cursor of a controller.
import { Vector3 } from 'three'
import type { Player } from './input'
import type { Devices, Seat } from './devices'
import { Entity } from '../core/entity'
import { angleTo, clamp, damp } from '../core/math'
import type { CameraRig } from '../render/camera'
import { look, onPlane } from './pointer'
import { PAD } from './gamepad'

const MOUSE = 0.0024, FINGER = 0.0062
/** So far, as a share of the picture, may a finger or a mouse stray and still rest. */ const RESTS = 0.006
/** Keys and mouse buttons that put the view behind whoever is played, if the game has nothing else for them. */
const AHEAD = ['KeyX', 'mouse1']
/** A white ring with a dark rim, seen on any ground, and a dot in the player's colour. */
const CURSOR = ['r="15" fill="none" stroke="#0b0e14" stroke-opacity=".55" stroke-width="8"', 'r="15" fill="none" stroke="#fff" stroke-width="4"', 'r="4.5" fill="currentColor" stroke="#fff" stroke-width="2"'].map((c) => `<circle cx="24" cy="24" ${c}/>`).join('')
const _a = new Vector3(), _b = new Vector3(), _g = new Vector3(), at = { x: 0, y: 0, moved: false }
const edge = (v: number, size: number, rim: number) => v < rim ? -(1 - v / rim) : v > size - rim ? 1 - (size - v) / rim : 0

export class View {
  private held: { button: number; x: number; y: number; t: number; far: boolean } | null = null
  constructor(private d: Devices) {}
  /** Does this player's camera turn by hand? */
  turns(p: Player) { const r = p.camera, i = this.d.inputs; return (i.usesLook || (i.usesPointer && i.mayLook)) && !!r && (r.o.turn ?? (r.mode === 'third' || r.mode === 'first')) }
  /** Has anybody's view been turned by hand in this game? Then the speed of it is worth a setting. */ turned = false
  /** Who the player is: the entity they control, or else the one their camera follows. */
  self(p: Player): Entity | undefined { const t = p.camera.target; return p.entity ?? (t instanceof Entity ? t : undefined) }
  /** Seen from above or the side, looking means pointing: the right stick and the right thumb aim around the character. */
  aims(p: Player) { return this.d.inputs.usesLook && !this.d.inputs.usesPointer && !this.turns(p) }

  /** What puts the view behind this player on a device: a click of the right stick, a key, two taps. Nothing where that button has another meaning, or the view is no such one. */
  ahead(p: Player, kind = this.d.seat(p).kind): string | undefined {
    const { inputs } = this.d; if (inputs.usesPointer || p.camera?.mode !== 'third' || !this.turns(p)) return
    const free = (b: string) => !inputs.actions.some((a) => (a.pads as string[]).includes(b) || a.keys.includes(b)); return kind === 'gamepad' ? free('r3') ? 'r3' : undefined : kind === 'touch' ? inputs.taps ? undefined : 'tap' : AHEAD.find(free)
  }
  /** Was that such a button? Then the view goes there. */
  puts(p: Player, b: string): boolean { const is = b === 'r3' ? !!this.ahead(p, 'gamepad') : AHEAD.includes(b) && !!this.ahead(p, 'keyboard') && !this.d.inputs.actions.some((a) => a.keys.includes(b)); if (is) p.camera.recenter(); return is }
  /** Turns a player's view: x to the right, y down, in radians before the player's own settings. */
  turn(p: Player, x: number, y: number) {
    const s = this.d.seat(p), set = this.d.inputs.settings, cam = p.camera; if (!cam) return
    // Zoomed in, the same movement turns less, so aiming down a scope feels the same.
    const k = set.sensitivity * Math.min(1, Math.tan(cam.three.fov * Math.PI / 360) / 0.6), yaw = cam.yaw, pitch = cam.pitch
    x *= k; y *= set.invert ? -k : k; cam.turn(x, y)
    if (this.turns(p)) { s.lookX += angleTo(cam.yaw, yaw); s.lookY += cam.pitch - pitch } else { s.lookX += x; s.lookY += y }
  }
  /** A finger on the look side moved by some pixels. Quick swipes turn further than slow ones. */
  swipe(p: Player, dx: number, dy: number) { const k = FINGER * (1 + Math.min(0.7, Math.hypot(dx, dy) / 40)) * this.d.seat(p).slow; this.turn(p, dx * k, dy * k * 0.8) }
  /** Uses the mouse movement gathered so far, so that this step already walks the way the player looks. */
  flush() {
    const k = this.d.keys, p = this.d.mousePlayer; if (!k.dx && !k.dy) return
    if (p && this.d.playing(p)) this.turn(p, k.dx * MOUSE, k.dy * MOUSE); k.dx = k.dy = 0
  }

  // ---- the mouse as a pointer ----
  /** A place on the page as 0..1 across a player's part of the screen. */
  spot(p: Player, px: number, py: number) { const r = this.d.seat(p).rect; return [clamp((px - r.x) / r.w), clamp((py - r.y) / r.h)] as const }
  mouseMove() {
    const d = this.d, p = d.mousePlayer, k = d.keys; if (!p) return
    const s = d.seat(p), h = this.held, [x, y] = this.spot(p, k.mx, k.my)
    if (h) { if (!h.far && Math.hypot(k.mx - h.x, k.my - h.y) > 5) h.far = true; if (h.far) this.drag(p, s.point.x, s.point.y, x, y, h.button !== 0) }
    s.point.move(x, y); s.point.slack = 3
  }
  mouse(button: number, down: boolean, at = this.d.when()) {
    const d = this.d, p = d.mousePlayer; if (!p) return
    const s = d.seat(p), k = d.keys, h = this.held, centre = this.turns(p) && !d.inputs.usesPointer, [x, y] = centre ? [0.5, 0.5] : this.spot(p, k.mx, k.my)
    if (down) { if (!d.playing(p)) return; if (!h) this.held = { button, x: k.mx, y: k.my, t: at, far: false }; if (button === 0) s.point.press(x, y); return }
    const quick = !!h && !h.far && h.button === button && at - h.t < 500
    if (button === 0) s.point.release(quick); else if (button === 2 && quick) s.point.alt(x, y)
    if (h?.button === button) this.held = null
  }
  /** Slides or turns the view with a drag across the screen (0..1), unless the game uses the drag itself. */
  drag(p: Player, x0: number, y0: number, x1: number, y1: number, second = false) {
    const s = this.d.seat(p), rig = p.camera; if (!this.d.inputs.usesPointer || !rig) return
    if (this.turns(p) && (second || !rig.o.pan)) { s.spin.x += (x1 - x0) * s.rect.w; s.spin.y += (y1 - y0) * s.rect.h }
    else if (rig.o.pan) { if (s.hand) { s.hand[2] = x1; s.hand[3] = y1 } else s.hand = [x0, y0, x1, y1] }
  }
  /** Zooms by wheel notches (+ is closer), keeping what is under px, py in its place. */
  zoom(p: Player | undefined, notches: number, px: number, py: number) {
    if (!p || !this.d.playing(p)) return
    const s = this.d.seat(p); s.point.zoom += notches; s.zoomLeft -= notches * 0.105; [s.zoomX, s.zoomY] = this.spot(p, px, py)
  }
  /** Two fingers: they moved together by dx, dy pixels, spread by a factor and turned by an angle. */
  pinch(p: Player, x: number, y: number, dx: number, dy: number, spread: number, angle: number) {
    const s = this.d.seat(p), n = Math.log(clamp(spread, 0.5, 2)) / 0.105, [x1, y1] = this.spot(p, x, y), [x0, y0] = this.spot(p, x - dx, y - dy)
    s.point.zoom += n; s.zoomLeft -= n * 0.105; s.zoomX = x1; s.zoomY = y1; s.point.turn += angle; if (this.d.inputs.usesPointer) this.drag(p, x0, y0, x1, y1)
    if (this.turns(p) && this.d.inputs.usesPointer) p.camera.turn(-angle, 0)
  }

  // ---- every drawn frame ----
  /** Counts the pictures. */ private picture = 0
  frame(dt: number) {
    const d = this.d; this.picture++; this.flush(); if (!this.turned && d.g.player && this.turns(d.g.player)) this.turned = true
    for (const p of d.g.players) {
      if (!p.local || p.bot) continue
      const s = d.seat(p), rig = p.camera, r = d.rectOf(p); s.rect.x = r[0]; s.rect.y = d.box.height - r[1] - r[3]; s.rect.w = r[2]; s.rect.h = r[3]
      if (!rig || !d.playing(p)) { s.hand = null; s.zoomLeft = 0; s.fling.set(0, 0, 0); s.cursor?.classList.remove('ui-on'); continue }
      let rx = 0, ry = 0, lx = 0, ly = 0
      for (const { left, right } of s.pads) {
        if (Math.hypot(right.x, right.y) > Math.hypot(rx, ry)) rx = right.x, ry = right.y
        if (Math.hypot(left.x, left.y) > Math.hypot(lx, ly)) lx = left.x, ly = left.y
      }
      const push = Math.hypot(rx, ry)
      if (d.inputs.usesPointer) this.steerCursor(p, s, { x: lx, y: ly }, { x: rx, y: ry }, dt)
      else {
        // Held against the rim, the stick turns faster and faster, so turning round does not take for ever.
        s.ramp = push > 0.96 ? Math.min(0.6, s.ramp + dt) : 0
        if (push) { const k = dt * (1 + Math.max(0, s.ramp - 0.15) * 1.3) * s.slow; this.turn(p, rx * 3.4 * k, -ry * 2.1 * k) } if (s.swing) this.turn(p, s.swing * 1.3 * dt, 0)
        this.assist(p, s, rig.three.position, dt, push > 0 || Math.hypot(lx, ly) > 0 || (s.kind === 'touch' && !!d.touchOf(p)?.busy))
      }
      this.slide(p, s, dt)
    }
  }
  /** Moves the view over a map, and zooms it, smoothly. */
  private slide(p: Player, s: Seat, dt: number) {
    const rig = p.camera, d = this.d, taken = p.input.pointer.taken, ground = rig.target instanceof Vector3 ? rig.target.y : 0
    // A drag takes hold of the scene: what is under the finger goes along with it.
    if (s.spin.x || s.spin.y) { if (!taken) rig.turn(-s.spin.x * 0.0065, s.spin.y * 0.005); s.spin.x = s.spin.y = 0 }
    if (rig.o.pan) {
      const now = performance.now()
      if (s.hand && !taken) {
        const [x0, y0, x1, y1] = s.hand, a = onPlane(rig, x0, y0, ground, _a), b = onPlane(rig, x1, y1, ground, _b)
        if (a && b) { a.sub(b).clampLength(0, rig.distance); rig.pan(a.x, a.z); s.fling.lerp(a.divideScalar(Math.max(dt, 1 / 240)), 0.45); s.flungAt = now }
      } else if (s.point.down) { if (now - s.flungAt > 60) s.fling.set(0, 0, 0) }
      else if (s.fling.lengthSq() > 0.01) { rig.pan(s.fling.x * dt, s.fling.z * dt); s.fling.multiplyScalar(Math.exp(-4.5 * dt)) }
      // Keys, the mouse resting at the edge of the screen, and controllers push it along.
      let x = s.slideX, y = s.slideY; const k = d.keys, down = (c: string) => +k.on.is(c); s.slideX = s.slideY = 0
      if (s.kind === 'keyboard' && s.keys && !d.inputs.usesMove) {
        const arrow = (c: string) => d.inputs.stepping ? 0 : down(c)
        x += Math.max(down('KeyD'), arrow('ArrowRight')) - Math.max(down('KeyA'), arrow('ArrowLeft')); y += Math.max(down('KeyW'), arrow('ArrowUp')) - Math.max(down('KeyS'), arrow('ArrowDown'))
      }
      if (s.kind === 'keyboard' && s.mouse && rig.o.edge !== false && k.inside && !this.held && now - k.movedAt < 20000) { x += edge(k.mx - s.rect.x, s.rect.w, 14); y -= edge(k.my - s.rect.y, s.rect.h, 14) }
      s.pushX = damp(s.pushX, clamp(x, -1, 1), 12, dt); s.pushY = damp(s.pushY, clamp(y, -1, 1), 12, dt)
      if (Math.abs(s.pushX) + Math.abs(s.pushY) > 0.01) { const f = rig.distance * 0.95 * dt, sn = Math.sin(rig.yaw), c = Math.cos(rig.yaw); rig.pan((-c * s.pushX + sn * s.pushY) * f, (sn * s.pushX + c * s.pushY) * f) }
    }
    s.hand = null
    if (Math.abs(s.zoomLeft) > 1e-3) {
      const part = s.zoomLeft * (1 - Math.exp(-14 * dt)), before = rig.distance, keep = rig.o.pan && onPlane(rig, s.zoomX, s.zoomY, ground, _g); s.zoomLeft -= part
      rig.zoom(Math.exp(part)); const f = rig.distance / before; if (f === 1) s.zoomLeft = 0
      if (keep && rig.target instanceof Vector3) { const k = 1 - f; rig.pan((keep.x - rig.target.x) * k, (keep.z - rig.target.z) * k) }
    }
  }

  // ---- controllers in games made for pointing ----
  /** Moves the cursor with the left stick or the direction pad; the right stick moves the view, the triggers zoom. */
  private steerCursor(p: Player, s: Seat, left: { x: number; y: number }, right: { x: number; y: number }, dt: number) {
    const d = this.d, rig = p.camera, held = s.kind === 'gamepad', show = held && !d.inputs.stepping; let { x, y } = left
    s.cursor?.classList.toggle('ui-on', show); if (!held) return
    if (rig.o.pan) { s.slideX += right.x; s.slideY += right.y } else if (right.x || right.y) this.turn(p, right.x * 2.6 * dt, -right.y * 1.7 * dt)
    for (const pad of s.pads) {
      if (!d.padWays) { const px = +d.pads.is(pad, PAD.right) - +d.pads.is(pad, PAD.left), py = +d.pads.is(pad, PAD.up) - +d.pads.is(pad, PAD.down); if (px || py) x = px * 0.6, y = py * 0.6 }
      const closer = (d.freePad('rt') ? pad.v[PAD.rt] : 0) - (d.freePad('lt') ? pad.v[PAD.lt] : 0)
      if (Math.abs(closer) > 0.1) { s.point.zoom += closer * dt * 9; s.zoomLeft -= closer * dt * 1.4; s.zoomX = show ? s.point.x : 0.5; s.zoomY = show ? s.point.y : 0.5 }
    }
    if (!show) return
    if (!s.cursor) { s.cursor = d.g.root.appendChild(document.createElement('div')); s.cursor.className = 'geco-cursor ui-on'; s.cursor.style.color = p.color; s.cursor.innerHTML = `<svg viewBox="0 0 48 48">${CURSOR}</svg>` }
    if (x || y) {
      // It slows down over things that can be chosen, and at the edge of the screen it pushes the view along.
      const k = 0.95 * s.rect.h * dt * (s.overThing ? 0.62 : 1), nx = clamp(s.point.x + x * k / s.rect.w), ny = clamp(s.point.y - y * k / s.rect.h)
      s.point.move(nx, ny); if (s.point.down) s.cursorFar = true
      if (nx <= 0.02 || nx >= 0.98) s.slideX += x; if (ny <= 0.02 || ny >= 0.98) s.slideY += y
    }
    s.cursor.style.transform = `translate(${s.rect.x + s.point.x * s.rect.w}px,${s.rect.y + s.point.y * s.rect.h}px)`
    const under = this.htmlUnder(s); if (under !== s.under) { s.under?.classList.remove('geco-hover'); under?.classList.add('geco-hover'); s.under = under }
  }
  /** The button of a panel or HUD under a controller's cursor. */
  private htmlUnder(s: Seat): HTMLElement | null {
    const b = this.d.box, el = document.elementFromPoint(b.left + s.rect.x + s.point.x * s.rect.w, b.top + s.rect.y + s.point.y * s.rect.h) as HTMLElement | null
    return el && el !== this.d.canvas && el !== this.d.g.root && this.d.g.root.contains(el) ? el.closest('button,a,label,input,select,[role=button],[onclick],[tabindex]') ?? el : null
  }
  /** The main button of a controller went down or up while it has a cursor. */
  cursorPress(p: Player, down: boolean) {
    const s = this.d.seat(p)
    if (down) { s.cursorFar = false; s.cursorHtml = this.htmlUnder(s); s.cursor?.classList.add('ui-down'); if (!s.cursorHtml) s.point.press(s.point.x, s.point.y); return }
    s.cursor?.classList.remove('ui-down'); const el = s.cursorHtml; s.cursorHtml = null
    if (!el) { s.point.release(!s.cursorFar); return }
    if (this.htmlUnder(s) === el) { for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new (t[0] === 'p' ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, pointerType: 'mouse' /* nobody's finger */ })); el.click() }
  }

  /** A little help for thumbs: the view turns slower over a target, and drifts along with it when it moves. */
  private assist(p: Player, s: Seat, eye: Vector3, dt: number, busy: boolean) {
    const d = this.d, set = d.inputs.settings, me = this.self(p); let best: Entity | undefined, off = 0.05
    if (set.assist && (s.kind === 'gamepad' || s.kind === 'touch') && d.inputs.aimed && this.turns(p)) for (const e of d.g.entities) {
      if (!(e.maxHp > 0) || !e.alive || e === me || (me?.team && e.team === me.team) || !e._ob.visible) continue
      _a.copy(e.drawnAt).sub(eye); _a.y += ((e as any).height ?? 1.6) * 0.55; const l = _a.length(); if (l > 60 || l < 0.5) continue
      const miss = Math.hypot(angleTo(p.camera.yaw, Math.atan2(_a.x, _a.z)) * Math.cos(p.camera.pitch), -Math.asin(_a.y / l) - p.camera.pitch) - 0.5 / l; if (miss < off) { off = miss; best = e; _g.copy(_a) }
    }
    if (best && !d.g.physics.clear(eye, _b.copy(_g).add(eye), me ? [me, best] : [best])) best = undefined
    s.slow = damp(s.slow, best ? 0.45 + 0.55 * clamp(off / 0.05) : 1, 18, dt)
    if (!best) { s.assisted = undefined; return }
    const yaw = Math.atan2(_g.x, _g.z), pitch = -Math.asin(_g.y / _g.length())
    if (s.assisted === best && busy) { const x = angleTo(s.assistYaw, yaw), y = pitch - s.assistPitch; if (Math.abs(x) < 0.1 && Math.abs(y) < 0.1) p.camera.turn(-x * 0.4, y * 0.25) }
    s.assisted = best; s.assistYaw = yaw; s.assistPitch = pitch
  }

  /** Writes where a player looks and points into the frame of this step. */
  sample(p: Player, s: Seat, v: DataView) {
    const d = this.d, now = performance.now(), rig = p.camera, k = d.keys, point = s.point, turns = this.turns(p) && !d.inputs.usesPointer, on = d.playing(p)
    if (on && this.aims(p)) for (const pad of s.pads) if (Math.hypot(pad.right.x, pad.right.y) > 0.3) { s.aimX = pad.right.x; s.aimY = pad.right.y; s.aimUntil = now + 150 }
    if (turns) { point.x = point.y = 0.5; point.active = on }
    else if (this.aims(p) && s.kind !== 'keyboard') {
      point.active = now < s.aimUntil
      if (point.active || !point.down) {
        const e = this.self(p); _a.copy(e ? e.drawnAt : rig.target instanceof Vector3 ? rig.target : _b.set(0, 0, 0)); if (e) _a.y += 0.9
        const c = d.g.render.toScreen(_a, p.view), l = 0.34 * s.rect.h; point.x = clamp((c.x - s.rect.x + s.aimX * l) / s.rect.w); point.y = clamp((c.y - s.rect.y - s.aimY * l) / s.rect.h)
      }
    } else point.active = on && (s.kind === 'keyboard' ? k.inside && (d.inputs.usesPointer || now - k.movedAt < 6000 || point.down) : s.kind === 'touch' ? point.down : !d.inputs.stepping)
    const { aims } = s, pull = aims && !aims.winds ? this.mark(p, s, turns, now) : undefined; s.swing = 0; point.write(v, at); if (aims) v.setUint8(37, v.getUint8(37) | (aims.winds ? 0 : 8) | (s.go ? 16 : 0) | (s.off ? 32 : 0)); s.go = s.off = false; if (!on) return
    const put = (o: number, value: number) => { const n = Math.round(clamp(value * 200, -127, 127)); v.setInt8(o, n); return value - n / 200 }
    s.lookX = put(38, s.lookX); s.lookY = put(39, s.lookY); if (turns && !p.input._aims && !pull && !at.moved && !d.g.net?.session?.on /* there all machines hear it at the same time, whoever asks first */) { s.overThing = false; return }
    // Between two pictures neither the eye moves nor what one sees: a slow device, which goes several steps for each of them, looks once.
    const { saw } = s, again = !pull && !at.moved && saw.picture === this.picture && saw.steps < 5 && saw.x === at.x && saw.y === at.y && saw.over?.alive !== false; if (again) { saw.steps++; _g.copy(saw.at) }
    const over = pull ? this.out(p, s, pull) : again ? saw.over : look(d.g, rig, at.x, at.y, { aim: turns, slack: turns && !at.moved ? 0 : s.kind === 'touch' ? 26 : point.slack, self: d.inputs.usesPointer ? undefined : this.self(p), high: s.rect.h }, _g)
    const means = !turns && !pull && v.getUint8(14) & 31 ? this.means(s, v.getUint8(14), rig, over, p.entity) : over
    if (!pull && !again) { Object.assign(saw, { picture: at.moved ? -1 : this.picture, x: at.x, y: at.y, steps: 0, over }); saw.at.copy(_g) }
    s.overThing = !!means && (means.maxHp > 0 || means._has('click') || means._has('interact'))
    v.setFloat32(24, _g.x, true); v.setFloat32(28, _g.y, true); v.setFloat32(32, _g.z, true); v.setUint16(22, d.inputs.refOf(means), true)
  }
  /** Finds what the middle of the picture is on for the first who asks, in the midst of a step or between two. */
  seek(p: Player) { const d = this.d, { input: i } = p; if (this.turns(p) && !d.inputs.usesPointer && d.playing(p)) d.g._apart(() => { i._on = look(d.g, p.camera, 0.5, 0.5, { aim: true, slack: 0, self: this.self(p), high: d.seat(p).rect.h }, i._at) }) }

  /** What somebody means who points from above, in _g and as a thing. A plant that stands high is meant itself, not the ground that one would see behind it; and where one walks by taps, a finger that rests means what lay under it when it came down: the picture moves on with whoever walks. */
  private means(s: Seat, fl: number, rig: CameraRig, over: Entity | undefined, e?: Entity): Entity | undefined {
    const { g, inputs } = this.d, { came: c } = s; g._plots?.sees(rig, at.x, at.y, _g); if (!inputs.taps) return over
    if (fl & 4) { c.x = at.x; c.y = at.y; c.at.copy(_g); c.over = over; c.plot = !!e && !!g._plots?.asks(e, _g) } else if ((fl & 24 || fl & 2 && c.plot /* else he runs after a button that is held */) && Math.abs(at.x - c.x) + Math.abs(at.y - c.y) < RESTS) { _g.copy(c.at); if (c.over?.alive) return c.over } return over
  }

  // ---- setting a mark ----
  /** Is there something that points now, a mouse, a finger or the right stick? Else the rules move the mark with the stick. Gives how far it is pulled away from somebody, if that is how it points. */
  private mark(p: Player, s: Seat, turns: boolean, now: number): { x: number; y: number } | undefined {
    const { d } = this, k = d.keys, { point } = s, first = p.camera.mode === 'first', from = s.pulls.get(s.aims!.own ?? '')?.from
    if (s.kind === 'touch') { point.active = first || point.down || !!s.pull; return from && !first ? s.pull : undefined }
    if (s.kind === 'keyboard') { point.active = s.mouse && (turns || k.inside && now - k.movedAt < 60000); return }
    const stick = !turns && from && now < s.aimUntil ? { x: s.aimX, y: s.aimY } : undefined; point.active = first || !!stick || d.inputs.usesPointer && !d.inputs.stepping; return stick
  }
  /** Where a mark lies that is pulled out of somebody: all the way out is as far as it goes, or to the edge of the picture if that is nearer. */
  private out(p: Player, s: Seat, pull: { x: number; y: number }): undefined {
    const { g } = this.d, { from, reach } = s.pulls.get(s.aims!.own!)!, e = from!.drawnAt, sn = Math.sin(p.camera.yaw), c = Math.cos(p.camera.yaw), l = Math.hypot(pull.x, pull.y) || 1, dx = (-c * pull.x + sn * pull.y) / l, dz = (sn * pull.x + c * pull.y) / l, { rect } = s
    const seen = (d: number) => { const q = g.render.toScreen(_a.set(e.x + dx * d, e.y, e.z + dz * d), p.view); return q.front && q.x > rect.x + 34 && q.x < rect.x + rect.w - 34 && q.y > rect.y + 34 && q.y < rect.y + rect.h - 34 }
    let far = reach; if (!seen(far) && seen(0)) { let near = 0; for (let i = 0; i < 7; i++) { const mid = (near + far) / 2; if (seen(mid)) near = mid; else far = mid } far = Math.max(near, 1) }
    // The thumb that pulls it cannot turn the view as well, and an upright phone shows little of what lies to the side.
    if (this.turns(p) && far < reach) { const q = g.render.toScreen(_a.set(e.x + dx * far, e.y, e.z + dz * far), p.view); if (Math.abs(q.x - rect.x - rect.w / 2) > rect.w / 2 - 48) s.swing = Math.sign(pull.x) * clamp((Math.abs(pull.x) - 0.4) / 0.6) }
    const x = e.x + dx * far * Math.min(1, l), z = e.z + dz * far * Math.min(1, l); _g.set(x, g.physics.ground(x, z, e.y + 2.5, from)?.y ?? e.y, z)
  }
}
