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
.geco-pad.geco-a.ui-xbox { background: #3d9631 }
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
.geco-tap em { font: 800 max(11px,.95em)/1 var(--g-font,system-ui),system-ui,sans-serif }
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
/* abilities: a face, the seconds that are left, a ring for strength that gathers, there again, not now, and back to the button for never mind */
.geco-btn > i { position: absolute; inset: .3em; border-radius: 50%; overflow: hidden }
.geco-btn > i > img { width: 100%; height: 100%; object-fit: cover; display: block; transition: filter .2s }
.geco-btn > b {
  position: absolute; z-index: 2; inset: 0; display: grid; place-items: center; font: 800 2.5em/1 var(--g-font,system-ui),system-ui,sans-serif;
  text-shadow: 0 0 .24em rgba(0,0,0,.95),0 .06em .1em rgba(0,0,0,.9)
}
.geco-btn.ui-counts > span { opacity: 0 }
.geco-btn.ui-counts > svg, .geco-btn.ui-counts > em { opacity: .22; transform: none }
.geco-btn.ui-wait > i > img { filter: grayscale(.85) brightness(.6) }
.geco-btn.ui-skill::before { box-shadow: inset 0 0 0 2.5px var(--g-hot,#ffc34d),0 0 .9em -.1em var(--g-hot,#ffc34d),0 .2em 1.2em rgba(0,0,0,.24) }
.geco-btn.ui-skill.ui-wait::before { box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.34),0 .2em 1.2em rgba(0,0,0,.2) }
.geco-btn.ui-winds > u {
  inset: -.6em; transform: none; filter: drop-shadow(0 0 .1em rgba(8,11,18,.7)); background: conic-gradient(var(--g-hot,#ffc34d) calc(var(--w,0)*360deg),rgba(8,11,18,.42) 0);
  -webkit-mask: radial-gradient(farthest-side,transparent calc(100% - .44em),#000 calc(100% - .38em)); mask: radial-gradient(farthest-side,transparent calc(100% - .44em),#000 calc(100% - .38em))
}
.geco-btn.ui-full { animation: geco-full .1s linear infinite alternate }
.geco-btn.ui-full::before { box-shadow: inset 0 0 0 3px #fff,0 0 2.4em .3em var(--g-hot,#ffc34d) }
@keyframes geco-full { from { transform: scale(1.05) translate(-.05em,.03em) } to { transform: scale(1.05) translate(.05em,-.03em) } }
.geco-btn.ui-ready { animation: geco-ready .5s cubic-bezier(.2,1.5,.4,1) }
@keyframes geco-ready { 0% { transform: scale(.86) } 45% { transform: scale(1.17); filter: brightness(1.5) } }
.geco-btn.ui-no { animation: geco-no .34s linear }
.geco-btn.ui-no::before, .geco-btn.ui-back::before { box-shadow: inset 0 0 0 3px var(--g-bad,#ff5a48),0 0 1.4em -.2em var(--g-bad,#ff5a48) }
@keyframes geco-no { 14% { transform: translateX(-.6em) } 38% { transform: translateX(.55em) } 62% { transform: translateX(-.32em) } 84% { transform: translateX(.16em) } }
.geco-btn.ui-back::after { background: var(--g-bad,#ff5a48); opacity: .5 }
/* the ring in which a thumb pulls a mark about */
.geco-pull { position: absolute; left: 0; top: 0; opacity: 0; transition: opacity .12s }
.geco-pull.ui-on { opacity: 1 }
.geco-pull > i { position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle,transparent 60%,rgba(255,255,255,.1)); box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.4) }
.geco-pull > b { position: absolute; left: 50%; top: 50%; width: 4em; height: 4em; margin: -2em; border-radius: 50%; background: radial-gradient(circle at 50% 26%,rgba(255,255,255,.96),rgba(255,255,255,.55) 72%); box-shadow: 0 .25em 1em rgba(0,0,0,.36) }
/* the same buttons in a row on the display, with the key that does it below */
.geco-kit { display: flex; align-items: flex-start; gap: 1.5em; padding: .7em .6em 0; font-size: max(9.4px,calc(var(--u)*10)); line-height: 1; color: #fff; text-shadow: none }
.geco-few { gap: 1em; font-size: max(8px,calc(var(--u)*7.4)); padding: 0 }
.geco-kit [hidden] { display: none }
.geco-cell { display: grid; justify-items: center; gap: .45em }
.geco-cell > .geco-btn { position: relative; width: 5.8em; height: 5.8em; pointer-events: auto; cursor: pointer }
.ui-rest .geco-cell > .geco-btn { pointer-events: none }
.geco-cell > .geco-btn:hover::after { opacity: .18 }
.geco-kit .geco-btn > span { font-size: max(11.5px,1.05em) }
.geco-kit .geco-btn > s { font-size: max(11.5px,1.15em) }
.geco-cell > small { min-height: 1.9em; font-size: 1.3em; display: grid; place-items: center }
.geco-cell .geco-mouse { height: 2.15em }
.geco-ask { display: flex; align-items: center; gap: 1em; padding: .5em .6em .5em 1.3em; border-radius: 3em; background: rgba(12,16,26,.8); color: #fff; font-size: max(var(--g-min),calc(var(--u)*17)); font-weight: 700; text-shadow: none }
.geco-ask > button { font: inherit; font-size: max(var(--g-min),.86em); color: #fff; border: 0; border-radius: 2em; padding: .5em 1em; background: rgba(255,255,255,.16) }
/* beside the mark, and what is left of a power */
.geco-pin { translate: -50%; display: grid; justify-items: center; gap: .3em; font-size: max(var(--g-min),calc(var(--u)*15)); font-weight: 800; color: #fff }
.geco-pin.ui-high { translate: -50% -100% }
.geco-pin > * { white-space: nowrap; display: inline-flex; align-items: center; gap: .3em; padding: .2em .62em; border-radius: 1em; background: rgba(12,16,26,.74); line-height: 1.25 }
.geco-pin > .ui-bad { background: var(--g-bad,#d8402c) }
.geco-pin > span { font-weight: 700 }
.geco-powers { display: flex; gap: .8em; font-size: calc(var(--u)*10); color: #fff; text-shadow: none }
.geco-powers.ui-over { gap: .5em; margin-top: calc(var(--u)*-68); font-size: calc(var(--u)*7.4) }
.geco-powers.ui-over > .geco-dial { translate: -50% }
.geco-dial { position: relative; flex: none; display: grid; place-items: center; width: 4.4em; height: 4.4em; border-radius: 50%; background: radial-gradient(110% 110% at 50% 0,rgba(255,255,255,.24),transparent 60%),rgba(12,16,26,.62); animation: geco-in .36s cubic-bezier(.2,1.6,.4,1) }
.geco-dial > u {
  position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(var(--d,var(--g-hot,#ffc34d)) calc(var(--k,1)*360deg),rgba(8,11,18,.5) 0);
  -webkit-mask: radial-gradient(farthest-side,transparent calc(100% - .46em),#000 calc(100% - .4em)); mask: radial-gradient(farthest-side,transparent calc(100% - .46em),#000 calc(100% - .4em))
}
.geco-dial .ui-ic { font-size: 2.3em; filter: drop-shadow(0 .06em .1em rgba(0,0,0,.5)) }
.geco-dial > s { position: absolute; right: -.35em; bottom: -.3em; min-width: 1.5em; box-sizing: border-box; padding: .2em .35em; border-radius: 1em; background: rgba(12,16,26,.92); box-shadow: 0 0 0 1.5px var(--d,rgba(255,255,255,.6)); font-size: max(11.5px,1.3em); font-weight: 800; line-height: 1; text-align: center; text-decoration: none }
.geco-dial > s:empty { display: none }
.geco-dial.ui-ends { animation: geco-ends .5s ease-in-out infinite }
.geco-dial.ui-ready { animation: geco-ready .4s cubic-bezier(.2,1.5,.4,1) }
.geco-dial.ui-gone { animation: geco-gone .26s ease-in forwards }
@keyframes geco-in { from { transform: scale(.2); opacity: 0 } }
@keyframes geco-ends { 50% { transform: scale(1.12); opacity: .45 } }
@keyframes geco-gone { 40% { transform: scale(1.25); opacity: 1 } to { transform: scale(.3); opacity: 0 } }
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
