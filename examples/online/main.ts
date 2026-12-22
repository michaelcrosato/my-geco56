// Last Bean Standing: up to six beans on a plate that falls apart. A party game for one screen, or for several over the internet.
// Nothing here is about the network: everyone in g.players gets a bean, and the rules only look at p.input.
import { game, vec, THREE, type Player } from 'geco'

const SIZE = 4, R = 1.75, RINGS = ['#fff3c9', '#ffd58a', '#ffa9a0', '#e39af0', '#9db4ff'] // rings of tiles, size of a tile, colours from the middle out
const hexagon = () => {
  const s = new THREE.Shape(Array.from({ length: 6 }, (_, i) => new THREE.Vector2(Math.cos(i * Math.PI / 3) * (R - 0.2), Math.sin(i * Math.PI / 3) * (R - 0.2))))
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 3 }); g.rotateX(-Math.PI / 2); g.translate(0, -0.84, 0); return g
}
game({
  title: 'Last Bean Standing', tagline: 'Shove, hop, stay on the plate',
  look: 'candy', controls: { jump: true, dash: { label: 'Shove', icon: 'fist' } },
  players: { min: 1, max: 6, bots: true, online: true },
  play(g) {
    const { win, hud } = g as any, tiles: any[] = [], shape = hexagon()
    g.sky({ time: 15 })

    // The plate. From time to time a tile near the edge starts to shake, and falls.
    for (let q = -SIZE; q <= SIZE; q++) for (let r = Math.max(-SIZE, -q - SIZE); r <= Math.min(SIZE, SIZE - q); r++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
      tiles.push(g.mesh(shape, { pos: [q * R * 1.5, 0, (r + q / 2) * R * Math.sqrt(3)], body: 'kinematic', shape: 'hull', mat: { color: RINGS[ring], rough: 0.55 }, tag: 'tile', data: { ring } }))
    }
    const steady = () => tiles.filter((t) => !t.data.falling), drop = () => {
      const left = steady(), edge = Math.max(...left.map((t) => t.data.ring)); if (left.length <= 3) return
      const t = g.pick(left.filter((x) => x.data.ring === edge)); t.data.falling = true; t.tint('#ff3b4e', 0.75)
      const shake = g.tween(t.pos, { y: -0.16 }, 0.07, { loop: true, yoyo: true }); g.after(1, () => { shake.cancel(); t.update = (dt: number) => { t.vel.y -= 30 * dt }; t.life = t.age + 2 })
      g.after(Math.max(0.3, 1.5 - g.time * 0.02), drop)
    }
    g.after(3, drop)

    // Everyone gets a bean: people here, people far away, and computer players.
    const place = (p: Player) => {
      const a = p.index / g.players.length * Math.PI * 2 + 0.4, e: any = p.entity = g.capsule({ pos: [Math.sin(a) * 5.2, 1.2, Math.cos(a) * 5.2], r: 0.66, h: 1.95, rot: a + Math.PI, mat: { color: p.color, rough: 0.3 }, body: 'dynamic', upright: true, mass: 60, friction: 0, tag: 'bean', name: p.name })
      const face = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.36, 8, 20), new THREE.MeshStandardMaterial({ color: '#fbfdff', roughness: 0.15 })); face.rotation.z = Math.PI / 2; face.scale.z = 0.5; face.position.set(0, 0.43, 0.53); e.object.add(face)
      for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshStandardMaterial({ color: '#23242e', roughness: 0.1 })); eye.scale.y = 1.6; eye.position.set(s * 0.18, 0.45, 0.72); e.object.add(eye) }
      let rest = 0, air = 0
      e.update = (dt: number) => {
        const d = p.input.dir, floor = g.physics.ground(e.pos.x, e.pos.z, e.pos.y, e), on = !!floor && e.pos.y - floor.y < 1.08, grip = (on ? 9 : 2.5) * (rest > 0.55 ? 0.15 : 1) * dt; air = on ? 0 : air + dt; rest -= dt
        e.vel.x += (d.x * 6.6 - e.vel.x) * grip; e.vel.z += (d.z * 6.6 - e.vel.z) * grip; if (d.lengthSq() > 0.05) e.face(e.pos.clone().add(d), 12)
        if (p.input.pressed('jump', 0.12) && air < 0.12) { e.vel.y = 8.8; air = 1 }
        if (p.input.pressed('dash') && rest <= 0) { rest = 0.9; e.vel.addScaledVector(e.forward, 12); for (const o of g.near(e, 2.5, 'bean', e)) if (e.sees(o, 2.5, 2.2)) o.vel.addScaledVector(e.dirTo(o), 14).setY(4.5) }
        if (e.pos.y < -14) e.remove()
      }
      // A computer player keeps to tiles that hold, and goes for whoever is near.
      p.think = () => {
        const home = steady().sort((x, y) => x.dist(e) - y.dist(e) + (x.data.ring - y.data.ring))[0], foe = g.nearest(e, 'bean', 5, e), unsafe = !home || home.dist(e) > 1.3, to = unsafe ? home ?? vec() : foe ?? vec(Math.sin(g.time * 0.8 + p.index * 2) * 3, 0, Math.cos(g.time * 0.6 + p.index * 2) * 3)
        p.input.set({ dir: e.dirTo(to).multiplyScalar(unsafe || foe ? 1 : 0.6), press: foe && !unsafe && e.dist(foe) < 2.2 && g.chance(0.07) ? ['dash'] : unsafe && g.chance(0.05) || g.chance(0.004) ? ['jump'] : [] })
      }
    }
    for (const p of g.players) place(p)

    // The last one on the plate wins the round.
    g.on('remove', 'bean', () => {
      const left = g.players.filter((p) => p.entity?.alive); if (left.length > 1 || g.over) return
      for (const p of left) p.data.wins = (p.data.wins ?? 0) + 1
      win?.({ title: left[0] ? `${left[0].name} wins!` : 'Nobody is left', scores: g.players.map((p) => ({ name: p.name, color: p.color, score: p.data.wins ?? 0 })) })
    })
    hud?.goal?.('Beans on the plate', () => `${g.count('bean')} of ${g.players.length}`)
    // Everyone sees the whole plate. How far away that is depends on the screen, which is fine: the camera is only for looks.
    g.camera.follow([0, -2, -1], { mode: 'orbit', spin: 0, yaw: 0, distance: g.render.width < g.render.height ? 42 : 27, pitch: 0.85, fov: 46 })
  },
})
