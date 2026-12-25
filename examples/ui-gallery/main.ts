// Every theme of the interface over a scene that suits it. Change the theme with ?theme=neon or the Theme setting.
import { game, deg, THREE, type Game, type LookName, type ThemeName } from 'geco'

const THEMES: Record<ThemeName, { look: LookName; time: number; ground: string; trees: string[]; hut: string; roof: string; hero: string; title: string; tag: string }> = {
  clean: { look: 'natural', time: 15.5, ground: '#7fae58', trees: ['#4f8f3f', '#6aa64a'], hut: '#f3ead9', roof: '#c8573e', hero: '#ff8a3d', title: 'Meadowmere', tag: 'A quiet valley, and everything in it' },
  storybook: { look: 'storybook', time: 17, ground: '#86a94f', trees: ['#5f8a34', '#8a9c3a', '#c98a35'], hut: '#ecd9b0', roof: '#8c4a2c', hero: '#b3361f', title: 'Thornwood Tales', tag: 'Every path has a story' },
  cinematic: { look: 'cinematic', time: 17.6, ground: '#6d6a4a', trees: ['#3f4c33', '#55603a'], hut: '#8f8270', roof: '#4a3f38', hero: '#a3332a', title: 'Fall of the Ancients', tag: 'One blade remains' },
  comic: { look: 'toon', time: 14, ground: '#63c45a', trees: ['#2fa85a', '#8ad14a'], hut: '#ffe9a8', roof: '#f0483c', hero: '#18b4ff', title: 'Knockout City Kids', tag: 'Punch first, ask later' },
  candy: { look: 'candy', time: 13, ground: '#8fe08a', trees: ['#ff8fc8', '#ffd36a', '#a4e4ff'], hut: '#fff3fb', roof: '#ff5fae', hero: '#8a3ff0', title: 'Jelly Jamboree', tag: 'Everybody bounces' },
  craft: { look: 'diorama', time: 15, ground: '#8dbb5e', trees: ['#5a9a4c', '#7bb04e'], hut: '#f1e4c8', roof: '#d9603f', hero: '#4c9fc4', title: 'Paper Harbour', tag: 'Fold it. Float it. Trade it.' },
  neon: { look: 'neon', time: 19, ground: '#2a1f4f', trees: ['#6a2fd0', '#1f6fd0'], hut: '#3a2a66', roof: '#ff2fd0', hero: '#21e6ff', title: 'Night Drive', tag: 'Outrun the sunrise' },
  horror: { look: 'horror', time: 18.4, ground: '#4a4d42', trees: ['#2c3029', '#383c33'], hut: '#5a564c', roof: '#33302c', hero: '#8c8578', title: 'The Cold Ward', tag: 'Do not wake the others' },
  noir: { look: 'noir', time: 17.2, ground: '#6a6a6a', trees: ['#3a3a3a', '#4a4a4a'], hut: '#9a9a9a', roof: '#3a3a3a', hero: '#dddddd', title: 'The Long Rain', tag: 'Everybody in this town lies' },
  western: { look: 'dusty', time: 16.8, ground: '#c79a5c', trees: ['#7c8a45', '#8d9650'], hut: '#b98a56', roof: '#7a4a2a', hero: '#a93c1b', title: 'Gold of Red Rock', tag: 'Dead men dig no graves' },
  scifi: { look: 'scifi', time: 16, ground: '#8b949e', trees: ['#5b7c8c', '#6f93a3'], hut: '#d6dfe6', roof: '#3f6f8f', hero: '#4fd8ff', title: 'Orbital Drift', tag: 'Nine hours of air' },
  soft: { look: 'dream', time: 16.4, ground: '#b9d8a4', trees: ['#f2b3c8', '#cdb8ee', '#f6d3a8'], hut: '#fff4ec', roof: '#c9a4e8', hero: '#ffb3c7', title: 'Cloud Garden', tag: 'Take your time' },
  pixel: { look: 'retro', time: 14, ground: '#3fa34d', trees: ['#1f7a3d', '#2f9a4a'], hut: '#ffccaa', roof: '#ab5236', hero: '#ff004d', title: 'Dungeon Dash', tag: 'Insert courage' },
  tech: { look: 'blueprint', time: 15, ground: '#6f93c4', trees: ['#5b83b8', '#83a7d4'], hut: '#c9dcf2', roof: '#5b7fb0', hero: '#ffb224', title: 'Bridge Works', tag: 'Every bolt counts' },
}
const start = (new URLSearchParams(location.search).get('theme') ?? (window as any).__GECO_TOOL?.theme ?? 'clean') as ThemeName, T = THEMES[start]

