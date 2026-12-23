// The look of everything the input system draws. Colours and fonts come from the interface theme; on touch buttons 1em is 10 pixels of a normal phone.
const INK = '#1a202c'
export const STYLE = `
/* chips: keycaps, controller buttons, remotes, gestures */
.g-glyph { display: inline-flex; align-items: center; gap: .16em; vertical-align: middle; position: relative; top: -.07em; margin: 0 .12em; font-size: 1em; line-height: 1; font-style: normal; white-space: nowrap }
.g-row { display: inline-flex; gap: .12em }
.g-row .g-key { min-width: 1.6em; padding: 0 .3em .12em }
.g-glyph > svg, .g-mouse { height: 1.62em; width: auto; display: block; filter: drop-shadow(0 .06em .1em rgba(0,0,0,.35)) }
.g-key {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 1.86em; height: 1.86em; margin: 0; padding: 0 .4em .12em; border: 0;
  border-radius: .42em; background: linear-gradient(#fff,#eceff5); color: ${INK}; box-shadow: 0 0 0 .07em rgba(20,25,36,.55),inset 0 -.17em 0 #b9c2d2,0 .16em .3em rgba(0,0,0,.3);
  font: 700 max(11.5px,.84em)/1 var(--g-font,system-ui),system-ui,sans-serif; letter-spacing: 0; text-shadow: none; white-space: nowrap
}
.g-key.wide { font-size: max(11.5px,.76em); height: 2.05em; border-radius: .46em; padding: 0 .58em .13em }
.g-glyph > .g-keys { height: 2.5em }
.g-pad {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 1.62em; height: 1.62em; border-radius: 50%; background: #232a36; color: #fff;
  font: 800 1em/1 system-ui,sans-serif; text-shadow: none; box-shadow: inset 0 0 0 .08em rgba(255,255,255,.28),0 .1em .24em rgba(0,0,0,.35)
}
.g-pad.a.xbox { background: #4fae3f }
.g-pad.b.xbox { background: #e0453a }
.g-pad.x.xbox { background: #2d84e0 }
.g-pad.y.xbox { background: #f2b51d; color: #2c2205 }
.g-pad.bumper, .g-pad.trigger { font-size: .76em; height: 1.76em; min-width: 2.3em; padding: 0 .4em; box-shadow: inset 0 0 0 .11em rgba(255,255,255,.85),0 .1em .24em rgba(0,0,0,.35) }
.g-pad.bumper { border-radius: .85em .85em .3em .3em }
.g-pad.trigger { height: 2.1em; border-radius: .95em .95em .36em .36em }
.g-remote {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 2.3em; height: 2.3em; border-radius: 50%; background: #232a36; color: #fff;
  font: 800 .7em/1 system-ui,sans-serif; text-shadow: none; box-shadow: inset 0 0 0 .12em rgba(255,255,255,.85),0 .1em .24em rgba(0,0,0,.35)
}
.g-remote.wide { height: 1.9em; min-width: 2.7em; border-radius: .7em; padding: 0 .4em }
.g-remote svg { width: 1.4em; height: 1.4em }
.g-remote.red { background: #d8362f }
.g-remote.green { background: #3fa33c }
.g-remote.yellow { background: #eeb61c }
.g-remote.blue { background: #2f74d8 }
.g-tap {
  position: relative; display: inline-flex; align-items: center; justify-content: center; width: 1.72em; height: 1.72em; border-radius: 50%; background: #232a36; color: #fff;
  box-shadow: inset 0 0 0 .085em rgba(255,255,255,.85),0 .1em .24em rgba(0,0,0,.35)
}
.g-tap svg { width: 1.08em; height: 1.08em }
.g-tap em { font: 800 .95em/1 var(--g-font,system-ui),system-ui,sans-serif }
.g-tap.hold::after { content: ''; position: absolute; inset: -.16em; border-radius: 50%; border: .1em dashed currentColor }
/* touch controls */
.g-touch {
  position: absolute; inset: 0; z-index: 10; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity .22s,visibility .22s;
  font-family: var(--g-font,system-ui),system-ui,sans-serif; color: #fff
}
.g-touch.show { opacity: 1; visibility: visible }
.g-btn { position: absolute; display: grid; place-items: center; border-radius: 50%; transition: opacity .2s,transform .16s cubic-bezier(.3,1.4,.5,1) }
.g-btn::before, .g-btn::after { content: ''; position: absolute; inset: 0; border-radius: 50% }
.g-btn::before {
  background: radial-gradient(110% 110% at 50% 0,rgba(255,255,255,.3),rgba(255,255,255,.05) 56%),rgba(12,16,26,.34);
  box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.5),0 .2em 1.2em rgba(0,0,0,.2)
}
.g-btn::after { background: var(--g-accent,#ffc34d); opacity: 0; transition: opacity .16s }
.g-btn.main::after { opacity: .24 }
.g-btn.main::before { box-shadow: inset 0 0 0 2px rgba(255,255,255,.72),0 .2em 1.4em rgba(0,0,0,.24) }
.g-btn > svg, .g-btn > em {
  position: relative; z-index: 1; width: 50%; height: 50%; fill: currentColor; filter: drop-shadow(0 .1em .18em rgba(0,0,0,.5)); transform: translateY(-15%) scale(.9);
  transition: transform .3s; opacity: .96
}
.g-btn > em { display: grid; place-items: center; width: auto; height: auto; fill: none; font: 800 2.5em/1 var(--g-font,system-ui),system-ui,sans-serif; text-align: center; max-width: 92% }
.g-btn > em.word { transform: none; font-size: 1.25em }
.g-btn > em.word.small { font-size: max(10.5px,1.05em) }
.g-btn > span {
  position: absolute; z-index: 1; left: -.4em; right: -.4em; bottom: 15%; text-align: center; font-size: max(10.5px,1.05em); font-weight: 700; line-height: 1; white-space: nowrap;
  text-shadow: 0 0 .3em rgba(0,0,0,.7),0 .1em .2em rgba(0,0,0,.6); opacity: .92; transition: opacity .3s
}
.g-btn > span.two { white-space: pre; line-height: 1.02; bottom: 11% }
.g-btn:not(.known) > svg:has(+ span.two) { transform: translateY(-27%) scale(.76) }
.g-btn.main > span { font-size: max(11px,1.15em); bottom: 16% }
.g-btn.quiet > svg { transform: translateY(-22%) scale(.76) }
.g-btn.quiet > span { bottom: 12% }
.g-btn.known > span { opacity: 0 }
.g-btn.known > svg, .g-btn.known > em { transform: none }
.g-btn.on { transform: scale(.93) }
.g-btn.on::after { opacity: .94; transition-duration: .05s }
.g-btn.on::before { box-shadow: inset 0 0 0 2px #fff,0 0 0 .5em rgba(255,255,255,.22),0 .2em 1.2em rgba(0,0,0,.2) }
.g-btn.on > svg, .g-btn.on > em, .g-btn.on > span { color: var(--g-accent-ink,#1d1503); filter: none; text-shadow: none }
.g-btn > u { position: absolute; inset: 2px; border-radius: 50%; background: conic-gradient(rgba(8,11,18,.66) calc(var(--c,0)*360deg),transparent 0); transform: scaleX(-1) }
.g-btn.wait > svg, .g-btn.wait > em { opacity: .45 }
.g-btn.glow::before { box-shadow: inset 0 0 0 2.5px var(--g-accent,#ffc34d),0 0 1.8em var(--g-accent,#ffc34d) }
.g-btn.holds > u { inset: -5px; transform: none; background: none; border: 4px solid var(--bone,#fff); opacity: 0; clip-path: inset(100% -6px -6px -6px) }
.g-btn.holds.on > u,.g-btn.holds.part > u { opacity: .95; clip-path: inset(calc(106% - var(--k,0)*112%) -6px -6px -6px) }
.g-btn.idle { display: none }
.g-btn.fresh { animation: g-fresh 1.1s ease-in-out 2 }
@keyframes g-fresh { 50% { box-shadow: 0 0 0 4px var(--bone,#fff), 0 0 26px 6px rgba(255,236,200,.55) } }
.g-btn.off { opacity: 0; transform: scale(.7) }
.g-btn > s {
  position: absolute; z-index: 2; right: -6%; top: -4%; min-width: 1.7em; box-sizing: border-box; padding: .28em .42em; border-radius: 1em; background: rgba(12,16,26,.86);
  box-shadow: 0 0 0 1.5px rgba(255,255,255,.6); font-size: 1.15em; font-weight: 800; line-height: 1; text-align: center; text-decoration: none
}
/* what is needed less often lies folded behind one button */
.g-btn.fold { visibility: hidden; opacity: 0; transform: scale(.4); transition: opacity .12s,transform .18s cubic-bezier(.3,1.5,.5,1),visibility .12s }
.g-btn.fold.there { visibility: inherit; opacity: 1; transform: none }
.g-touch.open .g-btn.fold::before { background: radial-gradient(110% 110% at 50% 0,rgba(255,255,255,.34),rgba(255,255,255,.08) 56%),rgba(12,16,26,.72) }
.g-touch.open .g-btn:not(.fold), .g-touch.open .g-stick { opacity: .3 }
/* moving left and right only: a wide pad with two ends */
.g-stick.two > i { inset: 14% -20%; border-radius: 9em }
.g-stick.two > svg { left: -20%; width: 140%; right: auto }
/* the stick, and the line pulled out while aiming from above */
.g-stick { position: absolute; left: 0; top: 0; opacity: .66; transition: opacity .2s,transform .2s ease-out }
.g-stick.on { opacity: 1; transition: opacity .1s }
.g-stick > i {
  position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle,rgba(12,16,26,.12) 40%,rgba(12,16,26,.36));
  box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.42),0 .2em 1.2em rgba(0,0,0,.16); transition: box-shadow .15s
}
.g-stick > svg { position: absolute; inset: 0; fill: rgba(255,255,255,.62) }
.g-stick > b {
  position: absolute; left: 50%; top: 50%; width: 44%; height: 44%; margin: -22%; border-radius: 50%;
  background: radial-gradient(circle at 50% 26%,rgba(255,255,255,.98),rgba(255,255,255,.66) 72%); box-shadow: 0 .25em 1em rgba(0,0,0,.36); transition: transform .16s ease-out
}
.g-stick.on > b { transition: none }
.g-stick.rim > i { box-shadow: inset 0 0 0 3px var(--g-accent,#ffc34d),0 0 2em -.2em var(--g-accent,#ffc34d) }
.g-aim {
  position: absolute; left: 0; top: -3px; width: 9em; height: 6px; border-radius: 3px; transform-origin: 0 50%; background: linear-gradient(90deg,transparent,rgba(255,255,255,.85));
  opacity: 0; transition: opacity .15s
}
.g-aim.on { opacity: 1 }
/* the cursor of a controller */
.g-cursor {
  position: absolute; left: 0; top: 0; width: calc(44px*var(--g-u,1)); height: calc(44px*var(--g-u,1)); margin: calc(-22px*var(--g-u,1)); z-index: 90; pointer-events: none; opacity: 0;
  transition: opacity .2s
}
.g-cursor.on { opacity: 1 }
.g-cursor svg { width: 100%; height: 100%; display: block; transition: transform .12s; filter: drop-shadow(0 2px 4px rgba(0,0,0,.45)) }
.g-cursor.down svg { transform: scale(.72) }
/* menus */
.g-focus { outline: 3px solid var(--g-accent,#ffc34d)!important; outline-offset: 3px }
`
