import { game } from 'geco'

// Six songs, six bands of animals. Everybody on the stage dances to what you hit.
const BANDS: Record<string, [string, string, string]> = {
  'Tin Parade': ['chick', 'pig', 'rabbit'], 'Neon Harbour': ['fox', 'cat', 'raccoon'], 'Cartridge Kid': ['robot', 'slime', 'robot'],
  'Salt and Thunder': ['penguin', 'bear', 'penguin'], 'Hot Gravy': ['pig', 'panda', 'cat'], 'Night Express': ['cat', 'fox', 'panda'],
}
game({
  title: 'Paws on the Beat', tagline: 'They only dance if you do.', look: 'neon',
  rhythm: { songs: Object.keys(BANDS), lanes: 4, look: 'road', power: 'double' },
  players: { max: 2, bots: false },
  play(g) {
    const r = g.rhythm(), [lead, left, right] = BANDS[r.song.name] ?? ['fox', 'cat', 'panda']
    const cast = [left, right, lead, lead, right, left].map((kind, i) => g.creature(kind as 'fox', { pos: r.spots[i], size: i < 2 ? 2 : 1.5, rot: Math.PI }))
    r.dance(cast)
    g.on('streak', ({ n }: { n: number }) => { if (n) for (const c of cast.slice(0, 2)) g.fx('confetti', c) })
    g.on('miss', () => cast[g.int(0, 1)].expression('sad'))
    g.on('section', (s: { name: string }) => { for (const c of cast) c.expression(s.name === 'chorus' ? 'joy' : 'happy') })
    g.on('power', ({ on }: { on: boolean }) => { if (on) for (const c of cast) g.fx('levelup', c) })
  },
})
