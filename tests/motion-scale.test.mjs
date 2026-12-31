// The same tricks on people of very different proportions. Play the actual
// station including the change of body, with the picture clock independent of play.
import assert from 'node:assert/strict'
import test from './part.mjs'
import { yard } from '../tools/strip.mjs'

const toy = (id, run) => station(id, 2, run)
async function station(id, index, run) {
  const { s } = await yard(id), { g } = s
  try {
    if (index) {
      g.state.body = index - 1
      g.player.input.set({ press: ['body'] }); await s.tick(1)
      g.player.input.set({ press: [] }); await s.tick(3)
    }
    const h = g.player.entity
    assert.equal(h.modelName, ['adventurer_f', 'adventurer_m', 'toy_knight'][index])
    await run(h, async (name, fps, watch, limit = 9, settle = 0) => {
      const y = g.state.yard
      y.begin(y.start(name)); await s.run(0.4)
      let over = false, late = 0
      y.show(name).then(() => { over = true })
      for (let i = 0; (!over || settle > 0) && i < limit * fps; i++) {
        if (over) settle -= 1 / fps
        late += 60 / fps
        while (late >= 1 - 1e-8) { await s.tick(1); late = Math.max(0, late - 1) }
        s.frame(1 / fps, late)
        h._ob.updateWorldMatrix(true, true)
        watch(h._look, h.motion.name, i / fps)
      }
      assert.ok(over, name)
      assert.deepEqual(s.errors(), [], name)
    }, g)
  } finally { await s.close() }
}

// The hull is stored in the axes of the resting model, including the visor.
function helmet(h) {
  const p = h.pos.clone(), turn = h.quat.clone(), { body, pose } = h._look
  return (gap) => {
    turn.fromArray(pose.G, 20)
    let near = Infinity
    const joint = h.pos.clone().fromArray(pose.P, 15)
    for (let i = 0; i < body.head.length; i += 3) {
      p.fromArray(body.head, i).applyQuaternion(turn).add(joint).applyMatrix4(h.pivot.matrixWorld)
      near = Math.min(near, gap(p))
    }
    return near
  }
}

test('a short climber reaches before the catch, leaves room for the visor and brings the trailing boot over', async () => {
  await toy('ledges', async (h, play) => {
    const gap = helmet(h)
    for (const fps of [30, 144]) {
      let first, caught, reaching = 0, room = Infinity, worst = 0, pull = 0, before
      await play('ledges', fps, ({ limbs, body }, move, t) => {
        if (move === 'jump' && limbs.hands.every((a) => a.grip && a.t > 0.04)) reaching++
        if (move === 'hang') {
          first ??= t
          if (limbs.hands.every((a) => a.held)) caught ??= t
        }
        if (move === 'jump' || move === 'hang' && t < first + 0.22) {
          room = Math.min(room, gap(({ y, z }) => Math.min(Math.max(24.1 - z, y - 3.21), Math.max(24.075 - z, y - 3.41, 3.21 - y))))
        }
        const legs = [14, 15].map((i) => body.bones[i].getWorldQuaternion(h.quat.clone()))
        if (move === 'pull_up') {
          pull++
          for (let j = 0; j < legs.length; j++) worst = Math.max(worst, legs[j].angleTo(before[j]))
        }
        before = legs
      })
      const label = JSON.stringify({ fps, first, caught, reaching, room, pull, worst })
      assert.ok(reaching && caught - first < 0.23 && room > -0.01, label)
      assert.ok(pull >= 4 && worst < 1.9, label)
    }
  })
})

test('both boots push from the wall and both hands lift the moving gate before the toy ducks through', async () => {
  await toy('twosteps', async (h, play) => {
    const gap = helmet(h)
    for (const fps of [60, 144]) {
      const steps = [0, 0]
      await play('twosteps', fps, ({ limbs }, move) => {
        if (move === 'two_steps') limbs.feet.forEach((f, i) => { if (f.held) steps[i]++ })
      })
      let gate, clearance = Infinity, both = 0, count = 0, support = 0, under = false
      await play('gate', fps, ({ limbs }) => {
        const b = h._rules.b
        if (b.work?.how === 'gate') gate = b.work.e
        if (!gate) return
        const at = gate.drawnAt
        if (b.job.name === 'gate' && b.job.beat === 'lift' && limbs.hands.every((a) => a.grip)) {
          count++
          if (limbs.hands.every((a) => a.held)) both++
          if (limbs.feet.some((f) => f.held)) support++
        }
        if (h.pos.x < at.x) under = true
        clearance = Math.min(clearance, gap(({ x, y }) => Math.max(Math.abs(x - at.x) - 0.035, at.y + 0.12 - y)))
      })
      const label = JSON.stringify({ fps, steps, count, both, support, under, clearance })
      assert.ok(steps.every((n) => n >= 0.022 * fps), label)
      assert.ok(under && clearance > -0.01 && count > 0.2 * fps && both >= 0.9 * count && support >= 0.9 * count, label)
    }
  })
})

