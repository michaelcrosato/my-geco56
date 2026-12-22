import { game } from 'geco'
// Who is in the library: painted people, cartoon mascots, chunky toys and animals side by side. Same file, other colours: see the villagers.
game({
  title: 'Cast', look: 'natural', controls: ['jump', 'sprint', 'attack'], assets: ['wave', 'talk', 'cheer', 'dance', 'idle_fight', 'aim', 'rifle_aim', 'bow_aim', 'eat'],
  play(g) {
    g.sky({ time: 11 }); g.plane({ size: [200, 0, 200], mat: '#8a9a6a' })
    const row = (z: number, dx: number, list: [string, string?, any?][]) => list.forEach(([n, move, o], i) => { const c = g.character(n, { pos: [(i - (list.length - 1) / 2) * dx, z], rot: Math.PI, ...o }); if (move) c.play(move, { loop: true }) })
    row(3, 1.45, [['villager_m_1', 'talk'], ['villager_m_1', 'wave', { colors: { top: '#7a2f3f', legs: '#2a3a5a', hair: '#1c1714', skin: '#6b432b' } }], ['elf_f', 'bow_aim', { hold: { left: 'bow_wood' } }], ['knight_m', 'idle_fight', { hold: { right: 'claymore_red', left: 'shield_heater' } }], ['king', 'talk'], ['barbarian', 'idle_fight', { hold: 'axe_battle' }], ['soldier_m', 'rifle_aim', { hold: 'rifle_1' }], ['agent_m', 'aim', { hold: 'pistol_1' }], ['villager_f_3', 'wave']])
    row(6.2, 1.9, [['toon_tiger', 'idle_fight'], ['toon_teddy', 'wave'], ['toon_pig_lord', 'talk'], ['toon_banana', 'dance'], ['toon_samurai', 'idle_fight'], ['toon_bunny_wizard', 'cheer'], ['toon_robot', 'dance'], ['toon_dog_burger', 'wave'], ['toon_pirate_girl', 'cheer']])
    row(10.2, 2.4, [['toy_knight', 'idle', { hold: { right: 'toy_sword_knight', left: 'toy_shield_heater' } }], ['toy_mage', 'wave'], ['toy_barbarian', 'cheer'], ['toy_skeleton_king', 'idle_fight'], ['toy_robot_large'], ['toy_witch', 'wave'], ['low_knight_gold', 'idle_fight'], ['low_hero', 'wave']])
    row(16, 3.6, [['horse'], ['low_cow', 'eat'], ['deer'], ['bear'], ['fox'], ['low_triceratops'], ['mech_quad'], ['treant']])
  },
})
