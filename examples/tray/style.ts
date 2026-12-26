/** All of it is ours: a picture book cut out of paper. `u` and `t` grow with the screen; ui-tall, ui-short and ui-open are set by the engine. */
export const CSS = `
.cm{position:absolute;inset:0;pointer-events:none;color:#26315c;font-family:var(--g-font);font-size:16t;line-height:1.35}
.cm button,.cm input,.cm select{font:inherit;color:inherit;pointer-events:auto}
.cm h1,.cm h2{font-family:var(--g-title);font-weight:400;margin:0;line-height:.95}
.cm-shade{background:linear-gradient(90deg,#141a38e8 0,#141a38b8 34%,#141a3800 62%)}
.cm-dim{background:#141a38a8}
.cm-title{display:flex;flex-direction:column;justify-content:center;gap:14u;padding:calc(var(--g-top) + 20u) 20u calc(var(--g-bottom) + 20u) calc(var(--g-left) + 7vw);max-width:46vw;box-sizing:border-box}
.cm-title h1{font-size:74t;color:#fff1d2;text-shadow:0 4u 0 #0d1230}
.cm-title h1 *{font-style:normal;font-weight:400;font-size:.56em;color:#ffb648;margin:0 .1em}
.cm-title p{margin:0 0 6u;color:#d5dcf6;font-size:18t;max-width:24em;text-wrap:balance}
.cm-list{display:flex;flex-direction:column;align-items:flex-start;gap:9u}
.cm-b{border:0;border-radius:14u;background:#fff1d2;padding:11u 20u;font-size:18t!important;min-height:46u;cursor:pointer;box-shadow:0 4u 0 #0d123077;text-align:start}
.cm-b small{opacity:.7;font-size:14t;margin-inline-start:.5em}
.cm-b.big{background:#ffb648;font-size:23t!important;padding:14u 26u}
.cm .ui-on{outline:4u solid #fff;outline-offset:2u;transform:translateX(4u)}
.cm-card{position:absolute;inset:0;margin:auto;width:fit-content;height:fit-content;background:#fff1d2;border-radius:24u;padding:26u 30u;box-shadow:0 10u 0 #0d123066;pointer-events:auto;box-sizing:border-box;max-width:calc(100vw - 24u);max-height:calc(100vh - 24u);overflow:auto}
.cm-card h2{font-size:40t;color:#c2541f;margin-bottom:10u}
.cm-card .cm-b{background:#26315c;color:#fff1d2;box-shadow:none}
.cm-card .cm-b.big{background:#f08a2c;color:#2b1504}
.cm-card .ui-on{outline-color:#f08a2c;transform:none}
.cm-row{display:flex;gap:10u;flex-wrap:wrap;margin-top:14u}
.cm-valleys{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10u;width:min(720u,calc(100vw - 80u))}
.cm-v{border:0;border-radius:16u;background:#f4d9a4;padding:12u 10u;min-height:92u;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5u;cursor:pointer;line-height:1.1}
.cm-v[disabled]{background:#cfd6ea;color:#5d6890;cursor:default}
.cm-suns{display:inline-flex;gap:3u}
.cm-suns i{width:15u;height:15u;border-radius:50%;background:#26315c33;display:inline-block}
.cm-suns i.on{background:#f08a2c}
.cm-end .cm-suns{gap:12u;margin:6u 0 12u}
.cm-end .cm-suns i{width:44u;height:44u}
.cm-end li{margin:4u 0}
.cm-end ul{list-style:none;padding:0;margin:0}
.ui-open .cm-play{visibility:hidden}
.cm-hud{position:absolute;top:calc(var(--g-top) + 12u);left:calc(var(--g-left) + 14u);right:calc(var(--g-right) + 14u);display:flex;justify-content:space-between;align-items:flex-start;gap:12u}
.cm-tag{background:#fff1d2;border-radius:14u;padding:8u 14u;display:flex;gap:10u;align-items:center;font-size:17t;min-height:28u}
.cm-night{margin-inline-start:auto}
.cm-doors{display:flex;gap:4u}
.cm-doors b{width:20u;height:20u;display:grid;place-items:center;color:#26315c55}
.cm-doors b.on{color:#e0741b}
.cm-arc{width:104u;height:40u;display:block}
.cm-pause{border:0;border-radius:14u;background:#fff1d2;width:46u;height:46u;font-size:18t;cursor:pointer}
.cm-hint{position:absolute;left:50%;bottom:calc(var(--g-bottom) + 18u);transform:translateX(-50%);background:#141a38d9;color:#fff1d2;border-radius:14u;padding:9u 18u;font-size:18t;text-align:center;max-width:min(620u,calc(100vw - 40u));box-sizing:border-box;transition:opacity .5s}
.cm-set{display:grid;grid-template-columns:auto minmax(150u,1fr);gap:12u 18u;align-items:center;min-width:min(400u,calc(100vw - 100u))}
.cm-set input{width:100%;min-height:34u;accent-color:#f08a2c}
.cm-set select{background:#fff;border:2u solid #26315c44;border-radius:10u;padding:8u}
.cm-two{display:flex;gap:16u}
.cm-two div{flex:1;border-radius:16u;background:#f4d9a4;padding:14u;text-align:center;min-width:150u}
.cm-two div.on{background:#cfe8b8}
.cm-two b{display:block;font-size:20t}
.cm-thumb{position:absolute;width:120u;height:120u;margin:-60u 0 0 -60u;border:3u solid #fff1d2aa;border-radius:50%}
.ui-tall .cm-hud{flex-wrap:wrap}
.ui-tall .cm-pause{margin-inline-start:auto}
.ui-tall .cm-night{order:3;margin:0}
.ui-tall .cm-title{justify-content:flex-start;max-width:100vw;padding:calc(var(--g-top) + 26u) 24u}
.ui-tall .cm-title h1{font-size:58t}
.ui-tall .cm-title .cm-list{flex-flow:row wrap}
.ui-tall .cm-shade{background:linear-gradient(180deg,#141a38f0 0,#141a38c8 46%,#141a3800 66%)}
.ui-tall .cm-valleys{grid-template-columns:repeat(2,minmax(0,1fr))}
.ui-short .cm-title{gap:7u}
.ui-short .cm-title h1{font-size:46t}
.ui-short .cm-list{flex-flow:row wrap;max-width:52vw}
.ui-short .cm-title{max-width:56vw}
`
