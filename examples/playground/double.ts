// The double shows how a thing is done: somebody who looks like whoever plays, and is played like him, by presses, so she can do exactly what the
// player can. The view goes with her, the buttons light up as she presses them, and any push of the stick ends it.
import { clamp, type Game, type Player } from 'geco'
import { another } from './bodies'
import { bot, buttons, showing, type Body } from './keys'
import type { Place, Station } from './yard'

/** Shows what a station shows to somebody who plays. Whoever asks again while she is at it sends her home first. */
export async function double(g: Game, place: Place, s: Station, p: Player = g.player) {
  (g.state.double as Body | undefined)?.remove(); const cam = p.camera, me = p.entity as Body, { yaw, pitch } = cam, from = place.start(s.id), driver = showing(g, s), n = g.players.length; let wait = 30, now: ReturnType<typeof driver> = {}
  const q = bot(g, (e) => { if (wait-- > 0) return {}; return now = driver(e) }), who = another(g, { pos: from.pos, rot: from.yaw, control: q, camera: false, skills: true, handling: 'flow' }); g.state.double = who; who.removeTag('player'); who.weight = 0; who.tint('#a8e4ff', 0.35); g.fx('appear', from.pos, { scale: 0.7 })
  cam.follow(who, { mode: 'third', blend: 0.6 }); cam.yaw = from.look ?? from.yaw; cam.pitch = 0.2; const band = bands(g, s, p)
  let over = false, since = 0; const off = g.update(() => { const { x, y } = p.input.move; if (++since > 6 /* not by the press that called her */) over ||= Math.hypot(x, y) > 0.3 || ['jump', 'roll', 'show'].some((a) => p.input.pressed(a)) }), lit = g.frame(() => band.show(now, cam.yaw))
  await g.until(() => !q.think || over || g.state.double !== who); if (!over) await g.wait(0.6); off(); lit(); band.end(); if (g.state.double !== who) return
  g.fx('vanish', who.pos, { scale: 0.7 }); who.remove(); g.state.double = undefined; g.inputs.setPlayers(n); if (me.alive && p.entity === me) { cam.follow(me, { mode: 'third', blend: over ? 0.25 : 0.6 }); cam.yaw = yaw; cam.pitch = pitch }
}
/** A dark band above, which says what she does, and one below with the stick and the buttons that it needs, each lit while it is held. */
function bands(g: Game, s: Station, p: Player) {
  const el = document.createElement('div'), used = buttons(s.show), band = 'position:absolute;left:0;right:0;background:#10151de6;transition:transform .35s;display:flex;align-items:center;justify-content:center;gap:1em;padding:.5em 1em;text-align:center'
  el.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:4;color:#fff;font:700 calc(20*var(--g-u,1px)) var(--g-title)'
  el.innerHTML = `<div style="${band};top:0;min-height:9%;transform:translateY(-100%)"><span>${g.ui.rich([s.say ?? []].flat()[0] ?? '')}</span></div><div style="${band};bottom:0;min-height:13%;font-size:1.35em;transform:translateY(100%)"><span style="width:2.3em;height:2.3em;border-radius:50%;border:2px solid #ffffff80;position:relative"><i style="position:absolute;left:50%;top:50%;width:1.05em;height:1.05em;margin:-.52em;border-radius:50%;background:#fff"></i></span>${used.map((a) => `<span style="transition:opacity .08s,transform .08s">${g.ui.glyph(a, p)}</span>`).join('')}</div>`; p.hud.el.append(el)
  const [top, bottom] = [...el.children] as HTMLElement[], [stick, ...keys] = [...bottom.children] as HTMLElement[], knob = stick.firstElementChild as HTMLElement; requestAnimationFrame(() => { top.style.transform = bottom.style.transform = 'none' })
  return {
    show(o: ReturnType<ReturnType<typeof showing>>, yaw: number) {
      const { x = 0, z = 0 } = o?.dir ?? {}, c = Math.cos(yaw), v = Math.sin(yaw), l = clamp(Math.hypot(x, z)); knob.style.transform = `translate(${(-c * x + v * z) * 0.75}em,${-(v * x + c * z) * 0.75}em)`; stick.style.opacity = String(0.4 + 0.6 * l)
      used.forEach((a, i) => { const on = !!o?.hold?.includes(a); keys[i].style.opacity = on ? '1' : '.35'; keys[i].style.transform = on ? 'scale(1.18)' : 'none' })
    },
    end() { top.style.transform = 'translateY(-100%)'; bottom.style.transform = 'translateY(100%)'; g.after(0.4, () => el.remove()) },
  }
}