/** A stand-in character: a body, a head with a face, a hat. */
function figure(body: string, tall: number, hat: string, skin = '#f2c39b') {
  const o = new THREE.Group(), part = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.75 })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; o.add(m); return m }
  const ball = new THREE.SphereGeometry(1, 28, 20), limb = new THREE.CapsuleGeometry(0.09, 0.42, 6, 14)
  part(new THREE.CapsuleGeometry(0.3, 0.42, 8, 24), body, 0, 0.78, 0); part(limb, '#4a3a32', -0.13, 0.26, 0); part(limb, '#4a3a32', 0.13, 0.26, 0); part(limb, body, -0.38, 0.84, 0.03).rotation.z = -0.3; part(limb, body, 0.38, 0.84, 0.03).rotation.z = 0.3
  part(ball, skin, 0, 1.42, 0, 0.29, 0.28, 0.28); for (const x of [-0.1, 0.1]) { part(ball, '#1d1a22', x, 1.45, 0.262, 0.032, 0.048, 0.02); part(ball, '#ffffff', x + 0.01, 1.467, 0.281, 0.01, 0.012, 0.006) }
  part(ball, skin, 0, 1.39, 0.29, 0.034, 0.03, 0.034); part(new THREE.TorusGeometry(0.06, 0.012, 8, 20, 2.6), '#7a3a30', 0, 1.355, 0.26).rotation.z = 3.4; part(new THREE.CylinderGeometry(0.4, 0.42, 0.035, 32), hat, 0, 1.58, 0); part(new THREE.ConeGeometry(0.27, 0.42, 28), hat, 0, 1.8, 0)
  o.scale.setScalar(tall / 1.95); return o
}
function village(g: Game) {
  g.sky({ time: T.time }); g.plane({ size: [240, 0, 240], mat: T.ground, pos: [0, 0, 0] })
  const cone = new THREE.ConeGeometry(1, 1, 9), blob = new THREE.IcosahedronGeometry(1, 2); void cone; void blob
  for (let i = 0; i < 90; i++) {
    const a = g.range(0, 6.28), r = 11 + g.range(0, 1) ** 0.7 * 60, x = Math.cos(a) * r, z = Math.sin(a) * r, s = g.range(0.8, 1.7), mat = g.pick(T.trees)
    g.cylinder({ pos: [x, 0.7 * s, z], r: 0.16 * s, h: 1.4 * s, mat: '#6b4a32', body: 'none' })
    if (i % 3) g.ball({ pos: [x, 2.3 * s, z], r: 1.15 * s, mat, body: 'none' }); else for (const [y, w] of [[1.7, 1.25], [2.6, 0.95], [3.4, 0.62]]) g.cone({ pos: [x, y * s, z], r: w * s, h: 1.5 * s, mat, body: 'none' })
  }
  for (const [x, z, y] of [[-7, 5, 20], [6, 8, -30], [9, -5, 70], [-9, -7, -60], [1, 13, 5]]) { g.box({ pos: [x, 1.2, z], size: [3.4, 2.4, 3], mat: T.hut, rot: deg(y) }); g.cone({ pos: [x, 3.3, z], r: 3, h: 1.9, mat: T.roof, rot: deg(y + 45), body: 'none' }); g.box({ pos: [x, 0.8, z], size: [0.8, 1.6, 3.12], mat: '#4b3626', rot: deg(y), body: 'none' }) }
  for (let i = 0; i < 12; i++) g.ball({ pos: [g.range(-14, 14), 0.2, g.range(-14, 14)], r: g.range(0.25, 0.8), mat: '#8d8a84', body: 'none' })
  for (let i = 0; i < 9; i++) g.ring({ pos: [Math.cos(i * 0.7) * 5.5, 0.85, Math.sin(i * 0.7) * 5.5], r: 0.3, h: 0.08, mat: { color: '#ffcf3a', metal: 1, rough: 0.25 }, tag: 'coin', body: 'none', update: (_dt, e) => { e.yaw = g.time * 2 + i } })
  const hero = g.add(figure(T.hero, 1.8, '#3d4f74'), { pos: [0, 0, 0], name: 'Mira', hp: 100, rot: 2.4 })
  const foe = g.add(figure('#5c3a78', 2.7, '#2c2036', '#9db07a'), { pos: [4.6, 0, 4.4], name: 'The Guardian', hp: 300, tag: 'enemy', rot: -2.4 }), imp = g.add(figure('#8a3f4f', 1.2, '#43202b', '#9db07a'), { pos: [-3.4, 0, 3.8], name: 'Imp', hp: 30, tag: 'enemy', rot: 2.2 })
  for (const [e, tall] of [[hero, 1.8], [foe, 2.7], [imp, 1.2]] as const) Object.assign(e, { tall, play() { /* as characters do */ } })
  g.player.entity = hero; g.camera.follow(hero, { mode: 'third', distance: 8.5, height: 1.2, pitch: 0.3, yaw: deg(18), collide: false }); return { hero, foe, imp }
}
/** Every kind of row, also in the pause menu. */
const MILL = { wind: 0.4, sails: 4, cloth: 'Linen', lamps: true }
function mill(g: Game) {
  return g.ui.sheet({ title: 'The mill', text: 'The miller lets nobody else touch it.', rows: () => [
    { label: 'Wind', icon: 'gear', slide: [0.4, 0, 1], get: () => MILL.wind, set: (v) => { MILL.wind = v }, reset: true }, { label: 'Sails', slide: [4, 2, 8], get: () => MILL.sails, set: (v) => { MILL.sails = v }, format: (n) => `${n} of 8`, reset: true },
    { label: 'Cloth', group: 'Looks', pick: ['Linen', 'Hemp', { id: 'silk', label: 'Silk', locked: 'Win the harvest' }], get: () => MILL.cloth, set: (v) => { MILL.cloth = v } }, { label: 'Lamps', toggle: true, get: () => MILL.lamps, set: (v) => { MILL.lamps = v }, note: () => MILL.lamps ? 'They burn all night' : 'It is dark in there' },
    { keys: 'interact', group: 'Work' }, { label: 'Hire a hand', icon: 'coin', locked: MILL.sails < 6 && 'With six sails or more', run: async (g) => { if (await g.ask('Four coins a day. Shall he start?', ['Yes', 'No']) === 0) g.hud.toast('He starts at dawn') } }, { id: 'grind', label: 'Let it turn', icon: 'play' } ] })
}

