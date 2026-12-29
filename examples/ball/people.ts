import type { BodyMaker, FleshOptions } from 'geco'

/** Six who are in no library. Each says how he is built, how he stands and walks and whose voice he has; then what one sees of him. */
export const BODIES: Record<string, [FleshOptions, (b: BodyMaker) => void]> = {
  pip: [{ build: 'child', voice: 'child', moves: { walk: 'walk_happy' }, mood: 'smile' }, (b) => {
    b.skin({ color: '#8c5a3c', freckles: true }).hair('braids', '#2a1a12').mouth({ teeth: 'gap' }); b.wear('raincoat').wear('rainhat').wear('wellies', '#d8432f')
  }],
  granny: [{ build: 'elder', voice: 'woman', moves: { idle: 'idle_calm', walk: 'walk_relaxed' }, mood: 'smile' }, (b) => {
    b.skin({ color: '#e8b795', age: 0.8 }).head('round').eyes({ color: '#5f87a8' }).nose('potato', { size: 0.9 }).hair('bun', '#e4e2e6')
    b.wear('dress', { color: '#5d5a86', pattern: 'dots', second: '#d9d3ea', sleeves: 1.9 }).wear('apron', '#efe6d2').wear('shawl', '#9c4a58').wear('glasses').wear('slippers', '#8c4a55')
  }],
  prince: [{ voice: 'critter', moves: { idle: 'idle_look', walk: 'walk_formal' } }, (b) => {
    b.head('frog').skin({ color: '#5fa048', belly: '#dfe0a4' })
    b.wear('tailcoat', { color: '#6a2440', metal: '#e0b34a' }).wear('waistcoat', '#d8a83c').wear('ruff', '#f4efe2').wear('breeches', '#e8dcc2').wear('crown', { size: 0.8 })
  }],
  captain: [{ fat: 0.5, voice: 'man', moves: { walk: 'walk_drunk' } }, (b) => {
    b.skin({ color: '#c98a62', age: 0.45 }).head('square').nose('hook').hair('short', '#7d7a78').beard('long', '#8f8c88').hands({ left: 'hook' }).feet({ right: 'peg' })
    b.wear('coat', { color: '#25395a', metal: '#d8a83c', trim: '#c9a24a' }).wear('shirt', { color: '#e9e2d0', pattern: 'hoops', second: '#a83a32' }).wear('belt').wear('captain').wear('patch', { side: 'left' })
  }],
  // Somebody made of kitchen things: no flesh at all, only parts of one's own on the bones.
  kettle: [{ voice: 'robot', legs: 0.9, moves: { idle: 'idle_alert' } }, (b) => {
    b.head('none').bare().without('trunk', 'arms', 'legs', 'hands', 'feet', 'neck')
    b.put('head', (m) => {
      m.paint('#4f9aa8', 'gloss'); m.ball(0.13).scale(1.12, 0.92, 1.12).at(0, 0.13); m.lathe([[0.07, 0], [0.066, 0.02], [0.03, 0.05], [0, 0.055]]).at(0, 0.235); m.tube([[0, 0.1, 0.12], [0, 0.12, 0.2], [0, 0.2, 0.24]], 0.024); m.tube([[0, 0.2, -0.12], [0, 0.19, -0.21], [0, 0.09, -0.2], [0, 0.07, -0.12]], 0.013)
      m.paint('gold'); m.ball(0.018).at(0, 0.3); m.both(() => { m.paint('#fff0b8', 'glow'); m.ball(0.026).at(0.055, 0.155, 0.115); m.paint('#26313a', 'gloss'); m.ring(0.032, 0.006).turn(1.47).at(0.055, 0.155, 0.117) })
    })
    b.put('neck', (m) => { m.paint('chrome'); for (let i = 0; i < 4; i++) m.ring(0.04, 0.009).at(0, -0.02 + i * 0.022) })
    b.put('chest', (m) => { m.paint('copper'); m.cylinder(0.19, 0.3).at(0, -0.06, -0.1); m.ring(0.19, 0.012).at(0, 0.09, -0.1); m.ring(0.19, 0.012).at(0, -0.21, -0.1); m.paint('#f2efe6', 'gloss'); m.cylinder(0.075, 0.014).turn(1.57).at(0, -0.03, 0.09); m.paint('#c0392b'); m.box(0.01, 0.06, 0.006).turn(0, 0, -0.6).at(0.012, -0.012, 0.1) })
    b.put('hips', (m) => { m.paint('metal'); m.cylinder(0.075, 0.2).at(0, 0.1, 0.02); m.paint('iron'); m.ball(0.13).scale(1.1, 0.62, 0.9).at(0, -0.02, 0.02) })
    b.put('shoulder', (m) => { m.paint('chrome'); m.ball(0.075).at(0, -0.05) }); b.put('arm', (m) => { m.paint('metal'); m.cylinder(0.022, 0.23).at(0, -0.115) })
    b.put('forearm', (m) => { m.paint('chrome'); m.ball(0.042); m.paint('wood'); m.cylinder(0.032, 0.17).at(0, -0.1); m.paint('metal'); m.cylinder(0.036, 0.03).at(0, -0.2) })
    b.put('handR', (m) => { m.paint('chrome'); m.around(4, 0, () => m.tube([[0, 0, 0], [0.045, -0.06, 0], [0.04, -0.12, 0], [0, -0.16, 0], [-0.04, -0.12, 0], [-0.045, -0.06, 0], [0, 0, 0]], 0.0035)) })
    b.put('handL', (m) => { m.paint('chrome'); m.cylinder(0.007, 0.07).at(0, -0.03); m.ball(0.055).scale(1, 0.5, 1).at(0, -0.11) })
    b.put('thigh', (m) => { m.paint('chrome'); m.ball(0.06); m.paint('metal'); m.cylinder(0.03, 0.36).at(0, -0.2, 0.005) }); b.put('shin', (m) => { m.paint('copper'); m.ball(0.052); m.paint('metal'); m.cylinder(0.034, 0.36).at(0, -0.2, -0.015) }); b.put('foot', (m) => { m.paint('iron'); m.cylinder(0.09, 0.05).at(0, 0.03, 0.05); m.cylinder(0.012, 0.12).turn(1.57).at(0, 0.035, 0.17) })
  }],
  maestro: [{ arms: 1.08, legs: 1.06, thick: 0.85, voice: 'man', moves: { idle: 'idle_look' } }, (b) => {
    b.head('none').skin('#2a2628').wear('tailcoat', { color: '#1c1b22', metal: '#d8b04a' }).wear('shirt', '#f4f0e6').wear('bowtie', '#b8322e').wear('trousers', '#1c1b22').wear('gloves', '#f7f4ec').wear('pointed', '#15141a')
    b.put('neck', (m) => { m.paint('gold'); m.tube([[0, -0.03, 0], [0, 0.06, 0], [0, 0.13, -0.05], [0, 0.22, -0.06], [0, 0.28, 0]], 0.02) })
    b.put('head', (m) => { m.paint('gold'); m.lathe([[0.02, 0], [0.028, 0.06], [0.05, 0.13], [0.1, 0.2], [0.19, 0.255], [0.205, 0.262], [0.2, 0.27], [0.18, 0.262], [0.09, 0.207], [0.04, 0.137], [0.015, 0.06]]).turn(1.25).at(0, 0.18, -0.02) })
  }],
}
