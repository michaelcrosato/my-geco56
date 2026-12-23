import { game } from 'geco'
import { station } from './station'
import { dawn } from './dawn'
import { ENDINGS } from './data'

game({
  title: 'Last Light', tagline: 'Kvitholm Station, 80° North. The sun comes back at 11:52.', look: 'horror',
  theme: { base: 'horror', accent: '#ffb35c', title: 'big_shoulders_stencil' },
  controls: {
    fire: true, interact: true, crouch: { label: 'Sneak', touch: 'big' }, light: { label: 'Torch' }, throw: { label: 'Throw a bottle', icon: 'bottle', key: 'Q' },
    flare: { label: 'Throw a flare', icon: 'flame', key: 'G', pad: 'left', touch: 'small' }, sprint: { label: 'Run / hold breath' }, aim: { touch: false }, reload: { touch: false }, journal: { label: 'Papers', key: 'J' }, map: { touch: false },
  },
  cast: { Marit: { voice: 'heart', as: 'radio', pace: 0.92 }, 'Longyear Air': { voice: 'daniel', as: 'radio' }, '': false as any },
  music: { title: { style: 'horror', seed: 4 }, play: { style: 'horror' }, dawn: { style: 'calm' } },
  menu: {
    options: { difficulty: { label: 'Difficulty', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' } },
    howto: [
      { title: 'The Listener', icon: 'ear', text: 'Blind. It hears you run, shoot and slam doors. *Sneak*, stand still, or throw a bottle and let it follow the noise.' },
      { title: 'The Moth', icon: 'light_bulb', text: 'It wants light, and does not care whose. *Torch off*, or throw a flare: it always takes the brighter thing.' },
      { title: 'The Still', icon: 'eye', text: 'They move only while no light falls on them. *Keep your torch on them* and walk backwards.' },
      { title: 'The torch', icon: 'flashlight', text: 'A battery lasts under three minutes. Lit rooms cost nothing: save it for the dark. The generator shed has a charger.' },
    ],
    items: [{ id: 'endings', label: 'Endings', icon: 'book', run: (g) => {
      const got = g.save.endings ?? {}
      return g.report({ title: 'Four ways out', next: 'Back', rows: Object.entries(ENDINGS).map(([id, e]) => ({ icon: got[id] ? 'check' : 'padlock', label: got[id] ? e.title : e.hint, value: got[id] ? 'Seen' : '—', kind: got[id] ? 'good' as const : undefined })) })
    } }],
    words: { play: 'Wake up' },
  },
  scenes: { play: station, dawn },
})