game({
  title: T.title, tagline: T.tag, look: T.look, theme: start, controls: { jump: true, attack: true, roll: true, interact: true, map: true },
  menu: {
    levels: ['Mill Pond', 'Old Quarry', 'Windy Hill', 'Salt Marsh', 'The Gate'].map((label, i) => ({ id: `l${i + 1}`, label })), inOrder: true,
    options: { difficulty: { label: 'Difficulty', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' }, blood: { label: 'Gore', value: false } },
    howto: ['Wind up the *three mills* before nightfall.', 'Press [roll] just before a blow lands to slip past it.'], credits: 'A gallery of the interface',
    pause: [{ label: 'The mill', icon: 'gear', run: mill }], items: [{ id: 'mill', label: 'The mill', icon: 'gear', run: mill }], settings: [{ id: 'creak', label: 'Creaking sails', group: 'sound', slide: [0.6, 0, 1] }],
  },
  play(g) {
    const { hero, foe, imp } = village(g); let coins = 128, t = 0
    g.hud.bar('health', { value: () => hero.hp, max: 100, icon: 'heart' }); g.hud.bar('stamina', { value: () => 0.62 + 0.3 * Math.sin(g.time), icon: 'lightning', color: '#54c26a', width: 150 })
    g.hud.goal('Wind up the *three mills*', () => '1 / 3'); g.hud.count('coins', { value: () => coins, icon: 'coin' }); g.hud.count('keys', { value: () => 2, max: 5, icon: 'key' })
    g.hud.minimap({ range: 26, icons: { coin: '#ffd23a', enemy: { color: '#ff4d4d', icon: 'skull' } } }); g.hud.boss(foe); g.hud.health(imp, { always: true })
    g.hud.marker(foe, { icon: 'swords', color: '#e23c3c', distance: true }); g.hud.marker([40, 30], { icon: 'flag', label: 'Mill', distance: true })
    g.hud.slots('bag', { items: () => [{ icon: 'sword', key: '1' }, { icon: 'bow', key: '2', count: 24 }, { icon: 'bomb', key: '3', count: 3, cooldown: 0.4 }, { icon: 'potion', key: '4', count: 2 }, null], selected: 0 })
    g.hud.prompt('Open the chest', 'interact')
    g.every(1.3, () => { foe.hurt(18); g.hud.popup(foe, 18, { crit: (t++ % 3) === 0 }); if (t % 2) hero.hurt(7) ; coins += 5; imp.hurt(4) })
    ;(g.state as any).show = (what: string) => {
      if (what === 'say') void g.say(hero, 'The *mills* stopped the night the bells fell silent. Press [attack] when you are ready.', { portrait: true })
      if (what === 'ask') void g.ask('Shall we open the old gate?', ['Open it', 'Leave it shut', 'Ask the miller'], { who: 'Old Tam', portrait: 'user' })
      if (what === 'sub') void g.say('Tam', 'Did you hear that? Something moved behind the mill.', { seconds: 6 })
      if (what === 'toast') { g.hud.toast('Checkpoint reached', { icon: 'flag', kind: 'good' }); g.hud.toast('The bridge is out', { kind: 'warn' }) }
      if (what === 'banner') g.hud.banner('Wave 3', 'Fliers incoming')
      if (what === 'shop') void g.menu({ title: 'The Blacksmith', text: 'Take your time. The iron is still warm.', money: coins, items: [{ id: 'sword', label: 'Long sword', text: 'Two hands, twice the reach.', icon: 'sword', cost: 80, stats: { Power: 0.8, Speed: 0.4 } }, { id: 'shield', label: 'Oak shield', text: 'Stops what you see coming.', icon: 'shield', cost: 45, stats: { Power: 0.1, Speed: 0.7 } }, { id: 'potion', label: 'Red tonic', text: 'Tastes of cherries. Mostly.', icon: 'potion', cost: 15 }, { id: 'crown', label: 'Crown', text: 'Heavy.', icon: 'crown', cost: 900 }] })
      if (what === 'rows') void mill(g)
      if (what === 'win') g.win({ title: 'Victory!', text: 'The valley sees the morning again.', stars: 2, stats: { Time: '4:12', Coins: 248, Secrets: '2 / 3' }, delay: 0 })
      if (what === 'lose') g.lose({ text: 'The last mill stands still.', stats: { Wave: 7, Kills: 41 }, delay: 0 })
      if (what === 'scores') g.win({ title: 'Red wins!', scores: [{ name: 'Player 1', score: 12, color: '#ff5a4e' }, { name: 'CPU 3', score: 9, color: '#ffc53a' }, { name: 'Player 2', score: 7, color: '#3f9bff' }, { name: 'CPU 4', score: 2, color: '#49cf73' }], delay: 0, next: { label: 'Next round' } })
    }
  },
})
