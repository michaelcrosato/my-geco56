// The looks of the interface. A theme is type, colour, shape, texture and motion that belong together.
// In the css, "12u" is 12 interface units and "14t" a text size (see style.ts).
import type { LetterOptions } from './letters'
import type { Motes } from './motes'
import type { Tones } from './tint'

export type ThemeName = 'clean' | 'storybook' | 'cinematic' | 'comic' | 'candy' | 'craft' | 'neon' | 'horror' | 'noir' | 'western' | 'scifi' | 'soft' | 'pixel' | 'tech'
export interface Theme {
  about: string
  ink: string; paper: string; line: string; accent: string; accentInk: string; good: string; warn: string; bad: string
  /** Text on the second colour, where white would not do. */ secondInk?: string
  /** Text and icons right over the picture. */ hud: string
  /** Words that stand out right over the picture. Default: the accent, lightened. */ hot?: string
  /** What the picture is darkened with, as "r,g,b". */ shade: string
  /** Backdrop of 3D previews and portraits. */ stage: string
  /** Library names of the fonts: text, titles. */ font: string; title: string
  /** Weights of the title font. */ weight: number
  round: number
  layout: 'center' | 'left'
  letters: Partial<LetterOptions> & { layers: number }
  wipe: 'fade' | 'iris' | 'slide' | 'strips' | 'tiles' | 'gate'
  motes?: Motes
  /** Colours for confetti. */ party: string[]
  /** Spring of the motion, as a CSS timing function. */ spring: string
  /** Shadow that lifts text off the picture. */ lift: string
  /** Paints a texture into --g-tex. */ texture?: (c: CanvasRenderingContext2D, size: number) => void
  /** Paints what is left of worn lettering into --g-worn. */ worn?: (c: CanvasRenderingContext2D, size: number) => void
  /** Which shades in the css follow the game's own accent and paper. */ tones?: Tones
  css: (t: Theme) => string
}

