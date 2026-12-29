// The orchestra cannot begin without its A. A is a tuning fork, and he is late: 440 metres of strings lie between him and the stage.
// Its own rule: nothing plays by itself. Each beat of the music is a place on the way, so the orchestra follows his feet, and with every note
// he steps on in a row more of it joins in. Whoever stumbles is out of tune until enough of them were right.
import { damp, game, t, tune, type RunnerPiece, type Shown } from 'geco'
import * as stage from './stage'
import { TUNES, type Tune } from './tunes'

const T = tune({ flat: [45, 0, 100], band: [5, 1, 20] }), { BEAT } = stage, LONG = 440, LEVELS = Object.keys(TUNES)
/** One note of the tune: its string, how many eighths it rings, the metre at which it is due. */ interface Note { string: number; long: number; at: number; got: boolean }
/** Metres before its place at which a note can be taken: it waits until it is due, so that all sound together. */ const EARLY = 1, /** So many steps, and all of the orchestra plays. */ FULL = 6
const DOES = ['run', 'jump', 'slide', 'out'], BAND = ['vibes', 'pizzicato', 'upright', 'harp', 'cello', 'strings', 'spiccato', 'clarinet', 'flute', 'horn', 'trumpet', 'brass', 'timpani', 'crash', 'gong']