test('the toy stays at the waterline as it sprints and turns about the torso in a tucked flip', async () => {
  await toy('current', async (h, play) => {
    const point = h.pos.clone()
    for (const fps of [60, 144, 240]) {
      let slow = 0, fast = 0, heave = 0, sweep = 0, last
      await play('current', fps, ({ body, pose }, move) => {
        if (move !== 'swim') { last = undefined; return }
        if (h.cues.now.asked >= 2) fast++
        else slow++
        const hands = [9, 13].map((i) => body.bones[i].getWorldPosition(h.pos.clone()))
        if (last) {
          heave = Math.max(heave, fps * Math.abs(pose.P[1] - last.y))
          for (let i = 0; i < 2; i++) sweep = Math.max(sweep, fps * hands[i].distanceTo(last.hands[i]))
        }
        last = { y: pose.P[1], hands }
      })
      let count = 0, top = 0, low = Infinity
      await play('flips', fps, ({ pose }, move) => {
        if (move !== 'sideflip') return
        const head = point.fromArray(pose.P, 15)
        if (head.y < pose.P[1]) {
          count++
          top = Math.max(top, pose.P[1])
          low = Math.min(low, (head.y + pose.P[1]) / 2)
        }
      })
      const label = JSON.stringify({ fps, slow, fast, heave, sweep, count, top, low })
      assert.ok(slow && fast && heave < 7 && sweep < 25, label)
      assert.ok(count >= 0.12 * fps && low > 0.37 && top > 0.8, label)
    }
  })
})

test('toys close their eyes independently and sit on the seat before turning onto the pillow', async () => {
  await toy('bed', async (h, play, g) => {
    const other = g.character('toy_knight', { pos: [0, 0], skills: true })
    const lid = h.model.getObjectByName('eyelids'), awake = other.model.getObjectByName('eyelids')
    assert.ok(lid && awake && lid !== awake)
    h.feel('asleep', 0); h.mood.update(0.25)
    assert.ok(lid.scale.y < 0.2 && awake.scale.y === 1)
    h.feel('calm', 0); h.mood.update(0.25)
    assert.equal(lid.scale.y, 1)
    other.remove()

    const bed = g.state.yard.stations.find((v) => v.id === 'bed')
    for (const side of [1, -1]) {
      if (side < 0) {
        bed.from = [-bed.from[0], bed.from[1]]
        bed.show = bed.show.replace('right+run', 'left+run')
      }
      let asleep = 0, up = 0, toward = Infinity, far = 0, speed = 0, previous
      await play('bed', 60, ({ body }, move) => {
        const [hip, head] = [0, 5].map((i) => body.bones[i].getWorldPosition(h.pos.clone()))
        if (previous && move === 'lying') speed = Math.max(speed, hip.distanceTo(previous) * 60)
        previous = hip
        if (move === 'lying' && h.cues.now.body.t > 1.6) {
          if (lid.scale.y < 0.2) asleep++
          toward = Math.min(toward, hip.z - head.z)
          far = Math.max(far, Math.abs(hip.x - 30), Math.abs(head.x - 30))
        }
        if (move === 'stand_up' && lid.scale.y > 0.9) up++
      })
      const label = JSON.stringify({ side, asleep, up, toward, far, speed })
      assert.ok(asleep > 20 && up > 3 && toward > 0.43 && far < 0.18 && speed < 7, label)
    }

    let seated = 0, good = 0
    await play('chair', 60, ({ body }, move) => {
      if (move !== 'seated' || h.cues.now.body.t < 1.1) return
      const hip = body.bones[0].getWorldPosition(h.pos.clone()), at = h._rules.b.host.pos
      seated++
      const seat = at.y + 0.498
      const heels = [16, 20].map((j) => body.bones[j].getWorldPosition(h.pos.clone()))
      if (Math.hypot(hip.x - at.x, hip.z - at.z) < 0.19 && hip.y > seat && hip.y < seat + 0.06 &&
        heels.every((v) => v.x > at.x + 0.26 && v.y < seat + 0.05)) good++
    })
    assert.ok(seated >= 20 && seated === good, JSON.stringify({ seated, good }))
  })
})

test('the toy keeps the boots with the slide as it ducks, and on the floor to lift a box', async () => {
  await toy('beams', async (h, play) => {
    for (const id of ['beams', 'carry']) {
      const fps = 144
      let last, fast = 0, seen = 0
      await play(id, fps, ({ body }, move, time) => {
        const hip = body.bones[0].getWorldPosition(h.pos.clone())
        const feet = [16, 20].map((i) => body.bones[i].getWorldPosition(h.pos.clone()).sub(hip))
        if (last && time > 0.1) for (let i = 0; i < 2; i++) fast = Math.max(fast, feet[i].distanceTo(last[i]) * fps)
        if (id === 'beams' ? move === 'slide' : h._rules.b.job.name === 'lift') seen++
        last = feet
      })
      assert.ok(seen > 5 && fast < 25, JSON.stringify({ id, seen, fast }))
    }
  })
})

// Use the moving skin. The toe can be inside the stone with the ankle clear,
// and the hem hangs well below the lowest joint of the torso.
function outfit(h) {
  const mesh = h.levels[0].children.find((m) => m.isSkinnedMesh)
  const { skinIndex } = mesh.geometry.attributes, point = h.pos.clone()
  const boot = [], cape = [], seat = []
  for (let i = 0; i < skinIndex.count; i++) {
    const { name } = mesh.skeleton.bones[skinIndex.getX(i)]
    if (/^(toes|foot|lowerleg)_/.test(name)) boot.push(i)
    if (/^(hem|mantle)_/.test(name)) cape.push(i)
    if (name === 'hips' || name.startsWith('upperleg_')) seat.push(i)
  }
  assert.ok(boot.length && cape.length && seat.length)
  return (distance) => {
    mesh.updateMatrixWorld(true)
    return [boot, cape, seat].map((parts) => {
      let near = Infinity
      for (const i of parts) near = Math.min(near, distance(mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)))
      return near
    })
  }
}

