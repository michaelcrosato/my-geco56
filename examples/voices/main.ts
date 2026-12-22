import { game } from 'geco'
// Twenty recorded voices and what can be done to them. Click somebody to hear them: open dist/voices.html and listen.
const CHOIR = { // name, model, what they say about themselves
  heart: ['casual_f_1', 'Hello, I am Heart. Everybody likes me at once, so give me your heroine, or her best friend.'], bella: ['adventurer_f', 'Bella! Treasure, trouble, or both? I am already packed.'], sarah: ['farmer_f', 'I am Sarah. Come in, come in, the soup is still warm.'], aoede: ['priestess', 'They call me Aoede. I sing the old songs, and I remember how they end.'],
  nova: ['pilot_m', 'Nova here. All systems are ready. Say the word, captain.'], kore: ['agent_f', 'Kore. You did not see me, and I was never here.'], sky: ['scout_f', 'I am Sky! From up there I can see the whole valley.'], nicole: ['assassin_f', 'Shhh. I am Nicole. Do not turn around.'],
  emma: ['doctor_f', 'Emma. Do sit down, and tell me where it hurts.'], isabella: ['queen', 'We are Isabella. You may rise.'], michael: ['guard_m_1', 'Michael. The road north is safe, but stay on it after dark.'], puck: ['toon_tiger', 'Puck! I did not steal it. It fell into my bag.'],
  fenrir: ['barbarian', 'Fenrir! Hold the line! They cannot keep this up forever!'], echo: ['merchant', 'Echo. Look around, touch nothing, buy everything.'], daniel: ['detective', 'This is Daniel, with the news at ten. The bridge is still closed.'], onyx: ['villain', 'Onyx. I would not go in there, if I were you.'],
  george: ['mage_m', 'I am George. Long ago, when this hill was an island, a light burned here.'], fable: ['monk', 'Fable is my name, and this is how it began.'], santa: ['king', 'Ho ho ho! I am Santa. Have you all been good?'], lewis: ['blacksmith', 'Lewis. Good steel takes time. So does breakfast.'],
} as const
const BEINGS = { radio: ['space_marine', 'fenrir', 'Red Two, break left! He is on your tail!'], hall: ['police_m', 'michael', 'Ladies and gentlemen, this is the final lap!'], robot: ['toon_robot', 'kore', 'Warning. The reactor is above its limit.'], giant: ['orc', 'george', 'You are late, little knight. This bridge is mine.'], small: ['goblin', 'puck', 'Shiny! Give it to me, tall one!'], ghost: ['mage_f', 'sky', 'Come back to the lake. The water remembers you.'] } as const

game({
  title: 'Voices', tagline: 'Click somebody to hear them', look: 'natural', controls: { pointer: true }, assets: ['wave'],
  play(g) {
    g.sky({ time: 16 }); g.plane({ size: 160, mat: '#7f9a5c' }); g.box({ pos: [0, 0.55, 5.2], size: [20, 1.1, 2.4], mat: 'wood_dark' }); g.camera.look([0, 4.2, -13], [0, 1.5, 2], 40)
    const put = (model: string, at: [number, number], name: string, voice: any, text: string) => g.character(model, { pos: at, rot: Math.PI, name, voice, tag: 'actor', data: { text } })
    Object.entries(CHOIR).forEach(([id, [model, text]], i) => put(model, [(i % 10 - 4.5) * 1.75 + (i > 9 ? 0.4 : -0.4), i > 9 ? 5.2 : 2.6], id[0].toUpperCase() + id.slice(1), id, text))
    Object.entries(BEINGS).forEach(([as, [model, voice, text]], i) => { const x = (i - 2.5) * 2.3; put(model, [x, -2], `${voice} as ${as}`, { voice, as }, text); g.cylinder({ pos: [x, 0.03, -2], r: 0.75, h: 0.06, mat: '#ffb84a', body: 'none' }) })
    let first = true; g.on('click', 'actor', (e) => { first = false; e.play('wave', { upper: true }); void g.speak(e, e.data.text); g.hud.text('who', () => e.name, { at: 'top', size: 'big' }) })
    g.every(9, () => { if (first && !g.demo) { const e = g.pick(g.all('actor')); void g.speak(e, e.data.text) } })
  },
})