// ---- small helpers for drawing with CSS ----
const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255] }
/** Mixes two #rrggbb colours. */
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') }
export const dark = (c: string, t = 0.3) => mix(c, '#000000', t)
export const light = (c: string, t = 0.3) => mix(c, '#ffffff', t)
/** The same colour, light enough to be read over any picture. */
export const bright = (c: string) => { let v = c; for (let i = 0; i < 12; i++) { const [r, g, b] = rgb(v); if (r * 0.3 + g * 0.59 + b * 0.11 > 178) break; v = mix(v, '#fff4dc', 0.18) } return v }
/** The same colour, strong enough to be read on a panel. */
export const onPaper = (c: string, paper: string) => { const p = paper[0] === '#' ? rgb(paper) : paper.match(/[\d.]+/g)!.map(Number), pale = p[0] + p[1] + p[2] > 380; let v = c; for (let i = 0; i < 14; i++) { const [r, g, b] = rgb(v), l = r * 0.3 + g * 0.59 + b * 0.11; if (pale ? l < 118 : l > 128) break; v = pale ? mix(v, '#5a1e00', 0.14) : mix(v, '#ffffff', 0.12) } return v }
/** Keeps text readable over any picture without a box: a fine dark edge, and a soft shadow round it. */
const halo = (tone: string) => `0 0 1px rgba(${tone},.95),0 1px 2px rgba(${tone},.95),0 0 4px rgba(${tone},.85),0 0 9px rgba(${tone},.6),0 0 18px rgba(${tone},.4)`
export const fadeTo = (c: string, a: number) => `rgba(${rgb(c).join(',')},${a})`
const svg = (w: number, h: number, body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`
/** A frame that stretches in the middle and keeps its corners. */
const frame = (body: string, slice: number, width: number, size = 96) => `border:${width}u solid transparent;border-image:${svg(size, size, body)} ${slice * 2} fill / ${width}u stretch`
/** Hard-edged outlines and depth made of shadows, for the back layer of a title. */
const extrude = (color: string, steps: number, dx: number, dy: number) => Array.from({ length: steps }, (_, i) => `${(dx * (i + 1) / steps).toFixed(3)}em ${(dy * (i + 1) / steps).toFixed(3)}em 0 ${color}`).join(',')
const speckle = (c: CanvasRenderingContext2D, size: number, n: number, colors: string[], max: number) => { for (let i = 0; i < n; i++) { c.fillStyle = colors[i % colors.length]; const s = Math.random() * max; c.fillRect(Math.random() * size, Math.random() * size, s, s) } }
const fibres = (c: CanvasRenderingContext2D, size: number, n: number, color: string, len: number) => { c.strokeStyle = color; c.lineWidth = 0.7; for (let i = 0; i < n; i++) { const x = Math.random() * size, y = Math.random() * size, a = Math.random() * 6.28; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + 3, x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke() } }
/** Soft blotches that tile. */
const blotches = (c: CanvasRenderingContext2D, size: number, n: number, color: string, r: number) => { for (let i = 0; i < n; i++) { const x = Math.random() * size, y = Math.random() * size, q = r * (0.4 + Math.random()); for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) { const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)')); c.fillStyle = g; c.fillRect(x + ox - q, y + oy - q, q * 2, q * 2) } } }

const LIFT = '0 1px 2px rgba(0,0,0,.65),0 0 10px rgba(0,0,0,.35)'
const bouncy = 'cubic-bezier(.3,1.7,.5,1)', firm = 'cubic-bezier(.2,.9,.3,1)', gentle = 'cubic-bezier(.3,1.25,.5,1)'

export const THEMES: Record<ThemeName, Theme> = {
  clean: {
    about: 'White, round and sunny, with one warm colour. Sits well on any natural scene.',
    ink: '#17253a', paper: '#ffffff', line: '#d9e0e8', accent: '#ffc22e', accentInk: '#17253a', good: '#2fb667', warn: '#ffb020', bad: '#f0444b', hud: '#ffffff', shade: '14,28,48', stage: '#dfe9f2',
    font: 'outfit', title: 'outfit', weight: 800, round: 16, layout: 'left', letters: { layers: 2, track: -0.018, lead: 0.92, lines: 'even', align: 'left', rows: 3 },
    wipe: 'fade', motes: { kind: 'dust', color: ['#ffffff'], n: 26 }, party: ['#ffc22e', '#ffffff', '#2fb667', '#3aa0ff', '#ff6b57'], spring: gentle, lift: halo('10,24,44'),
    tones: { paper: '#d5dde6 #eef4fa' },
    css: (t) => `
.ui-root{--head:800;--ht:-.02em;--num:800}
.ui-tl i{font-weight:800}
.ui-tl .ui-l0 i{color:rgba(14,28,48,.55);text-shadow:0 .03em .1em rgba(14,28,48,.5),0 .08em .5em rgba(14,28,48,.55)}
.ui-tl .ui-l1 i{color:#fff}
.ui-tl.ui-in .ui-ch i{animation:ui-clean .6s ${firm} both;animation-delay:calc(var(--i)*22ms)}
@keyframes ui-clean{from{opacity:0;transform:translateY(.35em)}to{opacity:1;transform:none}}
.ui-home .ui-tagline{font-weight:500;font-size:21t;padding-left:18u;position:relative}
.ui-home .ui-tagline::before{content:'';position:absolute;left:0;top:.2em;bottom:.2em;width:5u;border-radius:9u;background:var(--g-accent)}
.ui-tall .ui-home .ui-tagline{padding:0}.ui-tall .ui-home .ui-tagline::before{display:none}
.ui-home .ui-scrim{background:linear-gradient(90deg,rgba(14,28,48,.62),rgba(14,28,48,.3) 34%,rgba(14,28,48,0) 62%)}
.ui-tall .ui-home .ui-scrim{background:linear-gradient(180deg,rgba(14,28,48,.5),rgba(14,28,48,0) 40%,rgba(14,28,48,0) 60%,rgba(14,28,48,.5))}
.ui-btn{background:#fff;box-shadow:0 2u 0 #d5dde6,0 6u 18u rgba(14,28,48,.16);border-radius:99u;font-weight:600!important}
.ui-btn.ui-on{background:var(--g-accent);color:var(--g-accent-ink);box-shadow:0 0 0 3.5u #fff,0 10u 24u rgba(14,28,48,.3);transform:scale(1.05)}
.ui-btn.ui-main{background:var(--g-accent);font-weight:700!important;box-shadow:0 8u 26u rgba(14,28,48,.32)}
.ui-btn.ui-main.ui-on{box-shadow:0 0 0 4u #fff,0 12u 30u rgba(14,28,48,.38)}
.ui-home .ui-btn.ui-minor{background:none;box-shadow:none;color:#fff;text-shadow:var(--g-lift)}
.ui-home .ui-btn.ui-minor.ui-on{background:#fff;color:var(--g-ink);text-shadow:none;box-shadow:0 6u 18u rgba(14,28,48,.25)}
.ui-panel{box-shadow:0 24u 70u rgba(14,28,48,.4)}
.ui-card{box-shadow:0 8u 26u rgba(14,28,48,.22)}
.ui-card.ui-on{box-shadow:0 0 0 4u var(--g-accent),0 18u 40u rgba(14,28,48,.35)}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-own,#3a7bd0);background:#eef4fa}
.ui-box,.ui-stat,.ui-table div,.ui-toast,.ui-seat{box-shadow:0 10u 34u rgba(14,28,48,.28)}
.ui-pips i{border-radius:9u;--w:9u}`,
  },
  storybook: {
    about: 'Parchment, gilded frames and old letters. Tales, quests, farms and villages.',
    ink: '#4a2c17', paper: '#f7e8c9', line: '#b8894a', accent: '#b3361f', accentInk: '#fff0d0', good: '#5a8f34', warn: '#e2a02c', bad: '#c0341d', hud: '#fff5de', hot: '#ffd27a', shade: '46,24,10', stage: '#e6cf9f',
    font: 'alegreya', title: 'grenze_gotisch', weight: 800, round: 8, layout: 'center', letters: { layers: 4, track: 0.005, lead: 0.86, small: true, arc: 0.12, rows: 3 },
    wipe: 'iris', motes: { kind: 'fireflies', color: ['#ffe9a0', '#ffd060'], n: 34 }, party: ['#f0c050', '#b3361f', '#fff0d0', '#5a8f34', '#3f6fa8'], spring: gentle, lift: halo('46,24,10'),
    texture(c, s) { c.fillStyle = '#f4e3c1'; c.fillRect(0, 0, s, s); blotches(c, s, 14, 'rgba(206,154,84,.13)', 110); blotches(c, s, 40, 'rgba(255,248,226,.2)', 34); fibres(c, s, 240, 'rgba(150,104,50,.1)', 13); fibres(c, s, 130, 'rgba(255,252,240,.2)', 11); speckle(c, s, 700, ['rgba(110,66,24,.12)', 'rgba(255,255,255,.22)'], 1.2) },
    tones: { accent: '#8a4b16', paper: '#f6e4c0 #dbc69d 150,96,36', texture: true },
    css: (t) => {
      const scoop = (r: number, o: number) => `M${r + o} ${o}H${96 - r - o}A${r} ${r} 0 0 0 ${96 - o} ${r + o}V${96 - r - o}A${r} ${r} 0 0 0 ${96 - r - o} ${96 - o}H${r + o}A${r} ${r} 0 0 0 ${o} ${96 - r - o}V${r + o}A${r} ${r} 0 0 0 ${r + o} ${o}Z`
      const plaque = (fill: string, edge: string, inner: string) => `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${light(fill, 0.22)}"/><stop offset="1" stop-color="${dark(fill, 0.1)}"/></linearGradient></defs><path d="${scoop(13, 2.5)}" fill="url(#g)" stroke="${dark(edge, 0.5)}" stroke-width="5"/><path d="${scoop(13, 2.5)}" fill="none" stroke="${edge}" stroke-width="2.6"/><path d="${scoop(12, 8.5)}" fill="none" stroke="${inner}" stroke-width="1.3"/>`
      const curl = '<g fill="none" stroke-linecap="round"><path d="M6 60V14Q6 6 14 6H60" stroke-width="3"/><path d="M14 14c22-4 40 6 34 20c-3 8-14 7-14 0c0-5 6-6 8-2M14 14c-4 22 6 40 20 34c8-3 7-14 0-14c-5 0-6 6-2 8M14 14c10 8 18 16 24 30" stroke-width="2.4"/></g><circle cx="14" cy="14" r="4.5"/>'
      const page = [0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 90 90)" stroke="#a9772f" fill="#a9772f">${curl}</g>`).join('')
      return `
.ui-root{--head:800;--num:800;--who:800;--tag:italic 600;font-weight:600}
.ui-tl i{font-weight:800}
.ui-tl .ui-l0 i{color:#2e180a;-webkit-text-stroke:.17em #2e180a;text-shadow:0 .06em 0 #2e180a,0 .1em .2em rgba(20,8,0,.75),0 0 .7em rgba(255,190,90,.35)}
.ui-tl .ui-l1 i{color:#8a4b16;-webkit-text-stroke:.075em #8a4b16}
.ui-tl .ui-l2 i{background-image:linear-gradient(180deg,#fffbe6 24%,#ffe08a 45%,#f0a92f 62%,#a85a14 78%)}
.ui-tl .ui-l3 i{background-image:linear-gradient(115deg,rgba(255,255,255,0) 42%,rgba(255,255,255,.95) 50%,rgba(255,255,255,0) 58%);background-size:300% 100%;background-position:120% 0;animation:ui-gild 6s 1.2s infinite linear;animation-delay:calc(1.2s + var(--i)*40ms)}
.ui-tl .ui-l2 i,.ui-tl .ui-l3 i{-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
@keyframes ui-gild{0%{background-position:120% 0}22%,100%{background-position:-60% 0}}
.ui-tl.ui-in{animation:ui-tale .8s ${firm} both}
@keyframes ui-tale{from{opacity:0;transform:translateY(-.18em) scale(.94)}to{opacity:1;transform:none}}
.ui-home{--g-top:46u;--g-bottom:46u;--g-right:62u;--g-left:62u}
.ui-short .ui-home{--g-top:30u;--g-bottom:30u}
.ui-home .ui-frame>i{position:absolute;inset:0;padding:26u;background:var(--g-tex) 0 0/280u;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.ui-home .ui-frame::after{content:'';position:absolute;inset:20u;${frame(`<rect x="3.5" y="3.5" width="173" height="173" fill="none" stroke="#a9772f" stroke-width="1.6"/>${page}`, 62, 66, 180).replace(' fill /', ' /')};filter:drop-shadow(0 1u 1u rgba(60,30,0,.4))}
.ui-home .ui-frame::before{content:'';position:absolute;inset:26u;box-shadow:inset 0 0 30u rgba(46,24,10,.75),inset 0 0 0 2u #7d5320}
.ui-home .ui-tagline{position:relative;font-size:20t;padding:5u 40u 7u;color:var(--g-accent-ink);background:linear-gradient(180deg,${light(t.accent, 0.12)},${dark(t.accent, 0.14)} 60%,${dark(t.accent, 0.24)});clip-path:polygon(0 0,100% 0,calc(100% - 15u) 50%,100% 100%,0 100%,15u 50%);text-shadow:0 1u 1u rgba(46,10,0,.8);margin-top:4u}
.ui-tall .ui-home .ui-tagline{font-size:17t;padding:5u 26u 7u}
.ui-home>.ui-hints{right:calc(var(--g-right) + 64u);bottom:calc(var(--g-bottom) + 18u)}
.ui-home .ui-tagline::after{content:'';position:absolute;left:0;right:0;top:3.5u;bottom:3.5u;border:solid #f2c96a;border-width:1.2u 0;opacity:.8}
.ui-home .ui-scrim{background:radial-gradient(ellipse 90% 60% at 50% 20%,rgba(46,24,10,.5),transparent 70%),linear-gradient(0deg,rgba(46,24,10,.6),transparent 40%)}
.ui-btn{${frame(plaque('#f3dcae', '#c99a45', '#b98638'), 26, 17)};padding:0 12u;border-radius:0}
.ui-btn.ui-minor{border-width:14u;padding:0 6u}
.ui-btn.ui-main,.ui-btn.ui-on{color:var(--g-accent-ink);text-shadow:0 1u 1u rgba(60,8,0,.6)}
.ui-btn.ui-main{border-image-source:${svg(96, 96, plaque(dark(t.accent, 0.06), '#e8bd62', '#d79c4a'))}}
.ui-btn.ui-on{border-image-source:${svg(96, 96, plaque(light(t.accent, 0.12), '#ffdf8a', '#ffd070'))};transform:scale(1.06);filter:drop-shadow(0 0 9u rgba(255,200,90,.75))}
.ui-panel,.ui-box,.ui-card,.ui-stat,.ui-toast,.ui-seat{background:var(--g-tex);background-size:300u}
.ui-panel,.ui-box,.ui-seat{border-radius:5u;box-shadow:0 0 0 2u #7d5320,0 0 0 6u #e9c879,0 0 0 8u #7d5320,0 16u 44u rgba(30,12,0,.55),inset 0 0 60u rgba(150,96,36,.28)}
.ui-panel>header{justify-content:center}.ui-panel>header h2{color:var(--g-own,${dark(t.accent, 0.2)})}
.ui-panel>header::after{content:'';position:absolute;left:26u;right:26u;top:64u;height:2u;background:linear-gradient(90deg,transparent,#b8894a 20%,#b8894a 80%,transparent)}
.ui-short .ui-panel>header::after{top:44u}
.ui-card{border-radius:5u;box-shadow:0 0 0 1.5u #7d5320,0 0 0 4u #e0bb69,0 0 0 5.5u #7d5320,0 8u 20u rgba(30,12,0,.4),inset 0 0 34u rgba(150,96,36,.25)}
.ui-card.ui-on{box-shadow:0 0 0 1.5u #7d2010,0 0 0 5u #ffd873,0 0 0 7u var(--g-accent),0 14u 34u rgba(30,12,0,.5),0 0 30u rgba(255,206,110,.7)}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-own,#9a4a1c)}
.ui-stat{border-radius:4u;box-shadow:0 0 0 1.5u #7d5320,0 0 0 3.5u #e0bb69}
.ui-table div{border-radius:4u}
.ui-toast{border-radius:6u;box-shadow:0 0 0 1.5u #7d5320,0 0 0 3.5u #e0bb69,0 6u 18u rgba(30,12,0,.4)}
.ui-row.ui-on{border-radius:4u}
.ui-bar .ui-track{border-radius:3u;box-shadow:0 0 0 1.5u #3a1f0b,0 0 0 3.5u #d9ab55,0 0 0 5u #3a1f0b}
.ui-bar .ui-ic{filter:drop-shadow(0 0 1u #2e180a) drop-shadow(0 1u 1u #2e180a)}
.ui-slot{border-radius:5u;box-shadow:inset 0 0 0 1.5u #d9ab55,0 0 0 1.5u #3a1f0b}
.ui-map{margin:7u;box-shadow:0 0 0 2u #3a1f0b,0 0 0 5u #d9ab55,0 0 0 7u #3a1f0b,0 6u 16u rgba(30,12,0,.5)}
.ui-pips i{border-radius:50%;--w:12u;height:12u;--grow:0}`
    },
  },
  cinematic: {
    about: 'Letterbox, wide roman capitals and thin gold. Epics, action and drama.',
    ink: '#efe8da', paper: 'rgba(13,14,17,.88)', line: '#5d4f35', accent: '#dcb56b', accentInk: '#17120a', good: '#93b86a', warn: '#e0a94a', bad: '#c9452f', hud: '#f6f0e4', hot: '#ffdf9e', shade: '6,7,10', stage: '#24221f',
    font: 'barlow_condensed', title: 'cinzel', weight: 700, round: 2, layout: 'center', letters: { layers: 3, track: 0.09, lead: 1.02, small: true, upper: true, rows: 2 },
    wipe: 'fade', motes: { kind: 'embers', color: ['#ffb45a', '#ff7a2a', '#ffe0a8'], n: 46 }, party: ['#dcb56b', '#fff4da', '#a8792f'], spring: 'cubic-bezier(.2,.8,.2,1)', lift: halo('0,0,0'),
    tones: { accent: '#f1e3c4 #b89a63 #7c6137 #d9bd86 #e9dcc0 #e9e0cf #fff3d6 #fff6e2', paper: '8,9,12', line: '#5d4f35' },
    css: (t) => `
.ui-root{--head:600;--ht:.1em;--hc:uppercase;--btn:600;--num:600;--card:600;letter-spacing:.03em}
.ui-tl i{font-weight:700}
.ui-tl .ui-l0 i{color:rgba(0,0,0,.75);text-shadow:0 0 .12em rgba(0,0,0,.9),0 0 .5em rgba(0,0,0,.75),0 0 1.4em rgba(255,150,60,.28)}
.ui-tl .ui-l1 i{background-image:linear-gradient(180deg,#fff 26%,#f1e3c4 42%,#b89a63 58%,#7c6137 66%,#d9bd86 78%)}
.ui-tl .ui-l2 i{background-image:linear-gradient(105deg,rgba(255,255,255,0) 44%,#fff 50%,rgba(255,255,255,0) 56%);background-size:400% 100%;background-position:130% 0;animation:ui-glint 7s infinite linear;animation-delay:calc(1.6s + var(--i)*70ms)}
.ui-tl .ui-l1 i,.ui-tl .ui-l2 i{-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
@keyframes ui-glint{0%{background-position:130% 0}18%,100%{background-position:-30% 0}}
.ui-tl.ui-in .ui-ch i{animation-name:ui-epic;animation-duration:1.5s;animation-fill-mode:both;animation-timing-function:${firm};animation-delay:calc(.1s + (var(--p)*var(--p))*.5s);animation-iteration-count:1}
@keyframes ui-epic{from{opacity:0;transform:translateX(calc(var(--p)*.5em)) scale(1.06)}to{opacity:1;transform:none}}
.ui-home{--g-top:calc(8vh + 8u);--g-bottom:calc(8vh + 8u)}
.ui-home .ui-frame::before,.ui-home .ui-frame::after{content:'';position:absolute;left:0;right:0;height:8vh;background:#000}
.ui-home .ui-frame::before{top:0}.ui-home .ui-frame::after{bottom:0}
.ui-home .ui-scrim{background:radial-gradient(ellipse 80% 55% at 50% 34%,rgba(6,7,10,.45),transparent 75%),linear-gradient(0deg,rgba(6,7,10,.86),rgba(6,7,10,.1) 46%,transparent 70%)}
.ui-home .ui-tagline{text-transform:uppercase;letter-spacing:.34em;font-size:15t;padding-top:14u;position:relative;color:#e9dcc0;margin-right:-.34em}
.ui-home .ui-tagline::before{content:'';position:absolute;left:50%;top:0;width:230u;height:1.5u;margin-left:-115u;background:linear-gradient(90deg,transparent,var(--g-accent) 30%,var(--g-accent) 70%,transparent)}
.ui-btn{text-transform:uppercase;letter-spacing:.16em;color:#e9e0cf;border-radius:0;font-size:17t}
.ui-btn::before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,transparent,${fadeTo(t.accent, 0.0)} 10%,${fadeTo(t.accent, 0.0)} 90%,transparent);transition:background .2s}
.ui-btn::after{content:'';position:absolute;left:12%;right:12%;bottom:0;height:1.5u;background:linear-gradient(90deg,transparent,var(--g-accent) 25%,#fff3d6 50%,var(--g-accent) 75%,transparent);transform:scaleX(0);transition:transform .28s ${firm}}
.ui-btn.ui-on{color:#fff6e2;text-shadow:0 0 14u rgba(255,196,96,.75)}
.ui-btn.ui-on::before{background:linear-gradient(90deg,transparent,${fadeTo(t.accent, 0.34)} 30%,${fadeTo(t.accent, 0.34)} 70%,transparent)}
.ui-btn.ui-on::after{transform:none}
.ui-btn.ui-main{letter-spacing:.24em;min-width:300u}
.ui-panel{border-radius:0;box-shadow:inset 0 0 0 1u #5d4f35,inset 0 0 0 5u rgba(0,0,0,.35),inset 0 0 0 6u ${fadeTo(t.accent, 0.28)},0 24u 70u rgba(0,0,0,.6)}
.ui-panel>header{justify-content:center;text-align:center}.ui-panel>header h2{color:var(--g-own,#f3e6c8);font-size:28t}
.ui-panel>header::after{content:'';position:absolute;left:20%;right:20%;top:62u;height:1u;background:linear-gradient(90deg,transparent,var(--g-accent),transparent)}
.ui-short .ui-panel>header::after{top:42u}
.ui-row{border-radius:0}
.ui-row.ui-on{background:linear-gradient(90deg,${fadeTo(t.accent, 0.05)},${fadeTo(t.accent, 0.4)} 50%,${fadeTo(t.accent, 0.05)});color:var(--g-ink)}
.ui-panel .ui-btn,.ui-box .ui-btn{color:var(--g-ink);text-shadow:none}
.ui-card{border-radius:0;box-shadow:inset 0 0 0 1u #5d4f35,0 10u 30u rgba(0,0,0,.45)}
.ui-card.ui-on{box-shadow:inset 0 0 0 2u var(--g-accent),0 0 34u rgba(220,160,70,.45),0 16u 40u rgba(0,0,0,.55)}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-accent)}
.ui-pickscreen>h2{letter-spacing:.12em}
.ui-stat,.ui-seat{box-shadow:inset 0 0 0 1u #5d4f35}
.ui-box{border-radius:0;background:linear-gradient(90deg,rgba(8,9,12,0),rgba(8,9,12,.9) 9%,rgba(8,9,12,.9) 91%,rgba(8,9,12,0));padding-left:60u;padding-right:60u}
.ui-box::before{content:'';position:absolute;left:12%;right:12%;top:0;height:1.5u;background:linear-gradient(90deg,transparent,var(--g-accent),transparent)}
.ui-box .ui-who{text-transform:uppercase;letter-spacing:.16em}
.ui-toast{border-radius:0;box-shadow:inset 0 0 0 1u #5d4f35;text-transform:uppercase;letter-spacing:.1em;font-size:15t}
.ui-bar .ui-track{height:calc(var(--h,15)*.62*var(--u));border-radius:1u;box-shadow:0 0 0 1u rgba(0,0,0,.8),0 0 0 2u ${fadeTo(t.accent, 0.55)}}
.ui-bar .ui-ic,.ui-count .ui-ic{color:var(--c,var(--g-accent))}
.ui-slot{border-radius:2u;box-shadow:inset 0 0 0 1u ${fadeTo(t.accent, 0.6)}}
.ui-prompt{border-radius:2u;letter-spacing:.06em}
.ui-map{margin:4u;box-shadow:0 0 0 1.5u var(--g-accent),0 0 0 4u rgba(0,0,0,.6)}
.ui-pips i{--w:14u;height:5u;border-radius:0}`,
  },
  comic: {
    about: 'Thick ink, halftone dots and slanted capitals. Brawlers, heroes, anything loud.',
    ink: '#111111', paper: '#ffffff', line: '#111111', accent: '#ffd91c', accentInk: '#111111', good: '#22c04e', warn: '#ff9d1c', bad: '#f0283c', hud: '#ffffff', shade: '10,12,40', stage: '#8fd8ff',
    font: 'shantell', title: 'bangers', weight: 400, round: 4, layout: 'center', letters: { layers: 4, track: 0.02, lead: 0.86, jitter: 2.2, upper: true, rows: 3 },
    wipe: 'slide', party: ['#ffd91c', '#f0283c', '#18b4ff', '#ffffff', '#22c04e'], spring: bouncy, lift: '-1.5px -1.5px 0 #111,1.5px -1.5px 0 #111,-1.5px 1.5px 0 #111,1.5px 1.5px 0 #111,0 3px 0 #111',
    tones: { accent: '#ff8a14 235,60,20', second: '#18b4ff 24,180,255 0,60,140 #ff5a3c #e81f3a 120,0,20', keep: '#111' },
    css: (t) => {
      const spikes = Array.from({ length: 44 }, (_, i) => { const a = i / 44 * 6.2832, r = i % 2 ? 0.37 + 0.03 * Math.sin(i * 7) : 0.49 - 0.05 * Math.abs(Math.sin(i * 3.1)); return `${(50 + Math.cos(a) * r * 100).toFixed(1)}% ${(50 + Math.sin(a) * r * 100).toFixed(1)}%` }).join(',')
      const ink = '0 0 0 3.5u #111,5u 6u 0 3u #111'
      return `
.ui-root{--head:400;--ht:.03em;--hc:uppercase;--btn:800;--num:800;font-weight:600}
.ui-tl i{font-weight:400}
.ui-tl .ui-l0 i{color:#111;-webkit-text-stroke:.24em #111;text-shadow:.07em .1em 0 #111}
.ui-tl .ui-l1 i{color:#fff;-webkit-text-stroke:.13em #fff}
.ui-tl .ui-l2 i{color:#111;-webkit-text-stroke:.055em #111}
.ui-tl .ui-l3 i{background-image:radial-gradient(circle at 50% 50%,rgba(235,60,20,.85) 34%,transparent 38%),linear-gradient(180deg,#fff27a 20%,#ffd21c 46%,#ff8a14 78%);background-size:.085em .085em,100% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl .ui-l3 i::after{content:none}
.ui-tl{transform:rotate(-3.5deg)}
.ui-tl.ui-in .ui-ch i{animation:ui-pow .42s ${bouncy} both;animation-delay:calc(var(--i)*32ms)}
@keyframes ui-pow{from{opacity:0;transform:scale(2.4) rotate(14deg)}to{opacity:1;transform:none}}
.ui-logo::before{content:'';position:absolute;left:50%;top:50%;width:min(128%,1000u);height:128%;transform:translate(-50%,-50%) rotate(-4deg);background:radial-gradient(circle,#ff5a3c 30%,#e81f3a 60%);clip-path:polygon(${spikes});animation:ui-throb 1.6s infinite alternate ease-in-out}
.ui-logo::after{content:'';position:absolute;left:50%;top:50%;width:min(128%,1000u);height:128%;transform:translate(-50%,-50%) rotate(-4deg);background:radial-gradient(circle,rgba(120,0,20,.55) 30%,transparent 34%) 0 0/11u 11u;clip-path:polygon(${spikes});animation:ui-throb 1.6s infinite alternate ease-in-out}
.ui-logo>*{z-index:1}
@keyframes ui-throb{to{transform:translate(-50%,-50%) rotate(-2deg) scale(1.035)}}
.ui-home .ui-frame{border:11u solid #fff;box-shadow:inset 0 0 0 4u #111;outline:0}
.ui-home .ui-frame::before{content:'';position:absolute;inset:4u;background:radial-gradient(circle,#111 32%,transparent 36%) 0 0/10u 10u;-webkit-mask-image:linear-gradient(200deg,transparent 58%,#000 118%);mask-image:linear-gradient(200deg,transparent 58%,#000 118%);opacity:.8}
.ui-home .ui-tagline{font-weight:800;color:var(--g-ink);text-shadow:none;background:#fff;padding:6u 16u;box-shadow:${ink};transform:rotate(-1.5deg);font-size:17t}
.ui-btn{background:#fff;color:var(--g-ink);border-radius:3u;box-shadow:${ink};text-transform:uppercase;letter-spacing:.02em;transform:skewX(-6deg)}
.ui-btn>*{transform:skewX(6deg)}
.ui-btn.ui-main{background:#18b4ff;color:#fff;font:400 32t/1 var(--g-title);letter-spacing:.05em;text-shadow:-1.5u -1.5u 0 #111,1.5u -1.5u 0 #111,-1.5u 1.5u 0 #111,1.5u 1.5u 0 #111}
.ui-short .ui-btn.ui-main{font-size:26t}
.ui-btn.ui-on{background:var(--g-accent);color:var(--g-accent-ink);text-shadow:none;transform:skewX(-6deg) translate(-3u,-4u) scale(1.04);box-shadow:0 0 0 3.5u #111,9u 11u 0 3u #111}
.ui-btn:active{transform:skewX(-6deg) translate(4u,5u);box-shadow:0 0 0 3.5u #111,1u 1u 0 3u #111}
.ui-panel{border-radius:3u;box-shadow:0 0 0 4u #111,10u 12u 0 3u #111;background:radial-gradient(circle,rgba(24,180,255,.2) 30%,transparent 34%) 0 0/12u 12u,#fff}
.ui-panel>header{background:#ffd91c;padding-bottom:14u;border-bottom:4u solid #111;margin-bottom:8u}.ui-panel>header h2,.ui-panel header .ui-x{color:var(--g-accent-ink)}.ui-panel>header h2{font-size:36t}
.ui-row.ui-on{border-radius:3u;box-shadow:0 0 0 3u #111}
.ui-card{border-radius:3u;box-shadow:${ink}}
.ui-card.ui-on{background:var(--g-accent);color:var(--g-accent-ink);--em:currentColor;--g-dear:var(--g-accent-ink);transform:translate(-3u,-6u) rotate(-1.5deg) scale(1.03);box-shadow:0 0 0 4u #111,10u 12u 0 3u #111}
.ui-card.ui-on .geco-stats u{background:currentColor}
.ui-card>.ui-pic{box-shadow:0 0 0 3u #111;border-radius:2u}
.ui-card>.ui-pic:not(.ui-live){color:#fff;background:radial-gradient(circle,rgba(0,60,140,.35) 30%,transparent 34%) 0 0/9u 9u,#18b4ff}
.ui-card .ui-rank{color:#ff9d1c}
.ui-seat,.ui-stat,.ui-table div{border-radius:3u;box-shadow:inset 0 6u 0 var(--c,transparent),${ink}}
.ui-seat.ui-ready{box-shadow:inset 0 6u 0 var(--c),0 0 0 4u #111,0 0 0 9u var(--c)}
.ui-table div{box-shadow:inset 8u 0 0 var(--c,#ffd91c),0 0 0 3u #111}
.ui-box{border-radius:26u;box-shadow:0 0 0 4u #111,7u 9u 0 2u #111}
.ui-box::after{content:'';position:absolute;left:92u;top:-23u;width:34u;height:26u;background:#111;clip-path:polygon(0 100%,18% 0,100% 100%)}
.ui-box::before{content:'';position:absolute;left:97u;top:-13u;width:23u;height:18u;background:#fff;clip-path:polygon(0 100%,18% 0,100% 100%);z-index:1}
.ui-box .ui-who{color:var(--g-own,#e81f3a);font:400 22t/1 var(--g-title);letter-spacing:.04em;text-transform:uppercase}
.ui-toast{border-radius:3u;box-shadow:${ink};transform:rotate(-1deg)}
.ui-bar .ui-track{height:calc(var(--h,15)*1.2*var(--u));border-radius:2u;transform:skewX(-18deg);background:#fff;box-shadow:0 0 0 3u #111,3u 4u 0 3u #111}
.ui-bar .ui-n{transform:skewX(18deg)}.ui-bar .ui-trail{background:#111;opacity:1}
.ui-bar .ui-ic{font-size:30u;filter:drop-shadow(0 0 0 #111) drop-shadow(1.5u 1.5u 0 #111) drop-shadow(-1u -1u 0 #111)}
.ui-count,.ui-timer{font:400 30t/1 var(--g-title);letter-spacing:.04em}
.ui-slot{border-radius:3u;background:#fff;color:var(--g-ink);box-shadow:inset 0 0 0 3u #111}.ui-slot .ui-q{color:#fff}
.ui-slot.ui-sel{background:var(--g-accent);color:var(--g-accent-ink);box-shadow:inset 0 0 0 3u #111,3u 4u 0 #111}
.ui-prompt{border-radius:3u;background:#fff;color:var(--g-ink);text-shadow:none;box-shadow:0 0 0 3u #111,3u 4u 0 3u #111}
.ui-map{margin:10u;box-shadow:0 0 0 4u #111,0 0 0 7u #fff,0 0 0 10u #111}
.ui-sub{--em:var(--g-strong);background:#fff;color:var(--g-ink);text-shadow:none;border-radius:3u;box-shadow:0 0 0 3u #111}
.ui-pop{--g-pop:var(--g-title);font-size:30u;font-weight:400;-webkit-text-stroke:0;text-shadow:-2u -2u 0 #111,2u -2u 0 #111,-2u 2u 0 #111,2u 2u 0 #111,3u 4u 0 #111}
.ui-hp{border-radius:1u;height:8u;transform:skewX(-18deg)}
.ui-pips i{transform:skewX(-12deg);border-radius:0;--w:12u}`
    },
  },
  candy: {
    about: 'Glossy sweets that squash and bounce. Party games, puzzles, anything for all ages.',
    ink: '#6a2370', paper: '#fff6fd', line: '#ffb6e1', accent: '#ff4da6', accentInk: '#ffffff', good: '#3ccf6a', warn: '#ffb21e', bad: '#ff4766', hud: '#ffffff', hot: '#ffd0ec', shade: '88,20,110', stage: '#ffd9f0',
    font: 'baloo', title: 'titan_one', weight: 400, round: 26, layout: 'center', letters: { layers: 4, track: 0.015, lead: 0.9, jitter: 3.4, arc: 0.1, rows: 3 },
    wipe: 'iris', motes: { kind: 'bubbles', color: ['#ffffff', '#ffd6f2', '#d6f4ff'], n: 22 }, party: ['#ff4da6', '#ffc21e', '#3ccf6a', '#36b9ff', '#a55cff', '#ffffff'], spring: bouncy, lift: halo('88,20,110'),
    tones: { second: '#a55cff #8a3ff0 #d9a6ff #5c1fb0 60,0,110 #5c1478 #41095a 60,0,90', paper: '#ffd0ec #ffc4e8 #fff6fd 255,246,253', focus: '#ffc21e #fff08a #ff9d10 #b85c00 160,60,0 #ffe48a', keep: '#c98bff #1b86ea #5fd0ff' },
    css: (t) => `
.ui-root{--btn:800;--num:800;--card:800;font-weight:600}
.ui-tl .ui-ch{--h:#ff5cae;--k:#e01482}
.ui-tl .ui-ch:nth-child(5n+2){--h:#ffd23a;--k:#ff9410}.ui-tl .ui-ch:nth-child(5n+3){--h:#6be378;--k:#1fae55}.ui-tl .ui-ch:nth-child(5n+4){--h:#5fd0ff;--k:#1b86ea}.ui-tl .ui-ch:nth-child(5n+5){--h:#c98bff;--k:#8a3ff0}
.ui-tl .ui-l0 i{color:#5c1478;-webkit-text-stroke:.36em #5c1478;text-shadow:0 .09em 0 #41095a,0 .16em .18em rgba(60,0,90,.55)}
.ui-tl .ui-l1 i{color:#fff;-webkit-text-stroke:.21em #fff}
.ui-tl .ui-l2 i{background-image:linear-gradient(180deg,var(--h) 32%,var(--k) 74%)}
.ui-tl .ui-l3 i{background-image:linear-gradient(180deg,rgba(255,255,255,.95) 24%,rgba(255,255,255,.18) 47%,rgba(255,255,255,0) 48%)}
.ui-tl .ui-l2 i,.ui-tl .ui-l3 i{-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl .ui-l i{-webkit-text-stroke-linejoin:round}
.ui-tl.ui-in .ui-ch i{animation:ui-plop .6s ${bouncy} both,ui-jelly 2.6s infinite ease-in-out;animation-delay:calc(var(--i)*42ms),calc(1s + var(--i)*.13s)}
@keyframes ui-plop{from{opacity:0;transform:translateY(-1.1em) scale(.7,1.4)}60%{opacity:1;transform:translateY(0) scale(1.18,.8)}to{opacity:1;transform:none}}
@keyframes ui-jelly{0%,30%,100%{transform:none}8%{transform:translateY(-.06em) scale(.97,1.05)}16%{transform:translateY(.01em) scale(1.04,.96)}}
.ui-home .ui-scrim{background:radial-gradient(ellipse 90% 60% at 50% 26%,rgba(140,40,170,.32),transparent 75%),linear-gradient(0deg,rgba(150,40,170,.55),transparent 42%)}
.ui-home .ui-tagline{font-weight:800;font-size:19t;color:var(--g-second-ink,#fff);background:#8a3ff0;padding:3u 20u;border-radius:99u;box-shadow:inset 0 -3u 0 rgba(0,0,0,.18),0 0 0 3u #fff;text-shadow:none}
.ui-btn{border-radius:99u;color:var(--g-second-ink,#fff);background:linear-gradient(180deg,#d9a6ff,#a55cff 52%,#8a3ff0);box-shadow:inset 0 3u 0 rgba(255,255,255,.55),inset 0 -5u 0 rgba(60,0,110,.28),0 5u 0 #5c1fb0,0 10u 16u rgba(60,0,90,.35);text-shadow:0 1.5u 0 rgba(60,0,90,.3)}
.ui-btn::after{content:'';position:absolute;left:9%;right:9%;top:13%;height:30%;border-radius:99u;background:linear-gradient(180deg,rgba(255,255,255,.75),rgba(255,255,255,.08))}
.ui-btn.ui-main{color:var(--g-accent-ink);font:400 28t/1 var(--g-title);min-height:70u;min-width:250u;background:linear-gradient(180deg,${light(t.accent, 0.5)},${t.accent} 52%,${dark(t.accent, 0.14)});box-shadow:inset 0 4u 0 rgba(255,255,255,.6),inset 0 -6u 0 rgba(130,0,70,.28),0 7u 0 ${dark(t.accent, 0.4)},0 14u 22u rgba(90,0,60,.4)}
.ui-short .ui-btn.ui-main{min-height:56u;font-size:23t}
.ui-btn.ui-on{transform:scale(1.07);background:linear-gradient(180deg,#fff08a,#ffc21e 52%,#ff9d10);color:var(--g-lit-ink,#7a3400);text-shadow:0 1u 0 rgba(255,255,255,.2);box-shadow:inset 0 4u 0 rgba(255,255,255,.7),inset 0 -5u 0 rgba(160,60,0,.25),0 7u 0 #b85c00,0 0 0 5u #fff,0 14u 26u rgba(90,0,60,.45)}
.ui-btn:active{transform:translateY(5u) scale(.98,.94)}
.ui-panel{border-radius:34u;box-shadow:0 0 0 7u #ff8ccb,0 0 0 12u #fff,0 24u 60u rgba(80,0,90,.5)}
.ui-panel>header{justify-content:center;text-align:center}.ui-panel>header h2{color:var(--g-mark);font-size:34t}
.ui-row.ui-on{border-radius:99u}
.ui-card{border-radius:26u;box-shadow:inset 0 -6u 0 #ffd0ec,0 0 0 4u #fff,0 10u 22u rgba(80,0,90,.35)}
.ui-card.ui-on{transform:translateY(-8u) scale(1.06);box-shadow:inset 0 -6u 0 #ffe48a,0 0 0 6u #ffc21e,0 18u 34u rgba(80,0,90,.45)}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-mark)}.ui-card>.ui-pic{border-radius:20u}
.ui-seat,.ui-stat,.ui-table div{border-radius:22u;box-shadow:inset 0 -5u 0 #ffd0ec,0 0 0 4u var(--c,#fff),0 8u 18u rgba(80,0,90,.3)}
.ui-seat.ui-ready{box-shadow:0 0 0 7u var(--c),0 0 0 11u #fff}
.ui-box{border-radius:30u;box-shadow:0 0 0 6u #ff8ccb,0 0 0 10u #fff,0 16u 40u rgba(80,0,90,.45)}
.ui-box .ui-who{position:absolute;left:30u;top:-19u;background:var(--g-accent);color:var(--g-accent-ink);border-radius:99u;padding:6u 18u;box-shadow:0 0 0 4u #fff}
.ui-box .ui-face{border-radius:24u}
.ui-toast{border-radius:99u;box-shadow:inset 0 -4u 0 #ffd0ec,0 0 0 4u #ff8ccb,0 8u 20u rgba(80,0,90,.35)}
.ui-bar .ui-track{height:calc(var(--h,15)*1.35*var(--u));background:rgba(88,20,110,.75);box-shadow:0 0 0 3.5u #fff,0 5u 9u rgba(80,0,90,.4)}
.ui-bar .ui-ic{font-size:36u;margin-right:-16u;z-index:1;filter:drop-shadow(0 0 0 #fff) drop-shadow(0 0 2u #fff) drop-shadow(0 0 1.5u #fff) drop-shadow(0 2u 2u rgba(80,0,90,.4))}
.ui-count{font:400 25t/1 var(--g-title)}.ui-timer{font:400 32t/1 var(--g-title)}
.ui-slot{border-radius:18u;background:rgba(255,246,253,.92);color:var(--g-ink);box-shadow:inset 0 -4u 0 #ffc4e8,0 0 0 3u #fff}
.ui-slot.ui-sel{box-shadow:inset 0 -4u 0 #ffe48a,0 0 0 4u #ffc21e}
.ui-prompt{background:#fff6fd;color:var(--g-ink);text-shadow:none;box-shadow:0 0 0 3u #ff8ccb}
.ui-map{margin:8u;box-shadow:0 0 0 5u #fff,0 0 0 8u #ff8ccb,0 6u 16u rgba(80,0,90,.4)}
.ui-sub{--em:var(--g-strong);background:rgba(255,246,253,.95);color:var(--g-ink);text-shadow:none;border-radius:99u}
.ui-pop{--g-pop:var(--g-title);font-weight:400;font-size:26u;text-shadow:0 0 1u #5c1478,0 2.5u 0 #5c1478,2u 0 0 #5c1478,-2u 0 0 #5c1478,0 -2u 0 #5c1478}
.ui-hp{height:10u;box-shadow:0 0 0 2.5u #fff}
.ui-pips i{border-radius:50%;--w:14u;height:14u;--grow:0}`,
  },
  craft: {
    about: 'Cut paper, cardboard, tape and stitches. Dioramas, builders, board games.',
    ink: '#4c3826', paper: '#fbf3e3', line: '#b99368', accent: '#e4573d', accentInk: '#fff9ec', good: '#5fa648', warn: '#eda12f', bad: '#d8402f', hud: '#fffaf0', hot: '#ffd674', shade: '52,34,18', stage: '#e9d6b4',
    font: 'shantell', title: 'luckiest_guy', weight: 400, round: 7, layout: 'center', letters: { layers: 3, track: 0.05, lead: 0.98, jitter: 4.5, upper: true, rows: 3 },
    wipe: 'slide', party: ['#e4573d', '#f2b134', '#5fa648', '#4c9fc4', '#fbf3e3'], spring: bouncy, lift: halo('52,34,18'),
    texture(c, s) { c.fillStyle = '#cda273'; c.fillRect(0, 0, s, s); blotches(c, s, 18, 'rgba(255,232,196,.16)', 60); blotches(c, s, 18, 'rgba(110,70,30,.12)', 60); for (let y = 0; y < s; y += 4) { c.fillStyle = `rgba(90,54,20,${0.03 + Math.random() * 0.04})`; c.fillRect(0, y, s, 1.4) } fibres(c, s, 240, 'rgba(90,56,24,.16)', 12); fibres(c, s, 120, 'rgba(255,240,214,.2)', 10); speckle(c, s, 700, ['rgba(80,46,16,.16)', 'rgba(255,246,224,.22)'], 1.5) },
    tones: { paper: '#e0cfae #f2e2c4 #fbf3e3', focus: '#f2b134', keep: '#f2b135 #5fa648 #4c9fc4 #d9718f #cda273 #a87d4d #7d5c39' },
    css: (t) => `
.ui-root{--btn:800;--num:800;--card:800;font-weight:600}
.ui-tl .ui-ch{--h:var(--g-accent)}
.ui-tl .ui-ch:nth-child(5n+2){--h:#f2b135}.ui-tl .ui-ch:nth-child(5n+3){--h:#5fa648}.ui-tl .ui-ch:nth-child(5n+4){--h:#4c9fc4}.ui-tl .ui-ch:nth-child(5n+5){--h:#d9718f}
.ui-tl .ui-l0 i{color:rgba(40,22,6,.6);-webkit-text-stroke:.24em rgba(40,22,6,.34);text-shadow:.03em .1em .09em rgba(40,22,6,.7)}
.ui-tl .ui-l1 i{color:#fffaf0;-webkit-text-stroke:.23em #fffaf0;text-shadow:0 .012em 0 #d9cbb0}
.ui-tl .ui-l2 i{color:var(--h);text-shadow:0 -.018em 0 rgba(60,20,0,.3),0 .02em 0 rgba(255,255,255,.45)}
.ui-tl .ui-l0 .ui-ch{margin-left:.02em}
.ui-tl.ui-in .ui-ch i{animation:ui-stick .5s ${bouncy} both;animation-delay:calc(var(--i)*45ms)}
@keyframes ui-stick{from{opacity:0;transform:translateY(-.7em) rotate(-28deg) scale(1.3)}to{opacity:1;transform:none}}
.ui-home{--g-top:40u;--g-bottom:42u;--g-right:48u;--g-left:48u}.ui-short .ui-home{--g-top:28u;--g-bottom:30u}
.ui-home .ui-frame{filter:drop-shadow(0 3u 6u rgba(40,20,0,.65))}
.ui-home .ui-frame>i{position:absolute;inset:0;padding:24u;background:var(--g-tex) 0 0/280u;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.ui-home .ui-frame::before{content:'';position:absolute;z-index:1;inset:9u;border:2.5u dashed #fff4dc;border-radius:12u;opacity:.85}
.ui-home .ui-scrim{background:radial-gradient(ellipse 80% 55% at 50% 24%,rgba(52,34,18,.32),transparent 75%),linear-gradient(0deg,rgba(52,34,18,.6),transparent 42%)}
.ui-home .ui-tagline{color:var(--g-ink);text-shadow:none;background:#fffaf0;padding:6u 20u;box-shadow:0 3u 7u rgba(40,20,0,.4);transform:rotate(-1.2deg);clip-path:polygon(0 8%,2% 0,98% 4%,100% 0,99% 52%,100% 100%,3% 96%,0 100%,1% 50%);font-size:17t}
.ui-btn{background:#fbf3e3;color:var(--g-ink);border-radius:7u;box-shadow:0 4u 8u rgba(40,20,0,.38),0 1u 0 #e0cfae;transform:rotate(-.6deg)}
.ui-btn::before{content:'';position:absolute;inset:5u;border:2u dashed rgba(120,84,44,.55);border-radius:5u}
.ui-btn:nth-child(even){transform:rotate(.7deg)}
.ui-btn.ui-main{background:var(--g-accent);color:var(--g-accent-ink);font:400 27t/1 var(--g-title);letter-spacing:.05em}
.ui-btn.ui-main .ui-bt{transform:translateY(.08em)}
.ui-btn.ui-main::before{border-color:rgba(255,246,224,.75)}
.ui-short .ui-btn.ui-main{font-size:22t}
.ui-btn.ui-on{background:#f2b134;color:var(--g-lit-ink,#4a2a08);transform:rotate(-1.6deg) scale(1.07) translateY(-3u);box-shadow:0 12u 18u rgba(40,20,0,.42),0 0 0 3.5u #fffaf0}
.ui-btn.ui-on::before{border-color:rgba(100,56,0,.6)}
.ui-panel{border-radius:6u;background:#fbf3e3;box-shadow:0 0 0 13u #cda273,0 0 0 15u #a87d4d,0 26u 50u rgba(40,20,0,.55)}
.ui-panel::before,.ui-panel::after{content:'';position:absolute;top:-26u;width:92u;height:28u;background:rgba(255,236,170,.72);box-shadow:0 1u 3u rgba(40,20,0,.25);z-index:2}
.ui-panel::before{left:-26u;transform:rotate(-38deg)}.ui-panel::after{right:-26u;transform:rotate(38deg)}
.ui-panel>header h2{color:var(--g-mark)}
.ui-row.ui-on{border-radius:7u}
.ui-card{border-radius:5u;box-shadow:0 5u 11u rgba(40,20,0,.38)}
.ui-card:nth-child(odd){transform:rotate(-1.1deg)}.ui-card:nth-child(even){transform:rotate(1deg)}
.ui-card::before{content:'';position:absolute;left:50%;top:-10u;width:58u;height:21u;margin-left:-29u;background:rgba(255,226,140,.8);transform:rotate(-3deg);box-shadow:0 1u 2u rgba(40,20,0,.2)}
.ui-card.ui-on{transform:translateY(-9u) scale(1.05);box-shadow:0 0 0 4u var(--g-accent),0 20u 30u rgba(40,20,0,.4)}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-own,#c96a3c);background:#f2e2c4}
.ui-seat,.ui-stat,.ui-table div{border-radius:5u;box-shadow:inset 0 6u 0 var(--c,transparent),0 5u 11u rgba(40,20,0,.38)}
.ui-table div{box-shadow:inset 8u 0 0 var(--c,#f2b134),0 3u 7u rgba(40,20,0,.35)}
.ui-box{border-radius:6u;box-shadow:0 0 0 9u #cda273,0 0 0 10.5u #a87d4d,0 18u 34u rgba(40,20,0,.5)}
.ui-toast{border-radius:5u;box-shadow:0 5u 12u rgba(40,20,0,.4);transform:rotate(-.8deg)}
.ui-bar .ui-track{height:calc(var(--h,15)*1.2*var(--u));border-radius:4u;background:#7d5c39;box-shadow:0 0 0 3.5u #fbf3e3,0 4u 7u 2u rgba(40,20,0,.45)}
.ui-bar .ui-fill{background:repeating-linear-gradient(135deg,rgba(255,255,255,.16) 0 5u,transparent 5u 10u),var(--c)}
.ui-bar .ui-ic,.ui-count .ui-ic{font-size:30u;filter:drop-shadow(0 0 1u #fffaf0) drop-shadow(0 0 1.5u #fffaf0) drop-shadow(0 2u 2u rgba(40,20,0,.5))}
.ui-slot{border-radius:7u;background:#fbf3e3;color:var(--g-ink);box-shadow:0 3u 6u rgba(40,20,0,.4),inset 0 0 0 1.5u #e0cfae}
.ui-slot.ui-sel{background:#f2b134;color:var(--g-lit-ink,#4a2a08);box-shadow:0 7u 11u rgba(40,20,0,.4),inset 0 0 0 3u #fffaf0}
.ui-prompt{border-radius:6u;background:#fbf3e3;color:var(--g-ink);text-shadow:none;box-shadow:0 4u 8u rgba(40,20,0,.4)}
.ui-map{margin:5u;box-shadow:0 0 0 5u #fbf3e3,0 5u 11u 3u rgba(40,20,0,.5)}
.ui-sub{--em:var(--g-strong);background:#fbf3e3;color:var(--g-ink);text-shadow:none;box-shadow:0 4u 9u rgba(40,20,0,.35)}
.ui-pips i{border-radius:2u}`,
  },
  neon: {
    about: 'Glass tubes humming in the dark. Night cities, arcade racing, synthwave.',
    ink: '#f4ecff', paper: 'rgba(17,7,40,.86)', line: '#7a3cff', accent: '#ff2fd0', accentInk: '#1a0322', good: '#4dffa6', warn: '#ffd23a', bad: '#ff3b62', hud: '#f7f0ff', hot: '#ffb3f0', shade: '12,4,30', stage: '#1d0d3d',
    font: 'rajdhani_bold', title: 'monoton', weight: 400, round: 12, layout: 'center', letters: { layers: 3, track: 0.035, lead: 1.02, upper: true, rows: 2 },
    wipe: 'gate', motes: { kind: 'sparks', color: ['#ff2fd0', '#21e6ff', '#ffffff'], n: 26 }, party: ['#ff2fd0', '#21e6ff', '#ffe94a', '#7a3cff', '#ffffff'], spring: firm, lift: halo('12,4,30'),
    tones: { accent: '#ff9be9 #ffe3f9 #ffd4f6 #ff6fe0 #ff8ce8', second: '#21e6ff 33,230,255 #8af3ff #d9fbff #7a3cff 122,60,255' },
    css: (t) => `
.ui-root{--ht:.03em;--hc:uppercase;--btn:700;font-weight:700;letter-spacing:.02em;--b2:#21e6ff}
.ui-tl .ui-ln{--h:var(--g-accent);--j:#ff9be9;--k:${fadeTo(t.accent, 1).slice(5, -3)}}.ui-tl .ui-ln:nth-child(2){--h:#21e6ff;--j:#8af3ff;--k:33,230,255}
.ui-tl .ui-l0 i{color:#2a0a52;text-shadow:0 0 .03em #1a0536,.02em .02em .03em #1a0536,-.02em -.02em .03em #1a0536,0 0 .12em rgba(var(--k),1),0 0 .2em rgba(var(--k),.9),0 0 .34em rgba(var(--k),.85),0 0 .9em rgba(var(--k),.6)}
.ui-tl .ui-l0{-webkit-filter:drop-shadow(0 .06em .1em rgba(4,0,14,.9));filter:drop-shadow(0 .06em .1em rgba(4,0,14,.9))}
.ui-tl .ui-l1 i{color:#23083f;-webkit-text-stroke:.02em #23083f}
.ui-tl .ui-l2 i{background-image:linear-gradient(180deg,#fff 26%,var(--j) 74%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 0 .02em var(--h))}
.ui-tl.ui-in .ui-l i{animation:ui-strike 1.1s linear both;animation-delay:calc(var(--c)*90ms)}
.ui-tl.ui-in .ui-ch:nth-child(4) i{animation:ui-strike 1.1s linear both,ui-buzz 5s 2s infinite linear}
@keyframes ui-strike{0%{opacity:0}18%{opacity:.9}22%{opacity:.1}38%{opacity:.8}42%{opacity:.2}60%,100%{opacity:1}}
@keyframes ui-buzz{0%,61%,65%,68%,74%,100%{opacity:1}63%,66%,71%{opacity:.25}}
.ui-home .ui-scrim{background:radial-gradient(ellipse 80% 58% at 50% 32%,rgba(12,4,30,.72),rgba(12,4,30,.12) 78%),linear-gradient(0deg,rgba(12,4,30,.88),transparent 48%)}
.ui-home .ui-frame{background:repeating-linear-gradient(0deg,rgba(0,0,0,.16) 0 1.5u,transparent 1.5u 4u)}
.ui-home .ui-tagline{color:#21e6ff;text-transform:uppercase;letter-spacing:.2em;font-size:17t;text-shadow:0 0 8u rgba(33,230,255,.9),0 0 3u #04121a}
.ui-btn{text-transform:uppercase;letter-spacing:.1em;background:rgba(12,4,30,.62);color:#d9fbff;box-shadow:inset 0 0 0 2u var(--b2),inset 0 0 12u rgba(33,230,255,.35),0 0 12u rgba(33,230,255,.35)}
.ui-btn.ui-main{--b2:var(--g-accent);color:#ffe3f9;box-shadow:inset 0 0 0 2.5u #ff6fe0,inset 0 0 20u ${fadeTo(t.accent, 0.55)},0 0 24u ${fadeTo(t.accent, 0.6)};font-size:25t;letter-spacing:.16em}
.ui-btn.ui-on{background:var(--g-accent);color:var(--g-accent-ink);text-shadow:none;box-shadow:inset 0 0 0 2u #ffd4f6,0 0 18u ${fadeTo(t.accent, 0.95)},0 0 60u ${fadeTo(t.accent, 0.65)};transform:scale(1.04)}
.ui-panel,.ui-card,.ui-box,.ui-seat{box-shadow:inset 0 0 0 1.5u #7a3cff,0 0 26u rgba(122,60,255,.5),0 20u 50u rgba(4,0,14,.6)}
.ui-panel>header h2{font-family:var(--g-title);color:var(--g-own,#ff8ce8);text-shadow:0 0 10u ${fadeTo(t.accent, 0.9)};font-size:28t}
.ui-pickscreen>h2{color:var(--g-lit,#ff8ce8);text-shadow:0 0 12u ${fadeTo(t.accent, 0.95)},0 0 3u #12041e}
.ui-row.ui-on{box-shadow:0 0 18u ${fadeTo(t.accent, 0.6)}}
.ui-card.ui-on{box-shadow:inset 0 0 0 2.5u var(--g-accent),0 0 34u ${fadeTo(t.accent, 0.75)}}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-own,#21e6ff);filter:drop-shadow(0 0 7u rgba(33,230,255,.8))}
.ui-stat,.ui-table div{box-shadow:inset 0 0 0 1.5u var(--c,#7a3cff),0 0 14u rgba(122,60,255,.45)}
.ui-box .ui-who{text-transform:uppercase;letter-spacing:.12em;text-shadow:0 0 9u ${fadeTo(t.accent, 0.8)}}
.ui-toast{border-radius:8u;box-shadow:inset 0 0 0 1.5u #21e6ff,0 0 16u rgba(33,230,255,.5)}
.ui-bar .ui-track{border-radius:4u;height:calc(var(--h,15)*.85*var(--u));background:rgba(12,4,30,.8);box-shadow:0 0 0 1.5u var(--c),0 0 0 3.5u rgba(12,4,30,.8),0 0 14u var(--c)}
.ui-bar .ui-fill{background:var(--c);box-shadow:0 0 10u var(--c)}
.ui-bar .ui-ic,.ui-count .ui-ic{filter:drop-shadow(0 0 1.5u rgba(12,4,30,.95)) drop-shadow(0 0 5u currentColor)}
.ui-slot{box-shadow:inset 0 0 0 1.5u rgba(33,230,255,.65)}.ui-slot.ui-sel{box-shadow:inset 0 0 0 2.5u var(--g-accent),0 0 16u ${fadeTo(t.accent, 0.8)}}
.ui-prompt{box-shadow:inset 0 0 0 1.5u #21e6ff;border-radius:9u}
.ui-map{margin:2u;box-shadow:0 0 0 2u #21e6ff,0 0 16u rgba(33,230,255,.7)}
.ui-pips i{border-radius:2u;--w:9u}.ui-pips i.ui-y{box-shadow:0 0 8u currentColor}`,
  },
  horror: {
    about: 'A worn typewriter, dirty glass and a light that will not stay on.',
    ink: '#d9d3c6', paper: 'rgba(11,12,12,.93)', line: '#3c3a35', accent: '#a51f1f', accentInk: '#f7ede1', good: '#7f9d74', warn: '#c9974a', bad: '#b32222', hud: '#e2dccf', hot: '#f0a591', shade: '4,5,6', stage: '#1a1c1c',
    font: 'special_elite', title: 'special_elite', weight: 400, round: 0, layout: 'left', letters: { layers: 3, track: 0.02, lead: 0.9, upper: true, lines: 'even', align: 'left', rows: 3 },
    wipe: 'fade', motes: { kind: 'ash', color: ['#9a958a', '#5c5952'], n: 46 }, party: ['#a51f1f', '#d9d3c6'], spring: 'ease-out', lift: halo('0,0,0'),
    worn(c, s) { c.fillStyle = '#000'; c.fillRect(0, 0, s, s); c.globalCompositeOperation = 'destination-out'; speckle(c, s, 900, ['rgba(0,0,0,.9)', 'rgba(0,0,0,.6)'], 3.2); blotches(c, s, 26, 'rgba(0,0,0,.75)', 26); c.lineWidth = 1.4; fibres(c, s, 70, 'rgba(0,0,0,.95)', 70); c.globalCompositeOperation = 'source-over' },
    texture(c, s) { c.clearRect(0, 0, s, s); fibres(c, s, 60, 'rgba(230,222,205,.1)', 60); blotches(c, s, 9, 'rgba(0,0,0,.14)', 90); speckle(c, s, 420, ['rgba(230,222,205,.13)', 'rgba(0,0,0,.4)'], 1.8) },
    tones: { accent: '200,40,30', paper: '11,12,12', line: '#3c3a35' },
    css: (t) => `
.ui-root{--btn:400;font-weight:400}
.ui-tl .ui-l0 i{color:${fadeTo(t.accent, 0.55)};text-shadow:.03em 0 .09em ${fadeTo(t.accent, 0.55)};animation:ui-drift 7s infinite alternate ease-in-out}
.ui-tl .ui-l1 i{color:rgba(226,220,207,.28);filter:blur(.03em);transform:translate(-.03em,.02em);animation:ui-drift 5s infinite alternate-reverse ease-in-out}
.ui-tl .ui-l2 i{color:#e8e1d2;text-shadow:0 0 .03em rgba(0,0,0,.9),0 0 .4em rgba(0,0,0,.75)}
.ui-tl .ui-l2{-webkit-mask-image:var(--g-worn);mask-image:var(--g-worn);-webkit-mask-size:210u;mask-size:210u;animation:ui-lamp 9s infinite linear}
.ui-tl .ui-l2 .ui-ch:nth-child(3n+2) i{opacity:.8}.ui-tl .ui-l2 .ui-ch:nth-child(5n+4) i{opacity:.62}
@keyframes ui-drift{from{transform:translate(-.02em,.012em)}to{transform:translate(.05em,-.02em) skewX(-2deg)}}
@keyframes ui-lamp{0%,40%,43%,46%,78%,100%{opacity:1}41%,44%{opacity:.45}45%{opacity:.8}79%{opacity:.35}80%{opacity:1}}
.ui-tl.ui-in{animation:ui-fade 2s ease-out both}
.ui-home .ui-scrim{background:linear-gradient(90deg,rgba(4,5,6,.86),rgba(4,5,6,.45) 40%,transparent 70%),radial-gradient(ellipse at 60% 50%,transparent 30%,rgba(2,3,4,.85) 100%)}
.ui-home .ui-frame{background:var(--g-tex);opacity:.9}
.ui-home .ui-tagline{font-weight:400;font-size:17t;color:#b9b2a3;max-width:26em}
.ui-btn{border-radius:0;color:#bdb6a8;justify-content:flex-start;padding:0 14u 0 4u;font-weight:400!important}
.ui-btn::after{content:'';position:absolute;left:0;right:0;bottom:7u;height:7u;background:${svg(200, 10, '<path d="M2 6c30-4 60 2 96-1s70-2 100 1c-40-1-60 3-100 2S40 6 2 6z" fill="${t.accent}"/>')} 0 0/100% 100% no-repeat;transform:scaleX(0);transform-origin:0 50%;transition:transform .22s ease-out}
.ui-home .ui-btn{padding-left:4u!important}.ui-btn.ui-on{color:#fff6e8;text-shadow:0 0 14u rgba(200,40,30,.8)}
.ui-btn.ui-on::after{transform:none}
.ui-btn.ui-main{font-size:27t;min-width:0;padding-left:4u;color:#e8e1d2}
.ui-btn .ui-ic{display:none}
.ui-btns .ui-btn,.ui-choices .ui-btn,.ui-panel footer .ui-btn{padding:0 14u;box-shadow:inset 0 0 0 1u #3c3a35}
.ui-tall .ui-home .ui-btn{justify-content:center;padding:0 14u!important}
.ui-panel,.ui-card,.ui-box,.ui-seat,.ui-stat,.ui-toast{background:var(--g-tex),rgba(11,12,12,.93);box-shadow:inset 0 0 0 1u #3c3a35,0 20u 60u rgba(0,0,0,.8)}
.ui-panel>header h2{font-size:28t}
.ui-row.ui-on{background:${fadeTo(t.accent, 0.55)};color:var(--g-ink)}
.ui-panel .ui-btn,.ui-box .ui-btn{color:var(--g-ink);text-shadow:none}
.ui-card.ui-on{box-shadow:inset 0 0 0 1.5u var(--g-accent),0 0 40u ${fadeTo(t.accent, 0.4)}}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-own,#bdb6a8)}
.ui-box .ui-who{color:var(--g-own,#c4392f)}
.ui-it .ui-ic{opacity:.9}
.ui-bar .ui-track{border-radius:0;height:calc(var(--h,15)*.5*var(--u));background:rgba(4,5,6,.75);box-shadow:0 0 0 1u rgba(226,220,207,.35)}
.ui-bar .ui-fill{background:var(--c)}.ui-bar .ui-ic{font-size:20u}
.ui-count{font-size:22t}.ui-slot{border-radius:0;box-shadow:inset 0 0 0 1u rgba(226,220,207,.3)}.ui-slot.ui-sel{box-shadow:inset 0 0 0 1.5u #e2dccf}
.ui-prompt{border-radius:0;background:rgba(4,5,6,.7)}.ui-map{margin:1u;border-radius:0;box-shadow:0 0 0 1u rgba(226,220,207,.35);filter:saturate(.5)}
.ui-pips i{--w:3u;height:20u;border-radius:0;margin:0 3u;--grow:0}`,
  },
  noir: {
    about: 'Black, white and one red. Blinds, film titles and long shadows.',
    ink: '#f5f1e8', paper: '#0d0d0f', line: '#8d8a84', accent: '#f5f1e8', accentInk: '#0d0d0f', good: '#f5f1e8', warn: '#d9d2c2', bad: '#d8202e', hud: '#ffffff', hot: '#ff9a9f', shade: '4,4,6', stage: '#2a2a2d',
    font: 'playfair', title: 'limelight', weight: 400, round: 0, layout: 'left', letters: { layers: 3, track: 0.03, lead: 0.98, lines: 'even', align: 'left', rows: 3, small: true },
    wipe: 'strips', motes: { kind: 'rain', color: ['#ffffff'], n: 90 }, party: ['#ffffff', '#d8202e', '#8a8a8f'], spring: firm, lift: halo('0,0,0'),
    css: (t) => `
.ui-root{--btn:700;--num:800;font-weight:600}
.ui-tl .ui-l0 i{color:#000;text-shadow:.02em .02em 0 #000,.05em .06em .05em rgba(0,0,0,.9),.16em .2em .22em rgba(0,0,0,.8)}
.ui-tl .ui-l1 i{color:var(--g-own,var(--g-bad));transform:translate(.035em,.03em)}
.ui-tl .ui-l2 i{background-image:linear-gradient(180deg,#fff 0 100%);background-image:repeating-linear-gradient(172deg,#fff 0 .125em,#d9d6cf .125em .14em);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl.ui-in .ui-l1,.ui-tl.ui-in .ui-l2{animation:ui-reveal 1s ${firm} both}
@keyframes ui-reveal{from{clip-path:inset(-20% 100% -20% -5%)}to{clip-path:inset(-20% -5% -20% -5%)}}
.ui-home .ui-scrim{background:linear-gradient(100deg,rgba(4,4,6,.92) 8%,rgba(4,4,6,.55) 38%,transparent 66%)}
.ui-home .ui-frame{background:repeating-linear-gradient(176deg,rgba(0,0,0,.62) 0 15u,rgba(0,0,0,0) 19u 46u,rgba(0,0,0,.62) 50u);-webkit-mask-image:linear-gradient(105deg,transparent 46%,#000 66%,transparent 96%);mask-image:linear-gradient(105deg,transparent 46%,#000 66%,transparent 96%);opacity:.75}
.ui-home .ui-tagline{font-style:italic;font-weight:500;font-size:21t;padding-left:16u;border-left:4u solid var(--g-own,var(--g-bad))}
.ui-tall .ui-home .ui-tagline{border:0;padding:0}
.ui-btn{border-radius:0;color:#f5f1e8;justify-content:flex-start;padding:0 20u 0 12u;overflow:hidden}
.ui-btn::before{content:'';position:absolute;inset:0;z-index:-1;background:var(--g-accent);transform:translateX(-101%);transition:transform .2s ${firm}}
.ui-btn.ui-on{color:var(--g-accent-ink);text-shadow:none}
.ui-btn.ui-on::before{transform:none}
.ui-btn.ui-main{font:400 31t/1 var(--g-title);min-width:0;padding:0 26u 0 12u}
.ui-short .ui-btn.ui-main{font-size:25t}
.ui-btns .ui-btn,.ui-choices .ui-btn,.ui-panel footer .ui-btn{background:var(--g-paper);box-shadow:inset 0 0 0 2u var(--g-ink);justify-content:center;padding:0 20u}.ui-btns .ui-btn:not(.ui-on),.ui-choices .ui-btn:not(.ui-on),.ui-panel footer .ui-btn:not(.ui-on){color:var(--g-ink)}
.ui-home .ui-btn.ui-minor{padding-left:12u}.ui-tall .ui-home .ui-btn{justify-content:center;padding:0 24u}
.ui-panel,.ui-box,.ui-seat{box-shadow:inset 0 0 0 2u var(--g-ink),inset 0 0 0 6u var(--g-paper),inset 0 0 0 7u var(--g-line),0 24u 60u rgba(0,0,0,.7)}
.ui-row{border-radius:0}
.ui-card{border-radius:0;box-shadow:inset 0 0 0 1.5u var(--g-line)}
.ui-card.ui-on{background:var(--g-accent);color:var(--g-accent-ink);--em:currentColor;--g-dear:currentColor;box-shadow:0 0 0 3u var(--g-accent),10u 12u 0 var(--g-own,var(--g-bad))}.ui-card.ui-on .geco-stats u{background:currentColor}
.ui-stat,.ui-toast,.ui-table div{border-radius:0;box-shadow:inset 0 0 0 1.5u var(--g-line)}
.ui-box .ui-who{color:var(--g-own,#f5f1e8);font:400 21t/1 var(--g-title)}
.ui-box .ui-face{filter:grayscale(1) contrast(1.25);border-radius:0}
.ui-bar .ui-track{border-radius:0;height:calc(var(--h,15)*.75*var(--u));background:#000;box-shadow:0 0 0 2u #fff,0 0 0 4u #0d0d0f,0 0 8u rgba(0,0,0,.6)}
.ui-bar .ui-fill{background:#fff}.ui-bar.ui-low .ui-fill{background:var(--g-bad)}.ui-bar .ui-trail{background:var(--g-bad)}.ui-bar .ui-ic,.ui-count .ui-ic{color:#fff}
.ui-slot{border-radius:0;background:rgba(0,0,0,.7);box-shadow:inset 0 0 0 1.5u rgba(255,255,255,.6)}.ui-slot.ui-sel{background:#fff;color:#000;box-shadow:none}
.ui-prompt{border-radius:0;background:#000}.ui-map{margin:2u;border-radius:0;box-shadow:0 0 0 2u #fff;filter:grayscale(1)}
.ui-toast .ui-ic,.ui-goal .ui-ic{color:var(--g-bad)}
.ui-key.ui-pad{background:#111!important;color:#fff}
.ui-stars .ui-s .ui-y{color:#fff}
.ui-pips i{border-radius:0;--w:16u;height:3u;margin:0 -1u}.ui-pips i.ui-y{height:14u}`,
  },
  western: {
    about: 'Wood type, wanted posters and planks. Frontiers, deserts, saloons.',
    ink: '#3d2413', paper: '#eed9aa', line: '#8a5a2c', accent: '#a93c1b', accentInk: '#fdeecb', good: '#6b8a39', warn: '#d9902a', bad: '#a62a16', hud: '#fff1d0', hot: '#ffd27a', shade: '40,20,6', stage: '#d8b880',
    font: 'alegreya', title: 'rye', weight: 400, round: 3, layout: 'center', letters: { layers: 3, track: 0.03, lead: 1.02, small: true, arc: 0.16, upper: true, rows: 3 },
    wipe: 'fade', motes: { kind: 'dust', color: ['#ffdfa8', '#d9a660'], n: 50 }, party: ['#a93c1b', '#fdeecb', '#d9902a', '#5c3a1c'], spring: gentle, lift: halo('40,20,6'),
    texture(c, s) { c.fillStyle = '#7a4d28'; c.fillRect(0, 0, s, s); for (let p = 0; p < 4; p++) { const y = p * s / 4; c.fillStyle = `rgba(${p % 2 ? '40,18,4' : '255,214,150'},${0.05 + Math.random() * 0.08})`; c.fillRect(0, y, s, s / 4); for (let i = 0; i < 26; i++) { const yy = y + Math.random() * s / 4, k = Math.random() * 6; c.strokeStyle = `rgba(${i % 3 ? '45,20,5' : '220,165,100'},${0.08 + Math.random() * 0.16})`; c.lineWidth = 0.5 + Math.random() * 1.6; c.beginPath(); c.moveTo(0, yy); c.bezierCurveTo(s * 0.33, yy + k, s * 0.66, yy - k, s, yy); c.stroke() } c.fillStyle = 'rgba(26,10,0,.75)'; c.fillRect(0, y, s, 2.2); c.fillStyle = 'rgba(255,214,150,.22)'; c.fillRect(0, y + 2.2, s, 1.2) } },
    tones: { paper: '255,246,214 190,140,70 #eed9aa', accent: '#5a2510', keep: '#7a4d28 60,26,4 #8a5a2c 138,90,44' },
    css: (t) => {
      const star = (x: number, y: number, r: number) => `<path d="${Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.42 : r; return `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}` }).join('')}Z"/>`
      const rule = svg(400, 24, `<g fill="#fdeecb" stroke="#28140a" stroke-width="1.4" paint-order="stroke">${star(200, 12, 10)}${star(170, 12, 5)}${star(230, 12, 5)}<path d="M20 11h134v2.4H20zM246 11h134v2.4H246zM8 12l10-5v10zM392 12l-10-5v10z"/></g>`)
      const nail = 'radial-gradient(circle at 40% 35%,#d9c7a4 0 18%,#6b5a42 40%,#2c2114 62%,transparent 66%)'
      return `
.ui-root{--num:800;--btn:800;--card:800;font-weight:600}
.ui-tl .ui-l0 i{color:#2c1405;-webkit-text-stroke:.1em #2c1405;text-shadow:${extrude('#5a2510', 7, 0.05, 0.1)},.08em .18em .16em rgba(20,8,0,.8)}
.ui-tl .ui-l1 i{background-image:linear-gradient(180deg,#fff6dc 26%,#f6d995 50%,#d8913a 74%)}
.ui-tl .ui-l2 i{background-image:repeating-linear-gradient(2deg,transparent 0 .05em,rgba(120,50,10,.22) .055em .062em);}
.ui-tl .ui-l1 i,.ui-tl .ui-l2 i{-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl.ui-in{animation:ui-sign .9s ${bouncy} both}
@keyframes ui-sign{from{opacity:0;transform:translateY(-.5em) rotate(-3deg)}to{opacity:1;transform:none}}
.ui-home .ui-logo::after{content:'';order:1;width:min(400u,80%);height:24u;background:${rule} 50%/contain no-repeat;filter:drop-shadow(0 2u 2u rgba(20,8,0,.6))}
.ui-home .ui-tagline{order:2;font-style:italic;font-weight:700;font-size:20t}
.ui-home .ui-scrim{background:radial-gradient(ellipse 90% 60% at 50% 26%,rgba(60,26,4,.5),transparent 75%),linear-gradient(0deg,rgba(40,18,4,.78),transparent 46%)}
.ui-home .ui-frame{box-shadow:inset 0 0 120u rgba(60,26,4,.7)}
.ui-btn{color:#fdeecb;background:var(--g-tex);background-size:200u;border-radius:4u;padding:0 30u;text-shadow:0 1.5u 1u rgba(20,8,0,.9);box-shadow:inset 0 0 0 2u rgba(30,12,2,.7),inset 0 2u 0 2u rgba(255,220,160,.2),0 4u 0 #331a08,0 9u 16u rgba(20,8,0,.5)}
.ui-btn::before,.ui-btn::after{content:'';position:absolute;top:50%;width:11u;height:11u;margin-top:-5.5u;background:${nail}}
.ui-btn::before{left:9u}.ui-btn::after{right:9u}
.ui-btn.ui-minor{padding:0 28u}
.ui-btn.ui-main{font:400 27t/1 var(--g-title);padding:0 40u}
.ui-short .ui-btn.ui-main{font-size:22t}
.ui-btn.ui-on{color:var(--g-accent-ink);background:linear-gradient(180deg,${fadeTo(light(t.accent, 0.14), 0.86)},${fadeTo(dark(t.accent, 0.12), 0.9)}),var(--g-tex);transform:scale(1.05) rotate(-.5deg);box-shadow:inset 0 0 0 2u #ffd98a,0 4u 0 ${dark(t.accent, 0.55)},0 12u 22u rgba(20,8,0,.6),0 0 24u rgba(255,180,80,.45)}
.ui-panel,.ui-card,.ui-box,.ui-seat,.ui-stat,.ui-toast{background:radial-gradient(ellipse at 50% 40%,rgba(255,246,214,.6),rgba(190,140,70,.4) 100%),#eed9aa;border-radius:2u}
.ui-panel,.ui-box{box-shadow:inset 0 0 0 3u #eed9aa,inset 0 0 0 5u #8a5a2c,inset 0 0 0 7u #eed9aa,inset 0 0 0 8u rgba(138,90,44,.6),0 18u 50u rgba(20,8,0,.6)}
.ui-panel>header{justify-content:center;text-align:center;padding-top:26u}.ui-panel>header h2{color:var(--g-own,${dark(t.accent, 0.28)})}
.ui-card,.ui-seat{box-shadow:inset 0 0 0 2u #eed9aa,inset 0 0 0 3.5u #8a5a2c,0 8u 18u rgba(20,8,0,.5)}
.ui-card::before{content:'';position:absolute;left:50%;top:5u;width:11u;height:11u;margin-left:-5.5u;background:${nail}}
.ui-card.ui-on{box-shadow:inset 0 0 0 3u var(--g-accent),0 0 0 3u #ffd98a,0 16u 30u rgba(20,8,0,.6);transform:translateY(-6u) rotate(-1.2deg) scale(1.04)}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-own,#7a3a16)}
.ui-stat,.ui-table div,.ui-toast{box-shadow:inset 0 0 0 2u #8a5a2c,0 5u 12u rgba(20,8,0,.45)}
.ui-table div{box-shadow:inset 7u 0 0 var(--c,var(--g-accent)),0 3u 8u rgba(20,8,0,.4)}
.ui-box .ui-who{font:400 19t/1.1 var(--g-title)}
.ui-bar .ui-track{border-radius:3u;box-shadow:0 0 0 2u #28140a,0 0 0 4.5u #a87a3c,0 0 0 6u #28140a}
.ui-slot{border-radius:3u;background:var(--g-tex);background-size:200u;box-shadow:inset 0 0 0 2u rgba(255,217,138,.55),0 0 0 1.5u #28140a}.ui-slot.ui-sel{box-shadow:inset 0 0 0 3u #ffd98a}
.ui-prompt{border-radius:3u;background:var(--g-tex);background-size:200u;box-shadow:inset 0 0 0 1.5u rgba(255,217,138,.6)}
.ui-map{margin:8u;box-shadow:0 0 0 2u #28140a,0 0 0 6u #a87a3c,0 0 0 8u #28140a}
.ui-pips i{border-radius:2u;height:18u;--w:8u}`
    },
  },
  scifi: {
    about: 'Glass panels, cut corners and light lines. Ships, labs, machines.',
    ink: '#e2f5ff', paper: 'rgba(8,22,36,.86)', line: '#2f6f92', accent: '#4fd8ff', accentInk: '#03141e', good: '#55f0b4', warn: '#ffc34f', bad: '#ff5b4d', hud: '#eefaff', shade: '3,12,22', stage: '#0f2b40',
    font: 'oxanium', title: 'michroma', weight: 400, round: 0, layout: 'left', letters: { layers: 3, track: 0.05, lead: 1.02, upper: true, lines: 'fill', align: 'left', rows: 3 },
    wipe: 'gate', motes: { kind: 'dust', color: ['#9fe6ff'], n: 30 }, party: ['#4fd8ff', '#ffffff', '#55f0b4', '#ffc34f'], spring: firm, lift: halo('3,12,22'),
    tones: { accent: '#a8e9ff #c4ecff #d6f3ff', paper: '18,48,72 6,18,30 18,70,100', line: '#2f6f92 47,111,146' },
    css: (t) => {
      const cut = (n: number) => `clip-path:polygon(${n}u 0,100% 0,100% calc(100% - ${n}u),calc(100% - ${n}u) 100%,0 100%,0 ${n}u)`
      return `
.ui-root{--ht:.02em;--hc:uppercase;--btn:600;--num:700;letter-spacing:.02em}
.ui-tl .ui-l0 i{color:${fadeTo(t.accent, 0.3)};text-shadow:0 0 .1em rgba(3,12,22,.95),0 0 .5em ${fadeTo(t.accent, 0.55)}}
.ui-tl .ui-l1 i{-webkit-text-stroke:.03em transparent;background-image:linear-gradient(180deg,#fff 40%,#a8e9ff 62%,var(--g-accent) 78%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl .ui-l1{-webkit-text-stroke:.02em rgba(255,255,255,.9)}
.ui-tl .ui-l2 i{color:rgba(3,14,24,.0);background-image:linear-gradient(180deg,transparent 52.6%,rgba(4,16,28,.88) 52.7%,rgba(4,16,28,.88) 55%,transparent 55.1%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;-webkit-text-stroke:.05em transparent}
.ui-tl.ui-minor .ui-l2{display:none}.ui-tl.ui-minor .ui-l1 i{background-image:linear-gradient(180deg,#fff 46%,#a8e9ff)}
.ui-tl.ui-in{animation:ui-scan .9s ${firm} both}
@keyframes ui-scan{from{clip-path:inset(-10% 100% -10% -5%);filter:brightness(3)}to{clip-path:inset(-10% -5% -10% -5%);filter:none}}
.ui-home .ui-logo::after{content:'';order:1;height:2u;width:min(430u,100%);background:linear-gradient(90deg,var(--g-accent),${fadeTo(t.accent, 0.35)} 60%,transparent);box-shadow:0 0 12u var(--g-accent)}
.ui-home .ui-tagline{order:2;font-weight:500;letter-spacing:.08em;font-size:17t;color:#c4ecff}
.ui-home .ui-scrim{background:linear-gradient(90deg,rgba(3,12,22,.82),rgba(3,12,22,.4) 40%,transparent 68%)}
.ui-home .ui-frame{inset:18u;--e:${fadeTo(t.accent, 0.75)};background:linear-gradient(var(--e),var(--e)) 0 0/34u 2u,linear-gradient(var(--e),var(--e)) 0 0/2u 34u,linear-gradient(var(--e),var(--e)) 100% 0/34u 2u,linear-gradient(var(--e),var(--e)) 100% 0/2u 34u,linear-gradient(var(--e),var(--e)) 0 100%/34u 2u,linear-gradient(var(--e),var(--e)) 0 100%/2u 34u,linear-gradient(var(--e),var(--e)) 100% 100%/34u 2u,linear-gradient(var(--e),var(--e)) 100% 100%/2u 34u;background-repeat:no-repeat}
.ui-btn{color:#d6f3ff;justify-content:flex-start;min-width:236u;background:linear-gradient(90deg,rgba(47,111,146,.55),rgba(47,111,146,.16));${cut(10)};text-transform:uppercase;letter-spacing:.09em}
.ui-btn.ui-minor{min-width:210u}
.ui-btn::before{content:'';position:absolute;left:0;top:0;bottom:0;width:4u;background:var(--g-accent);opacity:.55;transition:width .2s ${firm},opacity .2s;z-index:-1}
.ui-btn.ui-main{background:linear-gradient(90deg,${fadeTo(t.accent, 0.72)},${fadeTo(t.accent, 0.22)});color:#fff;min-width:300u;${cut(14)}}
.ui-btn.ui-on{color:var(--g-accent-ink);transform:translateX(8u)}
.ui-btn.ui-on::before{width:100%;opacity:1;background:linear-gradient(90deg,#fff,var(--g-accent) 30%,var(--g-accent))}
.ui-btns .ui-btn,.ui-choices .ui-btn,.ui-panel footer .ui-btn{min-width:0;justify-content:center;padding:0 24u}.ui-btns .ui-btn.ui-on,.ui-choices .ui-btn.ui-on,.ui-panel footer .ui-btn.ui-on{transform:none}
.ui-tall .ui-home .ui-btn{justify-content:center}.ui-tall .ui-home .ui-btn.ui-on{transform:none}
.ui-tall .ui-home .ui-logo::after{background:linear-gradient(90deg,transparent,var(--g-accent),transparent)}
.ui-panel,.ui-card,.ui-box,.ui-seat{background:linear-gradient(160deg,rgba(18,48,72,.94),rgba(6,18,30,.94));${cut(18)};box-shadow:inset 0 0 0 1.5u #2f6f92,inset 0 0 50u ${fadeTo(t.accent, 0.12)}}
.ui-panel::before,.ui-box::before{content:'';position:absolute;left:18u;right:30%;top:0;height:3u;background:var(--g-accent);box-shadow:0 0 14u var(--g-accent)}
.ui-panel .ui-btn:not(.ui-on),.ui-box .ui-btn:not(.ui-on){color:var(--g-ink)}.ui-panel>header h2{font-size:23t}.ui-pickscreen>h2{font-size:28t}
.ui-row.ui-on{${cut(8)}}
.ui-card{${cut(12)}}
.ui-card.ui-on{background:linear-gradient(160deg,${fadeTo(t.accent, 0.42)},rgba(18,70,100,.94));box-shadow:inset 0 0 0 2.5u var(--g-accent),inset 0 0 40u ${fadeTo(t.accent, 0.35)}}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-mark)}.ui-card.ui-on>.ui-pic:not(.ui-live){color:var(--g-ink)}
.ui-stat,.ui-table div,.ui-toast{${cut(8)};box-shadow:inset 0 0 0 1.5u #2f6f92}
.ui-table div{box-shadow:inset 6u 0 0 var(--c,var(--g-accent))}
.ui-box .ui-who{text-transform:uppercase;letter-spacing:.12em}
.ui-toast{border-radius:0}
.ui-bar .ui-track{border-radius:0;height:calc(var(--h,15)*.8*var(--u));transform:skewX(-24deg);background:rgba(3,12,22,.72);box-shadow:0 0 0 1.5u ${fadeTo(t.accent, 0.8)},0 0 0 3u rgba(3,12,22,.7)}
.ui-bar .ui-fill{background:repeating-linear-gradient(90deg,transparent 0 9u,rgba(3,12,22,.55) 9u 11u),linear-gradient(180deg,rgba(255,255,255,.4),transparent 60%),var(--c)}
.ui-bar .ui-n{transform:skewX(24deg)}.ui-bar .ui-track{margin-left:5u}
.ui-slot{border-radius:0;${cut(8)};box-shadow:inset 0 0 0 1.5u ${fadeTo(t.accent, 0.55)}}.ui-slot.ui-sel{background:${fadeTo(t.accent, 0.4)};box-shadow:inset 0 0 0 2.5u var(--g-accent)}
.ui-prompt{border-radius:0;${cut(9)};padding-left:14u}
.ui-map{margin:6u;box-shadow:0 0 0 1.5u var(--g-accent),0 0 0 5u rgba(3,12,22,.6),0 0 0 6u ${fadeTo(t.accent, 0.4)}}
.ui-pips i{transform:skewX(-18deg);border-radius:0;--w:9u}`
    },
  },
  soft: {
    about: 'Clay pillows in pastel. Calm, dreamy and cosy games.',
    ink: '#5d4d78', paper: '#fff9f6', line: '#ecdff2', accent: '#9277e6', accentInk: '#ffffff', good: '#58bd86', warn: '#f2ad5c', bad: '#ea6f7e', hud: '#ffffff', hot: '#efe6ff', shade: '96,72,132', stage: '#f0e4f7',
    font: 'nunito', title: 'fredoka', weight: 600, round: 24, layout: 'center', letters: { layers: 4, track: 0.01, lead: 0.92, rows: 3, arc: 0.06 },
    wipe: 'iris', motes: { kind: 'petals', color: ['#ffd3e2', '#ffffff', '#e6d9ff'], n: 24 }, party: ['#9277e6', '#ffb3c7', '#ffe0a3', '#9fe0c0', '#a9d8ff'], spring: bouncy, lift: halo('58,38,92'),
    tones: { second: '#ffc7a8 #ff7fa6 #d3bcff #8f6cf0 #a9ecd2 #4fbb93', focus: '#ffb3c7 190,60,110', accent: '#7d5bb8 #60429a', paper: '#fffefd #f4ecfb #fff9f6 255,249,246' },
    css: (t) => `
.ui-root{--head:600;--btn:800;--num:800;--card:800;font-weight:700}
.ui-tl i{font-weight:600}
.ui-tl .ui-ln{--h:#ffc7a8;--k:#ff7fa6}.ui-tl .ui-ln:nth-child(2){--h:#d3bcff;--k:#8f6cf0}.ui-tl .ui-ln:nth-child(3){--h:#a9ecd2;--k:#4fbb93}
.ui-tl .ui-l0 i{color:#7d5bb8;-webkit-text-stroke:.24em #7d5bb8;text-shadow:0 .07em 0 #60429a,0 .14em .2em rgba(60,34,110,.6)}
.ui-tl .ui-l1 i{color:#fff;-webkit-text-stroke:.12em #fff}
.ui-tl .ui-l2 i{background-image:linear-gradient(180deg,var(--h) 24%,var(--k) 72%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl .ui-l3 i{background-image:linear-gradient(170deg,rgba(255,255,255,.9) 30%,rgba(255,255,255,0) 52%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl.ui-in .ui-ch i{animation:ui-puff .7s ${bouncy} both,ui-float 4s infinite ease-in-out;animation-delay:calc(var(--i)*36ms),calc(.8s + var(--i)*-.35s)}
@keyframes ui-puff{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:none}}
@keyframes ui-float{0%,100%{transform:translateY(-.022em)}50%{transform:translateY(.022em)}}
.ui-home .ui-scrim{background:radial-gradient(ellipse 90% 60% at 50% 24%,rgba(150,110,190,.38),transparent 75%),linear-gradient(0deg,rgba(120,90,170,.55),transparent 44%)}
.ui-home .ui-tagline{font-weight:800;font-size:19t}
.ui-btn{border-radius:99u;background:#fff9f6;box-shadow:inset 0 -5u 9u rgba(146,119,230,.2),inset 0 4u 5u #fffefd,0 7u 16u rgba(72,46,120,.3)}
.ui-btn.ui-main{background:var(--g-accent);color:var(--g-accent-ink);box-shadow:inset 0 -7u 12u rgba(60,36,130,.35),inset 0 6u 9u rgba(255,255,255,.45),0 12u 26u rgba(72,46,120,.45);font:600 27t/1 var(--g-title);min-height:68u}
.ui-short .ui-btn.ui-main{min-height:54u;font-size:22t}
.ui-btn.ui-on{transform:scale(1.07);background:#ffb3c7;color:var(--g-lit-ink,#5d2f4a);box-shadow:inset 0 -6u 11u rgba(190,60,110,.3),inset 0 5u 7u rgba(255,255,255,.7),0 14u 28u rgba(72,46,120,.4),0 0 0 5u rgba(255,255,255,.85)}
.ui-panel{border-radius:36u;box-shadow:inset 0 -9u 18u rgba(146,119,230,.16),inset 0 7u 9u #fffefd,0 26u 60u rgba(72,46,120,.45)}
.ui-panel>header{justify-content:center;text-align:center}.ui-panel>header h2{color:var(--g-mark)}
.ui-row.ui-on{border-radius:99u}
.ui-card,.ui-seat{border-radius:28u;box-shadow:inset 0 -7u 14u rgba(146,119,230,.16),inset 0 5u 7u #fffefd,0 12u 26u rgba(72,46,120,.3)}
.ui-card.ui-on{transform:translateY(-8u) scale(1.05);box-shadow:inset 0 -7u 14u rgba(146,119,230,.16),0 0 0 5u #ffb3c7,0 20u 40u rgba(72,46,120,.4)}
.ui-seat.ui-ready{box-shadow:0 0 0 6u var(--c)}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-mark);background:#f4ecfb}.ui-card>.ui-pic{border-radius:20u}
.ui-stat,.ui-table div,.ui-toast{border-radius:22u;box-shadow:inset 0 -5u 10u rgba(146,119,230,.16),inset 0 3u 4u #fffefd,0 8u 18u rgba(72,46,120,.3)}
.ui-table div{border-left:7u solid var(--c,var(--g-accent))}
.ui-box{border-radius:32u;box-shadow:inset 0 -8u 16u rgba(146,119,230,.16),inset 0 6u 8u #fffefd,0 18u 44u rgba(72,46,120,.4)}
.ui-box .ui-face{border-radius:26u}
.ui-bar .ui-track{height:calc(var(--h,15)*1.15*var(--u));background:rgba(255,255,255,.55);box-shadow:0 0 0 4u rgba(255,255,255,.9),0 5u 13u 2u rgba(72,46,120,.35)}
.ui-bar .ui-fill{background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,0) 55%),var(--c)}.ui-bar .ui-trail{background:#5d4d78;opacity:.45}
.ui-slot{border-radius:18u;background:rgba(255,249,246,.88);color:var(--g-ink);box-shadow:inset 0 -4u 8u rgba(146,119,230,.2),0 4u 10u rgba(72,46,120,.25)}.ui-slot.ui-sel{box-shadow:0 0 0 4u #ffb3c7}
.ui-prompt{background:rgba(255,249,246,.94);color:var(--g-ink);text-shadow:none;box-shadow:0 5u 13u rgba(72,46,120,.3)}
.ui-map{margin:5u;box-shadow:0 0 0 5u rgba(255,255,255,.92),0 6u 16u 3u rgba(72,46,120,.35)}
.ui-sub{--em:var(--g-strong);background:rgba(255,249,246,.94);color:var(--g-ink);text-shadow:none;border-radius:22u}
.ui-pips i{border-radius:50%;--w:13u;height:13u;--grow:0}`,
  },
  pixel: {
    about: 'An early console: square letters, four colours, hard steps.',
    ink: '#fff1e8', paper: '#1d2b53', line: '#fff1e8', accent: '#ffec27', accentInk: '#1d2b53', good: '#00e436', warn: '#ffa300', bad: '#ff004d', hud: '#fff1e8', shade: '10,12,34', stage: '#29366f',
    font: 'pixelify', title: 'press_start', weight: 400, round: 0, layout: 'center', letters: { layers: 4, track: 0, lead: 1.5, upper: true, rows: 3, snap: 8 },
    wipe: 'tiles', motes: { kind: 'stars', color: ['#fff1e8', '#29adff', '#ffec27'], n: 36 }, party: ['#ffec27', '#ff004d', '#00e436', '#29adff', '#fff1e8'], spring: 'steps(4)', lift: '2px 2px 0 #0a0c22,-2px 2px 0 #0a0c22,2px -2px 0 #0a0c22,-2px -2px 0 #0a0c22,0 4px 0 #0a0c22',
    tones: { accent: '#ffa300', second: '#ff004d #a8143c #7e2553 #29adff', paper: '#1d2b53 #29366f' },
    css: (t) => {
      const p = 4, corner = `clip-path:polygon(0 ${p * 2}u,${p}u ${p * 2}u,${p}u ${p}u,${p * 2}u ${p}u,${p * 2}u 0,calc(100% - ${p * 2}u) 0,calc(100% - ${p * 2}u) ${p}u,calc(100% - ${p}u) ${p}u,calc(100% - ${p}u) ${p * 2}u,100% ${p * 2}u,100% calc(100% - ${p * 2}u),calc(100% - ${p}u) calc(100% - ${p * 2}u),calc(100% - ${p}u) calc(100% - ${p}u),calc(100% - ${p * 2}u) calc(100% - ${p}u),calc(100% - ${p * 2}u) 100%,${p * 2}u 100%,${p * 2}u calc(100% - ${p}u),${p}u calc(100% - ${p}u),${p}u calc(100% - ${p * 2}u),0 calc(100% - ${p * 2}u))`
      const s = 0.125, sh = (list: number[][], c: string) => list.map(([x, y]) => `${x * s}em ${y * s}em 0 ${c}`).join(','), ring = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
      return `
.ui-root{--btn:600;--num:700;--card:700;font-weight:500;-webkit-font-smoothing:none}
.ui-tl .ui-l0 i{color:transparent;text-shadow:${sh([[0, 3], [1, 3], [-1, 3], [2, 2], [-2, 2], [2, 1], [-2, 1], [0, -1], [2, 0], [-2, 0]], '#1d1240')}}
.ui-tl .ui-l1 i{color:transparent;text-shadow:${sh([[0, 2], [1, 2], [-1, 2]], '#7e2553')}}
.ui-tl .ui-l2 i{color:#1d1240;text-shadow:${sh(ring, '#1d1240')}}
.ui-tl .ui-l3 i{background-image:linear-gradient(180deg,#fff1e8 0 34%,#ffec27 34% 47%,#ffa300 47% 60%,#ff004d 60%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl.ui-in .ui-ch i{animation:ui-hop .5s steps(5) both,ui-coin 2.8s steps(1) infinite;animation-delay:calc(var(--i)*60ms),calc(1.2s + var(--i)*90ms)}
@keyframes ui-hop{0%{opacity:0;transform:translateY(-1.25em)}60%{opacity:1;transform:translateY(.125em)}100%{opacity:1;transform:none}}
@keyframes ui-coin{0%,12%,100%{transform:none}4%{transform:translateY(-.125em)}}
.ui-home .ui-scrim{background:linear-gradient(0deg,rgba(10,12,34,.72),transparent 46%),radial-gradient(ellipse 90% 60% at 50% 26%,rgba(10,12,34,.45),transparent 78%)}
.ui-home .ui-frame{background:repeating-linear-gradient(0deg,rgba(10,12,34,.2) 0 2u,transparent 2u 4u);box-shadow:inset 0 0 90u rgba(10,12,34,.6)}
.ui-home .ui-tagline{font-size:20t;color:#29adff;margin-top:12u}
.ui-btn,.ui-panel,.ui-card,.ui-box,.ui-stat,.ui-toast,.ui-seat,.ui-table div{border-radius:0;${corner};box-shadow:inset 0 0 0 ${p}u var(--e,var(--g-line)),inset 0 0 0 ${p * 2}u var(--e2,#29366f)}
.ui-btn{background:#1d2b53;color:var(--g-ink);font-size:19t;transition:none}
.ui-btn.ui-main{color:#fff1e8;--e:#fff1e8;--e2:#a8143c;background:#ff004d;font:400 20t/1 var(--g-title);min-height:66u}
.ui-short .ui-btn.ui-main{min-height:52u;font-size:16t}
.ui-btn.ui-on{--e:#1d2b53;--e2:#fff7a8;background:var(--g-accent);color:var(--g-accent-ink);animation:ui-blink .6s steps(1) infinite;transform:none}
@keyframes ui-blink{50%{filter:brightness(1.18)}}
.ui-btn.ui-on::before{content:'';position:absolute;left:-26u;top:50%;margin-top:-10u;width:16u;height:20u;background:var(--g-accent);clip-path:polygon(0 0,50% 0,50% 20%,75% 20%,75% 40%,100% 40%,100% 60%,75% 60%,75% 80%,50% 80%,50% 100%,0 100%)}
.ui-btn:active{transform:translateY(${p}u)}
.ui-panel{padding:6u}.ui-panel>header{justify-content:center;text-align:center}:where(.ui-root) h2,.ui-screen>h2,.ui-board>h2{font-size:20t;line-height:1.4;color:var(--g-lit,#ffec27)}.ui-panel>header h2{color:var(--g-mark)}.ui-pickscreen>h2{font-size:22t}
:where(.ui-short) h2,.ui-short .ui-screen>h2,.ui-short .ui-board>h2{font-size:16t}
.ui-group,.ui-credits h3{color:var(--g-own,#29adff);opacity:1}
.ui-row.ui-on{--c0:var(--g-accent)}
.ui-card.ui-on{--e:var(--g-accent);--e2:#7e2553;background:#7e2553;color:#fff1e8;--em:#ffec27;transform:translateY(-${p * 2}u);transition:none}
.ui-card>.ui-pic{border-radius:0}.ui-card:not(.ui-on)>.ui-pic:not(.ui-live){color:var(--g-own,#29adff)}.ui-card.ui-on>.ui-pic:not(.ui-live){color:#29adff}
.ui-seat{--e:var(--c)}.ui-seat.ui-ready{--e:var(--g-accent);--e2:var(--c)}
.ui-seat,.ui-table div{padding:14u}.ui-table div{--e:var(--c,var(--g-line));min-height:46u}
.ui-box{padding:22u 26u}.ui-box .ui-face{border-radius:0;image-rendering:pixelated}
.ui-bar .ui-track{border-radius:0;height:calc(var(--h,15)*1.05*var(--u));background:#1d2b53;box-shadow:0 0 0 3u #0a0c22,0 0 0 6u #fff1e8,0 0 0 9u #0a0c22;margin:9u}
.ui-bar .ui-fill{background:linear-gradient(180deg,rgba(255,255,255,.45) 0 34%,transparent 34% 72%,rgba(0,0,0,.28) 72%),var(--c)}.ui-bar .ui-fill,.ui-bar .ui-trail{border-radius:0}
.ui-it .ui-ic{filter:drop-shadow(2u 2u 0 #0a0c22) drop-shadow(-1u -1u 0 #0a0c22)}
.ui-count{font:400 20t/1 var(--g-title)}.ui-timer{font:400 24t/1 var(--g-title)}.ui-text.ui-big{font:400 24t/1.2 var(--g-title)}.ui-text.ui-huge{font-size:40t}
.ui-slot{border-radius:0;background:#1d2b53;color:var(--g-ink);box-shadow:inset 0 0 0 3u #83769c}.ui-slot.ui-sel{box-shadow:inset 0 0 0 4u var(--g-accent);transition:none}
.ui-prompt{border-radius:0;background:#1d2b53;color:var(--g-ink);text-shadow:none;box-shadow:inset 0 0 0 3u var(--g-line);padding:9u 16u 9u 12u}
.ui-map{margin:9u;border-radius:0;box-shadow:0 0 0 3u #0a0c22,0 0 0 6u #fff1e8,0 0 0 9u #0a0c22}.ui-map canvas{image-rendering:pixelated}
.ui-pop{--g-pop:var(--g-title);font-weight:400;font-size:15u;text-shadow:2u 0 0 #0a0c22,-2u 0 0 #0a0c22,0 2u 0 #0a0c22,0 -2u 0 #0a0c22,2u 2u 0 #0a0c22}
.ui-hp{border-radius:0;height:8u;box-shadow:0 0 0 2u #0a0c22}.ui-hp i,.ui-hp u{border-radius:0}
.ui-boss .ui-nm{font-size:16t}
.ui-key{border-radius:0;box-shadow:0 3u 0 #83769c}.ui-key.ui-pad{border-radius:50%}
.ui-pips i{border-radius:0;--w:10u;height:18u}.ui-toast{border-radius:0;padding:14u 22u 14u 18u}
.ui-turn .ui-ic{animation-timing-function:steps(6)}`
    },
  },
  tech: {
    about: 'White lines on a blue plan, with measures and hatching. Tactics, simulations, engineering.',
    ink: '#eef6ff', paper: 'rgba(9,40,92,.93)', line: '#8fc0f5', accent: '#ffb224', accentInk: '#0a2350', good: '#7dffb4', warn: '#ffd35a', bad: '#ff705c', hud: '#f3f9ff', shade: '5,26,66', stage: '#123b7a',
    font: 'jetbrains_mono', title: 'tektur', weight: 800, round: 0, layout: 'left', letters: { layers: 3, track: 0.01, lead: 0.96, upper: true, lines: 'fill', align: 'left', rows: 3 },
    wipe: 'gate', party: ['#ffffff', '#ffb224', '#8fc0f5'], spring: firm, lift: halo('5,26,66'),
    tones: { paper: '9,40,92', line: '#8fc0f5 190,220,255' },
    css: (t) => {
      const grid = 'linear-gradient(rgba(190,220,255,.13) 1px,transparent 1px) 0 0/24u 24u,linear-gradient(90deg,rgba(190,220,255,.13) 1px,transparent 1px) 0 0/24u 24u'
      return `
.ui-root{--head:800;--hc:uppercase;--btn:700;--num:800;--card:700;font-size:15t}
.ui-tl i{font-weight:800}
.ui-tl .ui-l0 i{color:rgba(5,26,66,.72);text-shadow:0 0 .22em rgba(5,26,66,.85)}
.ui-tl .ui-l1 i{background-image:repeating-linear-gradient(135deg,rgba(255,255,255,.72) 0 .018em,rgba(255,255,255,.08) .018em .075em);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ui-tl .ui-l2 i{-webkit-text-fill-color:transparent;-webkit-text-stroke:.026em #fff}
.ui-tl.ui-minor .ui-l1{display:none}.ui-tl.ui-minor .ui-l2 i{-webkit-text-fill-color:#fff;-webkit-text-stroke:0}
.ui-tl.ui-in .ui-l1{animation:ui-fade .9s .5s both}
.ui-tl.ui-in .ui-l2{animation:ui-plan 1.1s ${firm} both}
@keyframes ui-plan{from{clip-path:inset(-10% 100% -10% -5%)}to{clip-path:inset(-10% -5% -10% -5%)}}
.ui-home .ui-logo::before{content:'';order:-1;height:13u;width:var(--tw,300px);background:linear-gradient(var(--g-accent),var(--g-accent)) 50% 50%/100% 1.5u no-repeat,linear-gradient(var(--g-accent),var(--g-accent)) 0 50%/1.5u 13u no-repeat,linear-gradient(var(--g-accent),var(--g-accent)) 100% 50%/1.5u 13u no-repeat}
.ui-home .ui-tagline{font-weight:500;font-size:16t;color:#d6e8ff}
.ui-home .ui-tagline::before{content:'// ';color:var(--g-accent)}
.ui-home .ui-scrim{background:linear-gradient(90deg,rgba(5,30,78,.86),rgba(5,30,78,.5) 38%,transparent 70%)}
.ui-home .ui-frame{inset:14u;background:${grid};box-shadow:0 0 0 1.5u rgba(190,220,255,.75),0 0 0 6u rgba(5,30,78,.35),0 0 0 7u rgba(190,220,255,.4)}
.ui-btn{justify-content:flex-start;color:var(--g-hud);border-radius:0;box-shadow:inset 0 0 0 1.5u rgba(190,220,255,.55);background:rgba(5,30,78,.55);min-width:230u;text-transform:uppercase;font-size:15t}
.ui-btn.ui-minor{min-width:230u}
.ui-btn.ui-main{min-width:300u;font-size:21t;box-shadow:inset 0 0 0 2u #fff;background:repeating-linear-gradient(135deg,rgba(255,255,255,.16) 0 2u,transparent 2u 8u),rgba(5,30,78,.55)}
.ui-btn::after{content:'';position:absolute;inset:-6u;opacity:0;--e:var(--g-accent);background:linear-gradient(var(--e),var(--e)) 0 0/12u 2u,linear-gradient(var(--e),var(--e)) 0 0/2u 12u,linear-gradient(var(--e),var(--e)) 100% 0/12u 2u,linear-gradient(var(--e),var(--e)) 100% 0/2u 12u,linear-gradient(var(--e),var(--e)) 0 100%/12u 2u,linear-gradient(var(--e),var(--e)) 0 100%/2u 12u,linear-gradient(var(--e),var(--e)) 100% 100%/12u 2u,linear-gradient(var(--e),var(--e)) 100% 100%/2u 12u;background-repeat:no-repeat;transform:scale(1.08);transition:transform .2s ${firm},opacity .12s}
.ui-btn.ui-on{background:var(--g-accent);color:var(--g-accent-ink);box-shadow:none}
.ui-btn.ui-on::after{opacity:1;transform:none}
.ui-btns .ui-btn,.ui-choices .ui-btn,.ui-panel footer .ui-btn{min-width:0;justify-content:center}
.ui-tall .ui-home .ui-btn{justify-content:center}
.ui-panel,.ui-card,.ui-box,.ui-seat,.ui-stat,.ui-toast{border-radius:0;background:${grid},rgba(9,40,92,.94);box-shadow:inset 0 0 0 1.5u #8fc0f5}
.ui-panel{box-shadow:inset 0 0 0 1.5u #8fc0f5,0 0 0 5u rgba(9,40,92,.8),0 0 0 6u #8fc0f5}
.ui-panel>header{border-bottom:1.5u solid #8fc0f5;padding-bottom:14u;margin-bottom:8u}.ui-panel>header h2{font-size:26t}
.ui-card.ui-on{box-shadow:inset 0 0 0 3u var(--g-accent)}
.ui-card>.ui-pic:not(.ui-live){color:var(--g-ink)}
.ui-box .ui-who{text-transform:uppercase}
.ui-table div{border-radius:0;box-shadow:inset 6u 0 0 var(--c,var(--g-accent)),inset 0 0 0 1.5u #8fc0f5}
.ui-bar .ui-track{border-radius:0;height:calc(var(--h,15)*.9*var(--u));background:rgba(5,30,78,.7);box-shadow:0 0 0 1.5u #eef6ff,0 0 0 3u rgba(5,30,78,.75)}
.ui-bar .ui-fill{border-radius:0;background:repeating-linear-gradient(135deg,rgba(255,255,255,.35) 0 2u,transparent 2u 6u),var(--c)}
.ui-slot{border-radius:0;background:rgba(5,30,78,.72);box-shadow:inset 0 0 0 1.5u rgba(190,220,255,.6)}.ui-slot.ui-sel{box-shadow:inset 0 0 0 3u var(--g-accent)}
.ui-prompt{border-radius:0;box-shadow:inset 0 0 0 1.5u rgba(190,220,255,.7);background:rgba(5,30,78,.8)}
.ui-map{margin:6u;border-radius:0;box-shadow:0 0 0 1.5u #eef6ff,0 0 0 5u rgba(5,30,78,.7),0 0 0 6u rgba(190,220,255,.6)}
.ui-mark .ui-dot{border-radius:0;transform:rotate(45deg) scale(.8)}.ui-mark .ui-dot>*{transform:rotate(-45deg)}
.ui-pips i{border-radius:0;--w:10u}`
    },
  },
}