test('steps taller than a leg take weight on each tread without a wall brace or a knee flip', async () => {
  await toy('beam', async (h, play, g) => {
    const gap = outfit(h), other = g.character('toy_knight', { pos: [0, 0] })
    const hem = h.model.getObjectByName('hem_hips')
    const second = other.model.getObjectByName('hem_hips')
    assert.ok(hem && second && hem !== second && hem.parent !== second.parent)
    const rest = hem.quaternion.clone().identity(), drape = rest.clone()
    for (const group of h.levels) {
      const m = group.children.find((m) => m.isSkinnedMesh)
      assert.ok(m.skeleton.bones.includes(hem))
    }
    other.remove()
    const stone = ({ y, z }) => Math.min(y,
      Math.max(-8.83 - z, y - 0.42, z + 8.27),
      Math.max(-8.28 - z, y - 0.84, z + 7.72),
      Math.max(-7.73 - z, y - 1.26))
    for (const fps of [30, 144]) {
      let boot = Infinity, cape = Infinity, fast = 0, previous, turn = 0, swing = 0, hands = 0
      const steps = [0, 0, 0]
      await play('beam', fps, ({ limbs, body }, _, t) => {
        if (t > 1.72) return
        const [sole, hemline] = gap(stone)
        boot = Math.min(boot, sole); cape = Math.min(cape, hemline)
        swing = Math.max(swing, drape.multiplyQuaternions(hem.parent.quaternion, hem.quaternion).angleTo(rest))
        if (limbs.hands.some((a) => a.grip)) hands++
        for (const f of limbs.feet) if (f.held) {
          const k = Math.round(f.at.y / 0.42)
          if (k >= 1 && k <= 3 && Math.abs(f.at.y - 0.42 * k) < 0.01) steps[k - 1]++
        }
        const hip = body.bones[0].getWorldPosition(h.pos.clone())
        const knees = [14, 15, 18, 19].map((i) => body.bones[i].getWorldQuaternion(h.quat.clone()))
        if (previous && t > 0.25) {
          fast = Math.max(fast, Math.abs(hip.y - previous.y) * fps)
          for (let i = 0; i < knees.length; i++) turn = Math.max(turn, knees[i].angleTo(previous.knees[i]))
        }
        previous = { y: hip.y, knees }
      }, 12)
      const label = JSON.stringify({ fps, steps, fast, turn, hands, boot, cape, swing })
      assert.ok(steps.every((n) => n >= 0.03 * fps) && !hands, label)
      assert.ok(boot > -0.03 && cape > -0.01 && swing > 0.12, label)
      assert.ok(turn < 1.6 && fast < 7, label)
    }
  })
})

test('the toy clears ordinary stairs in both directions and finishes the descent on both boots', async () => {
  await toy('stairs', async (h, play) => {
    const gap = outfit(h)
    function stone({ x, y }) {
      let d = y
      for (let i = 0; i < 8; i++) d = Math.min(d, Math.max(13 + i * 0.3 - x, y - (i + 1) * 0.17, x - 16.4))
      return Math.min(d, Math.max(16.4 - x, y - 1.36 * Math.min(1, Math.max(0, (20 - x) / 3.6))))
    }
    for (const fps of [30, 144]) for (const id of ['stairs', 'slopes']) {
      let boot = Infinity, cape = Infinity, support = 0, steps = 0, turned = 0, last
      await play(id, fps, ({ limbs, body }, _, t) => {
        const [sole, hemline] = gap(stone)
        boot = Math.min(boot, sole); cape = Math.min(cape, hemline)
        if (h.pos.x < 15.2 && h.pos.x > 13) {
          steps++
          const knees = [15, 19].map((i) => body.bones[i].getWorldQuaternion(h.quat.clone()))
          if (last) for (let i = 0; i < 2; i++) turned = Math.max(turned, knees[i].angleTo(last[i]))
          last = knees
          if (id === 'slopes' && t > 2.8 && limbs.feet.every((f) => f.held)) support++
        }
      }, 9, 0.3)
      const label = JSON.stringify({ id, fps, boot, cape, steps, turned, support })
      assert.ok(steps > 0.34 * fps && boot > -0.05 && cape > -0.028, label)
      assert.ok(turned < 2.5 && (id === 'stairs' || support >= 0.07 * fps), label)
    }
  })
})

test('a fall on oil settles on the seat, the cloth lies behind and a boot takes weight to get up', async () => {
  await toy('oil', async (h, play) => {
    const gap = outfit(h)
    for (const fps of [30, 144]) {
      let floor = Infinity, heel = Infinity, seated = 0, resting = 0, rises = 0, supported = 0
      await play('oil', fps, (_, move) => {
        const [boots, hem, hips] = gap((p) => p.y)
        floor = Math.min(floor, hem)
        if (move === 'dazed') {
          seated++
          if (hips < 0.03 && hips > -0.02 && hem < 0.07) resting++
        } else if (move === 'get_up') {
          rises++
          heel = Math.min(heel, boots)
          if (Math.abs(boots) < 0.025) supported++
        }
      })
      const label = JSON.stringify({ fps, floor, heel, seated, resting, rises, supported })
      assert.ok(floor > -0.023 && seated > fps / 2 && resting > seated * 0.74, label)
      assert.ok(heel > -0.025 && rises > 0.2 * fps && supported > rises * 0.63, label)
    }
  })
})

