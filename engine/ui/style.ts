// The one stylesheet of the interface. In here "12u" means 12 interface units (--g-u), and "13t" a text size that never gets
// smaller than the device can show (--g-min). Each theme adds its own rules after these.
import type { Theme } from './themes'
import { GRAVE_CSS } from './grave'

const BASE = /* css */`
.ui-root{--u:calc(var(--g-u)*1px);position:absolute;inset:0;overflow:hidden;pointer-events:none;color:var(--g-ink);font:500 16t/1.3 var(--g-font);z-index:20;font-variant-numeric:tabular-nums lining-nums;overflow-wrap:break-word;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
/* Rules for plain elements weigh nothing (:where), so that any class of a game's own HTML in here wins over them. */
:where(.ui-root) *,:where(.ui-root) ::before,:where(.ui-root) ::after{box-sizing:border-box}
.ui-btn,.ui-x,.ui-tab,.ui-undo,.ui-card,.ui-pause,.ui-pick>button,.geco-pick>button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;text-align:inherit;-webkit-appearance:none;appearance:none;outline:none;letter-spacing:inherit;text-transform:inherit;touch-action:manipulation}
:where(.ui-root) p{margin:0}
:where(.ui-root) em{font-style:normal;color:var(--em,var(--g-strong))}
.ui-hud,.ui-sub,.ui-pickscreen>.ui-txt,.ui-end .ui-txt,.ui-banner{--em:var(--g-hot)}
/* Even lines, broken at the dots between parts first. */
.ui-toast,.ui-hint,.ui-goal,.ui-text,.ui-html,.ui-card,.ui-sub,.ui-banner,.ui-strip,.ui-pickscreen>.ui-txt,.ui-report .ui-txt,.ui-sure .ui-body{text-wrap:balance}.ui-lines,.ui-box .ui-words{text-wrap:pretty}
.ui-bit{display:inline-block}.ui-dot.geco-end{display:block;height:0;overflow:hidden}
.ui-root .ui-ic{display:inline-flex;flex:none;align-items:center;justify-content:center;line-height:1}
.ui-root .ui-ic svg{display:block;width:1em;height:1em}.ui-root .ui-still{width:1em;height:1em;object-fit:contain}.ui-root .ui-ic>.ui-still{display:block;width:1.6em;height:1.6em;margin:-.3em -.1em}/*world*/.ui-root .ui-around svg{transform:scaleX(-1)}/*page*/
.ui-hide{display:none!important}

/* What a finger can send away: engine/ui/swipe.ts. */
.ui-root[data-hand=touch] [data-away]{pointer-events:auto;touch-action:none}.ui-panel{touch-action:pan-y}
/* A question that a row of a screen asks lies over it. */
.ui-talk.ui-upon::before{content:'';position:fixed;inset:0;z-index:-1;background:rgba(var(--g-shade),.5)}

/* HTML of a game that is moved through like ours: any rule of its own on what is lit wins over this one. */
:where(.ui-over .ui-on){outline:3u solid var(--g-accent);outline-offset:3u}:where(.ui-over){z-index:3}:where(.ui-over:not(.ui-cards):not(.ui-table)){pointer-events:auto}.ui-inside{visibility:visible}
/* One of ours that was opened from it lies over it, and takes its place. */
.ui-over.ui-below{z-index:1}.ui-over.ui-under:not(.ui-screen),.ui-over.ui-under:not(.ui-screen) *{visibility:hidden!important}
/* A whole screen of a game (engine/ui/screen.ts): all of its look is the game's, or, without a class, like ours. */
:where(.ui-over:not(.ui-screen)[data-layer]){position:absolute;inset:0;pointer-events:auto}.ui-screen.ui-over{overflow:auto;z-index:2;color:var(--g-hud)}.ui-screen.ui-over>.ui-veil~*:not(.ui-hints){position:relative}.ui-screen.ui-over>label{display:flex;align-items:center;gap:12u;min-height:44u;text-shadow:var(--g-lift)}.ui-screen.ui-over :is(input,select){font:inherit;accent-color:var(--g-accent)}.ui-screen.ui-over select{color:var(--g-ink);background:var(--g-paper);border:0;border-radius:var(--g-round);padding:8u 12u}
.ui-screen.ui-over>:is(h1,h2){font:400 54t/1 var(--g-title);margin:0;color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;text-wrap:balance}.ui-screen.ui-over>h2{font-size:40t}.ui-screen.ui-over>p{color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;max-width:34em;text-wrap:balance}

/* ---- a divided screen: what all share lies above each player's own menus ---- */
.ui-screen,.ui-talk{z-index:2}.ui-screen.ui-part{z-index:0}.ui-reportscreen.ui-part{z-index:1}.ui-hud.ui-all{z-index:1}
.ui-cut{position:absolute;inset:0}.ui-cut>i{position:absolute;background:rgb(var(--g-shade))}
.ui-cut .ui-v{left:50%;top:0;bottom:0;width:4u;margin-left:-2u}.ui-cut .ui-h{top:50%;left:0;right:0;height:4u;margin-top:-2u}
.ui-cut .ui-rest{position:absolute;left:50%;top:50%;right:0;bottom:0;display:grid;place-items:center;background:var(--g-stage)}.ui-cut .ui-clear{background:none}
.ui-fourth{display:grid;gap:10u;min-width:62%}.ui-fourth p{display:flex;align-items:center;gap:12u;margin:0;font-size:22t}.ui-fourth i{width:14u;height:14u;border-radius:50%;background:var(--c)}.ui-fourth b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ui-fourth span{font-variant-numeric:tabular-nums;font-weight:700}
.ui-fourthmap{position:absolute;inset:0;width:100%;height:100%}

/* ---- screens ---- */
.ui-screen{position:absolute;inset:0;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16u;padding:var(--g-top) var(--g-right) var(--g-bottom) var(--g-left)}
/* The screen itself never fades: a faded parent would switch off the blur behind the veil. */
.ui-screen>*{animation:ui-fade .22s both}
.ui-screen.ui-out{pointer-events:none}.ui-screen.ui-out>*{animation:ui-fade .16s reverse both}
.ui-scrim{position:absolute;inset:0;pointer-events:none}
.ui-veil{--v:.5;position:absolute;inset:0;background:radial-gradient(ellipse 75% 75% at 50% 50%,rgba(var(--g-shade),calc(.5*var(--v))),rgba(var(--g-shade),calc(1.1*var(--v))));-webkit-backdrop-filter:blur(calc(var(--u)*5*var(--v)));backdrop-filter:blur(calc(var(--u)*5*var(--v)))}
.ui-pausescreen .ui-veil{--v:.72}
.ui-plain .ui-veil{-webkit-backdrop-filter:none;backdrop-filter:none;background:rgba(var(--g-shade),calc(.9*var(--v)))}
.ui-frame{position:absolute;inset:0;pointer-events:none}
.ui-motes{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}

/* ---- lettering ---- */
.ui-tl{position:relative;font-family:var(--g-title);line-height:1;white-space:pre;flex:none}
.ui-tl .ui-l{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center}
.ui-tl-left .ui-l{align-items:flex-start}
.ui-tl .ui-ln{position:relative;flex:none}
.ui-tl .ui-ch{position:absolute;top:50%;margin-top:-.5em;transform-origin:50% 60%}
.ui-tl i{display:inline-block;position:relative;font-style:normal;padding:.4em .3em;margin:-.4em -.3em;transform-origin:50% 60%}

/* ---- title screen ---- */
.ui-home{justify-content:flex-start;gap:0;transition:opacity .2s}
.ui-home .ui-logo,.ui-home .ui-nav{transition:opacity .18s}.ui-home.ui-under .ui-logo,.ui-home.ui-under .ui-nav{opacity:0}
.ui-home .ui-logo{position:relative;flex:1 1 0;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14u;max-width:100%}
.ui-home .ui-tagline{font:var(--tag,600) 18t/1.35 var(--g-font);color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;max-width:36em;text-wrap:balance}
.ui-home .ui-nav{position:relative;flex:none;display:flex;flex-direction:column;align-items:center;gap:13u;padding-bottom:20u}
.ui-home .ui-more{display:flex;gap:10u;justify-content:center;flex-wrap:wrap}
.ui-screen>.ui-hints{position:absolute;right:calc(var(--g-right) + 12u);bottom:calc(var(--g-bottom) + 6u)}:is(.ui-end.ui-beside,.ui-at-right)>.ui-hints{right:auto;left:calc(var(--g-left) + 14u)}
.ui-home.ui-left{align-items:flex-start;padding-left:calc(var(--g-left) + 4.4vw)}
.ui-home.ui-left .ui-logo{align-items:flex-start;flex:1 1 0;justify-content:flex-end;padding-bottom:26u}
.ui-home.ui-left .ui-tagline{text-align:left}
.ui-home.ui-left .ui-nav{align-items:flex-start;gap:6u;flex:0 1 42%;justify-content:flex-start}
.ui-home.ui-left .ui-more{flex-direction:column;align-items:flex-start;gap:6u}
.ui-hints{display:flex;gap:16u;align-items:center;color:var(--g-hud);text-shadow:var(--g-lift);font:600 13t/1 var(--g-font);opacity:.92}
.ui-panel>header .ui-hints{color:inherit;text-shadow:none;opacity:.8;font-weight:600;letter-spacing:0;text-transform:none}.ui-tall .ui-panel>header .ui-hints{display:none}
.ui-hints span{display:inline-flex;align-items:center;gap:6u}
.ui-hints .geco-glyph{font-size:19t}
.ui-prompt>.geco-glyph{font-size:19t}.ui-prompt>.geco-glyph,.ui-hints .geco-glyph,.ui-root .ui-k .geco-glyph{margin:0}
.ui-words .geco-glyph,.ui-lines .geco-glyph,.ui-toast .geco-glyph,.ui-goal .geco-glyph,.ui-text .geco-glyph,.ui-hint .geco-glyph,.ui-html .geco-glyph,.ui-banner .geco-glyph,.ui-txt .geco-glyph{font-size:.86em}
.ui-short .ui-home .ui-logo{gap:6u}.ui-short .ui-home .ui-nav{gap:8u;padding-bottom:4u}
.ui-short .ui-home .ui-tagline{font-size:14t}
.ui-tall .ui-home .ui-logo{flex:0 1 46%;justify-content:center}
.ui-tall .ui-home .ui-nav{margin-top:auto;padding-bottom:26u;width:100%}
.ui-tall .ui-home.ui-left{align-items:center;padding-left:var(--g-left)}.ui-tall .ui-home.ui-left .ui-logo{align-items:center;justify-content:center}.ui-tall .ui-home.ui-left .ui-tagline{text-align:center}
.ui-tall .ui-home.ui-left .ui-nav{flex:none;align-items:center}
.ui-tall .ui-home .ui-more{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8u;width:min(100%,350u);align-items:stretch}
.ui-tall .ui-home .ui-more .ui-btn{flex-direction:column;justify-content:center;min-width:0;min-height:62u;padding:0 4u;gap:5u;font-size:13t;text-align:center;white-space:normal;line-height:1.05}
.ui-tall .ui-home .ui-more .ui-ic{font-size:21u}.ui-tall .ui-home>.ui-hints{display:none}
.ui-short .ui-home.ui-left .ui-logo{flex:1 1 50%;padding-bottom:12u}
.ui-short .ui-home.ui-left.ui-crowd .ui-more{flex-direction:row;gap:12u}.ui-short .ui-home.ui-crowd .ui-nav{padding-bottom:12u}.ui-home.ui-crowd{padding-top:calc(var(--g-top) + 14u)}.ui-short .ui-home:not(.ui-left){padding-top:calc(var(--g-top) + 8u)}
.ui-short .ui-home.ui-left .ui-nav{gap:2u;flex:0 1 auto;padding-top:5u}.ui-short .ui-home.ui-left .ui-more{gap:2u}

/* ---- buttons ---- */
.ui-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:10u;min-height:46u;padding:0 22u;font:var(--btn,700) 17t/1 var(--g-font);color:var(--g-ink);white-space:nowrap;border-radius:var(--g-round);isolation:isolate;transition:transform .18s var(--spring),background-color .14s,color .14s,box-shadow .18s,opacity .14s,filter .14s}
.ui-btn .ui-ic{font-size:1.15em}
.ui-btn small{font:700 max(var(--g-min),.62em)/1 var(--g-font);letter-spacing:0;text-transform:none;opacity:.95;margin-left:.8em}
.ui-btn.ui-main{font-size:23t;min-height:62u;min-width:230u;padding:0 34u}
.ui-btn.ui-minor{font-size:15t;min-height:42u;padding:0 16u}
.ui-btn:active{transform:scale(.96)}
.ui-btn.ui-off{opacity:.42}
.ui-short .ui-btn.ui-main{min-height:52u;font-size:20t;min-width:200u}
.ui-short .ui-btn.ui-minor{min-height:38u}

/* ---- panels ---- */
.ui-panel{position:relative;display:flex;flex-direction:column;max-width:100%;max-height:100%;min-height:0;width:560u;background:var(--g-paper);color:var(--g-ink);border-radius:calc(var(--g-round)*1.3);animation:ui-rise .28s var(--spring) both}
.ui-panel>header{display:flex;align-items:center;gap:14u;padding:20u 26u 8u;flex:none}
.ui-panel>header h2{flex:1}
:where(.ui-root) h2{margin:0;font:var(--head,400) 38t/1.05 var(--g-title);letter-spacing:var(--ht,0);text-transform:var(--hc,none);text-wrap:balance}
.ui-panel>.ui-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:8u 26u 30u;scrollbar-width:none;font-size:17t;line-height:1.45}
.ui-panel>.ui-body::-webkit-scrollbar{display:none}
.ui-panel>.ui-body{-webkit-mask-image:linear-gradient(#000 calc(100% - 26u),transparent);mask-image:linear-gradient(#000 calc(100% - 26u),transparent)}
.ui-panel>footer{display:flex;flex-wrap:wrap;gap:10u;justify-content:center;padding:4u 24u 22u;flex:none}
.ui-x{position:relative;width:42u;height:42u;border-radius:50%;display:grid;place-items:center;font-size:17u;flex:none;transition:background-color .14s,transform .16s}
/* However small a part of a divided screen is, a thumb finds the way out of it. */.ui-root[data-hand=touch] .ui-x::after{content:'';position:absolute;inset:min(0px,(42u - 44px)/2)}.ui-root[data-hand=touch] .ui-part .ui-backbtn{min-height:40px}
.ui-x.ui-on,.ui-x:hover{background:var(--g-accent)!important;color:var(--g-accent-ink)!important}
.ui-root[data-hand=touch] .ui-x.ui-on{background:none!important;color:inherit!important}
.ui-short .ui-panel>.ui-txt{padding:0 20u 4u;font-size:15t}.ui-short .ui-tabs{padding:0 20u 6u}.ui-short .ui-panel>header{padding:12u 20u 4u}.ui-short .ui-panel>.ui-body{padding:4u 20u 26u}.ui-short .ui-panel>footer{padding:2u 18u 14u}:where(.ui-short) h2{font-size:24t}

/* ---- rows: the settings, the pause menu, a game's own screens ---- */
.ui-group{font:700 13t/1 var(--g-font);letter-spacing:.08em;text-transform:uppercase;opacity:.62;margin:16u 12u 4u}
.ui-group:first-child{margin-top:2u}
.ui-row{position:relative;display:flex;align-items:center;gap:12u;min-height:48u;padding:3u 12u;border-radius:var(--g-round);transition:background-color .12s,color .12s;cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent}
.ui-row>.ui-ic{font-size:20u;width:26u;opacity:.85}
.ui-row>b{flex:1;font-weight:inherit}
.ui-row small{display:block;font-size:13t;line-height:1.25;opacity:.7}.ui-row small em,.ui-row.ui-on em{color:inherit;font-weight:800}
.ui-row.ui-on{background:var(--g-accent);color:var(--g-accent-ink)}
/* What cannot be used is pale, and why stands there in full. */
.ui-row.ui-off>*{opacity:.45}.ui-row.ui-off>b{opacity:1}.ui-row.ui-off>b>small{opacity:.9}.ui-row.ui-off{cursor:default}.ui-row.ui-off>b:not(:has(small)){opacity:.5}
.ui-slide{display:flex;align-items:center;gap:10u;flex:none}.ui-value{min-width:var(--vw,0);text-align:right;font-weight:700;white-space:nowrap}
/* Up and down belongs to the list, sideways to the slider. */
.ui-pips{position:relative;display:flex;gap:4u;align-items:center;padding:12u 0;touch-action:pan-y;cursor:ew-resize}
.ui-norm{position:absolute;bottom:4u;left:calc(var(--pl,0px) + var(--at)*(100% - var(--pl,0px)));width:5u;height:5u;margin-left:-2.5u;border-radius:50%;background:currentColor;opacity:.75}
/* Themes give them their shape: --w how wide, --grow 0 where they must not be stretched. */
.ui-pips i{width:calc(var(--w,11u)*var(--pips,1));height:20u;border-radius:3u;background:currentColor;opacity:.22;transition:opacity .1s,transform .16s var(--spring)}
.ui-pips i.ui-y{opacity:1}.ui-short .ui-twin{--pips:.8}.ui-short .ui-twin .ui-pips{gap:2.5u}
.ui-row>.ui-k{display:flex;flex:none;align-items:center;gap:6u;white-space:nowrap}
.ui-pick{display:inline-flex;align-items:center;gap:4u;min-width:150u;justify-content:space-between}
.ui-pick>span{flex:1;text-align:center;font-weight:700}
.ui-pick>span .ui-ic{font-size:.85em;margin-right:5u}.ui-pick>span small{font-weight:500;margin-top:2u}.ui-pick.ui-shut>span{opacity:.75}
.ui-pick>button{width:34u;height:38u;display:grid;place-items:center;font-size:15u;opacity:.75}
.ui-pick>button:hover{opacity:1}.ui-pick.ui-one>button{visibility:hidden}
.ui-switch{display:flex;align-items:center;gap:10u;flex:none;font-weight:700}.ui-switch>i{position:relative;width:44u;height:24u;border-radius:99u;box-shadow:inset 0 0 0 2u currentColor;opacity:.55;transition:opacity .14s}.ui-switch>i::after{content:'';position:absolute;left:5u;top:5u;width:14u;height:14u;border-radius:50%;background:currentColor;transition:transform .18s var(--spring)}
.ui-switch.ui-y>i{opacity:1;background:currentColor}.ui-switch.ui-y>i::after{transform:translateX(20u);background:var(--g-paper)}.ui-row.ui-on .ui-switch.ui-y>i::after{background:var(--g-accent)}
/* What has been changed can be put back: the button stands where the icon was, so that nothing moves under a finger. */
.ui-undo{position:absolute;left:3u;top:0;bottom:0;margin:auto 0;width:44u;height:44u;display:grid;place-items:center;font-size:18u;border-radius:50%;z-index:1}.ui-undo:hover{background:rgba(128,128,128,.25)}.ui-row:not(.ui-changed)>.ui-undo{display:none}.ui-row.ui-changed>.ui-ic{visibility:hidden}.ui-row.ui-changed>b{font-weight:800}
.ui-prose{padding:7u 12u;line-height:1.45}.ui-prose>b{display:block;font-size:18t;margin-bottom:2u}.ui-prose>b:only-child{margin:0}
.ui-panel>.ui-txt{padding:0 26u 8u;font-size:16t;line-height:1.35;opacity:.85}.ui-panel>.ui-txt+.ui-tabs{padding-top:2u}
.ui-tabkey{display:flex;flex:none;align-items:center;font-size:15t;opacity:.8}.ui-root:is([data-hand=mouse],[data-hand=touch]) .ui-tabkey{display:none}
.ui-tabs{display:flex;flex:none;gap:6u;padding:2u 26u 10u}.ui-tabline{display:flex;flex:0 1 auto;min-width:0;gap:6u;overflow-x:auto;overscroll-behavior:contain;scrollbar-width:none}.ui-tabline::-webkit-scrollbar{display:none}
.ui-tab{position:relative;flex:none;min-height:40u;padding:0 16u;border-radius:var(--g-round);font:var(--btn,700) 16t/1 var(--g-font);opacity:.7;transition:background-color .12s,color .12s,opacity .12s}.ui-tab.ui-sel{opacity:1}.ui-tab.ui-sel::after{content:'';position:absolute;left:14u;right:14u;bottom:3u;height:3.5u;border-radius:2u;background:var(--g-mark)}.ui-tab.ui-on::after{background:currentColor}.ui-tab.ui-on{opacity:1;background:var(--g-accent);color:var(--g-accent-ink)}
/* Two columns where one would run off the screen. */
.ui-panel.ui-broad{width:940u}.ui-body.ui-twin{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 26u;align-items:start}
.ui-row.ui-two{flex-wrap:wrap;row-gap:0}.ui-row.ui-two>b{flex:1 0 calc(100% - 44u);max-width:100%;overflow-wrap:anywhere}.ui-row.ui-two>:is(.ui-pick,.ui-switch,.ui-slide,.ui-k),.ui-row.ui-two .ui-value{margin-left:auto}.ui-section+.ui-section{margin-top:12u}.ui-section>.ui-group{margin-top:2u}
.ui-stack.ui-twin{display:grid;grid-template-columns:1fr 1fr;gap:8u 12u}.ui-pausescreen>.ui-stack.ui-twin>:is(.ui-main,.ui-prose){grid-column:1/-1}
.ui-stack>.ui-prose{color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;font-weight:600;--em:var(--g-hot)}.ui-stack>.ui-row{background:var(--g-paper);color:var(--g-ink)}.ui-stack>.ui-row.ui-on{background:var(--g-accent);color:var(--g-accent-ink)}
/* Beside the scene, which moves over; upright it stands below. */
.ui-at-left{align-items:flex-start}.ui-at-right{align-items:flex-end}:is(.ui-at-left,.ui-at-right)>.ui-panel{width:min(480u,46vw)}.ui-tall :is(.ui-at-left,.ui-at-right){align-items:center;justify-content:flex-end}.ui-tall :is(.ui-at-left,.ui-at-right)>.ui-panel{width:100%;max-height:56%}
.ui-dev>.ui-panel{width:min(452u,48vw)}.ui-dev .ui-row{min-height:43u}.ui-dev .ui-pips{--pips:.8}.ui-tall .ui-dev>.ui-panel{width:100%;max-height:52%}
.ui-copy{display:block;width:100%;margin-top:10u;padding:12u;box-sizing:border-box;resize:none;border:0;border-radius:var(--g-round);background:rgba(128,128,128,.16);color:inherit;font:500 13t/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre;overflow:auto;outline:none}
/* What a picture costs: one strip above all else, and everything at the top makes room for it. */
.ui-meter{position:absolute;left:0;right:0;top:0;z-index:7;display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 2px) calc(env(safe-area-inset-right,0px) + 10px) 2px calc(env(safe-area-inset-left,0px) + 10px);background:#0c0f16;color:#dbe4f3;font:600 12px/17px ui-monospace,Menlo,Consolas,monospace;letter-spacing:0}
.ui-meter canvas{flex:none;width:90px;height:18px}.ui-meter>div{display:flex;flex-wrap:wrap;gap:0 14px}.ui-meter .ui-bad{color:#ff9a8c}
.ui-bared>:not(canvas):not(.ui-root):not(#geco-load),.ui-bared>.ui-root>:not(.ui-screen):not(.ui-turn):not(.ui-meter):not(.ui-wipe){visibility:hidden!important}
.ui-screen.ui-fly{justify-content:flex-end;touch-action:none;cursor:grab}.ui-fly>.ui-flyhint{pointer-events:auto;cursor:pointer;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4u 7u;max-width:94%;padding:9u 18u;border-radius:var(--g-round);background:var(--g-paper);color:var(--g-ink);font-size:15t;text-align:center}
.ui-uncounted{opacity:.8;font-size:15t}
.ui-tall .ui-pick{min-width:128u}.ui-tall .ui-row{gap:9u}.ui-tall .ui-row>b{line-height:1.12}
/* Upright a slider has a line of its own, as wide as the panel. */
.ui-tall .ui-row.ui-slides{flex-wrap:wrap;gap:0 9u;padding-top:8u}.ui-tall .ui-slides>.ui-slide{display:contents}.ui-tall .ui-slides .ui-value{order:1;margin-left:auto}.ui-tall .ui-slides .ui-pips{order:2;flex:1 0 100%;padding:7u 0 9u}.ui-tall .ui-slides>.ui-ic~.ui-slide .ui-pips{padding-left:35u;--pl:35u}.ui-tall .ui-norm{bottom:1.5u}.ui-tall .ui-slides .ui-pips{justify-content:space-between}.ui-tall .ui-slides .ui-pips i{flex:var(--grow,1) 1 auto}.ui-tall .ui-slides>.ui-undo{bottom:auto}
.ui-how-lead{display:flex;gap:14u;align-items:center;padding:12u 18u;margin:0 0 6u;border-radius:var(--g-round);background:var(--g-accent);color:var(--g-accent-ink);--em:var(--g-accent-ink)}.ui-how-lead p{font-size:21t;line-height:1.3;font-weight:600;text-wrap:balance}.ui-how-lead em{text-decoration:underline;text-decoration-thickness:.09em;text-underline-offset:.16em}.ui-how-lead>.ui-ic{font-size:30u}
.ui-how-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(188u,1fr));gap:11u}
.ui-how-card{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:3u;padding:9u 9u 11u;border-radius:var(--g-round);background:rgba(128,128,128,.13)}
.ui-how-card>.ui-k{display:flex;align-items:center;justify-content:center;min-height:44u;font-size:26t}.ui-how-card>.ui-k .geco-glyph{margin:0}.ui-how-card>b{font-size:18t;line-height:1.15}.ui-how-card>small{font-size:15t;line-height:1.3;opacity:.85;text-wrap:balance}.ui-how-card small .geco-glyph{font-size:.85em}
.ui-how-card>.ui-art{position:relative;display:grid;place-items:center;width:100%;height:136u;border-radius:calc(var(--g-round)*.7);background:var(--g-stage);overflow:hidden;font-size:62u;--c:var(--g-accent)}.ui-how-card>.ui-art img,.ui-how-card>.ui-art canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.ui-how-card>.ui-art.ui-stage img{transform:scale(1.1) translateY(-8%)}
.ui-posed .ui-how-card>.ui-k{margin-top:-26u;position:relative;z-index:2;min-height:40u;filter:drop-shadow(0 2u 5u rgba(0,0,0,.4))}
.ui-flat .ui-how-card{flex-direction:row;flex-wrap:wrap;text-align:left;justify-content:flex-start;padding:9u 14u;gap:3u 14u;min-height:64u}.ui-flat .ui-how-card>.ui-k{min-width:62u;font-size:29t}.ui-flat .ui-how-card>b{flex:1}.ui-flat .ui-how-card>small{flex:1 0 100%;padding-bottom:3u;text-wrap:pretty}.ui-flat .ui-how-card>small.ui-brief{flex:0 1 auto;padding:0}.ui-how-cards.ui-flat{grid-template-columns:repeat(auto-fill,minmax(236u,1fr))}
.ui-things .ui-how-card>.ui-art{width:66u;height:66u;border-radius:50%;background:var(--c);color:#fff;font-size:36u;margin-bottom:3u}.ui-things .ui-how-card>.ui-art svg{filter:drop-shadow(0 2u 3u rgba(0,0,0,.35))}.ui-things .ui-photo{background:var(--g-stage)}.ui-things .ui-photo img,.ui-things .ui-photo canvas{object-fit:cover}.ui-how-cards.ui-things{grid-template-columns:repeat(auto-fill,minmax(148u,1fr))}
.ui-how-tips{display:grid;grid-template-columns:repeat(auto-fit,minmax(340u,1fr));gap:7u 22u}.ui-how-tips p{position:relative;padding-left:22u;font-size:17t;line-height:1.4}.ui-how-tips p::before{content:'';position:absolute;left:4u;top:.5em;width:9u;height:9u;border-radius:50%;background:var(--g-mark)}
.ui-phone .ui-how-tight .ui-how-card>.ui-art{height:70u}.ui-phone .ui-how-tight .ui-how-lead{padding:5u 12u}
.ui-how-parts.ui-cols{display:grid;gap:0 18u;align-items:start}.ui-how-parts.ui-below>.ui-how-part:nth-child(3){grid-column:1/-1}.ui-how-parts.ui-cols:not(.ui-below) .ui-how-tips{grid-template-columns:1fr}.ui-how-parts.ui-cols .ui-group{margin-top:10u}.ui-how-parts.ui-cols .ui-how-cards.ui-flat{grid-template-columns:repeat(auto-fill,minmax(150u,1fr))}
.ui-how-parts.ui-cols .ui-how-cards.ui-things{grid-template-columns:repeat(auto-fill,minmax(104u,1fr))}.ui-how-parts.ui-rows .ui-how-cards.ui-things{grid-template-columns:repeat(auto-fill,minmax(205u,1fr))}.ui-rows .ui-things .ui-how-card{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto 1fr;gap:1u 11u;justify-items:start;text-align:left;padding:8u 11u 9u 9u}.ui-rows .ui-things .ui-how-card>.ui-art{grid-row:1/3;margin:0}.ui-rows .ui-things .ui-how-card>b{align-self:center}.ui-rows .ui-things .ui-how-card>b:last-child{grid-row:1/3}.ui-rows .ui-things .ui-how-card>small{text-wrap:pretty}
.ui-how-tight .ui-how-lead{padding:8u 14u}.ui-how-tight .ui-how-cards{gap:7u}.ui-how-tight .ui-how-card>.ui-art{height:84u}.ui-how-tight .ui-things .ui-how-card>.ui-art{width:50u;height:50u;font-size:28u}.ui-how-wide{max-width:96vw!important;width:96vw!important}
.ui-phone .ui-how-cards{gap:8u;grid-template-columns:repeat(auto-fill,minmax(146u,1fr))}.ui-phone .ui-how-cards.ui-flat{grid-template-columns:repeat(auto-fill,minmax(172u,1fr))}.ui-phone .ui-how-cards.ui-things{grid-template-columns:repeat(auto-fill,minmax(100u,1fr))}.ui-phone .ui-cols .ui-how-cards.ui-flat{grid-template-columns:repeat(auto-fill,minmax(136u,1fr))}.ui-phone .ui-rows .ui-how-cards.ui-things{grid-template-columns:repeat(auto-fill,minmax(190u,1fr))}.ui-phone .ui-how-card>.ui-art{height:92u}.ui-phone .ui-things .ui-how-card>.ui-art{width:54u;height:54u;font-size:30u}.ui-phone .ui-how-lead p{font-size:17t}.ui-phone .ui-how-lead{padding:9u 13u}.ui-phone .ui-how-card>b{font-size:16t}.ui-phone .ui-how-card>small{font-size:13t}.ui-phone .ui-how-tips{grid-template-columns:repeat(auto-fit,minmax(250u,1fr))}.ui-phone .ui-how-tips p{font-size:15t}
.ui-credits p{margin:0 0 7u;font-size:14t;line-height:1.35}.ui-credits b{font-size:15t}
.ui-credits h3{margin:16u 0 6u;font:700 13t/1 var(--g-font);letter-spacing:.08em;text-transform:uppercase;opacity:.62}

/* ---- key caps and pad buttons ---- */
.ui-key{display:inline-flex;align-items:center;justify-content:center;min-width:27u;height:27u;padding:0 7u;border-radius:6u;background:#f5f6f8;color:#20242c;font:700 13t/1 var(--g-font);text-shadow:none;letter-spacing:0;text-transform:none;box-shadow:0 2.5u 0 #a9afba,0 3u 5u rgba(0,0,0,.35);white-space:nowrap;vertical-align:middle;margin-bottom:2.5u}
.ui-key .ui-ic{font-size:16u}
.ui-key.ui-pad{border-radius:50%;min-width:28u;width:28u;height:28u;padding:0;background:#262a33;color:#fff;box-shadow:inset 0 0 0 1.5u rgba(255,255,255,.25),0 2u 5u rgba(0,0,0,.4);margin-bottom:0}
.ui-key.ui-wide{border-radius:9u;width:auto;padding:0 8u}
.ui-key.ui-a{background:#3aa655}.ui-key.ui-b{background:#d1383d}.ui-key.geco-x{background:#2f74d0}.ui-key.ui-y{background:#e0a21c;color:#241a04}

/* ---- cards: modes, levels, shops, characters ---- */
.ui-pickscreen{justify-content:center;gap:14u}.ui-say{display:contents}
.ui-pickscreen>h2{color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;font-size:48t;position:relative}
.ui-pickscreen>.ui-txt{color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;position:relative;max-width:44em;font-weight:600}
.ui-phone .ui-pickscreen>h2{font-size:36t}.ui-short .ui-pickscreen>h2{font-size:27t}.ui-short .ui-pickscreen{gap:8u}
.ui-purse{position:absolute;right:var(--g-right);top:var(--g-top);display:flex;gap:7u;align-items:center;color:var(--g-hud);text-shadow:var(--g-lift);font:800 24t/1 var(--g-font)}
.ui-purse .ui-ic{color:var(--g-warn)}
.ui-tall .ui-purse,.ui-live .ui-purse,.ui-part .ui-purse{position:relative;right:auto;top:auto}
.ui-cards{position:relative;width:var(--bw,auto);display:flex;flex-wrap:wrap;gap:14u;justify-content:center;max-width:100%;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none;padding:12u}
.ui-cards::-webkit-scrollbar{display:none}
/* menu.ts finds out how wide the cards can be, so that they fill the screen: --cw. */
.ui-card{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;flex:none;width:calc(var(--u)*var(--cw,176));padding:16u 14u 14u;gap:6u;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);transition:transform .2s var(--spring),box-shadow .18s,background-color .14s,color .14s;animation:ui-rise .3s var(--spring) both;animation-delay:calc(var(--i,0)*35ms)}
.ui-card>.ui-pic{position:relative;width:100%;height:calc(var(--u)*var(--cw,176)*var(--pk,.6));display:grid;place-items:center;font-size:calc(var(--u)*var(--cw,176)*var(--pk,.6)*.56);margin-bottom:2u;border-radius:calc(var(--g-round)*.6);overflow:hidden}
.ui-card>.ui-pic canvas,.ui-card>.ui-pic img{width:100%;height:100%;object-fit:contain;display:block}
.ui-card>.ui-pic.ui-photo canvas,.ui-card>.ui-pic.ui-photo img{object-fit:cover}.ui-card>.ui-pic.ui-live{background:var(--g-stage)}.ui-card>.ui-pic.ui-body{height:calc(var(--u)*var(--cw,176)*var(--pk,.6)*1.5)}
.ui-say>b{font:var(--card,700) 20t/1.15 var(--g-font)}.ui-cards.ui-big .ui-say>b{font-size:25t}.ui-cards.ui-big .ui-say>p{font-size:17t}.ui-cards.ui-big .ui-card{padding:18u 18u 18u;gap:8u}
.ui-say>b small{display:inline-block;white-space:nowrap;font-weight:600;font-size:.78em;opacity:.7}.ui-cards.ui-level .ui-say>b small{display:block;margin-top:2u}.ui-say>.ui-best{font:700 14t/1.1 var(--g-font);color:var(--g-strong)}.ui-card.ui-on .ui-best{color:inherit}
.ui-facts{align-self:stretch;margin:auto 0 0;padding-top:4u;font-size:14t;line-height:1.2}.ui-facts div{display:flex;justify-content:space-between;gap:8u;padding:3.5u 2u;box-shadow:inset 0 1u 0 rgba(128,128,128,.3)}.ui-facts dt{opacity:.72;text-align:left}.ui-facts dd{margin:0;font-weight:800;white-space:nowrap}
.ui-say>p{font-size:15t;line-height:1.3;opacity:.82}
.ui-card .ui-cost{display:inline-flex;align-items:center;gap:5u;font-weight:800;margin-top:auto;padding-top:4u}
.ui-card .ui-cost .ui-ic{color:var(--g-warn)}.ui-card .ui-cost.ui-dear .ui-ic{color:inherit}
.ui-card .ui-cost.ui-dear{color:var(--g-dear)}
.ui-card .ui-rank{display:flex;gap:3u;font-size:19u;color:var(--g-warn)}.ui-card .ui-rank .ui-no{opacity:.25;color:inherit}
.ui-root .geco-stats{width:100%;display:grid;gap:4u;font-size:14t;text-align:left}
.ui-root .geco-stats div{display:grid;grid-template-columns:5.6em 1fr;gap:7u;align-items:center}
.ui-root .geco-stats i{display:block;height:7u;border-radius:9u;background:currentColor;opacity:.16;grid-area:1/2}
.ui-root .geco-stats u{display:block;height:7u;border-radius:9u;background:var(--g-fill);grid-area:1/2;width:calc(var(--v)*100%)}
.ui-card.ui-on{transform:translateY(-5u) scale(1.03)}
.ui-card.ui-off>.ui-pic,.ui-card.ui-off>.ui-num,.ui-card.ui-off>.ui-say>*{opacity:.5}.ui-card.ui-off .ui-why,.ui-card.ui-off .ui-cost{opacity:1!important}
.ui-card .ui-bolt{position:absolute;right:9u;top:9u;font-size:20u;opacity:1!important}
.ui-card.ui-worn{outline:2.5u solid var(--g-good);outline-offset:-2.5u}.ui-card.ui-worn .ui-bolt{color:var(--g-good)}
.ui-cards.ui-level .ui-num{font:400 calc(var(--u)*clamp(44,var(--cw,124)*.42,92))/1.05 var(--g-title)}.ui-cards.ui-level .ui-card{padding:14u 12u;justify-content:center;min-height:calc(var(--u)*min(var(--cw,124),190)*.95)}
.ui-short .ui-card,.ui-short .ui-cards.ui-level .ui-card{padding:10u 10u;gap:3u;min-height:0}.ui-short .ui-card>.ui-pic{height:74u;font-size:44u}.ui-short .ui-card>.ui-pic.ui-body{height:118u}.ui-short .ui-cards.ui-big .ui-say>b{font-size:20t}.ui-short .ui-cards.ui-big .ui-say>p{font-size:15t}.ui-short .ui-cards.ui-big .ui-card{padding:10u}
.ui-cards.geco-strip{flex-wrap:nowrap;justify-content:safe center;overflow-x:auto;overflow-y:hidden;touch-action:pan-x;max-width:none;margin:0 calc(var(--g-right)*-1) 0 calc(var(--g-left)*-1);padding:12u var(--g-right) 12u var(--g-left);width:calc(100% + var(--g-left) + var(--g-right));flex:none}
/* Levels that only have a number. */
.ui-cards.ui-grid{gap:10u}.ui-cards.ui-grid .ui-card{min-height:calc(var(--u)*var(--cw,92)*.86);padding:10u 6u;justify-content:center;gap:5u}.ui-cards.ui-grid .ui-num{font-size:calc(var(--u)*var(--cw,92)*.42)}.ui-cards.ui-grid .ui-rank{font-size:calc(var(--u)*clamp(14,var(--cw,92)*.17,24))}
.ui-short .ui-cards.ui-grid{padding:8u}.ui-short .ui-cards.ui-grid .ui-card{min-height:66u;padding:6u 4u}.ui-short .ui-cards.ui-grid .ui-num{font-size:30t}.ui-cards.ui-grid .ui-bolt{right:7u;top:7u;font-size:17u}.ui-short .ui-cards.ui-grid .ui-bolt{right:4u;top:4u;font-size:14u}
.ui-tall .ui-pickscreen{padding-top:calc(var(--g-top) + 14u)}.ui-tall .ui-pickscreen>.ui-hints,.ui-lobby>.ui-hints{display:none}
.ui-tall .ui-cards{align-content:flex-start}
.ui-cards.ui-tight{gap:10u;--pk:.44}.ui-cards.ui-tight .ui-card{padding:11u 10u}
.ui-cards.ui-roomy{--pk:.82}.ui-cards.ui-roomy.ui-big{--pk:.7}
.ui-cards.ui-over{padding-bottom:34u;-webkit-mask-image:linear-gradient(#000 calc(100% - 34u),transparent);mask-image:linear-gradient(#000 calc(100% - 34u),transparent)}
.ui-stack{display:flex;flex-direction:column;align-items:stretch;gap:9u;min-width:min(280u,100%);max-width:100%}
.ui-stack .ui-btn{justify-content:center}
.ui-slim{width:auto;padding:0;max-width:100%}.ui-root .ui-slim>.ui-body{padding:18u;-webkit-mask-image:linear-gradient(#000 calc(100% - 16u),transparent);mask-image:linear-gradient(#000 calc(100% - 16u),transparent)}
.ui-btn.ui-backbtn{position:relative;min-width:0;justify-content:center;padding:0 20u}
.ui-pausescreen{gap:22u}.ui-pausescreen>.ui-txt{position:relative;color:var(--g-hud);font-weight:700}
.ui-pausescreen>.ui-stack,.ui-headline{position:relative}
.ui-pausescreen>.ui-headline{padding-bottom:6u}
.ui-short .ui-pausescreen{gap:10u}.ui-short .ui-stack{gap:5u}
.ui-screen.ui-under>*:not(.ui-veil):not(.ui-scrim):not(.ui-frame):not(.ui-motes){opacity:0!important;pointer-events:none}
.ui-screen.ui-under{pointer-events:none}
/* Paused: what a game has put on the screen by itself is away, like the display. */
.ui-root.geco-paused>:not(.ui-hud,.ui-talk,.ui-screen,.ui-wipe,.ui-turn,.ui-cut,.ui-inside),.ui-paused>[class]:not(canvas,.ui-root,.geco-lost,.ui-inside,[class^=ui-net]),.geco-paused>:is(.ui-screen,.ui-talk):has(~.ui-pausescreen),.geco-paused>.ui-hud>:is(.ui-banner,.ui-alarm,.ui-toasts){visibility:hidden!important}
.ui-foot{position:relative;display:flex;justify-content:center}

/* ---- players choosing side by side ---- */
.ui-lobby{gap:12u}.ui-lobby>h2{font-size:42t}.ui-lobby>h2,.ui-lobby>.ui-rules,.ui-lobby>.ui-strip-faces{flex:none}
.ui-seats{position:relative;display:flex;gap:13u;justify-content:center;align-items:stretch;width:min(100%,950u);flex:0 1 auto;min-height:0;padding:7u 4u 4u}
.ui-seat{position:relative;display:flex;flex-direction:column;align-items:center;gap:7u;flex:1 1 0;min-width:0;max-width:320u;min-height:0;padding:12u 11u 10u;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);box-shadow:inset 0 6u 0 var(--c);transition:transform .2s var(--spring),box-shadow .2s;text-align:center;cursor:pointer}
.ui-seat>*{flex:none}
.ui-seat>b{position:absolute;z-index:2;left:8u;top:2u;max-width:calc(100% - 16u);white-space:nowrap;font:800 16t/1.1 var(--g-font);color:var(--ct,var(--c));display:flex;align-items:center;gap:7u;padding:5u 11u;border-radius:99u;background:var(--g-paper);box-shadow:0 2u 8u rgba(0,0,0,.18)}.ui-seat>b .ui-off{width:24u;height:24u;margin:-2u -6u -2u 0;border-radius:50%;display:grid;place-items:center;font-size:11u;background:rgba(128,128,128,.22);color:var(--g-ink)}
.ui-seat button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;-webkit-appearance:none;appearance:none;touch-action:manipulation}
.ui-seat>.ui-pic{position:relative;width:100%;flex:1 1 260u;min-height:70u;display:grid;place-items:center;font-size:78u;border-radius:calc(var(--g-round)*.6);overflow:hidden;background:var(--g-stage)}
.ui-seat>.ui-pic canvas,.ui-seat>.ui-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block}
/* Creatures bring some air along in their pictures. */
.ui-seat>.ui-stage img{transform:scale(1.12);transform-origin:50% 100%}
/* A stage: light from above in the player's colour, and the ground they stand on. */
.ui-stage::before,.ui-stage::after{content:'';position:absolute;inset:0;z-index:1;pointer-events:none}
.ui-stage::before{background:radial-gradient(ellipse 46% 9% at 50% 88%,var(--c),transparent 72%),linear-gradient(0deg,var(--c),transparent 46%);mix-blend-mode:multiply;opacity:.5}
.ui-stage::after{background:radial-gradient(ellipse 60% 78% at 50% 0,rgba(255,255,255,.5),transparent 72%);mix-blend-mode:soft-light}
.ui-seat>.geco-pick{display:flex;align-items:center;justify-content:space-between;gap:4u;width:100%;font:var(--card,700) 21t/1.1 var(--g-font);min-height:38u;border-radius:var(--g-round)}.ui-seat>.geco-pick>span{flex:1;min-width:0}
.ui-seat>.geco-pick button{width:40u;height:40u;display:grid;place-items:center;font-size:18u;border-radius:50%}.ui-seat>.geco-pick button:hover{background:rgba(128,128,128,.2)}
.ui-seat>p{font-size:15t;line-height:1.25;text-wrap:balance;opacity:.85}.ui-seat>.ui-why{opacity:1;font-weight:700}.ui-seat.ui-shut>.ui-pic{opacity:.45}.ui-seat .geco-pick .ui-ic{margin-right:4u;vertical-align:-.1em}
.ui-seat .geco-pick.ui-lit{background:var(--g-accent);color:var(--g-accent-ink)}
.ui-seat .geco-stats{padding:0 4u}
/* side by side everything lies on the same lines: what one card says more than the others is left free in all of them */
.ui-seat>p.ui-none{visibility:hidden}.ui-seat>p:not(.ui-why){min-height:2.5em}
.ui-seat>.ui-pic{flex-shrink:99}.ui-seat .ui-tail{min-height:2.3em;font-size:14t;display:flex;gap:6u;align-items:center;justify-content:center;opacity:.85}.ui-seat .ui-tail .geco-glyph,.ui-seat .ui-tail .geco-key,.ui-seat .ui-tail .geco-pad{font-size:13t;flex:none}.ui-seat .ui-tail:empty{display:none}
.ui-seat.ui-empty{flex-grow:.82}.ui-seat.ui-cpu>b{font-size:14t}.ui-seat.ui-empty{background:rgba(var(--g-shade),.42);color:var(--g-hud);box-shadow:inset 0 0 0 2.5u rgba(255,255,255,.28);justify-content:center}.ui-seat.ui-empty>b{position:static;color:inherit;background:none;box-shadow:none}.ui-seat.ui-empty>.ui-pic{background:none;opacity:.6;flex-basis:120u}.ui-seat.ui-empty .ui-tail{opacity:1;font-weight:700}
.ui-tight .ui-seat>p:not(.ui-why){display:none}.ui-tight .ui-seat .ui-tail{min-height:1.8em}
.ui-seat.ui-eye{outline:3u solid var(--g-accent);outline-offset:2u}
.ui-seat.ui-ready{box-shadow:inset 0 6u 0 var(--c),0 0 0 4u var(--c);transform:translateY(-4u)}.ui-seat.ui-ready .ui-tail{opacity:1;font-weight:800;font-size:18t;color:var(--g-fine)}
.ui-lots .ui-seat{padding:12u 6u 8u}.ui-lots .ui-seat>p,.ui-lots .ui-seat .geco-stats{display:none}.ui-lots .ui-seat>.geco-pick{font-size:15t;gap:0;padding:0 1u}.ui-lots .ui-seat>.geco-pick button{width:20u;font-size:14u}.ui-lots .ui-seat>.geco-pick>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ui-lots .ui-seat>.ui-pic{flex-basis:170u}.ui-lots .ui-seat .ui-tail{height:2em;white-space:nowrap;gap:4u}.ui-short .ui-lots .ui-seat>.geco-pick button,.ui-tall .ui-lots .ui-seat>.geco-pick button{display:none}.ui-short .ui-lots .ui-seat .ui-tail,.ui-tall .ui-lots .ui-seat .ui-tail{font-size:11t}.ui-short .ui-lots .ui-seat .ui-tail>.ui-ic,.ui-tall .ui-lots .ui-seat .ui-tail>.ui-ic{display:none}
.ui-lobby.ui-bare .ui-seat>.ui-pic{flex-basis:120u}
.ui-solo .ui-seat{flex:0 1 380u;max-width:none}.ui-solo .ui-seat>.ui-pic{flex-basis:280u}.ui-solo .ui-seat>b{display:none!important}.ui-solo .ui-seat>.geco-pick{font-size:27t}.ui-solo .ui-seat>p{font-size:17t}.ui-solo .ui-side{flex:0 1 480u;min-width:0;display:flex;align-items:center}
.ui-strip-faces{position:relative;display:flex;flex-wrap:wrap;gap:9u;justify-content:center;max-width:min(100%,950u);padding:7u 12u;max-height:150u;overflow:auto;scrollbar-width:none}.ui-strip-faces::-webkit-scrollbar{display:none}
.ui-mug{position:relative;width:var(--mug,62u);height:var(--mug,62u);flex:none;border:0;padding:0;background:none;border-radius:calc(var(--g-round)*.7 + 4u);cursor:pointer;-webkit-appearance:none;appearance:none;font:inherit;color:var(--g-ink);transition:transform .16s var(--spring);touch-action:manipulation}
.ui-mug .ui-face{width:100%;height:100%;border-radius:inherit;background:var(--g-stage);color:var(--g-ink);font-size:calc(var(--mug,62u)*.44);box-shadow:0 0 0 2.5u var(--g-paper),0 3u 9u rgba(0,0,0,.35)}.ui-mug .ui-face>span{text-shadow:none;font-size:.7em}
.ui-mug.ui-has .ui-face{box-shadow:0 0 0 4u var(--c),0 3u 9u rgba(0,0,0,.35)}.ui-mug.ui-lit{transform:translateY(-3u) scale(1.12);z-index:1}.ui-mug.ui-lit .ui-face{box-shadow:0 0 0 3u #fff,0 0 0 7u var(--c,var(--g-accent)),0 5u 14u rgba(0,0,0,.45)}.ui-mug.ui-shut .ui-face{opacity:.5}
.ui-words .ui-mug{width:auto;height:44u}.ui-words .ui-mug .ui-face{font-size:17t;padding:0 18u;font-weight:700}.ui-words .ui-mug .ui-face>span{font-size:1em}
.ui-mug .ui-bolt{position:absolute;right:3u;top:3u;font-size:16u;color:#fff;filter:drop-shadow(0 0 2u #000)}.ui-mug>i{position:absolute;left:0;right:0;bottom:-5u;display:flex;justify-content:center;gap:3u}.ui-mug>i u{width:11u;height:11u;border-radius:50%;box-shadow:0 0 0 2u #fff}.ui-mug>i u:first-child:last-child{display:none}
.ui-solo .ui-strip-faces{gap:15u;max-height:100%;padding:16u}
.ui-rules{position:relative;display:flex;gap:12u;align-items:stretch;justify-content:center;max-width:100%}.ui-rules .ui-pills{display:flex;gap:9u;min-width:0;justify-content:center}.ui-rules .ui-btn.ui-main{min-width:170u;min-height:58u}.ui-rules .ui-backbtn{min-height:58u}.ui-btn.ui-dim:not(.ui-on){opacity:.7}
.ui-row.ui-pill{flex-direction:column;align-items:stretch;justify-content:center;gap:0;flex:0 1 auto;min-width:138u;min-height:58u;padding:5u 8u 3u;background:var(--g-paper);color:var(--g-ink);text-align:center}.ui-row.ui-pill>b{flex:none;font-size:14t;line-height:1.1;opacity:.75;font-weight:600;white-space:nowrap}.ui-row.ui-pill .ui-pick{min-width:0;width:100%}.ui-row.ui-pill .ui-pick>span{font-size:18t;line-height:1.1;white-space:nowrap}.ui-row.ui-pill .ui-pick>button{width:30u;height:30u}.ui-row.ui-pill.ui-on{background:var(--g-accent);color:var(--g-accent-ink)}.ui-row.ui-pill .ui-pick small{white-space:normal}
/* five settings share the row evenly, and Back is only its arrow */.ui-rules.ui-many{width:100%}.ui-rules.ui-many .ui-pills{flex:1 1 auto;gap:6u}.ui-rules.ui-many .ui-row.ui-pill{flex:1 1 0;min-width:0;padding:5u 2u 3u}.ui-rules.ui-many .ui-row.ui-pill>b{font-size:13t;overflow:hidden;text-overflow:ellipsis}.ui-rules.ui-many .ui-row.ui-pill .ui-pick>span{font-size:16t;overflow:hidden;text-overflow:ellipsis}.ui-rules.ui-many .ui-row.ui-pill .ui-pick>button{width:22u;height:26u}.ui-rules.ui-many .ui-btn.ui-main{min-width:140u}.ui-rules.ui-many .ui-backbtn .ui-bt{display:none}.ui-rules.ui-many .ui-backbtn{min-width:52u;padding-left:12u;padding-right:12u}
.ui-short .ui-lobby{gap:7u}.ui-short .ui-seats{gap:9u;padding:5u 3u 3u}.ui-short .ui-seat{padding:9u 8u 5u;gap:3u;max-width:270u}.ui-short .ui-seat>b{left:6u;top:1u;padding:3u 8u;font-size:13t}.ui-short .ui-lobby>.ui-hints{display:none}.ui-short .ui-lobby>h2{font-size:25t}.ui-short .ui-seat>.ui-pic{flex-basis:124u;min-height:50u;font-size:44u}.ui-short .ui-seat>p{display:none}.ui-short .ui-seat>.ui-why{display:block;font-size:13t}.ui-short .ui-seat>.geco-pick{font-size:18t;min-height:34u}.ui-short .ui-strip-faces{--mug:42u;flex-wrap:nowrap;justify-content:safe center;max-height:none;overflow:auto hidden;padding:4u 6u 8u}.ui-short .ui-rules{gap:8u;width:100%}.ui-short .ui-rules .ui-pills{overflow-x:auto;scrollbar-width:none;justify-content:safe center;flex:0 1 auto}.ui-short .ui-row.ui-pill{min-width:120u;min-height:46u;flex:none}.ui-short .ui-rules .ui-btn.ui-main,.ui-short .ui-rules .ui-backbtn{min-height:46u;min-width:0;flex:none}.ui-short .ui-lobby .geco-stats{gap:2u;font-size:13t}
.ui-short .ui-rules.ui-many .ui-row.ui-pill>b{font-size:11t}.ui-short .ui-rules.ui-many .ui-row.ui-pill .ui-pick>span{font-size:13t}.ui-short .ui-rules.ui-many .ui-row.ui-pill .ui-pick>button{width:15u}.ui-short .ui-rules.ui-many .ui-pills{flex:1 1 auto}.ui-short .ui-rules.ui-many .ui-btn.ui-main{min-width:112u;padding-left:12u;padding-right:14u}.ui-tall .ui-rules.ui-many .ui-row.ui-pill{flex:1 1 30%;min-width:96u}.ui-tall .ui-rules.ui-many .ui-backbtn .ui-bt{display:block}
.ui-short .ui-solo .ui-seat>.ui-pic{flex-basis:170u}.ui-short .ui-solo .ui-strip-faces{flex-wrap:wrap;padding:14u;justify-content:center;overflow:hidden auto;gap:10u}
.ui-tall .ui-lobby{padding-top:var(--g-top)}.ui-tall .ui-seats{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:9u;flex:0 1 560u}.ui-tall .ui-seat{grid-column:span 6;max-width:none}.ui-tall .ui-alone .ui-seats{grid-template-rows:minmax(0,1.5fr) minmax(0,1fr)}.ui-tall .ui-alone .ui-seat{grid-column:span 4;padding:8u 6u 6u}.ui-tall .ui-alone .ui-seat:first-child{grid-column:span 12}.ui-tall .ui-alone .ui-seat:nth-last-child(2):nth-child(2){grid-column:span 6}.ui-tall .ui-alone .ui-seat:nth-child(3):last-child{grid-column:span 6}.ui-tall .ui-alone .ui-seat:nth-child(2):last-child{grid-column:span 12}.ui-tall .ui-lobby:not(.ui-alone) .ui-seat>p:not(.ui-why),.ui-tall .ui-alone .ui-seat:not(:first-child)>p,.ui-tall .ui-alone .ui-seat:not(:first-child) .geco-stats{display:none}.ui-tall .ui-alone .ui-seat:not(:first-child)>.geco-pick{font-size:16t}.ui-tall .ui-alone .ui-seat:not(:first-child)>.geco-pick button{width:26u}.ui-tall .ui-alone .ui-seat:not(:first-child)>b{left:5u;top:2u;padding:3u 7u;font-size:13t}.ui-tall .ui-seat>.ui-pic{min-height:50u}
.ui-tall .ui-strip-faces{--mug:46u;gap:8u;max-height:116u}.ui-tall .ui-rules{flex-wrap:wrap;gap:8u;width:100%}.ui-tall .ui-rules .ui-pills{order:-1;flex:1 0 100%;flex-wrap:wrap;gap:7u}.ui-tall .ui-row.ui-pill{flex:1 1 30%;min-width:104u;min-height:50u}.ui-tall .ui-rules .ui-btn.ui-main{flex:1;min-height:56u}.ui-tall .ui-solo .ui-seats{display:flex;flex-direction:column;align-items:center;flex:0 1 auto}.ui-tall .ui-solo .ui-seat{flex:0 1 auto;width:100%;height:440u}.ui-tall .ui-solo .ui-side{flex:none;width:100%;justify-content:center}.ui-tall .ui-solo .ui-strip-faces{max-height:210u;padding:12u}.ui-tall .ui-lots .ui-seat{grid-column:span 4!important}.ui-tall .ui-lots .ui-seat:first-child:nth-last-child(n+7),.ui-tall .ui-lots .ui-seat:first-child:nth-last-child(n+7)~.ui-seat{grid-column:span 3!important}.ui-tall .ui-lots .ui-seats{grid-template-rows:none!important}

/* ---- who somebody is: a face on their colour ---- */
.ui-face{position:relative;flex:none;display:grid;place-items:center;border-radius:50%;overflow:hidden;background:var(--c,var(--g-stage));color:#fff;font-weight:800;line-height:1}
.ui-face img,.ui-face canvas{width:100%;height:100%;object-fit:cover;display:block}.ui-face>span{text-shadow:0 1u 3u rgba(0,0,0,.5)}

/* ---- results ---- */
.ui-reportscreen{gap:12u}.ui-reportscreen>.ui-headline{position:relative}
.ui-report{width:500u;overflow:hidden}.ui-report>.ui-txt{padding:16u 26u 0;text-align:center;font-size:16t}
.ui-report>.ui-body{padding:12u 22u 16u;-webkit-mask-image:none;mask-image:none}
.ui-line{display:flex;align-items:center;gap:12u;min-height:40u;padding:4u 6u;box-shadow:inset 0 1u 0 rgba(128,128,128,.3);transition:opacity .16s,transform .22s var(--spring);font-size:17t;line-height:1.2}
.ui-line:first-child{box-shadow:none}
.ui-line>.ui-ic{font-size:24u;width:28u;color:var(--g-mark)}.ui-bare .ui-line>.ui-ic{display:none}
.ui-line>span:nth-child(2){flex:1}.ui-line>b{font:var(--num,800) 21t/1 var(--g-font);white-space:nowrap}
.ui-line.ui-wait{opacity:0;transform:translateX(-16u)}.ui-line.ui-hop>b{animation:ui-hop .28s var(--spring)}
.ui-line.ui-good>b,.ui-line.ui-good>.ui-ic{color:var(--g-fine)}.ui-line.ui-bad>b,.ui-line.ui-bad>.ui-ic{color:var(--g-dear)}.ui-line.ui-warn>.ui-ic{color:var(--g-warn)}
.ui-line.ui-total{margin-top:6u;box-shadow:inset 0 2.5u 0 var(--g-line);padding-top:10u;font-size:20t;font-weight:800}.ui-line.ui-total>b{font-size:32t}
.ui-reportscreen>.ui-btns{position:relative;display:flex;gap:12u;align-items:center;justify-content:center;flex:none}.ui-reportscreen .ui-btn{position:relative;opacity:.72}.ui-reportscreen .ui-btn.ui-ready{opacity:1}
.ui-short .ui-reportscreen{gap:7u}.ui-short .ui-line{min-height:30u;padding:2u 6u}.ui-short .ui-line.ui-total{margin-top:2u;padding-top:5u}.ui-short .ui-line.ui-total>b{font-size:25t}.ui-short .ui-report>.ui-body{padding:6u 18u 8u}.ui-short .ui-report>.ui-txt{padding-top:9u}
.ui-sure .ui-panel{width:460u}.ui-sure .ui-body{padding-bottom:12u}

/* ---- winning and losing ---- */
.ui-end{gap:14u;justify-content:center}
.ui-end .ui-res{position:relative;display:flex;flex-direction:column;align-items:center;gap:14u;max-width:100%;min-height:0}
.ui-end .ui-veil{background:radial-gradient(ellipse 60% 80% at 50% 50%,rgba(var(--g-shade),.62),rgba(var(--g-shade),.24));-webkit-backdrop-filter:blur(2u);backdrop-filter:blur(2u)}
.ui-end.ui-lost .ui-veil{background:radial-gradient(circle at 50% 42%,rgba(var(--g-shade),.55),rgba(var(--g-shade),.86));-webkit-backdrop-filter:blur(2.5u) grayscale(.85);backdrop-filter:blur(2.5u) grayscale(.85)}
.ui-end.ui-lost .ui-headline{filter:saturate(.45) brightness(.88)}
.ui-end.ui-won .ui-res::before{content:'';position:absolute;left:50%;top:50%;width:1500u;height:1500u;margin:-820u 0 0 -750u;background:repeating-conic-gradient(var(--g-glow) 0 6deg,transparent 6deg 18deg);-webkit-mask-image:radial-gradient(circle,rgba(0,0,0,.75),transparent 62%);mask-image:radial-gradient(circle,rgba(0,0,0,.75),transparent 62%);opacity:.55;animation:ui-spin 60s infinite linear;pointer-events:none}
.ui-end .ui-txt{font:600 19t/1.35 var(--g-font);color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;max-width:36em;text-wrap:balance}
.ui-stars{display:flex;gap:10u;font-size:64u;line-height:1;height:72u;align-items:center}
.ui-stars .ui-s{position:relative;width:1em;height:1em;color:rgba(255,255,255,.2);filter:drop-shadow(0 2u 3u rgba(0,0,0,.4))}
.ui-stars .ui-s:nth-child(2){transform:translateY(-10u) scale(1.18)}
.ui-stars .ui-s .ui-ic{position:absolute;inset:0}
.ui-stars .ui-s .ui-y{position:absolute;inset:0;color:#ffce3a;animation:ui-star .5s var(--spring) both}
.ui-stats{display:flex;flex-wrap:wrap;gap:10u;justify-content:center}
.ui-stat{min-width:104u;padding:10u 16u;text-align:center;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);animation:ui-rise .3s var(--spring) both}.ui-stat.ui-wait{opacity:0;animation:none}.ui-stat.ui-hop b{animation:ui-hop .28s var(--spring)}
.ui-stat b{display:block;font:var(--num,800) 28t/1.1 var(--g-font)}
.ui-stat span{font-size:13t;opacity:.75}
.ui-stat i{display:block;font:600 13t/1.2 var(--g-font);opacity:.75;margin-top:3u}.ui-stat i:empty{display:none}.ui-stat.ui-fresh i{opacity:1;color:var(--g-strong);font-weight:800}.ui-stat.ui-fresh i .ui-ic{margin-right:4u;vertical-align:-.1em}.ui-stat.ui-fresh{outline:2.5u solid var(--g-accent);outline-offset:3u}
.ui-end .ui-btns{display:flex;flex-wrap:wrap;gap:12u;justify-content:center;padding-top:4u;flex:none}
.ui-end .ui-btns .ui-btn{min-height:54u}
/* Beside the picture on a wide screen, below it on an upright one. */
.ui-end.ui-beside{align-items:flex-end;padding-right:calc(var(--g-right) + 2.5vw)}.ui-end.ui-beside .ui-res{width:min(44vw,520u)}
.ui-end.ui-beside .ui-veil{background:linear-gradient(90deg,rgba(var(--g-shade),0) 34%,rgba(var(--g-shade),.66) 66%,rgba(var(--g-shade),.8));-webkit-backdrop-filter:none;backdrop-filter:none}
.ui-end.ui-beside.ui-lost:not(.ui-many) .ui-veil{background:linear-gradient(90deg,rgba(var(--g-shade),.3) 30%,rgba(var(--g-shade),.76) 66%,rgba(var(--g-shade),.9));-webkit-backdrop-filter:grayscale(.75);backdrop-filter:grayscale(.75)}
.ui-end.ui-beside.ui-won .ui-res::before{opacity:.26}
.ui-tall .ui-end.ui-beside{align-items:center;justify-content:flex-end;padding-right:var(--g-right);padding-bottom:calc(var(--g-bottom) + 18u)}.ui-tall .ui-end.ui-beside .ui-res{width:100%;max-height:68%}
.ui-tall .ui-end.ui-beside .ui-veil{background:linear-gradient(180deg,rgba(var(--g-shade),0) 26%,rgba(var(--g-shade),.66) 56%,rgba(var(--g-shade),.84))}
.ui-table{position:relative;display:flex;flex-direction:column;gap:6u;width:480u;max-width:100%;min-height:0;padding:3u;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none;--row:54u}.ui-table::-webkit-scrollbar{display:none}
.ui-table div{position:relative;display:flex;align-items:center;gap:11u;flex:none;min-height:var(--row);padding:4u 16u 4u 12u;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);box-shadow:inset 6u 0 0 var(--c,var(--g-line));font-weight:700;font-size:19t;line-height:1.1}
.ui-table .ui-face{width:calc(var(--row) - 10u);height:calc(var(--row) - 10u);font-size:18u;box-shadow:0 0 0 2u var(--c,transparent)}
.ui-table .ui-pl{font:var(--num,800) 24t/1 var(--g-font);font-style:normal;width:1.35em;text-align:center;opacity:.6}.ui-table .ui-p1,.ui-table .ui-p2,.ui-table .ui-p3{opacity:1;color:#3a2a08;background:#ffcf3f;border-radius:50%;height:1.35em;line-height:1.35em;flex:none}.ui-table .ui-p2{background:#cfd8e4;color:#27313f}.ui-table .ui-p3{background:#dd9a5f;color:#331a06}
.ui-table .ui-nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ui-table .ui-nm small{display:block;font-size:.72em;font-weight:600;opacity:.75;margin-top:2u;overflow:hidden;text-overflow:ellipsis}
.ui-table em{display:inline-flex;align-items:center;gap:2u;font-size:.8em;--em:var(--g-fine)}.ui-table em.ui-dn{--em:var(--g-dear)}.ui-table em .ui-ic{font-size:.85em}
.ui-table u{text-decoration:none;font-size:.82em;color:var(--g-fine);min-width:2em;text-align:right}.ui-table div>b{font:var(--num,800) 24t/1 var(--g-font);min-width:1.4em;text-align:right;white-space:nowrap}
.ui-table div.ui-me{position:sticky;top:0;bottom:0;z-index:1;outline:3.5u solid var(--g-accent);outline-offset:-1u}
.ui-table.ui-lots{--row:44u;gap:5u}.ui-table.ui-tight{--row:36u;gap:4u}.ui-table.ui-tight div{min-height:var(--row);font-size:16t;padding-top:0;padding-bottom:0}.ui-table.ui-tight .ui-pl,.ui-table.ui-tight div>b{font-size:calc(var(--row)*.64)}.ui-table.ui-tight .ui-nm small{display:none}.ui-table.ui-tight .ui-face{width:calc(var(--row) - 4u);height:calc(var(--row) - 4u);font-size:14u}
/* more rows than there is room for: they fade out where the list goes on */
.ui-table.ui-over{padding-bottom:26u;-webkit-mask-image:linear-gradient(#000 calc(100% - 26u),transparent);mask-image:linear-gradient(#000 calc(100% - 26u),transparent)}.ui-table.ui-over div.ui-me{bottom:26u}
.ui-end .ui-table{flex:0 1 auto;width:100%}
.ui-short .ui-end{gap:8u}.ui-short .ui-end .ui-res{gap:8u}.ui-short .ui-stars{font-size:44u;height:48u}.ui-short .ui-stat{padding:6u 12u;min-width:86u}.ui-short .ui-stat b{font-size:21t}.ui-short .ui-end .ui-btns .ui-btn{min-height:46u}
.ui-short .ui-table{--row:40u;gap:4u}.ui-short .ui-table.ui-tight{--row:33u}
/* Many players on a small screen: their rows come first. */
.ui-crowd .ui-stars{font-size:26u!important;height:30u!important}:is(.ui-crowd,.ui-snug) .ui-stat{display:flex;align-items:baseline;gap:7u;padding:4u 11u!important;min-width:0!important}:is(.ui-crowd,.ui-snug) .ui-stat b{font-size:18t!important}
/* Standings beside a scene that goes on. */
.ui-boarded .geco-touch,.ui-boarded .ui-world,.ui-boarded .ui-hint{opacity:0!important}
.ui-board{position:absolute;right:var(--r);top:0;bottom:0;margin:auto;height:max-content;max-height:86%;width:min(440u,46%);display:flex;flex-direction:column;gap:9u;padding:14u;border-radius:calc(var(--g-round) + 6u);background:rgba(var(--g-shade),.66);animation:ui-in .34s var(--spring) both}
.ui-board>h2{font-size:30t;text-align:center;color:var(--g-hud);text-shadow:var(--g-lift)}.ui-board .ui-table{width:100%;flex:0 1 auto;min-height:0;overflow:hidden}.ui-board .ui-note{font-size:17t;text-align:center;color:var(--g-hud);text-shadow:var(--g-lift);opacity:.9}.ui-board.ui-out{animation:ui-fade .2s reverse both}
.ui-short .ui-board{padding:9u;gap:6u;max-height:94%;width:min(380u,48%)}.ui-short .ui-board>h2{font-size:20t}.ui-short .ui-board .ui-note{font-size:13t}.ui-short .ui-board .ui-table.ui-lots{gap:2u}.ui-short .ui-board .ui-table.ui-lots.ui-tight{--row:26u}
.ui-tall .ui-board{left:0;right:0;top:auto;bottom:calc(var(--b) + 12u);width:94%;max-height:52%}
.ui-report.ui-ranks{width:560u}.ui-report .ui-table{width:100%;padding:16u 20u 12u;flex:0 1 auto}.ui-report .ui-table.ui-over{padding-bottom:26u}
.ui-line>.ui-face{width:34u;height:34u;margin:0 -3u;font-size:15u}
.ui-chip{display:inline-flex;align-items:center;gap:6u;white-space:nowrap}.ui-chip .ui-face{width:28u;height:28u;font-size:13u;box-shadow:0 0 0 2.5u var(--c)}

/* ---- talking ---- */
.ui-root.ui-covered .ui-talk{visibility:hidden}
.ui-talk{position:absolute;left:0;right:0;bottom:0;padding:0 var(--g-right) var(--g-bottom) var(--g-left);display:flex;justify-content:center;pointer-events:none}
.ui-box{position:relative;pointer-events:auto;display:flex;gap:16u;width:760u;max-width:100%;min-height:112u;padding:18u 22u;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);animation:ui-up .24s var(--spring) both;cursor:pointer}
.ui-box .ui-face{flex:none;width:104u;height:104u;margin:-4u 0 -4u -8u;border-radius:calc(var(--g-round)*.7);overflow:hidden;background:var(--g-stage);display:grid;place-items:center;font-size:54u}
.ui-box .ui-face canvas,.ui-box .ui-face img{width:100%;height:100%;display:block}
.ui-box .geco-say{flex:1;min-width:0;display:flex;flex-direction:column;gap:4u}
.ui-box .ui-who{font:var(--who,800) 17t/1.1 var(--g-font);color:var(--g-strong)}
.ui-box .ui-words{font-size:19t;line-height:1.36;min-height:2.72em;overflow-wrap:break-word}
.ui-words s,.ui-box .ui-words :is(.geco-glyph,.ui-ic){text-decoration:none;opacity:0}.ui-words s.ui-y,.ui-box .ui-words :is(.geco-glyph,.ui-ic).ui-y,.ui-box .ui-words .geco-glyph .ui-ic{opacity:1}
.ui-box .geco-more{position:absolute;right:18u;bottom:12u;font-size:15u;opacity:0;color:var(--g-strong)}
.ui-box.ui-asks .geco-more{display:none}
.ui-box.ui-done .geco-more{opacity:1;animation:ui-bob .7s infinite alternate ease-in-out}
.ui-choices{display:flex;flex-wrap:wrap;gap:8u;margin-top:8u}
.ui-choices .ui-btn{min-height:42u;font-size:16t;padding:0 18u}
.ui-tall .ui-choices{flex-direction:column;align-items:stretch}.ui-tall .ui-box.ui-asks{flex-wrap:wrap}.ui-tall .ui-box.ui-asks .ui-face{width:64u;height:64u}
/* In a cutscene the words stand on the lower black bar. */
.ui-root.ui-film .ui-talk{bottom:11%;padding-bottom:10u}
/* Remarks in passing are given their place by the keeper of space: Talk.stand. */
/*world*/.ui-talk.ui-pass{right:auto;bottom:auto;padding:0;width:max-content;max-width:var(--mw)}/*page*/
.ui-sub{max-width:44em;text-align:center;color:var(--g-hud);text-shadow:var(--g-lift);font:600 20t/1.35 var(--g-font);padding:8u 16u;border-radius:var(--g-round);background:rgba(var(--g-shade),.42);animation:ui-fade .2s both}
.ui-sub>b{color:var(--em);font-weight:800}.ui-sub>b::after{content:':'}
.ui-short .ui-box{min-height:88u;padding:12u 16u}.ui-short .ui-box .ui-face{width:84u;height:84u}.ui-short .ui-box .ui-words{font-size:16t}

/* ---- head-up display ---- */
.ui-hud{position:absolute;padding:var(--t,var(--g-top)) var(--r,var(--g-right)) var(--b,var(--g-bottom)) var(--l,var(--g-left));isolation:isolate;overflow:hidden;color:var(--g-hud);font-weight:700}
/* Hidden behind menus and in cutscenes, all but messages and big lettering. */
.ui-at,.ui-world,.ui-aim,.ui-pause{transition:opacity .2s,visibility .2s}
.ui-hud.ui-talking .ui-world,.ui-hud.ui-talking .ui-hint,.ui-hud.ui-away .ui-hint{opacity:0;visibility:hidden}
:is(.ui-it,.ui-pause).ui-behind,.ui-hud.ui-away>:not(.ui-banner):not(.ui-toasts):not(.ui-alarm):not(.ui-board),.ui-hud.ui-talking .ui-at-b,.ui-hud.ui-talking .ui-at-bl,.ui-hud.ui-talking .ui-at-br{opacity:0;visibility:hidden}
/* Behind the word Paused nothing is said. */
.ui-root.geco-paused :is(.ui-banner,.ui-toasts,.ui-alarm,.ui-talk.ui-pass){opacity:0!important;visibility:hidden}
.ui-root.ui-covered .ui-board,.ui-open .ui-hud.ui-away>.ui-board{opacity:0;visibility:hidden}
.ui-at{position:absolute;display:flex;flex-direction:column;gap:7u;width:max-content;max-width:var(--mw,100%)}
.ui-at>*{flex:none}
.ui-whose::before{content:attr(data-who);max-width:9em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:.22em .6em .26em;border-radius:99px;background:rgba(var(--g-shade),.55);box-shadow:inset 0 0 0 2u var(--own);color:#fff;font:700 max(var(--g-min),13t)/1 var(--g-font)}
.ui-at-tl{left:var(--l);top:var(--t);align-items:flex-start}.ui-at-tr{right:var(--r);top:var(--t);align-items:flex-end}
.ui-at-t{left:0;right:0;margin:auto;top:var(--t);align-items:center}
.ui-at-l{left:var(--l);top:0;bottom:0;margin:auto;height:max-content;align-items:flex-start}.ui-at-r{right:var(--r);top:0;bottom:0;margin:auto;height:max-content;align-items:flex-end}
.ui-at-bl{left:var(--l);bottom:var(--b);align-items:flex-start}.ui-at-br{right:var(--r);bottom:var(--b);align-items:flex-end}
.ui-at-b{left:0;right:0;margin:auto;bottom:var(--b);align-items:center}
.ui-at-c{inset:0;margin:auto;height:max-content;align-items:center}
.ui-it{display:flex;align-items:center;gap:8u;text-shadow:var(--g-lift);transition:opacity .2s;line-height:1.1}
/* the shadow is for bare words on the picture; behind words on a plate it only smears */.ui-html:not(.ui-bare){text-shadow:none}.ui-html:not(.ui-bare) .ui-ic{filter:none}.ui-html.ui-plate{display:block;padding:7u 13u;border-radius:calc(var(--g-round)*.6 + 3u);background:rgba(var(--g-shade),.46)}
.ui-html :is(button,a[href],input,select,textarea,[data-f]){pointer-events:auto}.ui-html :is(button,[data-f]){cursor:pointer}
.ui-it .ui-ic{font-size:26u;filter:drop-shadow(0 1u 1.5u rgba(0,0,0,.55))}
.ui-it .ui-lab{font-size:13t;opacity:.9}
.ui-bar .ui-track{position:relative;width:calc(var(--w,190)*var(--u));height:calc(var(--h,15)*var(--u));background:rgba(var(--g-shade),.62);border-radius:99u;overflow:hidden;box-shadow:0 0 0 2u rgba(var(--g-shade),.55)}
.ui-bar .ui-fill,.ui-bar .ui-trail{position:absolute;inset:0;border-radius:inherit;transform:translateX(-100%)}
.ui-bar .ui-fill{background:linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0) 46%,rgba(0,0,0,.18)),var(--c)}
.ui-bar .ui-trail{background:#fff;opacity:.85}
.ui-bar .ui-seg{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(100%/var(--s) - 2u),rgba(var(--g-shade),.85) 0 calc(100%/var(--s)))}
.ui-bar .ui-n{position:absolute;inset:0;display:grid;place-items:center;font-size:13t;line-height:1;color:#fff;text-shadow:0 0 2u #000,0 1u 2u #000}.ui-bar.ui-told .ui-track{min-height:15t}
.ui-bar .ui-ic{color:var(--c)}
.ui-bar.ui-low .ui-track{animation:ui-low .6s infinite alternate}.ui-bar.ui-low .ui-ic{animation:ui-beat .6s infinite alternate}
.ui-bar.ui-flip{flex-direction:row-reverse}
.ui-count{font:var(--num,800) 24t/1 var(--g-font)}
.ui-count .ui-ic{font-size:27u;color:var(--c,var(--g-warn))}
.ui-count small{font-size:.66em;opacity:.8}
.ui-text{font-size:18t;max-width:30em;text-align:inherit}
.ui-text.ui-small{font-size:14t}.ui-text.ui-big{font:var(--num,800) 34t/1 var(--g-font)}.ui-text.ui-huge{font:var(--head,400) 64t/1 var(--g-title)}
.ui-timer{font:var(--num,800) 30t/1 var(--g-font)}
.ui-timer.ui-late{color:var(--g-bad);animation:ui-beat .5s infinite alternate}
/*world*/.ui-at-goal{left:0;top:0}/*page*/.ui-at-goal.ui-right{align-items:flex-end}
.ui-goal{max-width:var(--gw,400u);font-size:16t;line-height:1.25;align-items:flex-start;gap:9u;margin-left:-8u;padding:5u 24u 6u 8u;border-radius:5u;background:linear-gradient(90deg,rgba(var(--g-shade),.4),rgba(var(--g-shade),.3) 55%,rgba(var(--g-shade),0))}
/* What all share in a divided picture stands over the seam, the clock first and the map last. */
.ui-seam .ui-at-t>.ui-timer{order:-4}.ui-seam .ui-at-t>.ui-boss{order:-3}.ui-seam .ui-at-t>.ui-goal{order:-2}.ui-seam .ui-boss{--w:260!important}.ui-seam .ui-goal{max-width:270u;margin:0;padding:5u 14u 6u;background:rgba(var(--g-shade),.4)}.ui-seam .ui-map{width:calc(var(--d)*.72*var(--u));height:calc(var(--d)*.72*var(--u))}
.ui-hud .ui-thin{display:none}
.ui-goal.ui-flip{margin:0 -8u 0 0;padding:5u 8u 6u 24u;background:linear-gradient(270deg,rgba(var(--g-shade),.4),rgba(var(--g-shade),.3) 55%,rgba(var(--g-shade),0))}
.ui-goal .ui-ic{font-size:19u;color:var(--g-hot);margin-top:1u}
.ui-goal b{font-weight:800;color:var(--g-hot);margin-left:6u;white-space:nowrap}
.ui-it{transition:opacity .35s}.ui-hud .ui-it.ui-rest{opacity:0}.ui-calm .ui-goal{order:-1}.ui-calm .ui-count{font-size:19t}.ui-calm .ui-hint{font-size:16t;padding:5u 16u}.ui-calm .ui-toast{font-size:15t}
.ui-place{flex-direction:column;align-items:flex-start;gap:2u;animation:ui-fade .8s both;text-shadow:0 0 12u rgba(0,0,0,.9),0 1u 2u #000}.ui-place b{font:500 25t/1.1 var(--g-title);letter-spacing:.02em}.ui-place span{font-size:14t;opacity:.75}
.ui-how-spread .ui-how-card:has(small){grid-column:span 2}.ui-how-plain .ui-how-card .ui-art{display:none}
.ui-goal.ui-done .ui-ic{color:var(--g-good)}.ui-goal.ui-done span{opacity:.6}
.ui-hint{max-width:100%;padding:9u 20u;border-radius:calc(var(--g-round)*.7 + 5u);background:rgba(var(--g-shade),.72);font-size:20t;line-height:1.45;text-align:center;animation:ui-drop .3s var(--spring) both;transition:opacity .2s,background-color .2s}
.ui-hint .ui-ic{color:var(--g-hot)}.ui-hint small{margin-left:12u;font-size:.72em;font-weight:700;opacity:.72;white-space:nowrap}.ui-hint.ui-done{background:var(--g-good);color:#fff;--em:#fff;text-shadow:0 1u 2u rgba(0,0,0,.45)}.ui-hint.ui-out{opacity:0}
.ui-short .ui-hint{font-size:17t;padding:6u 14u}
/* Where there is hardly any room. */
.ui-lean>.ui-strip span{display:none}.ui-lean>.ui-strip,.ui-lean>.ui-toast,.ui-lean>.ui-hint{font-size:14t!important;padding:4u 12u}.ui-lean>.ui-strip b{font-size:17t}.ui-toasts.ui-none{visibility:hidden}.ui-sub.ui-lean{font-size:max(13px,14t)!important;padding:4u 11u;line-height:1.25}
/* While somebody fights, races or is hunted: small, and one at a time. */
.ui-brief>.ui-hint{font-size:16t;line-height:1.35;padding:5u 15u}.ui-brief>.ui-toast{font-size:14t;padding:5u 14u 5u 10u;gap:7u}.ui-brief>.ui-toast .ui-ic{font-size:17u}.ui-brief>.ui-strip{padding:4u 20u}.ui-brief>.ui-strip b{font-size:19t}.ui-brief>.ui-strip span{font-size:14t}
/* As wide as the keeper of space says, --of, and so many in a row, --per: Hud.bed. */.ui-slots{display:grid;grid-template-columns:repeat(var(--per,1),minmax(0,52u));gap:6u;max-width:var(--of)}.ui-tall .ui-slots{gap:4u}.ui-slotname{position:absolute;left:0;right:0;bottom:100%;padding:7u 0;text-align:center;font:800 17t/1 var(--g-font);opacity:0;pointer-events:none;white-space:nowrap}.ui-high .ui-slotname{bottom:auto;top:100%}.ui-at-b.ui-high{flex-direction:column-reverse}
.ui-slot{position:relative;aspect-ratio:1;min-width:0;display:grid;place-items:center;border-radius:calc(var(--g-round)*.55 + 3u);background:rgba(var(--g-shade),.55);box-shadow:inset 0 0 0 1.5u rgba(255,255,255,.22);transition:transform .16s var(--spring),box-shadow .14s;pointer-events:auto;cursor:pointer;overflow:hidden}
.ui-slot>.ui-ic{font-size:min(30u,calc(var(--of)/var(--per,1)*.58))}.ui-slot canvas{width:100%;height:100%}
.ui-slot .ui-q{position:absolute;right:4u;bottom:3u;font-size:13t;line-height:1;text-shadow:0 0 3u #000,0 1u 2u #000}
.ui-slot .ui-k{position:absolute;left:4u;top:3u;font-size:13t;line-height:1;opacity:.75;text-shadow:none}
.ui-root[data-hand=touch] .ui-slot .ui-k{display:none}
.ui-slot .ui-cd{position:absolute;inset:0;background:rgba(0,0,0,.62);transform-origin:50% 100%;transform:scaleY(0)}
.ui-slot.ui-sel{transform:translateY(-4u) scale(1.08);box-shadow:inset 0 0 0 3u var(--g-accent);z-index:1}
.ui-slot.ui-nil{opacity:.55}
.ui-map{position:relative;width:calc(var(--d)*var(--u));height:calc(var(--d)*var(--u));border-radius:50%;overflow:hidden;margin:3u /* its ring stands outside, in every theme */;box-shadow:0 0 0 3u rgba(var(--g-shade),.55),0 4u 14u rgba(0,0,0,.3)}
.ui-map.ui-square{border-radius:calc(var(--g-round)*.6)}
.ui-map canvas{position:absolute;inset:0;width:100%;height:100%}
.ui-boss{flex-direction:column;gap:5u;align-items:center}
.ui-boss .ui-nm{font:var(--head,400) 21t/1 var(--g-title);letter-spacing:var(--ht,0);text-transform:var(--hc,none)}
.ui-prompt{padding:7u 14u 7u 9u;border-radius:99u;background:rgba(var(--g-shade),.6);font-size:16t;animation:ui-up .2s var(--spring) both;gap:9u;min-height:42u}
/* What passes stands where the keeper of space finds room for it: Hud.tell. */
.ui-toasts{position:absolute;width:max-content;max-width:var(--mw);transition:top .2s;display:flex;flex-direction:column;align-items:center;gap:6u}
.ui-toast{display:flex;align-items:center;gap:10u;padding:9u 18u 9u 13u;border-radius:99u;background:var(--g-paper);color:var(--g-ink);font-weight:700;font-size:16t;box-shadow:0 4u 16u rgba(0,0,0,.25);animation:ui-drop .3s var(--spring) both;max-width:100%}
.ui-toast{--em:var(--g-strong)}
.ui-toast .ui-ic{font-size:21u;color:var(--k,var(--g-accent))}
.ui-toast.ui-out{animation:ui-fade .2s reverse both}
.ui-toast.ui-good{--k:var(--g-good)}.ui-toast.ui-bad{--k:var(--g-bad)}.ui-toast.ui-warn{--k:var(--g-warn)}
.ui-banner{position:absolute;left:0;right:0;transition:top .2s;display:flex;flex-direction:column;align-items:center;gap:8u;text-align:center;animation:ui-ban .34s var(--spring) both}
.ui-banner.ui-out{animation:ui-fade .22s reverse both}
.ui-strip{display:flex;align-items:baseline;justify-content:center;flex-wrap:wrap;gap:2u 12u;max-width:100%;padding:7u 22u;color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;background:linear-gradient(90deg,rgba(var(--g-shade),0),rgba(var(--g-shade),.62) 18%,rgba(var(--g-shade),.62) 82%,rgba(var(--g-shade),0))}
.ui-strip b{font:var(--head,400) 25t/1.1 var(--g-title);letter-spacing:var(--ht,0);text-transform:var(--hc,none)}.ui-strip span{font-weight:700;font-size:15t}.ui-strip.ui-out{animation:ui-fade .2s reverse both}
.ui-banner p{font:700 20t/1.2 var(--g-font);text-shadow:var(--g-lift)}
.ui-alarm{position:absolute;width:max-content;max-width:86%;display:flex;align-items:center;justify-content:center;gap:12u;padding:7u 24u 8u;border-radius:calc(var(--g-round)*.7 + 5u);background:rgba(var(--g-shade),.72);box-shadow:inset 0 0 0 2.5u var(--g-bad);color:#fff;font:var(--head,800) 32t/1.1 var(--g-title);letter-spacing:var(--ht,0);text-transform:var(--hc,none);text-align:center;animation:ui-warn .5s infinite alternate ease-in-out}
.ui-alarm .ui-ic{color:var(--g-bad);font-size:.95em}.ui-alarm.geco-count{background:none;box-shadow:none;font-size:92u;text-shadow:var(--g-lift);animation:ui-count .96s both}.ui-short .ui-alarm{font-size:24t;padding:5u 18u 6u}.ui-short .ui-alarm.geco-count{font-size:64u}
.ui-tag.ui-faint>.ui-mark,.ui-mark.ui-faint>.ui-nm{opacity:.12}.ui-tag>.ui-mark,.ui-mark>.ui-nm{transition:opacity .2s}
.ui-pause{position:absolute;right:var(--g-right);top:var(--g-top);width:44u;height:44u;display:grid;place-items:center;border-radius:50%;pointer-events:auto;background:rgba(var(--g-shade),.45);color:var(--g-hud);font-size:20u}
.ui-world{position:absolute;inset:0;overflow:hidden}
/*world*/.ui-pin{position:absolute;left:0;top:0;pointer-events:none;will-change:transform}
.ui-hp{width:58u;margin-left:-29u;height:7u;border-radius:9u;background:rgba(var(--g-shade),.72);overflow:hidden;box-shadow:0 0 0 1.5u rgba(var(--g-shade),.72)}
.ui-hp i,.ui-hp u{position:absolute;inset:0;transform:translateX(-100%);border-radius:inherit}
.ui-hp i{background:var(--c)}.ui-hp u{background:#fff;opacity:.85}
.ui-tag{display:flex;flex-direction:column;align-items:center}
.ui-mark{display:flex;flex-direction:column;align-items:center;gap:1u;width:130u;margin-left:-65u;font-weight:700;color:var(--g-hud);text-shadow:var(--g-lift);font-size:13t;text-align:center;line-height:1.15;transition:opacity .15s;transform-origin:50% 18u}.ui-mark.ui-lost{opacity:0}
.ui-mark .ui-dot{position:relative;width:36u;height:36u;display:grid;place-items:center;border-radius:50%;background:var(--c);color:var(--ci,#fff);font-size:21u;box-shadow:0 0 0 2.5u #fff,0 3u 9u rgba(0,0,0,.4);text-shadow:none}
.ui-mark .ui-ptr{position:absolute;inset:-13u;opacity:0}
.ui-mark .ui-ptr::after{content:'';position:absolute;right:-1u;top:50%;margin-top:-7u;border:7u solid transparent;border-left:9u solid #fff;border-right:0;filter:drop-shadow(0 0 2u rgba(0,0,0,.5))}
.ui-mark.ui-edge .ui-ptr{opacity:1}.ui-mark.ui-edge .ui-nm{display:none}
/* The arrow points down: how far it is stands above. */
.ui-mark>.ui-nm,.ui-mark>.ui-far{transform:scale(var(--z,1));transform-origin:50% 0}.ui-mark>.ui-nm+.ui-far{margin-top:calc((var(--z,1) - 1)*15u)}
.ui-mark.ui-up .ui-far{position:absolute;left:0;right:0;bottom:calc(100% + 2u);transform-origin:50% 100%}
.ui-pop{transform-origin:0 0;font:var(--pop,800) 22u/1 var(--g-pop,var(--g-font));white-space:nowrap;color:var(--c,#fff);text-shadow:0 0 2u rgba(0,0,0,.9),0 1.5u 0 rgba(0,0,0,.75),0 2u 5u rgba(0,0,0,.5)}
.ui-pop span{display:block;transform:translate(-50%,-50%);unicode-bidi:plaintext /* +5 is never 5+ */}
.ui-aim{position:absolute;left:50%;top:50%;width:0;height:0;color:#fff;filter:drop-shadow(0 0 1.5u rgba(0,0,0,.85))}
.ui-aim i{position:absolute;background:currentColor;border-radius:2u}
.ui-aim .ui-hit{position:absolute;opacity:0}/*page*/

/* ---- the game shows itself: what there is to see, and how to get in ---- */
.ui-attract{position:absolute;left:0;right:0;bottom:0;z-index:3;display:flex;flex-direction:column;align-items:center;gap:7u;padding:0 var(--g-right) var(--g-bottom) var(--g-left);text-align:center;color:var(--g-hud);text-shadow:var(--g-lift);pointer-events:none;--em:var(--g-hot)}
.ui-attract::before{content:'';position:absolute;inset:-46u 0 0;z-index:-1;background:linear-gradient(rgba(var(--g-shade),0),rgba(var(--g-shade),.62))}
.ui-attract-text,.ui-attract-key{max-width:min(36em,100%);text-wrap:balance;animation:ui-fade .6s .35s both}
.ui-attract-text{font:700 24t/1.25 var(--g-font)}.ui-attract-key{font:600 15t/1.3 var(--g-font);animation-delay:.6s}.ui-attract-key b{font-weight:800;color:var(--em)}.ui-attract-key b::after{content:'·';margin:0 .55em;opacity:.6}.ui-attract-key span{animation:ui-wane 1.6s 1.6s infinite alternate ease-in-out}
.ui-short .ui-attract{gap:3u}.ui-short .ui-attract-text{font-size:19t}.ui-short .ui-attract-key{font-size:13t}
@keyframes ui-wane{to{opacity:.4}}
.ui-hud{transition:opacity .15s}.ui-lens .ui-hud{opacity:0}.geco-whole .ui-cut{visibility:hidden}.ui-clip .geco-bars button,.ui-clip .ui-pause{display:none!important}
.geco-noui body>:not(#geco):not(script),.geco-noui #geco>:not(canvas):not(.ui-root):not(#geco-load),.geco-noui .ui-root>:not(.ui-screen):not(.ui-turn),.geco-noui .ui-clip .ui-screen{visibility:hidden!important}

/* Weak devices: no blur, and the lettering stands still once it has arrived. */
.ui-plain .ui-tl *{animation-iteration-count:1!important}

/* ---- over everything ---- */
.ui-wipe{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:50}
.ui-going>:not(canvas,.ui-root,#geco-load),.ui-going>.ui-root>:not(.ui-wipe,.ui-last,.ui-cue){opacity:.004;transition:opacity .09s!important}
.ui-wipe>*{position:absolute}
.geco-next{--em:var(--g-hot);--load-ink:var(--g-hud);--load-bar:var(--g-lit,var(--g-hot));position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:12u;padding:var(--g-top) var(--g-right) calc(var(--g-bottom) + 3vh) var(--g-left);color:var(--g-hud);text-shadow:var(--g-lift);font:600 16t/1.4 var(--g-font);text-align:center}
.geco-next.geco-card{justify-content:center;gap:16u}.geco-next .geco-load-bar{margin:0 0 .6em}.geco-next .geco-load-now>:nth-child(2){flex:none}.geco-next .geco-load-now>:first-child{flex:1;opacity:1}
.geco-next h2{margin:0;font:var(--tw,700) max(30px,56u)/1.05 var(--g-title);max-width:15em;text-wrap:balance}.geco-next p{margin:0;max-width:34em;text-wrap:balance}.geco-card p{font-size:19t}.geco-card .geco-wait{margin-top:18u;transition:opacity .4s}.geco-done .geco-wait{opacity:0}
.geco-next .geco-pic>*{display:block;width:auto;height:auto;max-width:min(78vw,460u);max-height:min(34vh,300u);border-radius:var(--g-round)}.geco-next .geco-pic>svg{width:460u}.geco-next .geco-load-tip{opacity:.9}
.ui-turn{position:absolute;inset:0;z-index:60;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18u;background:var(--g-stage,#111);color:var(--g-ink);font:700 20t/1.3 var(--g-font);text-align:center;padding:30u}
.ui-turn .ui-ic{font-size:84u;animation:ui-turn 2.2s infinite cubic-bezier(.6,0,.3,1)}
.ui-burst{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}

@keyframes ui-fade{from{opacity:0}to{opacity:1}}
@keyframes ui-rise{from{opacity:0;transform:translateY(22u) scale(.97)}to{opacity:1;transform:none}}
@keyframes ui-in{from{opacity:0;transform:translateX(40u)}to{opacity:1;transform:none}}
@keyframes ui-up{from{opacity:0;transform:translateY(26u)}to{opacity:1;transform:none}}
@keyframes ui-drop{from{opacity:0;transform:translateY(-22u) scale(.9)}to{opacity:1;transform:none}}
@keyframes ui-ban{from{opacity:0;transform:scale(.72)}to{opacity:1;transform:none}}
@keyframes ui-warn{from{filter:brightness(1.25)}to{filter:brightness(.8)}}
@keyframes ui-count{0%{opacity:0;transform:scale(1.8)}25%{opacity:.95;transform:none}80%{opacity:.95}100%{opacity:0;transform:scale(.85)}}
@keyframes ui-hop{40%{transform:scale(1.22)}}
@keyframes ui-star{0%{opacity:0;transform:scale(2.6) rotate(-50deg)}100%{opacity:1;transform:none}}
@keyframes ui-spin{to{transform:rotate(360deg)}}
@keyframes ui-bob{to{transform:translateY(5u)}}
@keyframes ui-low{to{box-shadow:0 0 0 2u var(--c),0 0 14u var(--c)}}
@keyframes ui-beat{to{transform:scale(1.14)}}
@keyframes ui-turn{0%,20%{transform:rotate(0)}60%,100%{transform:rotate(90deg)}}
@media (prefers-reduced-motion:reduce){.ui-root *{animation-duration:.01s!important;animation-delay:0s!important;transition-duration:.01s!important}}
`
/** @internal "12u" and "13t" in a stylesheet of another part of the engine. */
export const units = (css: string) => css.replace(/(-?\d*\.?\d+)([ut])\b/g, (_, n, k) => k === 'u' ? `calc(var(--u)*${n})` : `max(var(--g-min),calc(var(--u)*${n}))`)
/** The whole stylesheet for a theme. */
export const stylesheet = (t: Theme) => units(BASE + t.css(t) + GRAVE_CSS).replace(/\/\*(?!(world|page)\*\/)[^]*?\*\//g, '').replace(/\n+/g, '\n')
