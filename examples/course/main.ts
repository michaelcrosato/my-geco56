import { game, type Place } from 'geco'
// Every piece of a playground in one course: collect the coins, reach the flag on the far island.
game({
  title: 'Skyline Dash', tagline: 'Mind the gap.', look: 'candy', controls: ['jump', 'sprint'],
  page: { about: 'A small knight hops from island to island: over blades, up a spring, across planks that fall, to the star at the end.', icon: 'star', color: '#4a90e2' },
  hub: { genre: 'Platformer', tags: 'arcade', goal: 'Reach the star first', play: ['parallel', 'ghost 2-4'], score: (g) => g.state.coins, label: 'coins', minutes: 3, model: 'Claude Opus 5.6', effort: 'high', harness: 'Claude Code' },
  // Little games out of its parts: each begins where it is played.
  challenges: [
    { id: 'three-coins', verb: 'collect', seconds: 12, goal: 'Take three coins', of: 'coin', target: 3, label: 'coins', tip: '[jump] from step to step' },
    { id: 'three-blades', verb: 'dodge', seconds: 8, goal: 'Over the bridge, and let no blade touch you', at: [15, 3, 22], yaw: Math.PI / 2, to: [30, 3, 22], tip: 'Let them swing by, then [sprint]', lost: (g) => g.player.entity!.hp < 3,
      start: (g) => { for (const c of g.all('coin')) c.remove() /* they would stand before the camera */; for (const x of [18.5, 25.5]) g.hazard('blade', { at: [x, 2.5, 22], rot: Math.PI / 2, size: 5 }) } },
    { id: 'spring', verb: 'jump', seconds: 8, goal: 'Spring up to the stone block', at: [28.6, 3, 22.4], yaw: 0.96, to: [32, 9, 29.4], tip: 'Hop onto the spring, then steer in the air' },
    { id: 'planks', verb: 'escape', seconds: 9, goal: 'Cross the planks before they fall', at: [31, 9, 30.4], yaw: -Math.PI / 2, to: [12, 9, 29] },
    { id: 'every-plank-falls', verb: 'balance', kind: 'hold', seconds: 10, goal: 'Stay up: every plank falls', at: [33, 16, 3], lost: (g) => g.player.entity!.pos.y < 14,
      start: (g) => { for (let i = 0; i < 9; i++) g.platform({ at: [30 + i % 3 * 3, 16, Math.floor(i / 3) * 3], size: [2.4, 2.4], style: 'wood', falls: true }) } },
    { id: 'coin-run', verb: 'collect', kind: 'most', seconds: 60, target: 7, goal: 'As many coins as you can', of: 'coin', label: 'coins' },
    { id: 'whole-way', verb: 'reach', seconds: 150, goal: 'Reach the star on the far island' },
  ],
  play(g) {
    const s = g.state; s.coins = 0; g.sky({ time: 16 })
    const coin = (...l: Place[]) => { for (const pos of l) g.pickup({ shape: 'coin', pos, r: 1.1, tag: 'coin', get: () => { s.coins++ } }) }, save = (at: Place, yaw: number) => g.zone({ pos: at, r: 3.4, enter: () => g.checkpoint(at, yaw) })
    // Meadow, steps, and a ride.
    g.island({ at: [0, 0, 0], r: 6 }); g.platform({ at: [0, 0.6, 8.6], size: [3, 3] }); g.platform({ at: [0, 1.4, 12.6], size: [3, 3], color: '#4a90e2' }); g.platform({ move: [[0, 1.8, 16.8], [6, 3, 20]], size: [3, 3], color: '#f2b233', wait: 0.8 }); coin([0, 1.4, 8.6], [0, 2.2, 12.6], [3, 4, 18.4])
    // Spikes that take turns, then a bridge with a swinging blade.
    g.island({ at: [12, 3, 22], r: 5, style: 'stone' }); save([9, 3, 22], Math.PI / 2); g.hazard('spikes', { at: [11, 3, 22] }); g.hazard('spikes', { at: [13.4, 3, 22], phase: 0.5 }); coin([11, 3.8, 22], [13.4, 3.8, 22])
    g.bridge([16.6, 3, 22], [28, 3, 22], { style: 'rope' }); g.hazard('blade', { at: [22, 2.5, 22], rot: Math.PI / 2, size: 5 }); coin([20, 3.6, 22], [24, 3.6, 22])
    // Up with a spring, past the crusher, over planks that break.
    g.island({ at: [32, 3, 22], r: 4.6 }); save([31, 3, 21], 0); g.spring({ at: [32, 3, 24.8], height: 7.5 }); g.platform({ at: [32, 9, 29], size: [4, 4], style: 'stone' }); g.hazard('crusher', { at: [31, 9, 29] }); coin([32, 7, 25.4], [32, 10, 27])
    for (let i = 0; i < 4; i++) { g.platform({ at: [27.2 - i * 3.6, 9, 29], size: [2.4, 2.4], style: 'wood', falls: true }); if (i % 2) coin([27.2 - i * 3.6, 9.8, 29]) }
    // The workshop: saw and laser, then stairs home.
    g.platform({ at: [11, 9, 29], size: [5, 5], style: 'metal' }); save([12.6, 9, 30.4], -Math.PI / 2); g.hazard('saw', { at: [11, 9, 27.4], move: [[11, 9, 30.6]], seconds: 1.8 }); g.hazard('laser', { at: [9, 9, 29], rot: Math.PI / 2, size: 4.6 }); coin([11, 9.8, 29])
    g.stairs({ from: [6.4, 9, 29], to: [-1, 12, 29], width: 3, style: 'wood', rails: true }); g.platform({ at: [7.6, 9, 29], size: [2.2, 3], style: 'wood' }); coin([4, 11, 29], [1, 12.2, 29])
    g.island({ at: [-6, 12, 29], r: 5.4 }); g.hazard('roller', { at: [-3.6, 12, 29], rot: Math.PI / 2, size: 4 }); g.hazard('fire', { at: [-7, 12, 26.4] }); g.fence([[-9, 12, 25], [-10.6, 12, 29], [-9, 12, 33]], 'picket')
    // Steps three metres wide want somebody who is there at once and stops at once; by himself he would gather speed and carry it on in the air.
    const hero = g.character('toy_knight', { pos: [0, 0, -3], tall: 1.5, control: true, camera: 'third', hp: 3, jumps: 2, jump: 1.8, handling: 'crisp' }); g.checkpoint([0, 0, -3], 0)
    g.update(() => { if (hero.pos.y < -9) hero.hurt(1, { kind: 'fall', force: true }), hero.alive && g.respawn(hero) }); hero.on('death', () => g.after(1.2, () => g.respawn(hero)))
    g.pickup({ shape: 'star', pos: [-8, 13, 29], scale: 2, r: 1.4, get: () => g.win({ stats: { Coins: s.coins, Time: `${Math.round(g.time)} s` }, stars: s.coins > 11 ? 3 : s.coins > 7 ? 2 : 1 }) })
    g.hud.bar('health', hero); g.hud.count('coins', { value: () => s.coins, icon: 'coin' })
  },
})