test('a toy changes the lead boot on a ledge, keeps its palms on the wall and sets both heels down when stopped', async () => {
  await toy('shelf', async (h, play, g) => {
    const skin = h.levels[0].children.find((m) => m.isSkinnedMesh), { skinIndex } = skin.geometry.attributes
    const gloves = [[], []], shoes = [[], []], cloak = [], point = h.pos.clone()
    for (let i = 0; i < skinIndex.count; i++) {
      const name = skin.skeleton.bones[skinIndex.getX(i)].name
      if (/^hand_[lr]$/.test(name)) gloves[+(name === 'hand_r')].push(i)
      if (/^(toes|foot)_/.test(name)) shoes[+name.endsWith('_r')].push(i)
      if (/^(hem|mantle)_/.test(name)) cloak.push(i)
    }
    assert.ok([...gloves, ...shoes, cloak].every(a => a.length))
    function gap(indices, floor = false) {
      let d = Infinity
      for (const i of indices) {
        skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld)
        d = Math.min(d, floor ? point.y - 1.26 : 19.21 - point.x)
      }
      return d
    }
    const head = helmet(h)
    for (const fps of [30, 144]) {
      let n = 0, held = 0, front = Infinity, fabric = Infinity, distance = 0, near = 0, last
      const weight = [0, 0]
      await play('shelf', fps, ({ limbs }, move) => {
        if (move !== 'sidle' || Math.abs(h.pos.z) >= 0.87) return
        skin.updateMatrixWorld(true)
        front = Math.min(front, head(v => 19.21 - v.x))
        fabric = Math.min(fabric, gap(cloak))
        for (const hand of gloves) distance = Math.max(distance, Math.abs(gap(hand)))
        if (limbs.hands.every(a => a.held)) held++
        const feet = limbs.feet.map(a => a.ball.z)
        let planted = false
        if (last) for (let i = 0; i < 2; i++) if (Math.abs(last[i] - feet[i]) * fps < 0.15 && Math.abs(gap(shoes[i], true)) < 0.015) {
          planted = true; weight[i]++
        }
        if (planted) near++
        last = feet; n++
      })
      const label = JSON.stringify({ fps, n, held, front, fabric, distance, near, weight })
      assert.ok(n > fps && held >= n * 0.97 && distance < 0.016 && front > 0 && fabric > 0, label)
      assert.ok(near > n * 0.78 && weight.every(w => w > n * 0.3), label)
    }
    const station = g.state.yard.stations.find(t => t.id === 'shelf')
    station.show = 'run 0.45, turn -24, run 1.32, stop 1.1'
    let stopped = 0, floor = 0
    await play('shelf', 60, ({ at }, move) => {
      if (move !== 'sidle' || at.going || at.body.t < 1.3) return
      skin.updateMatrixWorld(true)
      stopped++
      if (stopped > 10) for (const shoe of shoes) floor = Math.max(floor, Math.abs(gap(shoe, true)))
    })
    assert.ok(stopped > 20 && floor < 0.013, JSON.stringify({ stopped, floor }))
  })
})

test('the visible glove drives the toy socket and a game sees the same grip with and without pictures', async () => {
  const poses = []
  for (const fps of [0, 60, 144]) {
    const { s } = await yard('shelf'), { g } = s
    try {
      g.state.body = 1
      g.player.input.set({ press: ['body'] }); await s.tick(1)
      g.player.input.set({ press: [] }); await s.tick(3)
      const h = g.player.entity, y = g.state.yard, w = h.model.getObjectByName('hand_l')
      assert.equal(h.model.getObjectByName('handslot_l').parent, w)
      assert.equal(h._look.body.bones[9], w)
      y.begin(y.start('shelf')); await s.run(0.4)
      const log = []
      g.update(() => { for (const b of ['handslot_l', 'handslot_r', 'left', 'right']) log.push(h.part(b).toArray().join()) })
      let over = false, late = 0
      y.show('shelf').then(() => { over = true })
      for (let i = 0; i < 6 * (fps || 60) && !over; i++) {
        late += 60 / (fps || 60)
        while (late >= 1 - 1e-8 && !over) { await s.tick(1); late = Math.max(0, late - 1) }
        if (fps) s.frame(1 / fps, late)
      }
      assert.ok(over && log.length > 800 && new Set(log).size > 100)
      assert.deepEqual(s.errors(), [])
      poses.push(log)
    } finally { await s.close() }
  }
  for (const played of poses.slice(1)) {
    assert.equal(played.length, poses[0].length)
    const i = played.findIndex((p, j) => p !== poses[0][j])
    assert.equal(i, -1, 'first difference at step ' + Math.floor(i / 4))
  }
})

