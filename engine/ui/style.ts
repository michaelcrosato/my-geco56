// The one stylesheet of the interface. In here "12u" means 12 interface units (--g-u), and "13t" a text size that never gets
// smaller than the device can show (--g-min). Each theme adds its own rules after these.
import type { Theme } from './themes'
import { GRAVE_CSS } from './grave'

const BASE = /* css */`
.ui{--u:calc(var(--g-u)*1px);position:absolute;inset:0;overflow:hidden;pointer-events:none;color:var(--g-ink);font:500 16t/1.3 var(--g-font);z-index:20;font-variant-numeric:tabular-nums lining-nums;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
.ui *,.ui ::before,.ui ::after{box-sizing:border-box}
.ui-btn,.ui-x,.ui-card,.ui-pause,.ui-pick>button,.pick>button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;text-align:inherit;-webkit-appearance:none;appearance:none;outline:none;letter-spacing:inherit;text-transform:inherit;touch-action:manipulation}
.ui p{margin:0}
.ui em{font-style:normal;color:var(--em,var(--g-strong))}
.ui-hud,.ui-sub,.ui-pickscreen>.txt,.ui-end .txt,.ui-banner{--em:var(--g-hot)}
/* Even lines, broken at the dots between parts first. */
.ui-toast,.h-hint,.h-goal,.h-text,.h-html,.ui-card,.ui-sub,.ui-banner,.ui-strip,.ui-pickscreen>.txt,.ui-report .txt,.ui-sure .body{text-wrap:balance}.ui-lines,.ui-box .words{text-wrap:pretty}
.bit{display:inline-block}.dot.end{display:block;height:0;overflow:hidden}
.ui .ic{display:inline-flex;flex:none;align-items:center;justify-content:center;line-height:1}
.ui .ic svg{display:block;width:1em;height:1em}
.ui-hide{display:none!important}

/* ---- a divided screen: what all share lies above each player's own menus ---- */
.ui-screen,.ui-talk{z-index:2}.ui-screen.part{z-index:0}.ui-reportscreen.part{z-index:1}.ui-hud.all{z-index:1}
.ui-cut{position:absolute;inset:0}.ui-cut>i{position:absolute;background:rgb(var(--g-shade))}
.ui-cut .v{left:50%;top:0;bottom:0;width:4u;margin-left:-2u}.ui-cut .h{top:50%;left:0;right:0;height:4u;margin-top:-2u}
.ui-cut .rest{position:absolute;left:50%;top:50%;right:0;bottom:0;display:grid;place-items:center;background:var(--g-stage)}

/* ---- screens ---- */
.ui-screen{position:absolute;inset:0;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16u;padding:var(--g-top) var(--g-right) var(--g-bottom) var(--g-left)}
/* The screen itself never fades: a faded parent would switch off the blur behind the veil. */
.ui-screen>*{animation:ui-fade .22s both}
.ui-screen.out{pointer-events:none}.ui-screen.out>*{animation:ui-fade .16s reverse both}
.ui-scrim{position:absolute;inset:0;pointer-events:none}
.ui-veil{--v:.5;position:absolute;inset:0;background:radial-gradient(ellipse 75% 75% at 50% 50%,rgba(var(--g-shade),calc(.5*var(--v))),rgba(var(--g-shade),calc(1.1*var(--v))));-webkit-backdrop-filter:blur(calc(var(--u)*5*var(--v)));backdrop-filter:blur(calc(var(--u)*5*var(--v)))}
.ui-pausescreen .ui-veil{--v:.72}
.ui-plain .ui-veil{-webkit-backdrop-filter:none;backdrop-filter:none;background:rgba(var(--g-shade),calc(.9*var(--v)))}
.ui-frame{position:absolute;inset:0;pointer-events:none}
.ui-motes{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}

/* ---- lettering ---- */
.tl{position:relative;font-family:var(--g-title);line-height:1;white-space:pre;flex:none}
.tl .l{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center}
.tl-left .l{align-items:flex-start}
.tl .ln{position:relative;flex:none}
.tl .ch{position:absolute;top:50%;margin-top:-.5em;transform-origin:50% 60%}
.tl i{display:inline-block;position:relative;font-style:normal;padding:.4em .3em;margin:-.4em -.3em;transform-origin:50% 60%}

/* ---- title screen ---- */
.ui-home{justify-content:flex-start;gap:0;transition:opacity .2s}
.ui-home .ui-logo,.ui-home .ui-nav{transition:opacity .18s}.ui-home.under .ui-logo,.ui-home.under .ui-nav{opacity:0}
.ui-home .ui-logo{position:relative;flex:1 1 0;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14u;max-width:100%}
.ui-home .ui-tagline{font:var(--tag,600) 18t/1.35 var(--g-font);color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;max-width:36em;text-wrap:balance}
.ui-home .ui-nav{position:relative;flex:none;display:flex;flex-direction:column;align-items:center;gap:13u;padding-bottom:20u}
.ui-home .ui-more{display:flex;gap:10u;justify-content:center;flex-wrap:wrap}
.ui-screen>.ui-hints{position:absolute;right:calc(var(--g-right) + 12u);bottom:calc(var(--g-bottom) + 6u)}.ui-end.beside>.ui-hints{right:auto;left:calc(var(--g-left) + 14u)}
.ui-home.left{align-items:flex-start;padding-left:calc(var(--g-left) + 4.4vw)}
.ui-home.left .ui-logo{align-items:flex-start;flex:1 1 0;justify-content:flex-end;padding-bottom:26u}
.ui-home.left .ui-tagline{text-align:left}
.ui-home.left .ui-nav{align-items:flex-start;gap:6u;flex:0 1 42%;justify-content:flex-start}
.ui-home.left .ui-more{flex-direction:column;align-items:flex-start;gap:6u}
.ui-hints{display:flex;gap:16u;align-items:center;color:var(--g-hud);text-shadow:var(--g-lift);font:600 13t/1 var(--g-font);opacity:.92}
.ui-panel>header .ui-hints{color:inherit;text-shadow:none;opacity:.8;font-weight:600;letter-spacing:0;text-transform:none}.tall .ui-panel>header .ui-hints{display:none}
.ui-hints span{display:inline-flex;align-items:center;gap:6u}
.ui-hints .g-glyph{font-size:19t}
.h-prompt>.g-glyph{font-size:19t}.h-prompt>.g-glyph,.ui-hints .g-glyph,.ui .k .g-glyph{margin:0}
.words .g-glyph,.ui-lines .g-glyph,.ui-toast .g-glyph,.h-goal .g-glyph,.h-text .g-glyph,.h-hint .g-glyph,.h-html .g-glyph,.ui-banner .g-glyph,.txt .g-glyph{font-size:.86em}
.short .ui-home .ui-logo{gap:6u}.short .ui-home .ui-nav{gap:8u;padding-bottom:4u}
.short .ui-home .ui-tagline{font-size:14t}
.tall .ui-home .ui-logo{flex:0 1 46%;justify-content:center}
.tall .ui-home .ui-nav{margin-top:auto;padding-bottom:26u;width:100%}
.tall .ui-home.left{align-items:center;padding-left:var(--g-left)}.tall .ui-home.left .ui-logo{align-items:center;justify-content:center}.tall .ui-home.left .ui-tagline{text-align:center}
.tall .ui-home.left .ui-nav{flex:none;align-items:center}
.tall .ui-home .ui-more{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8u;width:min(100%,350u);align-items:stretch}
.tall .ui-home .ui-more .ui-btn{flex-direction:column;justify-content:center;min-width:0;min-height:62u;padding:0 4u;gap:5u;font-size:13t;text-align:center;white-space:normal;line-height:1.05}
.tall .ui-home .ui-more .ic{font-size:21u}
.short .ui-home.left .ui-logo{flex:1 1 50%;padding-bottom:12u}
.short .ui-home.left.crowd .ui-more{flex-direction:row;gap:12u}.short .ui-home.crowd .ui-nav{padding-bottom:12u}.ui-home.crowd{padding-top:calc(var(--g-top) + 14u)}.short .ui-home:not(.left){padding-top:calc(var(--g-top) + 8u)}
.short .ui-home.left .ui-nav{gap:2u;flex:0 1 auto;padding-top:5u}.short .ui-home.left .ui-more{gap:2u}

/* ---- buttons ---- */
.ui-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:10u;min-height:46u;padding:0 22u;font:var(--btn,700) 17t/1 var(--g-font);color:var(--g-ink);white-space:nowrap;border-radius:var(--g-round);isolation:isolate;transition:transform .18s var(--spring),background-color .14s,color .14s,box-shadow .18s,opacity .14s,filter .14s}
.ui-btn .ic{font-size:1.15em}
.ui-btn small{font:600 max(var(--g-min),.62em)/1 var(--g-font);letter-spacing:0;text-transform:none;opacity:.8;margin-left:.8em}
.ui-btn.main{font-size:23t;min-height:62u;min-width:230u;padding:0 34u}
.ui-btn.sub{font-size:15t;min-height:42u;padding:0 16u}
.ui-btn:active{transform:scale(.96)}
.ui-btn.off{opacity:.42}
.short .ui-btn.main{min-height:52u;font-size:20t;min-width:200u}
.short .ui-btn.sub{min-height:38u}

/* ---- panels ---- */
.ui-panel{position:relative;display:flex;flex-direction:column;max-width:100%;max-height:100%;min-height:0;width:560u;background:var(--g-paper);color:var(--g-ink);border-radius:calc(var(--g-round)*1.3);animation:ui-rise .28s var(--spring) both}
.ui-panel>header{display:flex;align-items:center;gap:14u;padding:20u 26u 8u;flex:none}
.ui-panel>header h2{flex:1}
.ui h2{margin:0;font:var(--head,400) 38t/1.05 var(--g-title);letter-spacing:var(--ht,0);text-transform:var(--hc,none)}
.ui-panel>.body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:8u 26u 30u;scrollbar-width:none;font-size:17t;line-height:1.45}
.ui-panel>.body::-webkit-scrollbar{display:none}
.ui-panel>.body{-webkit-mask-image:linear-gradient(#000 calc(100% - 26u),transparent);mask-image:linear-gradient(#000 calc(100% - 26u),transparent)}
.ui-panel>footer{display:flex;flex-wrap:wrap;gap:10u;justify-content:center;padding:4u 24u 22u;flex:none}
.ui-x{width:42u;height:42u;border-radius:50%;display:grid;place-items:center;font-size:17u;flex:none;transition:background-color .14s,transform .16s}
.ui-x.on,.ui-x:hover{background:var(--g-accent)!important;color:var(--g-accent-ink)!important}
.ui[data-hand=touch] .ui-x.on{background:none!important;color:inherit!important}
.short .ui-panel>header{padding:12u 20u 4u}.short .ui-panel>.body{padding:4u 20u 26u}.short .ui-panel>footer{padding:2u 18u 14u}.short h2{font-size:24t}

/* ---- settings ---- */
.ui-group{font:700 13t/1 var(--g-font);letter-spacing:.08em;text-transform:uppercase;opacity:.62;margin:16u 12u 4u}
.ui-group:first-child{margin-top:2u}
.ui-row{position:relative;display:flex;align-items:center;gap:12u;min-height:48u;padding:0 12u;border-radius:var(--g-round);transition:background-color .12s,color .12s;cursor:pointer}
.ui-row>.ic{font-size:20u;width:26u;opacity:.85}
.ui-row>b{flex:1;font-weight:inherit}
.ui-row small{display:block;font-size:13t;line-height:1.25;opacity:.7}
.ui-row.on{background:var(--g-accent);color:var(--g-accent-ink)}
.ui-pips{display:flex;gap:4u;align-items:center;padding:12u 0;touch-action:none}
.ui-pips i{width:11u;height:20u;border-radius:3u;background:currentColor;opacity:.22;transition:opacity .1s,transform .16s var(--spring)}
.ui-pips i.y{opacity:1}
.ui-pick{display:inline-flex;align-items:center;gap:4u;min-width:150u;justify-content:space-between}
.ui-pick>span{flex:1;text-align:center;font-weight:700}
.ui-pick>span .ic{font-size:.85em;margin-right:5u}.ui-pick>span small{font-weight:500;margin-top:2u}.ui-pick.shut>span{opacity:.75}
.ui-pick>button{width:34u;height:38u;display:grid;place-items:center;font-size:15u;opacity:.75}
.ui-pick>button:hover{opacity:1}
.tall .ui-pick{min-width:128u}.tall .ui-pips{gap:3u}.tall .ui-pips i{max-width:8.5u}.tall .ui-row{gap:9u}.tall .ui-row>b{line-height:1.12}
.how-lead{display:flex;gap:14u;align-items:center;padding:12u 18u;margin:0 0 6u;border-radius:var(--g-round);background:var(--g-accent);color:var(--g-accent-ink);--em:var(--g-accent-ink)}.how-lead p{font-size:21t;line-height:1.3;font-weight:600;text-wrap:balance}.how-lead em{text-decoration:underline;text-decoration-thickness:.09em;text-underline-offset:.16em}.how-lead>.ic{font-size:30u}
.how-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(188u,1fr));gap:11u}
.how-card{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:3u;padding:9u 9u 11u;border-radius:var(--g-round);background:rgba(128,128,128,.13)}
.how-card>.k{display:flex;align-items:center;justify-content:center;min-height:44u;font-size:26t}.how-card>.k .g-glyph{margin:0}.how-card>b{font-size:18t;line-height:1.15}.how-card>small{font-size:15t;line-height:1.3;opacity:.85;text-wrap:balance}.how-card small .g-glyph{font-size:.85em}
.how-card>.art{position:relative;display:grid;place-items:center;width:100%;height:136u;border-radius:calc(var(--g-round)*.7);background:var(--g-stage);overflow:hidden;font-size:62u;--c:var(--g-accent)}.how-card>.art img,.how-card>.art canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.how-card>.art.stage img{transform:scale(1.1) translateY(-8%)}
.posed .how-card>.k{margin-top:-26u;position:relative;z-index:2;min-height:40u;filter:drop-shadow(0 2u 5u rgba(0,0,0,.4))}
.flat .how-card{flex-direction:row;flex-wrap:wrap;text-align:left;justify-content:flex-start;padding:9u 14u;gap:3u 14u;min-height:64u}.flat .how-card>.k{min-width:62u;font-size:29t}.flat .how-card>b{flex:1}.flat .how-card>small{flex:1 0 100%;padding-bottom:3u;text-wrap:pretty}.flat .how-card>small.brief{flex:0 1 auto;padding:0}.how-cards.flat{grid-template-columns:repeat(auto-fill,minmax(236u,1fr))}
.things .how-card>.art{width:66u;height:66u;border-radius:50%;background:var(--c);color:#fff;font-size:36u;margin-bottom:3u}.things .how-card>.art svg{filter:drop-shadow(0 2u 3u rgba(0,0,0,.35))}.things .photo{background:var(--g-stage)}.things .photo img,.things .photo canvas{object-fit:cover}.how-cards.things{grid-template-columns:repeat(auto-fill,minmax(148u,1fr))}
.how-tips{display:grid;grid-template-columns:repeat(auto-fit,minmax(340u,1fr));gap:7u 22u}.how-tips p{position:relative;padding-left:22u;font-size:17t;line-height:1.4}.how-tips p::before{content:'';position:absolute;left:4u;top:.5em;width:9u;height:9u;border-radius:50%;background:var(--g-mark)}
.phone .how-tight .how-card>.art{height:70u}.phone .how-tight .how-lead{padding:5u 12u}
.how-parts.cols{display:grid;gap:0 18u;align-items:start}.how-parts.below>.how-part:nth-child(3){grid-column:1/-1}.how-parts.cols:not(.below) .how-tips{grid-template-columns:1fr}.how-parts.cols .ui-group{margin-top:10u}.how-parts.cols .how-cards.flat{grid-template-columns:repeat(auto-fill,minmax(150u,1fr))}
.how-parts.cols .how-cards.things{grid-template-columns:repeat(auto-fill,minmax(104u,1fr))}.how-parts.rows .how-cards.things{grid-template-columns:repeat(auto-fill,minmax(205u,1fr))}.rows .things .how-card{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto 1fr;gap:1u 11u;justify-items:start;text-align:left;padding:8u 11u 9u 9u}.rows .things .how-card>.art{grid-row:1/3;margin:0}.rows .things .how-card>b{align-self:center}.rows .things .how-card>b:last-child{grid-row:1/3}.rows .things .how-card>small{text-wrap:pretty}
.how-tight .how-lead{padding:8u 14u}.how-tight .how-cards{gap:7u}.how-tight .how-card>.art{height:84u}.how-tight .things .how-card>.art{width:50u;height:50u;font-size:28u}.how-wide{max-width:96vw!important;width:96vw!important}
.phone .how-cards{gap:8u;grid-template-columns:repeat(auto-fill,minmax(146u,1fr))}.phone .how-cards.flat{grid-template-columns:repeat(auto-fill,minmax(172u,1fr))}.phone .how-cards.things{grid-template-columns:repeat(auto-fill,minmax(100u,1fr))}.phone .cols .how-cards.flat{grid-template-columns:repeat(auto-fill,minmax(136u,1fr))}.phone .rows .how-cards.things{grid-template-columns:repeat(auto-fill,minmax(190u,1fr))}.phone .how-card>.art{height:92u}.phone .things .how-card>.art{width:54u;height:54u;font-size:30u}.phone .how-lead p{font-size:17t}.phone .how-lead{padding:9u 13u}.phone .how-card>b{font-size:16t}.phone .how-card>small{font-size:13t}.phone .how-tips{grid-template-columns:repeat(auto-fit,minmax(250u,1fr))}.phone .how-tips p{font-size:15t}
/* Settings in two columns where there is room, so that nothing hides below. */
.ui-settings .ui-panel{width:940u}.ui-settings .body{display:grid;grid-template-columns:1fr 1fr;gap:0 26u;align-items:start}.tall .ui-settings .body{grid-template-columns:1fr}.ui-settings .part{margin-bottom:12u}.ui-settings .ui-group{margin-top:2u}
.ui-credits p{margin:0 0 7u;font-size:14t;line-height:1.35}.ui-credits b{font-size:15t}
.ui-credits h3{margin:16u 0 6u;font:700 13t/1 var(--g-font);letter-spacing:.08em;text-transform:uppercase;opacity:.62}

/* ---- key caps and pad buttons ---- */
.ui-key{display:inline-flex;align-items:center;justify-content:center;min-width:27u;height:27u;padding:0 7u;border-radius:6u;background:#f5f6f8;color:#20242c;font:700 13t/1 var(--g-font);text-shadow:none;letter-spacing:0;text-transform:none;box-shadow:0 2.5u 0 #a9afba,0 3u 5u rgba(0,0,0,.35);white-space:nowrap;vertical-align:middle;margin-bottom:2.5u}
.ui-key .ic{font-size:16u}
.ui-key.pad{border-radius:50%;min-width:28u;width:28u;height:28u;padding:0;background:#262a33;color:#fff;box-shadow:inset 0 0 0 1.5u rgba(255,255,255,.25),0 2u 5u rgba(0,0,0,.4);margin-bottom:0}
.ui-key.wide{border-radius:9u;width:auto;padding:0 8u}
.ui-key.a{background:#3aa655}.ui-key.b{background:#d1383d}.ui-key.x{background:#2f74d0}.ui-key.y{background:#e0a21c;color:#241a04}

/* ---- cards: modes, levels, shops, characters ---- */
.ui-pickscreen{justify-content:center;gap:14u}.ui-say{display:contents}
.ui-pickscreen>h2{color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;font-size:48t;position:relative}
.ui-pickscreen>.txt{color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;position:relative;max-width:44em;font-weight:600}
.phone .ui-pickscreen>h2{font-size:36t}.short .ui-pickscreen>h2{font-size:27t}.short .ui-pickscreen{gap:8u}
.ui-purse{position:absolute;right:var(--g-right);top:var(--g-top);display:flex;gap:7u;align-items:center;color:var(--g-hud);text-shadow:var(--g-lift);font:800 24t/1 var(--g-font)}
.ui-purse .ic{color:var(--g-warn)}
.tall .ui-purse,.live .ui-purse,.part .ui-purse{position:relative;right:auto;top:auto}
.ui-cards{position:relative;width:var(--bw,auto);display:flex;flex-wrap:wrap;gap:14u;justify-content:center;max-width:100%;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none;padding:12u}
.ui-cards::-webkit-scrollbar{display:none}
/* menu.ts finds out how wide the cards can be, so that they fill the screen: --cw. */
.ui-card{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;flex:none;width:calc(var(--u)*var(--cw,176));padding:16u 14u 14u;gap:6u;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);transition:transform .2s var(--spring),box-shadow .18s,background-color .14s,color .14s;animation:ui-rise .3s var(--spring) both;animation-delay:calc(var(--i,0)*35ms)}
.ui-card>.pic{position:relative;width:100%;height:calc(var(--u)*var(--cw,176)*var(--pk,.6));display:grid;place-items:center;font-size:calc(var(--u)*var(--cw,176)*var(--pk,.6)*.56);margin-bottom:2u;border-radius:calc(var(--g-round)*.6);overflow:hidden}
.ui-card>.pic canvas,.ui-card>.pic img{width:100%;height:100%;object-fit:contain;display:block}
.ui-card>.pic.photo canvas,.ui-card>.pic.photo img{object-fit:cover}.ui-card>.pic.live{background:var(--g-stage)}.ui-card>.pic.body{height:calc(var(--u)*var(--cw,176)*var(--pk,.6)*1.5)}
.ui-say>b{font:var(--card,700) 20t/1.15 var(--g-font)}.ui-cards.big .ui-say>b{font-size:25t}.ui-cards.big .ui-say>p{font-size:17t}.ui-cards.big .ui-card{padding:18u 18u 18u;gap:8u}
.ui-say>b small{display:inline-block;white-space:nowrap;font-weight:600;font-size:.78em;opacity:.7}.ui-cards.level .ui-say>b small{display:block;margin-top:2u}.ui-say>.best{font:700 14t/1.1 var(--g-font);color:var(--g-strong)}.ui-card.on .best{color:inherit}
.facts{align-self:stretch;margin:auto 0 0;padding-top:4u;font-size:14t;line-height:1.2}.facts div{display:flex;justify-content:space-between;gap:8u;padding:3.5u 2u;box-shadow:inset 0 1u 0 rgba(128,128,128,.3)}.facts dt{opacity:.72;text-align:left}.facts dd{margin:0;font-weight:800;white-space:nowrap}
.ui-say>p{font-size:15t;line-height:1.3;opacity:.82}
.ui-card .cost{display:inline-flex;align-items:center;gap:5u;font-weight:800;margin-top:auto;padding-top:4u}
.ui-card .cost .ic{color:var(--g-warn)}.ui-card .cost.dear .ic{color:inherit}
.ui-card .cost.dear{color:var(--g-dear)}
.ui-card .rank{display:flex;gap:3u;font-size:19u;color:var(--g-warn)}.ui-card .rank .no{opacity:.25;color:inherit}
.ui .stats{width:100%;display:grid;gap:4u;font-size:14t;text-align:left}
.ui .stats div{display:grid;grid-template-columns:5.6em 1fr;gap:7u;align-items:center}
.ui .stats i{display:block;height:7u;border-radius:9u;background:currentColor;opacity:.16;grid-area:1/2}
.ui .stats u{display:block;height:7u;border-radius:9u;background:var(--g-fill);grid-area:1/2;width:calc(var(--v)*100%)}
.ui-card.on{transform:translateY(-5u) scale(1.03)}
.ui-card.off>.pic,.ui-card.off>.num,.ui-card.off>.ui-say>*{opacity:.5}.ui-card.off .why,.ui-card.off .cost{opacity:1!important}
.ui-card .bolt{position:absolute;right:9u;top:9u;font-size:20u;opacity:1!important}
.ui-card.worn{outline:2.5u solid var(--g-good);outline-offset:-2.5u}.ui-card.worn .bolt{color:var(--g-good)}
.ui-cards.level .num{font:400 calc(var(--u)*clamp(44,var(--cw,124)*.42,92))/1.05 var(--g-title)}.ui-cards.level .ui-card{padding:14u 12u;justify-content:center;min-height:calc(var(--u)*min(var(--cw,124),190)*.95)}
.short .ui-card,.short .ui-cards.level .ui-card{padding:10u 10u;gap:3u;min-height:0}.short .ui-card>.pic{height:74u;font-size:44u}.short .ui-card>.pic.body{height:118u}.short .ui-cards.big .ui-say>b{font-size:20t}.short .ui-cards.big .ui-say>p{font-size:15t}.short .ui-cards.big .ui-card{padding:10u}
.ui-cards.strip{flex-wrap:nowrap;justify-content:safe center;overflow-x:auto;overflow-y:hidden;touch-action:pan-x;max-width:none;margin:0 calc(var(--g-right)*-1) 0 calc(var(--g-left)*-1);padding:12u var(--g-right) 12u var(--g-left);width:calc(100% + var(--g-left) + var(--g-right));flex:none}
/* Levels that only have a number. */
.ui-cards.grid{gap:10u}.ui-cards.grid .ui-card{min-height:calc(var(--u)*var(--cw,92)*.86);padding:10u 6u;justify-content:center;gap:5u}.ui-cards.grid .num{font-size:calc(var(--u)*var(--cw,92)*.42)}.ui-cards.grid .rank{font-size:calc(var(--u)*clamp(14,var(--cw,92)*.17,24))}
.short .ui-cards.grid{padding:8u}.short .ui-cards.grid .ui-card{min-height:66u;padding:6u 4u}.short .ui-cards.grid .num{font-size:30t}.ui-cards.grid .bolt{right:7u;top:7u;font-size:17u}.short .ui-cards.grid .bolt{right:4u;top:4u;font-size:14u}
.tall .ui-pickscreen{padding-top:calc(var(--g-top) + 14u)}.tall .ui-pickscreen>.ui-hints,.ui-lobby>.ui-hints{display:none}
.tall .ui-cards{align-content:flex-start}
.ui-cards.tight{gap:10u;--pk:.44}.ui-cards.tight .ui-card{padding:11u 10u}
.ui-cards.roomy{--pk:.82}.ui-cards.roomy.big{--pk:.7}
.ui-cards.over{padding-bottom:34u;-webkit-mask-image:linear-gradient(#000 calc(100% - 34u),transparent);mask-image:linear-gradient(#000 calc(100% - 34u),transparent)}
.ui-stack{display:flex;flex-direction:column;align-items:stretch;gap:9u;min-width:280u}
.ui-stack .ui-btn{justify-content:center}
.ui-slim{width:auto;padding:18u}
.ui-btn.ui-backbtn{position:relative;min-width:0;justify-content:center;padding:0 20u}
.ui-pausescreen{gap:22u}.ui-pausescreen>.txt{position:relative;color:var(--g-hud);font-weight:700}
.ui-pausescreen>.ui-stack,.ui-headline{position:relative}
.ui-pausescreen>.ui-headline{padding-bottom:6u}
.short .ui-pausescreen{gap:10u}.short .ui-stack{gap:5u}
.ui-screen.under>*:not(.ui-veil):not(.ui-scrim):not(.ui-frame):not(.ui-motes){opacity:0!important;pointer-events:none}
.ui-screen.under{pointer-events:none}
/* Paused: what a game has put on the screen by itself is away, like the display. */
.ui.paused>:not([class^="ui-"]),.ui-paused>[class]:not(canvas):not(.ui):not([class^=net]){visibility:hidden!important}
.ui-foot{position:relative;display:flex;justify-content:center}

/* ---- players choosing side by side ---- */
.ui-lobby{gap:12u}.ui-lobby>h2{font-size:42t}.ui-lobby>h2,.ui-lobby>.ui-rules,.ui-lobby>.ui-strip-faces{flex:none}
.ui-seats{position:relative;display:flex;gap:13u;justify-content:center;align-items:stretch;width:min(100%,950u);flex:0 1 auto;min-height:0;padding:7u 4u 4u}
.ui-seat{position:relative;display:flex;flex-direction:column;align-items:center;gap:7u;flex:1 1 0;min-width:0;max-width:320u;min-height:0;padding:12u 11u 10u;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);box-shadow:inset 0 6u 0 var(--c);transition:transform .2s var(--spring),box-shadow .2s;text-align:center;cursor:pointer}
.ui-seat>*{flex:none}
.ui-seat>b{position:absolute;z-index:2;left:8u;top:2u;max-width:calc(100% - 16u);white-space:nowrap;font:800 16t/1.1 var(--g-font);color:var(--ct,var(--c));display:flex;align-items:center;gap:7u;padding:5u 11u;border-radius:99u;background:var(--g-paper);box-shadow:0 2u 8u rgba(0,0,0,.18)}.ui-seat>b .off{width:24u;height:24u;margin:-2u -6u -2u 0;border-radius:50%;display:grid;place-items:center;font-size:11u;background:rgba(128,128,128,.22);color:var(--g-ink)}
.ui-seat button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;-webkit-appearance:none;appearance:none;touch-action:manipulation}
.ui-seat>.pic{position:relative;width:100%;flex:1 1 260u;min-height:70u;display:grid;place-items:center;font-size:78u;border-radius:calc(var(--g-round)*.6);overflow:hidden;background:var(--g-stage)}
.ui-seat>.pic canvas,.ui-seat>.pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block}
/* Creatures bring some air along in their pictures. */
.ui-seat>.stage img{transform:scale(1.12);transform-origin:50% 100%}
/* A stage: light from above in the player's colour, and the ground they stand on. */
.stage::before,.stage::after{content:'';position:absolute;inset:0;z-index:1;pointer-events:none}
.stage::before{background:radial-gradient(ellipse 46% 9% at 50% 88%,var(--c),transparent 72%),linear-gradient(0deg,var(--c),transparent 46%);mix-blend-mode:multiply;opacity:.5}
.stage::after{background:radial-gradient(ellipse 60% 78% at 50% 0,rgba(255,255,255,.5),transparent 72%);mix-blend-mode:soft-light}
.ui-seat>.pick{display:flex;align-items:center;justify-content:space-between;gap:4u;width:100%;font:var(--card,700) 21t/1.1 var(--g-font);min-height:38u;border-radius:var(--g-round)}.ui-seat>.pick>span{flex:1;min-width:0}
.ui-seat>.pick button{width:40u;height:40u;display:grid;place-items:center;font-size:18u;border-radius:50%}.ui-seat>.pick button:hover{background:rgba(128,128,128,.2)}
.ui-seat>p{font-size:15t;line-height:1.25;text-wrap:balance;opacity:.85}.ui-seat>.why{opacity:1;font-weight:700}.ui-seat.shut>.pic{opacity:.45}.ui-seat .pick .ic{margin-right:4u;vertical-align:-.1em}
.ui-seat .pick.lit{background:var(--g-accent);color:var(--g-accent-ink)}
.ui-seat .stats{padding:0 4u}
/* side by side everything lies on the same lines: what one card says more than the others is left free in all of them */
.ui-seat>p.none{visibility:hidden}.ui-seat>p:not(.why){min-height:2.5em}
.ui-seat>.pic{flex-shrink:99}.ui-seat .tail{min-height:2.3em;font-size:14t;display:flex;gap:6u;align-items:center;justify-content:center;opacity:.85}.ui-seat .tail .g-glyph,.ui-seat .tail .g-key,.ui-seat .tail .g-pad{font-size:13t;flex:none}.ui-seat .tail:empty{display:none}
.ui-seat.empty{flex-grow:.82}.ui-seat.cpu>b{font-size:14t}.ui-seat.empty{background:rgba(var(--g-shade),.42);color:var(--g-hud);box-shadow:inset 0 0 0 2.5u rgba(255,255,255,.28);justify-content:center}.ui-seat.empty>b{position:static;color:inherit;background:none;box-shadow:none}.ui-seat.empty>.pic{background:none;opacity:.6;flex-basis:120u}.ui-seat.empty .tail{opacity:1;font-weight:700}
.tight .ui-seat>p:not(.why){display:none}.tight .ui-seat .tail{min-height:1.8em}
.ui-seat.eye{outline:3u solid var(--g-accent);outline-offset:2u}
.ui-seat.ready{box-shadow:inset 0 6u 0 var(--c),0 0 0 4u var(--c);transform:translateY(-4u)}.ui-seat.ready .tail{opacity:1;font-weight:800;font-size:18t;color:var(--g-fine)}
.lots .ui-seat{padding:12u 6u 8u}.lots .ui-seat>p,.lots .ui-seat .stats{display:none}.lots .ui-seat>.pick{font-size:15t;gap:0;padding:0 1u}.lots .ui-seat>.pick button{width:20u;font-size:14u}.lots .ui-seat>.pick>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lots .ui-seat>.pic{flex-basis:170u}.lots .ui-seat .tail{height:2em;white-space:nowrap;gap:4u}.short .lots .ui-seat>.pick button,.tall .lots .ui-seat>.pick button{display:none}.short .lots .ui-seat .tail,.tall .lots .ui-seat .tail{font-size:11t}.short .lots .ui-seat .tail>.ic,.tall .lots .ui-seat .tail>.ic{display:none}
.ui-lobby.bare .ui-seat>.pic{flex-basis:120u}
.solo .ui-seat{flex:0 1 380u;max-width:none}.solo .ui-seat>.pic{flex-basis:280u}.solo .ui-seat>b{display:none!important}.solo .ui-seat>.pick{font-size:27t}.solo .ui-seat>p{font-size:17t}.solo .ui-side{flex:0 1 480u;min-width:0;display:flex;align-items:center}
.ui-strip-faces{position:relative;display:flex;flex-wrap:wrap;gap:9u;justify-content:center;max-width:min(100%,950u);padding:7u 12u;max-height:150u;overflow:auto;scrollbar-width:none}.ui-strip-faces::-webkit-scrollbar{display:none}
.mug{position:relative;width:var(--mug,62u);height:var(--mug,62u);flex:none;border:0;padding:0;background:none;border-radius:calc(var(--g-round)*.7 + 4u);cursor:pointer;-webkit-appearance:none;appearance:none;font:inherit;color:var(--g-ink);transition:transform .16s var(--spring);touch-action:manipulation}
.mug .face{width:100%;height:100%;border-radius:inherit;background:var(--g-stage);color:var(--g-ink);font-size:calc(var(--mug,62u)*.44);box-shadow:0 0 0 2.5u var(--g-paper),0 3u 9u rgba(0,0,0,.35)}.mug .face>span{text-shadow:none;font-size:.7em}
.mug.has .face{box-shadow:0 0 0 4u var(--c),0 3u 9u rgba(0,0,0,.35)}.mug.lit{transform:translateY(-3u) scale(1.12);z-index:1}.mug.lit .face{box-shadow:0 0 0 3u #fff,0 0 0 7u var(--c,var(--g-accent)),0 5u 14u rgba(0,0,0,.45)}.mug.shut .face{opacity:.5}
.words .mug{width:auto;height:44u}.words .mug .face{font-size:17t;padding:0 18u;font-weight:700}.words .mug .face>span{font-size:1em}
.mug .bolt{position:absolute;right:3u;top:3u;font-size:16u;color:#fff;filter:drop-shadow(0 0 2u #000)}.mug>i{position:absolute;left:0;right:0;bottom:-5u;display:flex;justify-content:center;gap:3u}.mug>i u{width:11u;height:11u;border-radius:50%;box-shadow:0 0 0 2u #fff}.mug>i u:first-child:last-child{display:none}
.solo .ui-strip-faces{gap:15u;max-height:100%;padding:16u}
.ui-rules{position:relative;display:flex;gap:12u;align-items:stretch;justify-content:center;max-width:100%}.ui-rules .pills{display:flex;gap:9u;min-width:0;justify-content:center}.ui-rules .ui-btn.main{min-width:170u;min-height:58u}.ui-rules .ui-backbtn{min-height:58u}.ui-btn.dim:not(.on){opacity:.7}
.ui-row.pill{flex-direction:column;align-items:stretch;justify-content:center;gap:0;flex:0 1 auto;min-width:138u;min-height:58u;padding:5u 8u 3u;background:var(--g-paper);color:var(--g-ink);text-align:center}.ui-row.pill>b{flex:none;font-size:14t;line-height:1.1;opacity:.75;font-weight:600;white-space:nowrap}.ui-row.pill .ui-pick{min-width:0;width:100%}.ui-row.pill .ui-pick>span{font-size:18t;line-height:1.1;white-space:nowrap}.ui-row.pill .ui-pick>button{width:30u;height:30u}.ui-row.pill.on{background:var(--g-accent);color:var(--g-accent-ink)}.ui-row.pill .ui-pick small{white-space:normal}
/* five settings share the row evenly, and Back is only its arrow */.ui-rules.many{width:100%}.ui-rules.many .pills{flex:1 1 auto;gap:6u}.ui-rules.many .ui-row.pill{flex:1 1 0;min-width:0;padding:5u 2u 3u}.ui-rules.many .ui-row.pill>b{font-size:13t;overflow:hidden;text-overflow:ellipsis}.ui-rules.many .ui-row.pill .ui-pick>span{font-size:16t;overflow:hidden;text-overflow:ellipsis}.ui-rules.many .ui-row.pill .ui-pick>button{width:22u;height:26u}.ui-rules.many .ui-btn.main{min-width:140u}.ui-rules.many .ui-backbtn .bt{display:none}.ui-rules.many .ui-backbtn{min-width:52u;padding-left:12u;padding-right:12u}
.short .ui-lobby{gap:7u}.short .ui-seats{gap:9u;padding:5u 3u 3u}.short .ui-seat{padding:9u 8u 5u;gap:3u;max-width:270u}.short .ui-seat>b{left:6u;top:1u;padding:3u 8u;font-size:13t}.short .ui-lobby>.ui-hints{display:none}.short .ui-lobby>h2{font-size:25t}.short .ui-seat>.pic{flex-basis:124u;min-height:50u;font-size:44u}.short .ui-seat>p{display:none}.short .ui-seat>.why{display:block;font-size:13t}.short .ui-seat>.pick{font-size:18t;min-height:34u}.short .ui-strip-faces{--mug:42u;flex-wrap:nowrap;justify-content:safe center;max-height:none;overflow:auto hidden;padding:4u 6u 8u}.short .ui-rules{gap:8u;width:100%}.short .ui-rules .pills{overflow-x:auto;scrollbar-width:none;justify-content:safe center;flex:0 1 auto}.short .ui-row.pill{min-width:120u;min-height:46u;flex:none}.short .ui-rules .ui-btn.main,.short .ui-rules .ui-backbtn{min-height:46u;min-width:0;flex:none}.short .ui-lobby .stats{gap:2u;font-size:13t}
.short .ui-rules.many .ui-row.pill>b{font-size:11t}.short .ui-rules.many .ui-row.pill .ui-pick>span{font-size:13t}.short .ui-rules.many .ui-row.pill .ui-pick>button{width:15u}.short .ui-rules.many .pills{flex:1 1 auto}.short .ui-rules.many .ui-btn.main{min-width:112u;padding-left:12u;padding-right:14u}.tall .ui-rules.many .ui-row.pill{flex:1 1 30%;min-width:96u}.tall .ui-rules.many .ui-backbtn .bt{display:block}
.short .solo .ui-seat>.pic{flex-basis:170u}.short .solo .ui-strip-faces{flex-wrap:wrap;padding:14u;justify-content:center;overflow:hidden auto;gap:10u}
.tall .ui-lobby{padding-top:var(--g-top)}.tall .ui-seats{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:9u;flex:0 1 560u}.tall .ui-seat{grid-column:span 6;max-width:none}.tall .alone .ui-seats{grid-template-rows:minmax(0,1.5fr) minmax(0,1fr)}.tall .alone .ui-seat{grid-column:span 4;padding:8u 6u 6u}.tall .alone .ui-seat:first-child{grid-column:span 12}.tall .alone .ui-seat:nth-last-child(2):nth-child(2){grid-column:span 6}.tall .alone .ui-seat:nth-child(3):last-child{grid-column:span 6}.tall .alone .ui-seat:nth-child(2):last-child{grid-column:span 12}.tall .ui-lobby:not(.alone) .ui-seat>p:not(.why),.tall .alone .ui-seat:not(:first-child)>p,.tall .alone .ui-seat:not(:first-child) .stats{display:none}.tall .alone .ui-seat:not(:first-child)>.pick{font-size:16t}.tall .alone .ui-seat:not(:first-child)>.pick button{width:26u}.tall .alone .ui-seat:not(:first-child)>b{left:5u;top:2u;padding:3u 7u;font-size:13t}.tall .ui-seat>.pic{min-height:50u}
.tall .ui-strip-faces{--mug:46u;gap:8u;max-height:116u}.tall .ui-rules{flex-wrap:wrap;gap:8u;width:100%}.tall .ui-rules .pills{order:-1;flex:1 0 100%;flex-wrap:wrap;gap:7u}.tall .ui-row.pill{flex:1 1 30%;min-width:104u;min-height:50u}.tall .ui-rules .ui-btn.main{flex:1;min-height:56u}.tall .solo .ui-seats{display:flex;flex-direction:column;align-items:center;flex:0 1 auto}.tall .solo .ui-seat{flex:0 1 auto;width:100%;height:440u}.tall .solo .ui-side{flex:none;width:100%;justify-content:center}.tall .solo .ui-strip-faces{max-height:210u;padding:12u}.tall .lots .ui-seat{grid-column:span 4!important}.tall .lots .ui-seat:first-child:nth-last-child(n+7),.tall .lots .ui-seat:first-child:nth-last-child(n+7)~.ui-seat{grid-column:span 3!important}.tall .lots .ui-seats{grid-template-rows:none!important}

/* ---- who somebody is: a face on their colour ---- */
.face{position:relative;flex:none;display:grid;place-items:center;border-radius:50%;overflow:hidden;background:var(--c,var(--g-stage));color:#fff;font-weight:800;line-height:1}
.face img,.face canvas{width:100%;height:100%;object-fit:cover;display:block}.face>span{text-shadow:0 1u 3u rgba(0,0,0,.5)}

/* ---- results ---- */
.ui-reportscreen{gap:12u}.ui-reportscreen>.ui-headline{position:relative}
.ui-report{width:500u;overflow:hidden}.ui-report>.txt{padding:16u 26u 0;text-align:center;font-size:16t}
.ui-report>.body{padding:12u 22u 16u;-webkit-mask-image:none;mask-image:none}
.ui-line{display:flex;align-items:center;gap:12u;min-height:40u;padding:4u 6u;box-shadow:inset 0 1u 0 rgba(128,128,128,.3);transition:opacity .16s,transform .22s var(--spring);font-size:17t;line-height:1.2}
.ui-line:first-child{box-shadow:none}
.ui-line>.ic{font-size:24u;width:28u;color:var(--g-mark)}.bare .ui-line>.ic{display:none}
.ui-line>span:nth-child(2){flex:1}.ui-line>b{font:var(--num,800) 21t/1 var(--g-font);white-space:nowrap}
.ui-line.wait{opacity:0;transform:translateX(-16u)}.ui-line.hop>b{animation:ui-hop .28s var(--spring)}
.ui-line.good>b,.ui-line.good>.ic{color:var(--g-fine)}.ui-line.bad>b,.ui-line.bad>.ic{color:var(--g-dear)}.ui-line.warn>.ic{color:var(--g-warn)}
.ui-line.total{margin-top:6u;box-shadow:inset 0 2.5u 0 var(--g-line);padding-top:10u;font-size:20t;font-weight:800}.ui-line.total>b{font-size:32t}
.ui-reportscreen .ui-btn{position:relative;opacity:.72}.ui-reportscreen .ui-btn.ready{opacity:1}
.short .ui-reportscreen{gap:7u}.short .ui-line{min-height:30u;padding:2u 6u}.short .ui-line.total{margin-top:2u;padding-top:5u}.short .ui-line.total>b{font-size:25t}.short .ui-report>.body{padding:6u 18u 8u}.short .ui-report>.txt{padding-top:9u}
.ui-sure .ui-panel{width:460u}.ui-sure .body{padding-bottom:12u}

/* ---- winning and losing ---- */
.ui-end{gap:14u;justify-content:center}
.ui-end .ui-res{position:relative;display:flex;flex-direction:column;align-items:center;gap:14u;max-width:100%;min-height:0}
.ui-end .ui-veil{background:radial-gradient(ellipse 60% 80% at 50% 50%,rgba(var(--g-shade),.62),rgba(var(--g-shade),.24));-webkit-backdrop-filter:blur(2u);backdrop-filter:blur(2u)}
.ui-end.lost .ui-veil{background:radial-gradient(circle at 50% 42%,rgba(var(--g-shade),.55),rgba(var(--g-shade),.86));-webkit-backdrop-filter:blur(2.5u) grayscale(.85);backdrop-filter:blur(2.5u) grayscale(.85)}
.ui-end.lost .ui-headline{filter:saturate(.45) brightness(.88)}
.ui-end.won .ui-res::before{content:'';position:absolute;left:50%;top:50%;width:1500u;height:1500u;margin:-820u 0 0 -750u;background:repeating-conic-gradient(var(--g-glow) 0 6deg,transparent 6deg 18deg);-webkit-mask-image:radial-gradient(circle,rgba(0,0,0,.75),transparent 62%);mask-image:radial-gradient(circle,rgba(0,0,0,.75),transparent 62%);opacity:.55;animation:ui-spin 60s infinite linear;pointer-events:none}
.ui-end .txt{font:600 19t/1.35 var(--g-font);color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;max-width:36em;text-wrap:balance}
.ui-stars{display:flex;gap:10u;font-size:64u;line-height:1;height:72u;align-items:center}
.ui-stars .s{position:relative;width:1em;height:1em;color:rgba(255,255,255,.2);filter:drop-shadow(0 2u 3u rgba(0,0,0,.4))}
.ui-stars .s:nth-child(2){transform:translateY(-10u) scale(1.18)}
.ui-stars .s .ic{position:absolute;inset:0}
.ui-stars .s .y{position:absolute;inset:0;color:#ffce3a;animation:ui-star .5s var(--spring) both}
.ui-stats{display:flex;flex-wrap:wrap;gap:10u;justify-content:center}
.ui-stat{min-width:104u;padding:10u 16u;text-align:center;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);animation:ui-rise .3s var(--spring) both}.ui-stat.wait{opacity:0;animation:none}.ui-stat.hop b{animation:ui-hop .28s var(--spring)}
.ui-stat b{display:block;font:var(--num,800) 28t/1.1 var(--g-font)}
.ui-stat span{font-size:13t;opacity:.75}
.ui-stat i{display:block;font:600 13t/1.2 var(--g-font);opacity:.75;margin-top:3u}.ui-stat i:empty{display:none}.ui-stat.fresh i{opacity:1;color:var(--g-strong);font-weight:800}.ui-stat.fresh i .ic{margin-right:4u;vertical-align:-.1em}.ui-stat.fresh{outline:2.5u solid var(--g-accent);outline-offset:3u}
.ui-end .ui-btns{display:flex;flex-wrap:wrap;gap:12u;justify-content:center;padding-top:4u;flex:none}
.ui-end .ui-btns .ui-btn{min-height:54u}
/* Beside the picture on a wide screen, below it on an upright one. */
.ui-end.beside{align-items:flex-end;padding-right:calc(var(--g-right) + 2.5vw)}.ui-end.beside .ui-res{width:min(44vw,520u)}
.ui-end.beside .ui-veil{background:linear-gradient(90deg,rgba(var(--g-shade),0) 34%,rgba(var(--g-shade),.66) 66%,rgba(var(--g-shade),.8));-webkit-backdrop-filter:none;backdrop-filter:none}
.ui-end.beside.lost:not(.many) .ui-veil{background:linear-gradient(90deg,rgba(var(--g-shade),.3) 30%,rgba(var(--g-shade),.76) 66%,rgba(var(--g-shade),.9));-webkit-backdrop-filter:grayscale(.75);backdrop-filter:grayscale(.75)}
.ui-end.beside.won .ui-res::before{opacity:.26}
.tall .ui-end.beside{align-items:center;justify-content:flex-end;padding-right:var(--g-right);padding-bottom:calc(var(--g-bottom) + 18u)}.tall .ui-end.beside .ui-res{width:100%;max-height:68%}
.tall .ui-end.beside .ui-veil{background:linear-gradient(180deg,rgba(var(--g-shade),0) 26%,rgba(var(--g-shade),.66) 56%,rgba(var(--g-shade),.84))}
.ui-table{position:relative;display:flex;flex-direction:column;gap:6u;width:480u;max-width:100%;min-height:0;padding:3u;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none;--row:54u}.ui-table::-webkit-scrollbar{display:none}
.ui-table div{position:relative;display:flex;align-items:center;gap:11u;flex:none;min-height:var(--row);padding:4u 16u 4u 12u;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);box-shadow:inset 6u 0 0 var(--c,var(--g-line));font-weight:700;font-size:19t;line-height:1.1}
.ui-table .face{width:calc(var(--row) - 10u);height:calc(var(--row) - 10u);font-size:18u;box-shadow:0 0 0 2u var(--c,transparent)}
.ui-table .pl{font:var(--num,800) 24t/1 var(--g-font);font-style:normal;width:1.35em;text-align:center;opacity:.6}.ui-table .p1,.ui-table .p2,.ui-table .p3{opacity:1;color:#3a2a08;background:#ffcf3f;border-radius:50%;height:1.35em;line-height:1.35em;flex:none}.ui-table .p2{background:#cfd8e4;color:#27313f}.ui-table .p3{background:#dd9a5f;color:#331a06}
.ui-table .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ui-table .nm small{display:block;font-size:.72em;font-weight:600;opacity:.75;margin-top:2u;overflow:hidden;text-overflow:ellipsis}
.ui-table em{display:inline-flex;align-items:center;gap:2u;font-size:.8em;--em:var(--g-fine)}.ui-table em.dn{--em:var(--g-dear)}.ui-table em .ic{font-size:.85em}
.ui-table u{text-decoration:none;font-size:.82em;color:var(--g-fine);min-width:2em;text-align:right}.ui-table div>b{font:var(--num,800) 24t/1 var(--g-font);min-width:1.4em;text-align:right;white-space:nowrap}
.ui-table div.me{position:sticky;top:0;bottom:0;z-index:1;outline:3.5u solid var(--g-accent);outline-offset:-1u}
.ui-table.lots{--row:44u;gap:5u}.ui-table.tight{--row:36u;gap:4u}.ui-table.tight div{min-height:var(--row);font-size:16t;padding-top:0;padding-bottom:0}.ui-table.tight .pl,.ui-table.tight div>b{font-size:calc(var(--row)*.64)}.ui-table.tight .nm small{display:none}.ui-table.tight .face{width:calc(var(--row) - 4u);height:calc(var(--row) - 4u);font-size:14u}
/* more rows than there is room for: they fade out where the list goes on */
.ui-table.over{padding-bottom:26u;-webkit-mask-image:linear-gradient(#000 calc(100% - 26u),transparent);mask-image:linear-gradient(#000 calc(100% - 26u),transparent)}.ui-table.over div.me{bottom:26u}
.ui-end .ui-table{flex:0 1 auto;width:100%}
.short .ui-end{gap:8u}.short .ui-end .ui-res{gap:8u}.short .ui-stars{font-size:44u;height:48u}.short .ui-stat{padding:6u 12u;min-width:86u}.short .ui-stat b{font-size:21t}.short .ui-end .ui-btns .ui-btn{min-height:46u}
.short .ui-table{--row:40u;gap:4u}.short .ui-table.tight{--row:33u}
/* Many players on a small screen: their rows come first. */
.crowd .ui-stars{font-size:26u!important;height:30u!important}:is(.crowd,.snug) .ui-stat{display:flex;align-items:baseline;gap:7u;padding:4u 11u!important;min-width:0!important}:is(.crowd,.snug) .ui-stat b{font-size:18t!important}
/* Standings beside a scene that goes on. */
.ui-boarded .g-touch,.ui-boarded .ui-world,.ui-boarded .h-hint{opacity:0!important}
.ui-board{position:absolute;right:var(--r);top:0;bottom:0;margin:auto;height:max-content;max-height:86%;width:min(440u,46%);display:flex;flex-direction:column;gap:9u;padding:14u;border-radius:calc(var(--g-round) + 6u);background:rgba(var(--g-shade),.66);animation:ui-in .34s var(--spring) both}
.ui-board>h2{font-size:30t;text-align:center;color:var(--g-hud);text-shadow:var(--g-lift)}.ui-board .ui-table{width:100%;flex:0 1 auto;min-height:0;overflow:hidden}.ui-board .note{font-size:17t;text-align:center;color:var(--g-hud);text-shadow:var(--g-lift);opacity:.9}.ui-board.out{animation:ui-fade .2s reverse both}
.short .ui-board{padding:9u;gap:6u;max-height:94%;width:min(380u,48%)}.short .ui-board>h2{font-size:20t}.short .ui-board .note{font-size:13t}.short .ui-board .ui-table.lots{gap:2u}.short .ui-board .ui-table.lots.tight{--row:26u}
.tall .ui-board{left:0;right:0;top:auto;bottom:calc(var(--b) + 12u);width:94%;max-height:52%}
.ui-report.ranks{width:560u}.ui-report .ui-table{width:100%;padding:16u 20u 12u;flex:0 1 auto}.ui-report .ui-table.over{padding-bottom:26u}
.ui-line>.face{width:34u;height:34u;margin:0 -3u;font-size:15u}
.chip{display:inline-flex;align-items:center;gap:6u;white-space:nowrap}.chip .face{width:28u;height:28u;font-size:13u;box-shadow:0 0 0 2.5u var(--c)}

/* ---- talking ---- */
.ui.covered .ui-talk{visibility:hidden}
.ui-talk{position:absolute;left:0;right:0;bottom:0;padding:0 var(--g-right) var(--g-bottom) var(--g-left);display:flex;justify-content:center;pointer-events:none}
.ui-box{position:relative;pointer-events:auto;display:flex;gap:16u;width:760u;max-width:100%;min-height:112u;padding:18u 22u;background:var(--g-paper);color:var(--g-ink);border-radius:var(--g-round);animation:ui-up .24s var(--spring) both;cursor:pointer}
.ui-box .face{flex:none;width:104u;height:104u;margin:-4u 0 -4u -8u;border-radius:calc(var(--g-round)*.7);overflow:hidden;background:var(--g-stage);display:grid;place-items:center;font-size:54u}
.ui-box .face canvas,.ui-box .face img{width:100%;height:100%;display:block}
.ui-box .say{flex:1;min-width:0;display:flex;flex-direction:column;gap:4u}
.ui-box .who{font:var(--who,800) 17t/1.1 var(--g-font);color:var(--g-strong)}
.ui-box .words{font-size:19t;line-height:1.36;min-height:2.72em;overflow-wrap:break-word}
.words s,.ui-box .words :is(.g-glyph,.ic){text-decoration:none;opacity:0}.words s.y,.ui-box .words :is(.g-glyph,.ic).y,.ui-box .words .g-glyph .ic{opacity:1}
.ui-box .more{position:absolute;right:18u;bottom:12u;font-size:15u;opacity:0;color:var(--g-strong)}
.ui-box.asks .more{display:none}
.ui-box.done .more{opacity:1;animation:ui-bob .7s infinite alternate ease-in-out}
.ui-choices{display:flex;flex-wrap:wrap;gap:8u;margin-top:8u}
.ui-choices .ui-btn{min-height:42u;font-size:16t;padding:0 18u}
.tall .ui-choices{flex-direction:column;align-items:stretch}.tall .ui-box.asks{flex-wrap:wrap}.tall .ui-box.asks .face{width:64u;height:64u}
/* In a cutscene the words stand on the lower black bar. */
.ui.film .ui-talk{bottom:11%;padding-bottom:10u}
/* Remarks in passing stay above what stands at the bottom of the display. */
.ui-talk.pass{padding:0 var(--sr,var(--g-right)) max(var(--g-bottom),var(--by,0px)) var(--sl,var(--g-left))}
.ui-sub{max-width:44em;text-align:center;color:var(--g-hud);text-shadow:var(--g-lift);font:600 20t/1.35 var(--g-font);padding:8u 16u;margin-bottom:12u;border-radius:var(--g-round);background:rgba(var(--g-shade),.42);animation:ui-fade .2s both}
.ui-sub b{color:var(--em);font-weight:800}
.short .ui-box{min-height:88u;padding:12u 16u}.short .ui-box .face{width:84u;height:84u}.short .ui-box .words{font-size:16t}

/* ---- head-up display ---- */
.ui-hud{position:absolute;padding-top:var(--t,var(--g-top));isolation:isolate;overflow:hidden;color:var(--g-hud);font-weight:700}
/* Hidden behind menus and in cutscenes, all but messages and big lettering. */
.ui-at,.ui-world,.ui-aim,.ui-pause{transition:opacity .2s,visibility .2s}
.ui-hud.talking .ui-world,.ui-hud.talking .h-hint,.ui-hud.away .h-hint{opacity:0;visibility:hidden}
.ui-hud.away>:not(.ui-banner):not(.ui-toasts):not(.ui-alarm):not(.ui-board),.ui-hud.talking .at-b,.ui-hud.talking .at-bl,.ui-hud.talking .at-br{opacity:0;visibility:hidden}
.ui.covered .ui-board,.ui-open .ui-hud.away>.ui-board{opacity:0;visibility:hidden}
.ui-at{position:absolute;display:flex;flex-direction:column;gap:7u;width:max-content;max-width:var(--mw,100%)}
.ui-at>*{flex:none}
.at-tl{left:var(--l);top:var(--t);align-items:flex-start}.at-tr{right:var(--r);top:var(--t);align-items:flex-end}
.at-t{left:0;right:0;margin:auto;top:var(--t);align-items:center}
.at-l{left:var(--l);top:0;bottom:0;margin:auto;height:max-content;align-items:flex-start}.at-r{right:var(--r);top:0;bottom:0;margin:auto;height:max-content;align-items:flex-end}
.at-bl{left:var(--l);bottom:var(--b);align-items:flex-start}.at-br{right:var(--r);bottom:var(--b);align-items:flex-end}
.at-b{left:0;right:0;margin:auto;bottom:var(--b);align-items:center}
.at-c{inset:0;margin:auto;height:max-content;align-items:center}
.h-it{display:flex;align-items:center;gap:8u;text-shadow:var(--g-lift);transition:opacity .2s;line-height:1.1}
/* the shadow is for bare words on the picture; behind words on a plate it only smears */.h-html:not(.bare){text-shadow:none}.h-html:not(.bare) .ic{filter:none}.h-html.plate{display:block;padding:7u 13u;border-radius:calc(var(--g-round)*.6 + 3u);background:rgba(var(--g-shade),.46)}
.h-html :is(button,[data-f]){pointer-events:auto;cursor:pointer}
.h-it .ic{font-size:26u;filter:drop-shadow(0 1u 1.5u rgba(0,0,0,.55))}
.h-it .lab{font-size:13t;opacity:.9}
.h-bar .track{position:relative;width:calc(var(--w,190)*var(--u));height:calc(var(--h,15)*var(--u));background:rgba(var(--g-shade),.62);border-radius:99u;overflow:hidden;box-shadow:0 0 0 2u rgba(var(--g-shade),.55)}
.h-bar .fill,.h-bar .trail{position:absolute;inset:0;border-radius:inherit;transform:translateX(-100%)}
.h-bar .fill{background:linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0) 46%,rgba(0,0,0,.18)),var(--c)}
.h-bar .trail{background:#fff;opacity:.85}
.h-bar .seg{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(100%/var(--s) - 2u),rgba(var(--g-shade),.85) 0 calc(100%/var(--s)))}
.h-bar .n{position:absolute;inset:0;display:grid;place-items:center;font-size:13t;line-height:1;color:#fff;text-shadow:0 0 2u #000,0 1u 2u #000}
.h-bar .ic{color:var(--c)}
.h-bar.low .track{animation:ui-low .6s infinite alternate}.h-bar.low .ic{animation:ui-beat .6s infinite alternate}
.h-bar.flip{flex-direction:row-reverse}
.h-count{font:var(--num,800) 24t/1 var(--g-font)}
.h-count .ic{font-size:27u;color:var(--c,var(--g-warn))}
.h-count small{font-size:.66em;opacity:.8}
.h-text{font-size:18t;max-width:30em;text-align:inherit}
.h-text.small{font-size:14t}.h-text.big{font:var(--num,800) 34t/1 var(--g-font)}.h-text.huge{font:var(--head,400) 64t/1 var(--g-title)}
.h-timer{font:var(--num,800) 30t/1 var(--g-font)}
.h-timer.late{color:var(--g-bad);animation:ui-beat .5s infinite alternate}
.h-goal{max-width:min(400u,66vw);font-size:16t;line-height:1.25;align-items:flex-start;gap:9u;margin-left:-8u;padding:5u 34u 6u 8u;border-radius:5u;background:linear-gradient(90deg,rgba(var(--g-shade),.4),rgba(var(--g-shade),.3) 55%,rgba(var(--g-shade),0))}
.short .h-goal{max-width:29vw;padding-right:14u}
.h-goal.flip{margin:0 -8u 0 0;padding:5u 8u 6u 34u;background:linear-gradient(270deg,rgba(var(--g-shade),.4),rgba(var(--g-shade),.3) 55%,rgba(var(--g-shade),0))}
.h-goal .ic{font-size:19u;color:var(--g-hot);margin-top:1u}
.h-goal b{font-weight:800;color:var(--g-hot);margin-left:6u;white-space:nowrap}
.h-it{transition:opacity .35s}.ui-hud .h-it.rest{opacity:0}.calm .h-goal{order:-1}.calm .h-count{font-size:19t}.calm .h-hint{font-size:16t;padding:5u 16u;white-space:nowrap;max-width:calc(100% - 20u)}.calm .h-hint.wide{white-space:normal}.calm .ui-toast{font-size:15t}
.h-place{flex-direction:column;align-items:flex-start;gap:2u;animation:ui-fade .8s both;text-shadow:0 0 12u rgba(0,0,0,.9),0 1u 2u #000}.h-place b{font:500 25t/1.1 var(--g-title);letter-spacing:.02em}.h-place span{font-size:14t;opacity:.75}
.how-spread .how-card:has(small){grid-column:span 2}.how-plain .how-card .art{display:none}
.h-goal.done .ic{color:var(--g-good)}.h-goal.done span{opacity:.6}
.h-hint{max-width:min(620u,var(--mid,calc(100% - 20u)));padding:9u 20u;border-radius:calc(var(--g-round)*.7 + 5u);background:rgba(var(--g-shade),.72);font-size:20t;line-height:1.45;text-align:center;animation:ui-drop .3s var(--spring) both;transition:opacity .2s,background-color .2s}
.h-hint .ic{color:var(--g-hot)}.h-hint.done{background:var(--g-good);color:#fff;--em:#fff;text-shadow:0 1u 2u rgba(0,0,0,.45)}.h-hint.out{opacity:0}
.short .h-hint{font-size:17t;padding:6u 14u}
.h-slots{gap:6u}
.h-slot{position:relative;width:52u;height:52u;display:grid;place-items:center;border-radius:calc(var(--g-round)*.55 + 3u);background:rgba(var(--g-shade),.55);box-shadow:inset 0 0 0 1.5u rgba(255,255,255,.22);transition:transform .16s var(--spring),box-shadow .14s;pointer-events:auto;cursor:pointer;overflow:hidden}
.h-slot>.ic{font-size:30u}.h-slot canvas{width:100%;height:100%}
.h-slot .q{position:absolute;right:4u;bottom:3u;font-size:13t;line-height:1;text-shadow:0 0 3u #000,0 1u 2u #000}
.h-slot .k{position:absolute;left:4u;top:3u;font-size:13t;line-height:1;opacity:.75;text-shadow:none}
.ui[data-hand=touch] .h-slot .k{display:none}
.h-slot .cd{position:absolute;inset:0;background:rgba(0,0,0,.62);transform-origin:50% 100%;transform:scaleY(0)}
.h-slot.sel{transform:translateY(-4u) scale(1.08);box-shadow:inset 0 0 0 3u var(--g-accent);z-index:1}
.h-slot.nil{opacity:.55}
.h-map{position:relative;width:calc(var(--d)*var(--u));height:calc(var(--d)*var(--u));border-radius:50%;overflow:hidden;box-shadow:0 0 0 3u rgba(var(--g-shade),.55),0 4u 14u rgba(0,0,0,.3)}
.h-map.square{border-radius:calc(var(--g-round)*.6)}
.h-map canvas{position:absolute;inset:0;width:100%;height:100%}
.h-boss{flex-direction:column;gap:5u;align-items:center}
.h-boss .nm{font:var(--head,400) 21t/1 var(--g-title);letter-spacing:var(--ht,0);text-transform:var(--hc,none)}
.h-prompt{padding:7u 14u 7u 9u;border-radius:99u;background:rgba(var(--g-shade),.6);font-size:16t;animation:ui-up .2s var(--spring) both;gap:9u;min-height:42u}
.ui-toasts{position:absolute;left:0;right:0;top:var(--t);transition:top .2s;display:flex;flex-direction:column;align-items:center;gap:6u}
.ui-toast{display:flex;align-items:center;gap:10u;padding:9u 18u 9u 13u;border-radius:99u;background:var(--g-paper);color:var(--g-ink);font-weight:700;font-size:16t;box-shadow:0 4u 16u rgba(0,0,0,.25);animation:ui-drop .3s var(--spring) both;max-width:min(86%,var(--mid,86%))}
.ui-toast{--em:var(--g-strong)}
/* Beside the result, over the picture: a new hat is not hidden under the lettering. */
:not(.tall)>.ui-hud:has(~.ui-end.beside) .ui-toasts{right:48%}
.ui-toast .ic{font-size:21u;color:var(--k,var(--g-accent))}
.ui-toast.out{animation:ui-fade .2s reverse both}
.ui-toast.good{--k:var(--g-good)}.ui-toast.bad{--k:var(--g-bad)}.ui-toast.warn{--k:var(--g-warn)}
.ui-banner{position:absolute;left:0;right:0;transition:top .2s;display:flex;flex-direction:column;align-items:center;gap:8u;text-align:center;animation:ui-ban .34s var(--spring) both}
.ui-banner.out{animation:ui-fade .22s reverse both}
.ui-strip{display:flex;align-items:baseline;justify-content:center;flex-wrap:wrap;gap:2u 12u;max-width:min(86%,var(--mid,86%));padding:7u 22u;color:var(--g-hud);text-shadow:var(--g-lift);text-align:center;background:linear-gradient(90deg,rgba(var(--g-shade),0),rgba(var(--g-shade),.62) 18%,rgba(var(--g-shade),.62) 82%,rgba(var(--g-shade),0))}
.ui-strip b{font:var(--head,400) 25t/1.1 var(--g-title);letter-spacing:var(--ht,0);text-transform:var(--hc,none)}.ui-strip span{font-weight:700;font-size:15t}.ui-strip.out{animation:ui-fade .2s reverse both}
.ui-banner p{font:700 20t/1.2 var(--g-font);text-shadow:var(--g-lift)}
.ui-alarm{position:absolute;left:0;right:0;margin:auto;width:max-content;max-width:86%;display:flex;align-items:center;justify-content:center;gap:12u;padding:7u 24u 8u;border-radius:calc(var(--g-round)*.7 + 5u);background:rgba(var(--g-shade),.72);box-shadow:inset 0 0 0 2.5u var(--g-bad);color:#fff;font:var(--head,800) 32t/1.1 var(--g-title);letter-spacing:var(--ht,0);text-transform:var(--hc,none);text-align:center;animation:ui-warn .5s infinite alternate ease-in-out}
.ui-alarm .ic{color:var(--g-bad);font-size:.95em}.ui-alarm.count{background:none;box-shadow:none;font-size:92u;text-shadow:var(--g-lift);animation:ui-count .96s both}.short .ui-alarm{font-size:24t;padding:5u 18u 6u}.short .ui-alarm.count{font-size:64u}
.w-tag.faint>.w-mark,.w-mark.faint>.nm{opacity:.12}.w-tag>.w-mark,.w-mark>.nm{transition:opacity .2s}
.ui-pause{position:absolute;right:var(--g-right);top:var(--g-top);width:44u;height:44u;display:grid;place-items:center;border-radius:50%;pointer-events:auto;background:rgba(var(--g-shade),.45);color:var(--g-hud);font-size:20u}
.ui-world{position:absolute;inset:0;overflow:hidden}
.w-it{position:absolute;left:0;top:0;pointer-events:none;will-change:transform}
.w-hp{width:58u;margin-left:-29u;height:7u;border-radius:9u;background:rgba(var(--g-shade),.72);overflow:hidden;box-shadow:0 0 0 1.5u rgba(var(--g-shade),.72)}
.w-hp i,.w-hp u{position:absolute;inset:0;transform:translateX(-100%);border-radius:inherit}
.w-hp i{background:var(--c)}.w-hp u{background:#fff;opacity:.85}
.w-tag{display:flex;flex-direction:column;align-items:center}
.w-mark{display:flex;flex-direction:column;align-items:center;gap:1u;width:130u;margin-left:-65u;font-weight:700;color:var(--g-hud);text-shadow:var(--g-lift);font-size:13t;text-align:center;line-height:1.15;transition:opacity .15s;transform-origin:50% 18u}.w-mark.lost{opacity:0}
.w-mark .dot{position:relative;width:36u;height:36u;display:grid;place-items:center;border-radius:50%;background:var(--c);color:var(--ci,#fff);font-size:21u;box-shadow:0 0 0 2.5u #fff,0 3u 9u rgba(0,0,0,.4);text-shadow:none}
.w-mark .ptr{position:absolute;inset:-13u;opacity:0}
.w-mark .ptr::after{content:'';position:absolute;right:-1u;top:50%;margin-top:-7u;border:7u solid transparent;border-left:9u solid #fff;border-right:0;filter:drop-shadow(0 0 2u rgba(0,0,0,.5))}
.w-mark.edge .ptr{opacity:1}.w-mark.edge .nm{opacity:0}
.w-pop{font:var(--pop,800) 22u/1 var(--g-pop,var(--g-font));white-space:nowrap;color:var(--c,#fff);text-shadow:0 0 2u rgba(0,0,0,.9),0 1.5u 0 rgba(0,0,0,.75),0 2u 5u rgba(0,0,0,.5)}
.w-pop span{display:block;transform:translate(-50%,-50%)}
.ui-aim{position:absolute;left:50%;top:50%;width:0;height:0;color:#fff;filter:drop-shadow(0 0 1.5u rgba(0,0,0,.85))}
.ui-aim i{position:absolute;background:currentColor;border-radius:2u}
.ui-aim .hit{position:absolute;opacity:0}

/* ---- the game shows itself: what there is to see, and how to get in ---- */
.ui-show{position:absolute;left:0;right:0;bottom:0;z-index:3;display:flex;flex-direction:column;align-items:center;gap:7u;padding:0 var(--g-right) var(--g-bottom) var(--g-left);text-align:center;color:var(--g-hud);text-shadow:var(--g-lift);pointer-events:none;--em:var(--g-hot)}
.ui-show::before{content:'';position:absolute;inset:-46u 0 0;z-index:-1;background:linear-gradient(rgba(var(--g-shade),0),rgba(var(--g-shade),.62))}
.ui-show-text,.ui-show-key{max-width:min(36em,100%);text-wrap:balance;animation:ui-fade .6s .35s both}
.ui-show-text{font:700 24t/1.25 var(--g-font)}.ui-show-key{font:600 15t/1.3 var(--g-font);animation-delay:.6s}.ui-show-key b{font-weight:800;color:var(--em)}.ui-show-key b::after{content:'·';margin:0 .55em;opacity:.6}.ui-show-key span{animation:ui-wane 1.6s 1.6s infinite alternate ease-in-out}
.short .ui-show{gap:3u}.short .ui-show-text{font-size:19t}.short .ui-show-key{font-size:13t}
@keyframes ui-wane{to{opacity:.4}}
.ui-hud{transition:opacity .15s}.ui-lens .ui-hud{opacity:0}.ui-lens .ui-cut{visibility:hidden}.ui-clip .g-bars button,.ui-clip .ui-pause{display:none!important}
.geco-noui body>:not(#geco):not(script),.geco-noui #geco>:not(canvas):not(.ui):not(#geco-load),.geco-noui .ui>:not(.ui-screen):not(.ui-turn),.geco-noui .ui-clip .ui-screen{visibility:hidden!important}

/* Weak devices: no blur, and the lettering stands still once it has arrived. */
.ui-plain .tl *{animation-iteration-count:1!important}

/* ---- over everything ---- */
.ui-wipe{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:50}
.ui-wipe>*{position:absolute}
.geco-next{--em:var(--g-hot);--load-ink:var(--g-hud);--load-bar:var(--g-lit,var(--g-hot));position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:12u;padding:var(--g-top) var(--g-right) calc(var(--g-bottom) + 3vh) var(--g-left);color:var(--g-hud);text-shadow:var(--g-lift);font:600 16t/1.4 var(--g-font);text-align:center}
.geco-next.geco-card{justify-content:center;gap:16u}.geco-next .geco-bar{margin:0 0 .6em}.geco-next .geco-now>:nth-child(2){flex:none}.geco-next .geco-now>:first-child{flex:1;opacity:1}
.geco-next h2{margin:0;font:var(--tw,700) max(30px,56u)/1.05 var(--g-title);max-width:15em;text-wrap:balance}.geco-next p{margin:0;max-width:34em;text-wrap:balance}.geco-card p{font-size:19t}.geco-card .geco-wait{margin-top:18u;transition:opacity .4s}.geco-done .geco-wait{opacity:0}
.geco-pic>*{display:block;width:auto;height:auto;max-width:min(78vw,460u);max-height:min(34vh,300u);border-radius:var(--g-round)}.geco-pic>svg{width:460u}.geco-hint{opacity:.9}
.ui-turn{position:absolute;inset:0;z-index:60;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18u;background:var(--g-stage,#111);color:var(--g-ink);font:700 20t/1.3 var(--g-font);text-align:center;padding:30u}
.ui-turn .ic{font-size:84u;animation:ui-turn 2.2s infinite cubic-bezier(.6,0,.3,1)}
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
@media (prefers-reduced-motion:reduce){.ui *{animation-duration:.01s!important;animation-delay:0s!important;transition-duration:.01s!important}}
`
const units = (css: string) => css.replace(/(-?\d*\.?\d+)([ut])\b/g, (_, n, k) => k === 'u' ? `calc(var(--u)*${n})` : `max(var(--g-min),calc(var(--u)*${n}))`)
/** The whole stylesheet for a theme. */
export const stylesheet = (t: Theme) => units(BASE + t.css(t) + GRAVE_CSS).replace(/\/\*[^]*?\*\//g, '').replace(/\n+/g, '\n')
