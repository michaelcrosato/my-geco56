// The look of everything the input system draws. Colours and fonts come from the interface theme; on touch buttons 1em is 10 pixels of a normal phone.
const INK = '#1a202c'
export const STYLE = `
/* chips: keycaps, controller buttons, gestures */
.geco-glyph { display: inline-flex; align-items: center; gap: .16em; vertical-align: middle; position: relative; top: -.07em; margin: 0 .12em; font-size: 1em; line-height: 1; font-style: normal; white-space: nowrap }
.geco-row { display: inline-flex; gap: .12em }
.geco-row .geco-key { min-width: 1.6em; padding: 0 .3em .12em }
.geco-glyph > svg, .geco-mouse { height: 1.62em; width: auto; display: block; filter: drop-shadow(0 .06em .1em rgba(0,0,0,.35)) }
.geco-key {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 1.86em; height: 1.86em; margin: 0; padding: 0 .4em .12em; border: 0;
  border-radius: .42em; background: linear-gradient(#fff,#eceff5); color: ${INK}; box-shadow: 0 0 0 .07em rgba(20,25,36,.55),inset 0 -.17em 0 #b9c2d2,0 .16em .3em rgba(0,0,0,.3);
  font: 700 max(11.5px,.84em)/1 var(--g-font,system-ui),system-ui,sans-serif; letter-spacing: 0; text-shadow: none; white-space: nowrap
}
.geco-key.ui-wide { font-size: max(11.5px,.76em); height: 2.05em; border-radius: .46em; padding: 0 .58em .13em }
.geco-glyph > .geco-keys { height: 2.5em }
.geco-pad {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 1.62em; height: 1.62em; border-radius: 50%; background: #232a36; color: #fff;
  font: 800 1em/1 system-ui,sans-serif; text-shadow: none; box-shadow: inset 0 0 0 .08em rgba(255,255,255,.28),0 .1em .24em rgba(0,0,0,.35)
}
.geco-pad.geco-a.ui-xbox { background: #4fae3f }
.geco-pad.geco-b.ui-xbox { background: #e0453a }
.geco-pad.geco-x.ui-xbox { background: #2d84e0 }
.geco-pad.geco-y.ui-xbox { background: #f2b51d; color: #2c2205 }
.geco-pad.ui-bumper, .geco-pad.ui-trigger { font-size: .76em; height: 1.76em; min-width: 2.3em; padding: 0 .4em; box-shadow: inset 0 0 0 .11em rgba(255,255,255,.85),0 .1em .24em rgba(0,0,0,.35) }
.geco-pad.ui-bumper { border-radius: .85em .85em .3em .3em }
.geco-pad.ui-trigger { height: 2.1em; border-radius: .95em .95em .36em .36em }
.geco-tap {
  position: relative; display: inline-flex; align-items: center; justify-content: center; width: 1.72em; height: 1.72em; border-radius: 50%; background: #232a36; color: #fff;
  box-shadow: inset 0 0 0 .085em rgba(255,255,255,.85),0 .1em .24em rgba(0,0,0,.35)
}
.geco-tap svg { width: 1.08em; height: 1.08em }
.geco-tap em { font: 800 .95em/1 var(--g-font,system-ui),system-ui,sans-serif }
.geco-tap.ui-hold::after { content: ''; position: absolute; inset: -.16em; border-radius: 50%; border: .1em dashed currentColor }
/* touch controls */
.geco-touch {
  position: absolute; inset: 0; z-index: 10; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity .22s,visibility .22s;
  font-family: var(--g-font,system-ui),system-ui,sans-serif; color: #fff
}
.geco-touch.ui-show { opacity: 1; visibility: visible }
.geco-btn { position: absolute; display: grid; place-items: center; border-radius: 50%; transition: opacity .2s,transform .16s cubic-bezier(.3,1.4,.5,1) }
.geco-btn::before, .geco-btn::after { content: ''; position: absolute; inset: 0; border-radius: 50% }
.geco-btn::before {
  background: radial-gradient(110% 110% at 50% 0,rgba(255,255,255,.3),rgba(255,255,255,.05) 56%),rgba(12,16,26,.34);
  box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.5),0 .2em 1.2em rgba(0,0,0,.2)
}
.geco-btn::after { background: var(--g-accent,#ffc34d); opacity: 0; transition: opacity .16s }
.geco-btn.ui-main::after { opacity: .24 }
.geco-btn.ui-main::before { box-shadow: inset 0 0 0 2px rgba(255,255,255,.72),0 .2em 1.4em rgba(0,0,0,.24) }
.geco-btn > svg, .geco-btn > em {
  position: relative; z-index: 1; width: 50%; height: 50%; fill: currentColor; filter: drop-shadow(0 .1em .18em rgba(0,0,0,.5)); transform: translateY(-15%) scale(.9);
  transition: transform .3s; opacity: .96
}
.geco-btn > em { display: grid; place-items: center; width: auto; height: auto; fill: none; font: 800 2.5em/1 var(--g-font,system-ui),system-ui,sans-serif; text-align: center; max-width: 92% }
.geco-btn > em.ui-word { transform: none; font-size: 1.25em }
.geco-btn > em.ui-word.ui-small { font-size: max(10.5px,1.05em) }
.geco-btn > span {
  position: absolute; z-index: 1; left: -.4em; right: -.4em; bottom: 15%; text-align: center; font-size: max(10.5px,1.05em); font-weight: 700; line-height: 1; white-space: nowrap;
  text-shadow: 0 0 .3em rgba(0,0,0,.7),0 .1em .2em rgba(0,0,0,.6); opacity: .92; transition: opacity .3s
}
.geco-btn > span.ui-two { white-space: pre; line-height: 1.02; bottom: 11% }
.geco-btn:not(.ui-known) > svg:has(+ span.ui-two) { transform: translateY(-27%) scale(.76) }
.geco-btn.ui-main > span { font-size: max(11px,1.15em); bottom: 16% }
.geco-btn.ui-quiet > svg { transform: translateY(-22%) scale(.76) }
.geco-btn.ui-quiet > span { bottom: 12% }
.geco-btn.ui-known > span { opacity: 0 }
.geco-btn.ui-known > svg, .geco-btn.ui-known > em { transform: none }
.geco-btn.ui-on { transform: scale(.93) }
.geco-btn.ui-on::after { opacity: .94; transition-duration: .05s }
.geco-btn.ui-on::before { box-shadow: inset 0 0 0 2px #fff,0 0 0 .5em rgba(255,255,255,.22),0 .2em 1.2em rgba(0,0,0,.2) }
.geco-btn.ui-on > svg, .geco-btn.ui-on > em, .geco-btn.ui-on > span { color: var(--g-accent-ink,#1d1503); filter: none; text-shadow: none }
.geco-btn > u { position: absolute; inset: 2px; border-radius: 50%; background: conic-gradient(rgba(8,11,18,.66) calc(var(--c,0)*360deg),transparent 0); transform: scaleX(-1) }
.geco-btn.ui-wait > svg, .geco-btn.ui-wait > em { opacity: .45 }
.geco-btn.ui-glow::before { box-shadow: inset 0 0 0 2.5px var(--g-accent,#ffc34d),0 0 1.8em var(--g-accent,#ffc34d) }
.geco-btn.ui-holds > u { inset: -5px; transform: none; background: none; border: 4px solid var(--bone,#fff); opacity: 0; clip-path: inset(100% -6px -6px -6px) }
.geco-btn.ui-holds.ui-on > u,.geco-btn.ui-holds.ui-part > u { opacity: .95; clip-path: inset(calc(106% - var(--k,0)*112%) -6px -6px -6px) }
.geco-btn.ui-idle { display: none }
.geco-btn.ui-fresh { animation: geco-fresh 1.1s ease-in-out 2 }
@keyframes geco-fresh { 50% { box-shadow: 0 0 0 4px var(--bone,#fff), 0 0 26px 6px rgba(255,236,200,.55) } }
.geco-btn.ui-off { opacity: 0; transform: scale(.7) }
.geco-btn > s {
  position: absolute; z-index: 2; right: -6%; top: -4%; min-width: 1.7em; box-sizing: border-box; padding: .28em .42em; border-radius: 1em; background: rgba(12,16,26,.86);
  box-shadow: 0 0 0 1.5px rgba(255,255,255,.6); font-size: 1.15em; font-weight: 800; line-height: 1; text-align: center; text-decoration: none
}
/* what is needed less often lies folded behind one button */
.geco-btn.ui-fold { visibility: hidden; opacity: 0; transform: scale(.4); transition: opacity .12s,transform .18s cubic-bezier(.3,1.5,.5,1),visibility .12s }
.geco-btn.ui-fold.ui-there { visibility: inherit; opacity: 1; transform: none }
.geco-touch.geco-open .geco-btn.ui-fold::before { background: radial-gradient(110% 110% at 50% 0,rgba(255,255,255,.34),rgba(255,255,255,.08) 56%),rgba(12,16,26,.72) }
.geco-touch.geco-open .geco-btn:not(.ui-fold), .geco-touch.geco-open .geco-stick { opacity: .3 }
/* moving left and right only: a wide pad with two ends */
.geco-stick.ui-two > i { inset: 14% -20%; border-radius: 9em }
.geco-stick.ui-two > svg { left: -20%; width: 140%; right: auto }
/* the stick, and the line pulled out while aiming from above */
.geco-stick { position: absolute; left: 0; top: 0; opacity: .66; transition: opacity .2s,transform .2s ease-out }
.geco-stick.ui-on { opacity: 1; transition: opacity .1s }
.geco-stick > i {
  position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle,rgba(12,16,26,.12) 40%,rgba(12,16,26,.36));
  box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.42),0 .2em 1.2em rgba(0,0,0,.16); transition: box-shadow .15s
}
.geco-stick > svg { position: absolute; inset: 0; fill: rgba(255,255,255,.62) }
.geco-stick > b {
  position: absolute; left: 50%; top: 50%; width: 44%; height: 44%; margin: -22%; border-radius: 50%;
  background: radial-gradient(circle at 50% 26%,rgba(255,255,255,.98),rgba(255,255,255,.66) 72%); box-shadow: 0 .25em 1em rgba(0,0,0,.36); transition: transform .16s ease-out
}
.geco-stick.ui-on > b { transition: none }
.geco-stick.ui-rim > i { box-shadow: inset 0 0 0 3px var(--g-accent,#ffc34d),0 0 2em -.2em var(--g-accent,#ffc34d) }
.geco-aim {
  position: absolute; left: 0; top: -3px; width: 9em; height: 6px; border-radius: 3px; transform-origin: 0 50%; background: linear-gradient(90deg,transparent,rgba(255,255,255,.85));
  opacity: 0; transition: opacity .15s
}
.geco-aim.ui-on { opacity: 1 }
/* the cursor of a controller */
.geco-cursor {
  position: absolute; left: 0; top: 0; width: calc(44px*var(--g-u,1)); height: calc(44px*var(--g-u,1)); margin: calc(-22px*var(--g-u,1)); z-index: 90; pointer-events: none; opacity: 0;
  transition: opacity .2s
}
.geco-cursor.ui-on { opacity: 1 }
.geco-cursor svg { width: 100%; height: 100%; display: block; transition: transform .12s; filter: drop-shadow(0 2px 4px rgba(0,0,0,.45)) }
.geco-cursor.ui-down svg { transform: scale(.72) }
/* menus */
.geco-focus { outline: 3px solid var(--g-accent,#ffc34d)!important; outline-offset: 3px }
`