test('a free knee follows the boot through the launch, and a throwing wrist stays on one side of the ball', async () => {
  await toy('thrower', async (h, play) => {
    for (const [id, fps, first, end, bones] of [
      ['thrower', 144, 0.47, 0.71, [15, 19]],
      ['carry', 60, 1.54, 1.95, [9, 13]],
      ['handles', 30, 1, 1.4, [8, 12]],
      ['carry', 30, 2.56, 2.9, [8, 12]],
    ]) {
      let worst = 0, seen = 0, prior
      await play(id, fps, ({ body }, move, t) => {
        if (t < first || t > end) return
        const pose = bones.map(i => body.bones[i].getWorldQuaternion(h.quat.clone()))
        if (prior) for (let j = 0; j < pose.length; j++) worst = Math.max(worst, pose[j].angleTo(prior[j]))
        prior = pose
        seen++
      }, 12)
      assert.ok(seen >= 0.2 * fps && worst < 1.42, JSON.stringify({ id, fps, worst, seen }))
    }
  })
})

test('a short cape follows a sprint and clears the wall after a change of outfit', async () => {
  const { s } = await yard('ring'), { g } = s
  try {
    g.state.body = 0
    g.player.input.set({ press: ['body'] }); await s.tick(1)
    g.player.input.set({ press: [] }); await s.tick(3)
    const h = g.player.entity, yard = g.state.yard, point = h.pos.clone(), inv = h.pivot.matrixWorld.clone()
    assert.equal(h.modelName, 'adventurer_m')
    const pins = []
    h.model.traverse(b => { if (b.isBone && b.name.startsWith('drape_')) pins.push(b) })
    assert.ok(pins.length >= 5)
    const dressed = () => {
      let count = 0
      h.model.traverse(m => {
        if (!m.isSkinnedMesh) return
        const { skinIndex, skinWeight } = m.geometry.attributes
        for (let i = 0; i < skinIndex.count; i++) {
          if (![0, 1, 2, 3].some(j => skinWeight.getComponent(i, j) && pins.includes(m.skeleton.bones[skinIndex.getComponent(i, j)]))) continue
          count++
          break
        }
      })
      return count
    }
    // In the garden he goes without it until somebody puts it on him.
    assert.equal(dressed(), 0)
    h.wear('cape', true); assert.equal(dressed(), 6)
    h.wear('cape', false); assert.equal(dressed(), 0)
    h.wear('cape', true); assert.equal(dressed(), 6)

    const coat = h.levels[0].children.find(m => m.isSkinnedMesh && m.geometry.attributes._region?.getX(0) === m.geometry.userData.regions?.indexOf('cloak'))
    const parts = coat.geometry.attributes._region
    const near = f => {
      let d = Infinity
      for (let i = 0; i < parts.count; i++) d = Math.min(d, f(coat.getVertexPosition(i, point).applyMatrix4(coat.matrixWorld)))
      return d
    }
    let walk = Infinity, fast = Infinity, room = Infinity, frames = 0
    for (const name of ['ring', 'shelf']) {
      yard.begin(yard.start(name)); await s.run(0.4)
      let over = false
      yard.show(name).then(() => { over = true })
      for (let j = 0; j < 480 && !over; j++) {
        await s.tick(1); s.frame(1 / 60, 0); h._ob.updateMatrixWorld(true)
        const L = h._look
        if (name === 'ring' && h.motion.name === 'go') {
          inv.copy(h.pivot.matrixWorld).invert()
          const back = near(p => p.applyMatrix4(inv).z - L.pose.P[2])
          if (j > 12 && j < 65 && h.pacing < 1) walk = Math.min(walk, back)
          if (j < 210 && h.pacing > 7) fast = Math.min(fast, back)
        }
        if (name === 'shelf' && Math.abs(h.pos.z) < 1.95) {
          room = Math.min(room, near(p => 19.21 - p.x))
          frames++
        }
      }
      assert.ok(over, name)
    }
    const label = JSON.stringify({ walk, fast, room, frames })
    assert.ok(Number.isFinite(walk) && fast < walk - 0.12 && fast > -0.9, label)
    assert.ok(frames > 100 && room > -0.018, label)
    assert.deepEqual(s.errors(), [])
  } finally { await s.close() }
})

// What the station shows lets go before the end. Along here one goes to the
// last rung, leaps off it to the high bar and swings over that as well.
const ALONG = 'run 0.42, jump 0.3, until bars, run 3, jump 0.3, until high_bar, run 1.92, jump 0.3, until land, run 0.2, stop 0.5'

test('short arms catch the bars and carry a large helmet all the way under and out', async () => {
  await toy('bars', async (h, play, g) => {
    const gap = helmet(h)
    g.state.yard.stations.find(x => x.id === 'bars').show = ALONG
    for (const fps of [30, 144]) for (const id of ['bars', 'highbar']) {
      const high = id === 'highbar', move = high ? 'high_bar' : 'bars'
      let held = 0, count = 0, left = 0, overhead = 0, room = Infinity, reach = 0, first, both
      await play(id, fps, ({ limbs, at }, name, t) => {
        if (name === 'jump' && at.overhead > 0.2) overhead++
        if (name === move) {
          first ??= t
          count++
          if (limbs.hands.every(a => a.held)) {
            held++
            both ??= t
            for (const a of limbs.hands) reach = Math.max(reach, a.lack)
          }
        }
        if (name === 'leap_off') left++
        // The rungs and the side beams, the posts and the roof of the pergola
        // round them, and the bar behind. Check the approach and launch too,
        // when the hands are away from the bar.
        room = Math.min(room, gap(({ x, y, z }) => {
          const bar = Math.hypot(y - 2.75, x - 9.1) - 0.024
          if (high) return bar
          const rung = Math.max(0, Math.min(12, Math.round((x - 0.4) * 12 / 5.6)))
          const wide = Math.abs(z - 18), side = Math.abs(wide - 0.53)
          const post = Math.abs(x - 0.6 - 2.6 * Math.max(0, Math.min(2, Math.round((x - 0.6) / 2.6))))
          return Math.min(bar, Math.hypot(y - 2.6, x - 0.4 - rung * 5.6 / 12) - 0.02,
            Math.max(side - 0.03, Math.abs(y - 2.6) - 0.04, 0.34 - x, x - 6.06),
            Math.max(post - 0.1, Math.abs(wide - 0.95) - 0.1, y - 3.2),
            Math.max(post - 0.08, wide - 1.35, Math.abs(y - 3.24) - 0.09),
            Math.max(-x, x - 6.4, Math.min(wide, Math.abs(wide - 0.8)) - 0.04, Math.abs(y - 3.36) - 0.04))
        }))
      })
      const label = JSON.stringify({ fps, id, overhead, first, both, held, count, left, room, reach })
      assert.ok(overhead && count > fps && both - first < 0.16 && held > 0.88 * count && left, label)
      assert.ok(room > 0.003 && reach < 0.02, label)
    }
  })
})

