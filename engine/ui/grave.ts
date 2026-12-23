// Dark, realistic looks: keys, buttons, signs, goals and subtitles step back, small and the colour of bone. And how a round ends, by its mood.
/** The themes in which nothing may shine that is not in the picture. */
export const GRAVE = new Set(['horror', 'noir', 'cinematic', 'western'])
export type Mood = 'bleak' | 'calm' | 'proud'
/** Low bells and a breath of air, instead of a fanfare. */
export const TOLL = { bleak: [{ wave: 'sine', freq: 55, to: 49, seconds: 6, attack: 0.05, fade: 2.5 }, { wave: 'tri', freq: 82.4, to: 81, seconds: 5, attack: 1.4, fade: 2 }], calm: [{ wave: 'sine', freq: 220, seconds: 5, attack: 0.4, fade: 2.5 }, { wave: 'sine', freq: 329.6, seconds: 5, attack: 1.1, fade: 2.5 }] } as const

export const GRAVE_CSS = /* css */`
.grave{--bone:#cfc6b4;--bone2:rgba(207,198,180,.46)}
.grave .g-key,.grave .ui-key{background:rgba(6,6,6,.5);color:var(--bone);box-shadow:inset 0 0 0 1px var(--bone2);border-radius:.16em;font-weight:500;padding-bottom:0;text-shadow:none}
.grave .g-pad{background:rgba(6,6,6,.5)!important;color:var(--bone)!important;box-shadow:inset 0 0 0 1px var(--bone2)!important}
.grave .g-glyph>svg,.grave .g-mouse{opacity:.78;filter:sepia(.35) brightness(.85)}
.grave .ui-key.a,.grave .ui-key.b,.grave .ui-key.x,.grave .ui-key.y{background:rgba(6,6,6,.5);color:var(--bone)}
.grave .g-btn{color:var(--bone)}
.grave .g-btn::before{background:rgba(5,5,5,.26);box-shadow:inset 0 0 0 1px rgba(207,198,180,.34)}
.grave .g-btn::after{background:var(--bone)}.grave .g-btn.main::after{opacity:.05}.grave .g-btn.on::after{opacity:.5}
.grave .g-btn.main::before{box-shadow:inset 0 0 0 1.5px rgba(207,198,180,.42)}
.grave .g-btn.on::before{box-shadow:inset 0 0 0 1.5px var(--bone)}
.grave .g-btn.glow::before{box-shadow:inset 0 0 0 1.5px var(--bone),0 0 1.1em rgba(207,198,180,.34)}
.grave .g-btn>svg,.grave .g-btn>em,.grave .g-btn>span{opacity:.74}
.grave .g-btn>span{font-weight:500}.grave .g-btn.quiet>span{letter-spacing:-.055em}.grave .g-btn>s{background:rgba(6,6,6,.7);box-shadow:inset 0 0 0 1px var(--bone2);color:var(--bone)}
.grave .g-stick{filter:sepia(.4) brightness(.8);opacity:.46}
.grave .h-prompt{background:rgba(4,4,4,.46);color:var(--bone);font-size:14.5t;min-height:34u;padding:5u 12u 5u 8u;font-weight:500}
.grave .h-goal{background:none;color:var(--bone);font-size:14.5t;opacity:.95;text-shadow:0 1px 3px #000,0 0 8px rgba(0,0,0,.8)}
.grave .ui:not(.tall):not(.short) .h-goal{max-width:33vw}.grave .h-goal .ic{font-size:13u;color:var(--bone2);margin-top:3u}.grave .h-goal b,.grave .h-goal em{color:#e9dfc9;font-weight:600}
.grave .h-hint{background:rgba(4,4,4,.5);color:var(--bone);font-size:15.5t;padding:6u 15u;border-radius:0;font-weight:500}.grave .h-hint.done{background:rgba(4,4,4,.4);opacity:.5}
.grave .h-hint .ic{color:var(--bone2)}
.grave .h-bar{opacity:.78}
.grave .w-mark{color:var(--bone);font-weight:500;font-size:12t}
.grave .w-mark .dot{width:32u;height:32u;font-size:16u;background:rgba(5,5,5,.42);color:var(--bone);box-shadow:inset 0 0 0 1px var(--bone2)}
.grave .w-mark .ptr{inset:-9u}.grave .w-mark .ptr::after{border-width:5u;border-left-width:7u;border-left-color:var(--bone);border-right:0;margin-top:-5u;opacity:.8}
.grave .ui-toast{font-size:14.5t;font-weight:500;padding:6u 14u 6u 10u;border-radius:0;box-shadow:none}.grave .ui-toast .ic{font-size:16u}
.grave .ui-sub{background:rgba(4,4,4,.36);color:#ddd4c2;font-weight:500;font-size:18t;padding:5u 13u;border-radius:0}.grave .ui-sub b{color:#bfa98a;font-weight:600}
.grave .phone .ui-sub{font-size:16px}
/* across the room, and in the hand: as large as the subtitles of a film */.tv .ui-sub,.grave .tv .ui-sub{font-size:calc(var(--g-vh)*1px/25)}.tv .h-prompt,.tv .h-goal,.tv .h-hint,.tv .ui-toast,.tv .ui-caps i,.grave .tv .h-prompt,.grave .tv .h-goal,.grave .tv .h-hint,.grave .tv .ui-toast{font-size:calc(var(--g-vh)*1px/29)}
.phone .ui-sub{font-size:16px;line-height:1.28;max-width:min(38em,64vw);padding:3px 10px;margin-bottom:6px;max-height:calc(var(--g-vh,390)*1px/6);overflow:hidden}
.phone .h-goal{font-size:15px;max-width:36vw;max-height:calc(var(--g-vh,390)*1px/6);overflow:hidden}
.h-prompt .ring{position:relative;display:inline-flex}.h-prompt .ring::after{content:'';position:absolute;inset:-5u;border-radius:50%;background:conic-gradient(var(--g-hot) calc(var(--k,0)*360deg),rgba(255,255,255,.2) 0);-webkit-mask-image:radial-gradient(closest-side,transparent calc(100% - 3.5u),#000 calc(100% - 3u));mask-image:radial-gradient(closest-side,transparent calc(100% - 3.5u),#000 calc(100% - 3u))}
.h-prompt.holds{gap:13u;padding-left:13u}.h-prompt .hw{opacity:.75}.grave .h-prompt .ring::after{background:conic-gradient(#e9dfc9 calc(var(--k,0)*360deg),rgba(207,198,180,.2) 0)}
.ui-caps{position:absolute;pointer-events:none;top:54%;left:calc(var(--g-left) + 26u)}.ui-caps[data-at=right]{left:auto;right:calc(var(--g-right) + 26u)}.ui-caps[data-at=behind]{top:auto;left:0;right:0;text-align:center;bottom:calc(var(--g-bottom) + 14u)}
.ui-caps i{display:inline-block;font:500 14t/1.2 var(--g-font);letter-spacing:.03em;color:var(--bone,#e8e4da);text-shadow:0 0 4u #000,0 1u 2u #000,0 0 14u #000}.ui-caps[data-at=left] i::before{content:'\\2039\\a0'}.ui-caps[data-at=right] i::after{content:'\\a0\\203a'}
.phone .ui-caps{top:34%}.phone .ui-caps[data-at=behind]{top:auto;bottom:calc(var(--g-bottom) + 8px)}.phone .ui-caps i{font-size:15px}.phone .h-prompt,.phone .h-hint,.grave .phone .h-hint,.grave .phone .h-prompt{font-size:15.5px}
/* the end, by its mood */
.ui-end.slow{align-items:center;justify-content:flex-end;padding:0 8vw calc(max(var(--g-bottom),11%) + 1.6vh)}.ui-end.slow>.ui-hints{z-index:2;animation:ui-fade 1.2s ease-out 3.6s both}.ui-end.slow .ui-res{width:min(84vw,900u);max-height:84%;gap:16u}
.ui-end.slow::before,.ui-end.slow::after{content:'';position:absolute;left:0;right:0;height:11%;background:#000;animation:ui-bars 4.5s cubic-bezier(.3,0,.2,1) both}.ui-end.slow::before{top:0;transform-origin:50% 0}.ui-end.slow::after{bottom:0;transform-origin:50% 100%}
.ui-end.slow .ui-veil{background:radial-gradient(ellipse 80% 74% at 50% 40%,rgba(0,0,0,.18),rgba(0,0,0,.86)),linear-gradient(180deg,transparent 34%,rgba(0,0,0,.84));-webkit-backdrop-filter:grayscale(.55) brightness(.72);backdrop-filter:grayscale(.55) brightness(.72);animation:ui-fade 5s ease-in both}
.ui-end.slow.calm .ui-veil{background:linear-gradient(180deg,transparent 30%,rgba(0,0,0,.66));-webkit-backdrop-filter:none;backdrop-filter:none}
.ui-end.slow .ui-res{z-index:1}.ui-end.slow .ui-res::before{display:none!important}.ui-end.slow .ui-res>*{opacity:0;animation:ui-rise 1.8s ease-out 2.2s both}.ui-end.slow .ui-res>.ui-headline{animation-delay:1.1s;filter:none}.ui-end.slow .ui-res>.ui-stats{animation-delay:3s}.ui-end.slow .ui-res>.ui-btns{animation-delay:3.5s;animation-duration:.9s}
.ui-end.slow.quick .ui-res>*{animation-delay:.5s;animation-duration:.8s}.ui-end.slow.quick .ui-res>.ui-headline{animation-delay:.15s}.ui-end.slow.quick .ui-veil{animation-duration:1.6s}.ui-end.slow.quick::before,.ui-end.slow.quick::after{animation-duration:1.8s}
.grave .ui-end.slow .ui-stat{background:none;box-shadow:none;padding:2u 14u;color:#e9dfc9}.grave .ui-end.slow .ui-stat b,.grave .ui-end.slow .ui-stat span{color:inherit;text-shadow:0 1u 4u #000}
/* no rays: pale light from above, light through blinds, gold rules, a low sun */
.grave .ui-end .ui-res::before{display:none!important}.grave .ui-end .ui-stars .y{color:#d9cfba;filter:none}.grave .ui-end .ui-stars{font-size:38u;height:44u;gap:10u}
.grave .ui-end.won.beside::before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 46% 70% at 76% -8%,rgba(214,226,232,.34),transparent 72%);animation:ui-fade 3s ease-out both}
.grave .ui[data-theme=noir] .ui-end.won.beside::before,.grave .ui[data-theme=noir] .ui-end.won.slow .ui-veil::after{content:'';position:absolute;inset:-12% -6%;background:repeating-linear-gradient(180deg,rgba(255,250,238,.17) 0 15u,transparent 21u 34u,rgba(255,250,238,.17) 40u);transform:rotate(-7deg);-webkit-mask-image:radial-gradient(ellipse 34% 56% at 74% 40%,#000 30%,transparent 100%);mask-image:radial-gradient(ellipse 34% 56% at 74% 40%,#000 30%,transparent 100%)}
.grave .ui[data-theme=noir] .ui-end.won.slow .ui-veil::after{opacity:.6;-webkit-mask-image:radial-gradient(ellipse 40% 46% at 50% 42%,#000 20%,transparent 100%);mask-image:radial-gradient(ellipse 40% 46% at 50% 42%,#000 20%,transparent 100%)}
.grave .ui[data-theme=cinematic] .ui-end.won.beside::before{background:linear-gradient(90deg,transparent,rgba(214,182,112,.6),transparent) 100% 13%/52% 1px no-repeat,linear-gradient(90deg,transparent,rgba(214,182,112,.6),transparent) 100% 87%/52% 1px no-repeat}
.grave .ui[data-theme=western] .ui-end.won.beside::before{background:radial-gradient(ellipse 60% 62% at 76% 108%,rgba(255,150,54,.62),rgba(190,70,22,.28) 48%,transparent 76%)}
.grave .ui[data-theme=western] .ui-end.slow .ui-veil{background:radial-gradient(ellipse 90% 60% at 50% 104%,rgba(196,92,28,.5),transparent 74%),radial-gradient(ellipse 80% 74% at 50% 40%,rgba(20,10,4,.18),rgba(14,7,3,.84));-webkit-backdrop-filter:sepia(.7) brightness(.72);backdrop-filter:sepia(.7) brightness(.72)}
.grave .ui[data-theme=western] .ui-end.slow.lost .ui-veil{background:radial-gradient(ellipse 80% 74% at 50% 40%,rgba(20,10,4,.25),rgba(14,7,3,.9))}
@keyframes ui-bars{from{transform:scaleY(0)}}@keyframes ui-rise{from{opacity:0;transform:translateY(8u)}to{opacity:1;transform:none}}
/* a map, a sheet that goes on */
.ui-paper .goon::before,.ui-paper .goon::after{content:none!important}.ui-paper .goon{position:absolute;left:50%;bottom:calc(var(--g-bottom) + 6u);transform:translateX(-50%)!important;z-index:3;background:rgba(8,7,6,.86)!important;color:#e6dcc8!important;text-shadow:none!important;box-shadow:0 0 0 1px rgba(230,220,200,.45)!important;min-height:38u;padding:4u 18u!important;border-radius:0;font-size:15t}
.ui-paper.goes .body{-webkit-mask-image:linear-gradient(#000 82%,transparent 99%)!important;mask-image:linear-gradient(#000 82%,transparent 99%)!important}
`