game({
  title: 'Four Forty', tagline: 'The orchestra waits for its A. A is late.', look: 'cinematic', theme: { accent: '#e8b04a' }, controls: ['jump', 'slide'], sounds: { coin: null },
  menu: {
    levels: [
      { id: 'adagio', label: 'Adagio', text: t`From the New World, by Dvořák` }, { id: 'allegro', label: 'Allegro', text: t`The Ode to Joy, by Beethoven` },
      { id: 'presto', label: 'Presto', text: t`Fate knocks at the door` }, { id: 'encore', label: t`Encore`, text: t`All of it, ever faster, for ever` },
    ], inOrder: true,
    howto: t`Bring the A to the stage, *440 metres* away. Step on the notes: the orchestra follows your feet, and the more in a row, the more of it joins in. Whoever stumbles is out of tune.`,
  },
  page: { about: 'A tuning fork in tails runs over the strings of something enormous, because the orchestra cannot begin without him. The notes he steps on are the tune, and the orchestra follows his feet.', icon: 'violin', color: '#3a1512' },
  loading: { tips: [t`An A has 440 swings in a second, and 440 metres to go.`, t`Four violins wait for one fork.`, t`Every fret of the neck is one beat.`] },
  challenges: [
    { id: 'a-dozen', verb: 'score', seconds: 20, goal: t`A dozen notes in a row`, tip: t`Every fret is a beat`, params: { level: 'allegro' }, score: (g) => g.state.most, target: 12, label: t`in a row` },
    { id: 'five-to-eight', verb: 'reach', seconds: 42, goal: t`Be on the stage in time`, tip: t`Three stumbles, and the concert is off`, params: { level: 'presto' } },
    { id: 'all-night', verb: 'collect', kind: 'most', seconds: 60, goal: t`As many notes as you can`, params: { level: 'encore' }, score: (g) => g.state.hit, target: 50, label: t`notes` },
  ],
  attract: [
    { name: 'ode', params: { level: 'allegro' }, skip: 9, seconds: 10, shots: ['play', 'side'], caption: t`Nothing plays unless *he* does` },
    { name: 'fate', params: { level: 'presto' }, skip: 7, seconds: 9, shots: ['play', 'low'], caption: t`The more notes in a row, the more of them join in` },
  ],
  hub: { genre: 'Action', tags: 'arcade, music', goal: 'Step on the most notes', kind: 'most', seconds: 45, label: 'notes', play: ['parallel', 'ghost 2-4'], model: 'Claude Opus 5.6', effort: 'high', harness: 'Claude Code' },
  dev: { 'The whole orchestra': (g) => { g.state.row = 60 } },
  play(g, { level = 'allegro' }) {
    const s = g.state; Object.assign(s, { row: 0, most: 0, hit: 0, all: 0, flat: 0 }); 
    const endless = level === 'encore', tuned = TUNES[LEVELS.includes(level) ? level : 'allegro'], five = stage.strings(g), giants = [stage.pipes(g), stage.cello(g), stage.drum(g), stage.horn(g), stage.harp(g)], lamps = stage.stand(g); let now: Note | undefined, song = tuned
    const poses = new WeakMap<Shown, Record<'step' | 'hum' | 'squash' | 'was' | 'lean' | 'left' | 'right' | 'up', number>>(), a = g.actor(stage.fork(g), { control: true, solid: false, numbers: { does: 0, ended: 0 }, frame: (dt, me) => walks(dt, me) })
    const run = g.runner(a, {
      lanes: 5, flies: false, speed: endless ? [9, 17] : tuned.speed, long: endless ? undefined : LONG, seed: endless ? undefined : level, hearts: 3, gifts: false, goals: false, ghost: false, coins: stage.note(g),
      style: { like: 'space', beside: false, sky: { space: 'ember' }, road: five.tile, music: false, things: { low: stage.bridge(g), high: stage.bow(g), wall: stage.metronome(g), roller: stage.cymbal(g), finish: stage.curtain(g) } },
      pieces: endless ? Object.fromEntries(LEVELS.flatMap((id) => [0, 4, 8, 12].map((bar) => [`${id} ${bar}`, { long: 16 * BEAT, build: (p: RunnerPiece) => lay(p, TUNES[id], bar, 4, 1) }])))
        : { [level]: { once: true, build(p: RunnerPiece) { lay(p, tuned, 0, 16, 8 * BEAT - p.at); p.when(LONG - 1 - p.at, () => {}); p.put((at) => stage.orchestra(at, giants), LONG - p.at) } } },
      end: () => ends(run.of(a).end === 'finish'),
    }); s.run = run

    /** Lays so many bars of a tune along the strings, and what stands in the way of it. */
    function lay(p: RunnerPiece, u: Tune, first: number, bars: number, from: number) {
      const line = u.bars.slice(first, first + bars).join(''), at = (eighth: number) => from + eighth * BEAT / 2, on = [...line].map((c, i) => { let k = i; while (k > 0 && line[k] === '-') k--; return +line[k] || 0 })
      // Until the tune begins he rings his own note on every beat, and the drum counts the last two, for whoever wants to come in with it.
      for (let i = -14; i < 0; i += 2) if (at(i) > 1) p.when(at(i) - 0.5, (_w, m) => { const o = { volume: 0.45, delay: until(m + 0.5) }; g.music.note('vibes', 69, o); if (i > -6) g.music.note('timpani', i < -2 ? 45 : 40, { ...o, volume: 0.6 }) })
      for (let i = 0; i < line.length; i++) {
        if (+line[i]) { const far = i > 0 && +line[i - 1] && Math.abs(+line[i] - +line[i - 1]) > 1 ? 2.0 : 0; let long = 1; while (line[i + long] === '-') long++; const n: Note = { string: +line[i] - 1, long, at: 0, got: false }; p.coins(at(i) + far, n.string - 2, { count: 1, over: 0, y: 0.75 }); p.when(at(i) - EARLY, (_w, m) => { now = n; n.at = m + EARLY; song = u }); p.when(at(i) + far + 1.4, () => { s.all++; if (!n.got) s.row >>= 1 }) }
        if (i % 4 === 0) { const step = +u.chords[first + (i >> 3)][i >> 2 & 1] - 1; p.when(at(i) - 0.5, (_w, m) => plays(u, step, i, m + 0.5)) }
      }
      for (let i = 0; i + 4 <= line.length; i += 4) {
        // Where the tune is about to be there is nothing; where it rests, something wants to be jumped or slid under.
        const rests = line.slice(i, i + 4) === '----' || line.slice(i, i + 4) === '.---'; if (rests && p.chance(0.4 + u.busy * 0.6)) { if (p.chance(0.55)) p.low(at(i + 1), 'all'); else p.high(at(i + 1), 'all'); continue }
        const taken = new Set<number>(); for (let k = Math.max(0, i - 3); k < i + 7; k++) for (let n = Math.min(on[k] || 9, on[k + 2] || 9); n <= Math.max(on[k] ?? 0, on[k + 2] ?? 0); n++) taken.add(n)   // and those he crosses from one note to the next
        const free = [1, 2, 3, 4, 5].filter((n) => !taken.has(n)); for (const n of free) if (p.chance(u.busy * 0.55)) { const kind = p.pick(['wall', 'low', 'high'] as const); p[kind](at(i + p.pick([0, 2])), n - 3) }
      }
      for (let b = 0; b < line.length / 8; b++) { p.put(p.pick(giants), at(b * 8), p.pick([-1, 1]) * p.range(17, 26)); p.put(p.pick(giants), at(b * 8 + 4), p.pick([-1, 1]) * p.range(30, 44)) } for (let b = 0; b < line.length / 4; b++) for (const x of [-7.2, 7.2]) p.put(lamps, at(b * 4 + 2), x)
    }

    // ---- the music ----
    for (const who of BAND) g.music.note(who, 60, { volume: 0 })     // they take their seats
    const pitch = (step: number) => 69 + song.scale[step % 7] + 12 * Math.floor(step / 7) - s.flat / 100, one = (who: string, step: number, octave: number, o: { volume: number; seconds?: number; pan?: number; delay?: number }) => g.music.note(who, pitch(step) + 12 * octave, o)
    /** Seconds until he is there. */ const until = (metre: number) => { const w = run.of(a); return Math.max(0, (metre - w.metres) / Math.max(4, w.speed)) }
    /** The orchestra, twice in a bar: as much of it as he deserves. */
    function plays(u: Tune, step: number, i: number, due: number) {
      song = u; const beat = BEAT / Math.max(4, run.of(a).speed), wait = until(due), full = s.row / T.band, chord = [0, 2, 4].map((k) => (step + k) % 7); one('pizzicato', step, -2, { volume: 0.7, pan: 0.3, delay: wait }); one('upright', step, step > 3 ? -3 : -2, { volume: 0.5, pan: 0.3, delay: wait })
      if (full > 1) for (const k of chord) if (u.soft) one('strings', k, -1, { volume: 0.4, seconds: beat * 2, pan: -0.3, delay: wait }); else one('spiccato', k, -1, { volume: 0.5, pan: -0.3, delay: wait + beat })
      if (full > 2.6) for (const k of chord) one('horn', k, -1, { volume: 0.4, seconds: beat * 1.8, pan: 0.2, delay: wait }); if (full > 5) { g.music.note('timpani', pitch(step) - 24, { volume: 0.6, delay: wait }); one('brass', step, -1, { volume: 0.45, seconds: beat, delay: wait }) } if (full > 3 && i % 32 === 0) g.music.note('crash', undefined, { volume: 0.4, delay: wait })
    }
    a.on('coin', (_n: number, c: { lane: number }) => {
      const i = c.lane + 2; five.ring(i, a.pos); if (!now || g.demo) return; now.got = true; s.hit++; s.row++; s.most = Math.max(s.most, s.row); s.flat = Math.max(0, s.flat - 7); const seconds = now.long * BEAT / 2 / run.of(a).speed, full = s.row / T.band, delay = until(now.at)
      one('harp', i, 0, { volume: 0.8, delay }); one('pizzicato', i, 0, { volume: 0.7, delay }); if (full > 0.6) one(song.lead, i, 0, { volume: 0.55, seconds, delay }); if (full > 4) one('flute', i, 1, { volume: 0.4, seconds, delay }); if (full > 6) one('trumpet', i, 0, { volume: 0.4, seconds, pan: 0.2, delay })
    })
    a.on('stumble', () => { s.row = 0; s.flat = T.flat; g.hud.popup(a, t`Out of tune!`, { color: '#ff7a6a' }); g.music.note('gong', undefined, { volume: 0.3 }) })

    g.hud.bar('orchestra', { value: () => Math.min(1, s.row / T.band / FULL), max: 1, icon: 'violin', color: '#e8b04a' })
    // There he is: an A for everybody, and then they all have it.
    a.on('finish', () => { s.flat = 0; one('clarinet', 0, 0, { volume: 0.8, seconds: 2.6 }); [['cello', 0, -2], ['cello', 4, -2], ['strings', 0, -1], ['strings', 4, -1], ['strings', 2, 0], ['horn', 0, -1], ['trumpet', 4, 0]].forEach(([who, step, octave], i) => one(who as string, step as number, octave as number, { volume: 0.6, seconds: 2.4, delay: 0.7 + i * 0.09 })); g.music.note('timpani', 45, { volume: 0.8, delay: 1.4 }); g.music.note('crash', undefined, { volume: 0.5, delay: 1.4 }); g.sfx('applause', { delay: 1.8, volume: 0.9 }); g.after(1.4, () => g.fx('petals', a, { scale: 1.5 })) })
    function ends(there: boolean) {
      const stats = { [t`Notes`]: `${s.hit} / ${s.all}`, [t`In a row`]: s.most }, share = s.hit / Math.max(1, s.all)
      if (there && share > 0.4) g.win({ title: share > 0.97 ? t`Standing ovation!` : share > 0.7 ? t`Bravo!` : t`Just in time`, stars: share > 0.97 ? 3 : share > 0.7 ? 2 : 1, stats, best: { [t`Notes`]: s.hit }, delay: 1.6 })
      else g.lose({ title: endless ? t`The curtain falls` : there ? t`Nobody heard a tune` : t`The concert is off`, stats, best: endless ? { [t`Notes`]: s.hit } : undefined, delay: there ? 1.6 : 0.4 })
    }

    // ---- how he goes: stiff legs, like a pair of compasses, and ringing wherever he comes down. Others are shown by it too, so it reads nothing but who is shown ----
    g.update(() => { const { doing, end, going } = run.of(a); a.n.does = end === 'finish' ? 4 : DOES.indexOf(doing); a.n.ended = going.ended }); g.frame((dt) => five.frame(dt))
    function walks(dt: number, me: Shown) {
      let q = poses.get(me); if (!q) poses.set(me, q = { step: 0, hum: 0, squash: 0, was: 0, lean: 0, left: 0, right: 0, up: 0 }); const does = Math.round(me.n.does), v = me.vel.y, { speed } = me, [left, right, tailL, tailR] = ['left', 'right', 'tailL', 'tailR'].map((n) => me.part(n)), all = left.parent!
      q.step += speed * dt * 1.5; if (does !== q.was) { if (q.was === 1) { q.squash = -0.32; q.hum = 1 } else if (does === 1) q.squash = 0.24; q.was = does } q.hum = damp(q.hum, 0, 3, dt); q.squash = damp(q.squash, 0, 11, dt); const wide = Math.min(0.72, speed * 0.075) * Math.sin(q.step)
      const to = [
        { lean: 0.1 + speed * 0.012, left: wide, right: -wide, up: 0.86 * (Math.cos(wide) - 1) + 0.1 * Math.cos(q.step) ** 2 },      // runs
        { lean: -v * 0.035, left: v * 0.07, right: -v * 0.05, up: 0 }, { lean: -1.2, left: 0.16, right: -0.1, up: 0.2 },                // jumps, slides on his back
        { lean: -1.5, left: 0.5, right: -0.4, up: 0.12 }, { lean: Math.max(0, Math.sin(Math.min(3.1, me.n.ended * 1.6 - 1.4))) * 1.1, left: 0, right: 0, up: 0 },   // lies there, bows
      ][does] ?? q
      for (const k of ['lean', 'left', 'right', 'up'] as const) q[k] = damp(q[k], to[k], does ? 16 : 30, dt)
      all.rotation.set(q.lean, 0, does ? 0 : Math.sin(q.step) * 0.05); all.position.y = q.up; all.scale.set(1 - q.squash * 0.45, 1 + q.squash, 1 - q.squash * 0.45); const rings = q.hum * 0.12 * Math.sin(g.time * 190); left.rotation.set(-q.left, 0, rings); right.rotation.set(-q.right, 0, -rings)
      const fly = 0.35 + speed * 0.05 - v * 0.05; tailL.rotation.set(fly + Math.sin(q.step * 2) * 0.16, 0, -0.08); tailR.rotation.set(fly + Math.cos(q.step * 2) * 0.16, 0, 0.08)
    }
    g.light({ on: a, pos: [0, 9, 7], toward: a.pos, cone: 0.42, power: 4, range: 22, shadow: true, color: '#ffe0ae' })
  },
})