test('the terrace, bell and diving tower work at all three heights and leaving the pool ends the swim on all five bodies', async () => {
  const { s } = await yard('terrace'), { g } = s, y = g.state.yard
  try {
    y.stations.find(x => x.id === 'bars').show = ALONG
    let bells = 0
    g.on('bell', () => bells++)
    for (let i = 0; i < 5; i++) {
      if (i) {
        g.player.input.set({ press: ['body'] }); await s.tick(1)
        g.player.input.set({ press: [] }); await s.tick(3)
        assert.equal(g.state.body, i)
      }
      const h = g.player.entity
      const show = async (id, ...want) => {
        y.begin(y.start(id)); await s.run(0.4)
        let over = false
        bells = 0
        const moves = [], last = [-1, -1]
        let reached = 0, held = 0
        y.show(id).then(() => { over = true })
        for (let j = 0; !over && j < 60 * 14; j++) {
          await s.tick(1)
          const move = h.motion?.name ?? h.doing
          if (move !== moves.at(-1)) moves.push(move)
          if (id === 'bars') {
            // At the end of the course the torso can carry on swinging.
            // Neither hand should reach backwards to the previous rung.
            s.frame(1 / 60, 0)
            if (move === 'bars' && h.cues.now.body.t > 0.24) {
              const hands = h._look.limbs.hands
              for (const [side, a] of hands.entries()) {
                const next = a.track.to.x
                assert.ok(next >= last[side] - 0.01, 'took a step back with hand ' + side)
                last[side] = next
              }
              if (last.every(x => x > 5.58)) reached++
              if (hands.some(a => a.held && a.track.done === 1)) held++
            }
          } else if (j % 3 === 0) s.frame(1 / 20, 0)
        }
        const label = JSON.stringify({ i, id, moves, bells })
        let at = -1
        for (const move of want) { at = moves.indexOf(move, at + 1); assert.ok(at >= 0, label) }
        assert.ok(over, label)
        if (id === 'bars') assert.ok(reached >= 4 && held > 100, JSON.stringify({ i, reached, held }))
        return moves.at(-1)
      }
      if (i < 3) {
        await show('terrace', 'scramble', 'hop_down')
        await show('bars', 'bars', 'leap_off')
        await show('highbar', 'high_bar', 'leap_off')
        assert.equal(bells, 1)
        assert.equal(await show('deep', 'dive_in', 'sink', 'kick_up', 'breach', 'swim', 'leap_out', 'plunge_in', 'swim'), 'swim')
        assert.equal(bells, 1)
      } else {
        assert.equal(await show('bank', 'swim', 'go'), 'go') // every body gets out over the edge of the jetty that it swims against
        y.begin(y.start('bank')); await s.run(0.4); void y.show('bank'); for (let j = 0; j < 240 && !h.swimming; j++) await s.tick(1); assert.ok(h.swimming, i)
      }
      assert.equal(await show('startle', 'startle', 'go'), 'go')
      assert.ok(!h.swimming && h.grounded, i)
    }
    assert.deepEqual(s.errors(), [])
  } finally { await s.close() }
})

test('a release early, late or nearly straight up clears the bar again on the descent', async () => {
  await toy('highbar', async (h, play, g) => {
    const bar = g.state.yard.stations.find(x => x.id === 'highbar'), show = bar.show, gap = helmet(h)
    for (const [delay, fps] of [[1.5, 30], [1.98, 144], [2.08, 60]]) {
      bar.show = show.replace(/until high_bar, run [\d.]+/, 'until high_bar, run ' + delay)
      let up = 0, down = 0, room = Infinity, speed = 0, prior
      await play('highbar', fps, ({ body }, move) => {
        const p = body.bones[0].getWorldPosition(h.pos.clone())
        if (move === 'leap_off') {
          if (h.vel.y > 0) up++
          else down++
          room = Math.min(room, gap(({ x, y }) => Math.hypot(y - 2.75, x - 9.1) - 0.024))
          speed = Math.max(speed, fps * p.distanceTo(prior))
        }
        prior = p
      })
      assert.ok(up && down && room > 0 && speed < 26, JSON.stringify({ delay, fps, up, down, room, speed }))
    }
  })
})

