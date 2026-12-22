// Everything that can be heard, on buttons: open dist/soundboard.html and listen. To hear recordings too, add their names to assets.
import { game, type EngineKind, type VoiceKind } from 'geco'
import { RECIPES } from 'geco/audio/recipes'
import { STYLES } from 'geco/audio/styles'
import { MOTORS } from 'geco/audio/engines'
import { VOICES } from 'geco/audio/voice'
import { PLACES } from 'geco/audio/ambience'
game({
  title: 'Soundboard', assets: ['orchestral', 'battle', 'dungeon', 'folk', 'pirate', 'chiptune', 'synthwave', 'lofi', 'techno', 'horror', 'jazz', 'western', 'ambient', 'tribal', 'puzzle', 'heavymetal', 'calm', 'funk', 'eastern', 'winter'],
  play(g) {
    g.sky({ time: 15 }); g.camera.look([0, 3, -9], [0, 1, 0]); const b = g.box({ pos: [0, 1, 0], mat: 'tomato' })
    const page = document.createElement('div'); page.style.cssText = 'position:absolute;inset:0;overflow:auto;padding:18px 22px;font:14px/1.4 system-ui;color:#eef;background:#0f1420cc;touch-action:auto;user-select:text'; g.root.append(page)
    page.innerHTML = '<style>h2{margin:18px 0 8px;font-size:17px}button{margin:2px;padding:6px 10px;border:0;border-radius:7px;background:#2b3a55;color:#fff;font:inherit;cursor:pointer}button:hover{background:#3f5a8a}button.on{background:#e2743a}label{margin-right:18px}input{vertical-align:middle}</style><h1>Soundboard</h1><label>Mood <input id=mood type=range min=0 max=1 step=.01 value=.5></label><label>Seed <input id=seed type=number value=1 min=1 style="width:4em"></label><label>Pitch <input id=pitch type=range min=.5 max=2 step=.01 value=1></label><button id=stop>Stop all</button> <span id=info></span>'
    const $ = (id: string) => page.querySelector('#' + id) as HTMLInputElement, group = (title: string, names: string[], fn: (n: string, el: HTMLButtonElement) => void) => { const h = document.createElement('h2'); h.textContent = title; page.append(h); for (const n of names) { const x = document.createElement('button'); x.textContent = n; x.onclick = () => fn(n, x); page.append(x) } }
    group('Music', Object.keys(STYLES), (style) => g.music({ style, seed: +$('seed').value, intensity: +$('mood').value }))
    group('Flourishes', ['win', 'lose', 'discovery', 'danger'], (k) => g.music.stinger(k as any))
    group('Synthesised', Object.keys(RECIPES), (n) => { const s = g.sfx('synth:' + n, { pitch: +$('pitch').value }); if (RECIPES[n].loop) setTimeout(() => s.stop(0.5), 5000) })
    if (g.assets.names('sfx').length > 2) group('Recorded', g.assets.names('sfx'), (n) => g.sfx(n, { pitch: +$('pitch').value }))
    group('Places', Object.keys(PLACES), (n) => g.ambience(n))
    group('Motors (three seconds up, two down)', Object.keys(MOTORS), (k) => { const m = g.audio.engine(k as EngineKind, { at: b }), t0 = performance.now(), id = setInterval(() => { const t = (performance.now() - t0) / 1000; m.set(t < 1 ? 0 : t < 4 ? (t - 1) / 3 : Math.max(0, 1 - (t - 4) / 2), t > 1 && t < 4 ? 1 : 0); if (t > 7) { m.stop(); clearInterval(id) } }, 30) })
    group('Voices', VOICES, (kind) => g.audio.voice('Hello there, traveller! Have you come to see the old lighthouse?', { kind: kind as VoiceKind }))
    group('Rooms', ['auto', 'none', 'room', 'hall', 'cave', 'tunnel', 'cathedral', 'outdoor'], (k) => { g.audio.reverb(k as any); g.sfx('synth:break_wood', { at: b }) })
    $('mood').oninput = () => g.music.mood(+$('mood').value); $('stop').onclick = () => { g.music(null); g.ambience(null) }
    g.frame(() => { $('info').textContent = `${g.music.now ?? 'no music'}  ${g.music.bpm} bpm  beat ${g.music.beat.toFixed(1)}  ${g.audio.level.toFixed(0)} dB` })
  },
})
