// The same presses, made by real devices: a controller, two thumbs on glass, or keys and mouse. Everything between the hand and the rules is
// in between then, also the view: which way a stick means depends on where the camera looks at that moment. For the engine in Node (bare.mjs).
//   const hand = await thumbs(s, 'pad'); hand.press({ dir: { x: 0, z: 1 }, hold: ['sprint'], press: ['jump'] }); await s.tick(1); s.frame()
// dir is a way in the world of the length of the push, as g.input.set takes it; move: [x, y] is the stick itself, look: [x, y] the other one.
const PADS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'], WAYS = ['KeyD', 'KeyA', 'KeyW', 'KeyS']
/** by: 'pad', 'touch' or 'keys'. What an action has no button for, on this device, is left out, or it says so. */
export async function thumbs({ g, tick, frame }, by) {
  const I = g.inputs, cam = g.player.camera, act = (n) => I.actions.find((a) => a.name === n) ?? (() => { throw new Error(`The game has no action called "${n}".`) })()
  /** The push as a stick sees it, x to the right and y away from the eye. While the view comes round by itself a stick goes on meaning what it meant (camera.reads), so one has to look for the place that means this. */
  const stick = ({ move, dir }) => {
    if (move) return move; if (!dir) return [0, 0]; const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), x = -c * dir.x + s * dir.z, y = s * dir.x + c * dir.z, l = Math.hypot(x, y); if (!cam.kept || !cam.reads || l < 0.01) return [x, y]
    const to = Math.atan2(x, y), off = (a) => Math.abs(Math.atan2(Math.sin(cam.reads(a) - to), Math.cos(cam.reads(a) - to))) + 1e-3 * Math.abs(Math.atan2(Math.sin(a - cam.kept.was), Math.cos(a - cam.kept.was))); let best = to
    for (const [span, n] of [[Math.PI, 180], [0.04, 80]]) { const from = best; for (let i = -n; i <= n; i++) { const a = from + span * i / n; if (off(a) < off(best)) best = a } } return [Math.sin(best) * l, Math.cos(best) * l]
  }, wanted = ({ hold = [], press = [] }) => [...new Set([...hold, ...press])]
  // An event of a page, with what this one says of itself.
  const send = (to, type, say) => { const e = new Event(type, { bubbles: true, cancelable: true }); for (const k in say) Object.defineProperty(e, k, { value: say[k] }); to.dispatchEvent(e) }
  if (by === 'keys') {
    const down = new Set(), set = (code, on) => { if (on === down.has(code)) return; on ? down.add(code) : down.delete(code); if (code.startsWith('mouse')) send(on ? g.render.canvas : globalThis, on ? 'mousedown' : 'mouseup', { button: +code[5] }); else send(globalThis, on ? 'keydown' : 'keyup', { code, key: code }) }
    return { press(o) { o ??= {}; const [x, y] = stick(o), l = Math.hypot(x, y), on = wanted(o).map((a) => act(a).keys[0]); if (l > 0.01 && l < 0.75 && I.index.has('walk')) on.push(act('walk').keys[0]) /* half a push */; WAYS.forEach((k, i) => set(k, l > 0.01 && [x, -x, y, -y][i] > 0.38 * l)); for (const k of [...down]) if (!WAYS.includes(k) && !on.includes(k)) set(k, false); for (const k of on) set(k, true) } }
  }
  if (by === 'pad') {
    const pad = { index: 0, id: 'Test pad (STANDARD GAMEPAD)', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] }, set = (on) => { pad.buttons = PADS.map((n) => ({ pressed: on.has(n), touched: on.has(n), value: +on.has(n) })) }; set(new Set()); navigator.getGamepads = () => [pad]
    // Undoes what the engine makes of a stick (gamepad.ts), so that a push of so much arrives as so much.
    return { press(o) { o ??= {}; const [x, y] = stick(o), l = Math.hypot(x, y), k = l > 1e-6 ? (0.16 + 0.79 * Math.min(1, l) ** (1 / 1.15)) / l : 0; pad.axes = [x * k, -y * k, ...(o.look ?? [0, 0])]; set(new Set(wanted(o).map((a) => act(a).pads[0]).filter(Boolean))) } }
  }
  if (by !== 'touch') throw new Error(`thumbs(…, '${by}'): it is 'pad', 'touch' or 'keys'.`)
  const T = I.devices.touch, finger = (type, pointerId, clientX, clientY) => send(type === 'down' ? g.root : globalThis, 'pointer' + type, { pointerId, pointerType: 'touch', clientX, clientY }); let left = false; const right = new Map()
  I.devices.touchers[0] = g.player; finger('down', 99, 640, 100); finger('up', 99, 640, 100); await tick(1); frame()
  const { x: X, y: Y, r: R } = T.rest
  return {
    touch: T, press(o) {
      o ??= {}; const [x, y] = stick(o), l = Math.hypot(x, y), all = wanted(o), far = (all.some((a) => act(a).touch === 'stick') ? 1.6 : 0.12 + 0.83 * Math.min(1, l) ** (1 / 1.1)) * R
      if (l > 0.01) { if (!left) finger('down', 1, X, Y); left = true; finger('move', 1, X + x / l * far, Y - y / l * far) } else if (left) { finger('up', 1, X, Y); left = false }
      const want = all.filter((a) => act(a).touch !== 'stick'); for (const [a, { x, y }] of [...right]) if (!want.includes(a)) { finger('up', 2 + I.index.get(a), x, y); right.delete(a) }
      for (const a of want) if (!right.has(a)) { const b = T.buttons.find((x) => x.a.name === a); if (!b || !T.there(b)) throw new Error(`There is no button for ${a} on the glass just now.`); right.set(a, b.spot); finger('down', 2 + I.index.get(a), b.spot.x, b.spot.y) }
    },
  }
}