test('diving further under the quay clears the sloping bed without jumping up onto the deck', async () => {
  const { s } = await yard('deep'), { g } = s, y = g.state.yard
  try {
    const tower = y.stations.find(x => x.id === 'deep')
    tower.show = 'run 0.6, until ladder, run 1.25, sprint 0.24, roll 0.1, stop 0.7, hold crouch, stop 0.45, back+run 0.75, drop crouch, jump 0.13, stop 0.45'
    for (const i of [0, 2]) {
      if (i) {
        g.state.body = i - 1
        g.player.input.set({ press: ['body'] }); await s.tick(1)
        g.player.input.set({ press: [], yaw: 0 }); await s.tick(3)
      }
      const h = g.player.entity, gap = helmet(h), hip = h._look.body.bones[0]
      let over = false, late = 0, before, count = 0, speed = 0, room = Infinity
      y.show('deep').then(() => { over = true })
      for (let j = 0; !over && j < 144 * 6; j++) {
        late += 60 / 144
        if (late >= 1 - 1e-8) { await s.tick(1); late = Math.max(0, late - 1) }
        s.frame(1 / 144, late)
        const p = hip.getWorldPosition(h.pos.clone())
        if (h.motion.name === 'dive_in' || h.motion.name === 'sink') {
          room = Math.min(room, gap(({ x, y, z }) => y - g.terrainHeight(x, z)))
          if (h.pos.y < -1.7) {
            count++
            speed = Math.max(speed, 144 * before.distanceTo(p))
          }
        }
        before = p
      }
      assert.ok(over && count > 40 && speed < 16 && room > -0.004, JSON.stringify({ i, over, count, speed, room }))
    }
    assert.deepEqual(s.errors(), [])
  } finally { await s.close() }
})

// The ends of the boots in the visible pose, including the hinge of each toe.
function soles(h, L, distance) {
  const p = h.pos.clone(), joint = p.clone(), rotation = h.quat.clone()
  let gap = Infinity
  for (const bone of [16, 17, 20, 21]) {
    const points = L.body.outline(bone)
    joint.fromArray(L.pose.P, 3 * bone); rotation.fromArray(L.pose.G, 4 * bone)
    for (let k = 0; k < points.length; k += 3) {
      p.fromArray(points, k).applyQuaternion(rotation).add(joint).applyMatrix4(h.pivot.matrixWorld)
      gap = Math.min(gap, distance(p))
    }
  }
  return gap
}

test('tall steps take weight one by one, with the opposite hand forward as the knee comes up', async () => {
  for (const index of [0, 1]) await station('beam', index, async (h, play, g) => {
    const beam = g.state.yard.stations.find(x => x.id === 'beam'), route = beam.show
    const stone = ({ x, y, z }) => {
      let gap = y
      for (let i = 0; i < 3; i++) gap = Math.min(gap, Math.max(-8.83 + 0.55 * i - z, y - 0.42 * (i + 1), Math.abs(x - 29.5) - 0.65))
      return gap
    }
    for (const fps of [60, 144]) {
      const steps = [0, 0, 0], swing = [0, 0]
      let speed = 0, room = Infinity, last
      beam.show = route
      await play('beam', fps, (L, move, time) => {
        if (time > 1.55) return
        const at = i => L.body.bones[i].getWorldPosition(h.pos.clone())
        const hip = at(0), feet = [15, 16, 19, 20].map(i => at(i).sub(hip))
        room = Math.min(room, soles(h, L, stone))
        if (last && time > 0.16) for (let j = 0; j < 4; j++) speed = Math.max(speed, fps * feet[j].distanceTo(last[j]))
        last = feet
        if (move !== 'go') return
        for (const f of L.limbs.feet) if (f.held) {
          const level = Math.round(f.at.y / 0.42)
          if (level >= 1 && level <= 3) steps[level - 1]++
        }
        const knee = feet[0].z - feet[2].z, arm = at(9).z - at(13).z
        if (time > 0.32 && time < 1.34 && Math.abs(knee) > 0.24 && knee * arm < -0.03) swing[+(knee > 0)]++
      }, 12)
      const label = JSON.stringify({ index, fps, steps, swing, room, speed })
      assert.ok(steps.every(n => n >= fps * 0.08) && swing.every(n => n >= fps * 0.08), label)
      assert.ok(room > -0.028 && speed < 24, label)
    }
  })
})

test('walking and running on the stairs plant the boots on the treads in both directions', async () => {
  await station('stairs', 0, async (h, play, g) => {
    function stone({ x, y }) {
      let d = y
      for (let i = 0; i < 8; i++) d = Math.min(d, Math.max(13 + i * 0.3 - x, y - (i + 1) * 0.17, x - 16.4))
      return d
    }
    for (const id of ['stairs', 'slopes']) {
      const course = g.state.yard.stations.find(x => x.id === id), route = course.show
      for (const [fps, walk] of [[30, false], [144, false], [60, true]]) {
        let room = Infinity, count = 0, support = 0, speed = 0, old
        const loads = []
        course.show = walk ? 'walk 6.1, stop 0.45' : route
        await play(id, fps, L => {
          const x = h.drawnAt.x
          if (x < 12.7 || x > 15.55) return
          const hip = L.body.bones[0].getWorldPosition(h.pos.clone())
          const ends = [16, 20].map(i => L.body.bones[i].getWorldPosition(h.pos.clone()).sub(hip))
          if (old) for (const [i, p] of ends.entries()) speed = Math.max(speed, p.distanceTo(old[i]) * fps)
          old = ends
          count++
          room = Math.min(room, soles(h, L, stone))
          if (L.limbs.feet.some(f => f.held)) support++
          for (const f of L.limbs.feet) if (f.held) {
            const step = Math.round(f.at.y / 0.17)
            if (step > 0 && !loads.includes(step)) loads.push(step)
          }
        })
        const label = JSON.stringify({ id, fps, walk, count, support, room, speed, loads })
        assert.ok(count > fps * 0.43 && support >= count * 0.61, label)
        assert.ok(room > -0.032 && speed < 24, label)
        if (walk) assert.deepEqual(loads, id === 'stairs' ? [2, 4, 6, 8] : [8, 6, 4, 2], label)
      }
    }
  })
})

test('a pause on the way up leaves room for both toes at the face of the next step', async () => {
  await station('beam', 0, async (h, play, g) => {
    const beam = g.state.yard.stations.find(x => x.id === 'beam')
    for (const seconds of [0.47, 0.59, 0.93]) {
      beam.show = 'walk ' + seconds + ', stop 1.05'
      let room = Infinity, rest = 0, sudden = 0, previous
      await play('beam', 144, (L, move, time) => {
        room = Math.min(room, soles(h, L, ({ y, z }) => Math.min(y,
          Math.max(-8.83 - z, y - 0.42), Math.max(-8.28 - z, y - 0.84), Math.max(-7.73 - z, y - 1.26))))
        const feet = [16, 20].map(i => L.body.bones[i].getWorldPosition(h.pos.clone()))
        if (previous && time > 0.25) for (let j = 0; j < 2; j++) sudden = Math.max(sudden, 144 * feet[j].distanceTo(previous[j]))
        previous = feet
        if (time > seconds + 0.61 && L.limbs.feet.every(f => f.held)) rest++
      })
      assert.ok(room > -0.03 && sudden < 24 && rest > 16, JSON.stringify({ seconds, room, rest, sudden }))
    }
  })
})

test('the chute carries the seat, the heels clear the curve and a jump leaves it smoothly', async () => {
  for (const index of [0, 1, 2]) await station('lip', index, async (h, play, g) => {
    // Read the actual curve along the middle of the run. The plane under the
    // hips can be far below the heels or the trailing edge of the cape.
    const bed = Array.from({ length: 181 }, (_, i) => g.groundAt(-29, 8 + i / 20))
    const above = ({ y, z }) => {
      const x = Math.min(179.999, Math.max(0, (z - 8) * 20)), i = Math.floor(x)
      return y - bed[i] - (x - i) * (bed[i + 1] - bed[i])
    }
    // In the garden her brother goes without his cape, but what it does on a slide is asked all the same.
    if (index === 1) h.wear('cape', true)
    const point = h.pos.clone(), skin = []
    h.levels[0].traverse(m => {
      if (!m.isSkinnedMesh || !m.visible || m.name === 'shade') return
      const { skinIndex } = m.geometry.attributes
      for (let i = 0; i < skinIndex.count; i++) {
        const name = m.skeleton.bones[skinIndex.getX(i)].name
        if (/^(pelvis|hips|thigh|upperleg|mantle|hem|drape)/.test(name)) skin.push([m, i, /^(mantle|hem|drape)/.test(name)])
      }
    })
    assert.ok(skin.length && (!index || skin.some(([, , cape]) => cape)))
    const lip = g.state.yard.stations.find(x => x.id === 'lip'), show = lip.show
    for (const [fps, jump] of [[30, false], [144, false], [240, true]]) {
      let last, boots = Infinity, cloth = Infinity, seat = Infinity, touch = 0, slide = 0, fast = 0, rise = 0
      lip.show = jump ? 'sprint 0.81, jump 0.3, ahead+sprint 1' : show
      await play('lip', fps, (L, move, time) => {
        if (time < 0.52 || time > 1.29) return
        const at = i => point.clone().fromArray(L.pose.P, 3 * i).applyMatrix4(h.pivot.matrixWorld)
        const hip = at(0), legs = [15, 16, 17, 19, 20, 21].map(i => at(i).sub(hip))
        if (last) {
          rise = Math.max(rise, Math.abs(hip.y - last.hip.y) * fps)
          for (let j = 0; j < legs.length; j++) fast = Math.max(fast, legs[j].distanceTo(last.legs[j]) * fps)
        }
        last = { hip, legs }
        if (move !== 'hill_slide') return
        slide++
        if (jump) return
        boots = Math.min(boots, soles(h, L, above))
        h.levels[0].updateMatrixWorld(true)
        let near = Infinity
        for (const [m, i, cape] of skin) {
          const gap = above(m.getVertexPosition(i, point).applyMatrix4(m.matrixWorld))
          if (cape) cloth = Math.min(cloth, gap)
          else near = Math.min(near, gap)
        }
        seat = Math.min(seat, near)
        if (near < 0.032) touch++
      })
      const label = JSON.stringify({ index, fps, jump, slide, boots, seat, cloth, touch, fast, rise })
      assert.ok(slide >= (jump ? 0.08 : 0.34) * fps && fast < 25 && rise < 21, label)
      if (!jump) assert.ok(boots > -0.015 && seat > -0.015 && cloth > -0.015 && touch > 0.15 * fps, label)
    }
  })
})
