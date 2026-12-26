import { THREE, t, tune, type BotWishOptions, type Creature, type Entity, type Game, type Match, type Player } from 'geco'
import { GOLD, RED, type Arena } from './stage'

export const T = tune({
  run: 5.8, jump: 1.5,
  carry: { gold: 0.95, red: 1.22 },                                   // how fast the carrier is, as a share
  steal: { safe: [1.1, 0.2, 3], stun: [0.6, 0, 2] },                  // seconds nobody can take it again, and whoever lost it sees stars
  fuse: { gold: [8, 3, 20], red: [5, 2, 10], luck: [0.3, 0, 0.8] },   // seconds
  pay: { first: 2, more: 0.5 },                                       // coins a second, and so many more with every second
  drops: { boom: [0.5, 0, 1], fall: [0.34, 0, 1] },                   // the share of their gold they lose
  boom: { r: 3.5, push: 10 },
  win: { coins: [40, 10, 120, 5], seconds: [75, 30, 180, 5], second: [50, 10, 180, 5] },
})

export interface Bomb { e: Entity; who?: Player; last?: Player; fuse: number; red: boolean; held: number; owed: number; safe: number; back: number; hop: number; from: THREE.Vector3; to: THREE.Vector3; beep: number }

const MOUTH = new THREE.Vector3(0, 3, 9.5)
/** The one rule: the bomb jumps to whoever touches its carrier. Gold it pays, red it blows. */
export function bank(g: Game, pig: Creature, arena: () => Arena) {
  const bombs: Bomb[] = [], s = g.state, passed = new Map<Player, number>(), burnt = new Map<Player, number>(), once = (m: Map<Player, number>, p: Player) => { m.set(p, (m.get(p) ?? 0) + 1) }
  let m: Match, next = 0.6, two = false
  const model = g.model((m) => {
    m.paint(GOLD, 'gold'); m.ball(0.5).at(0, 0.5); m.cylinder(0.17, 0.18).at(0, 1.03); m.ring(0.5, 0.035).at(0, 0.5)
    m.paint('#fff0b8', 'gloss'); m.both(() => m.cylinder(0.2, 0.05).turn(0, 0, Math.PI / 2).at(0.49, 0.5))
    m.paint('#8c6a3c', 'cloth'); m.tube([[0, 1.1, 0], [0.05, 1.25, 0], [0.2, 1.36, 0]], 0.035)
  })
  g.prepare(() => g.fx('fire', [0, 1.38, 0], { on: model.put({ pos: MOUTH, body: 'none' }) }))      // the first bomb is spat out seconds after the start: a player should not see it late
  const body = (p?: Player) => p?.entity as Creature | undefined
  const pay = (p: Player, n: number) => m.point(p, Math.max(-m.points(p), n))
  /** The nearest place where everybody can take what lies there. */
  const inside = (at: THREE.Vector3) => { const { r: far, core } = arena(), r = Math.hypot(at.x, at.z), want = Math.min(far - 1, Math.max(core, r)); if (r < 0.1) at.set(0, 0, want); else at.multiplyScalar(want / r); return at.setY(0) }
  const lose = (b: Bomb) => { const c = body(b.who); if (c) { c.pace = 1; c.expression('neutral') } b.e.remove(); bombs.splice(bombs.indexOf(b), 1) }

  /** A bomb arrives: spat out by the pig, or there at once. */
  function drop(at: THREE.Vector3, now = false) {
    const to = inside(at.clone()), from = MOUTH.clone(), fuse = T.fuse.gold * (1 + g.range(-1, 1) * T.fuse.luck) + T.fuse.red
    const b: Bomb = { e: model.put({ pos: now ? to : from, tag: 'bomb', body: 'none' }), fuse, red: false, held: 0, owed: 0, safe: 0, back: 0, hop: now ? 0 : 1, from, to, beep: 0 }
    if (!now) { pig.play('snap'); g.sfx('pig_oink', { at: pig }); g.decal('target', to, { size: 1.6, seconds: 0.8, color: GOLD }) }
    g.fx('fire', [0.2, 1.38, 0], { on: b.e, scale: 0.18, light: false, sfx: false }); g.sfx('fuse_burn_loop', { at: b.e, loop: true }); bombs.push(b); return b
  }
  function give(b: Bomb, p: Player) {
    const old = b.who, c = body(p)!
    if (old) { b.last = old; b.back = 1.4; body(old)!.pace = 1; body(old)!.expression(b.red ? 'smug' : 'angry', 1.2); if (b.red) once(passed, old) }
    b.who = p; b.safe = T.steal.safe; b.hop = 1; b.from.copy(b.e.pos); b.held = 0
    g.sfx(b.red ? 'cartoon_boing' : 'whoosh_arcade', { at: c }); g.fx(b.red ? 'alert' : 'pickup', c); c.expression(b.red ? 'scared' : 'joy'); p.input.rumble(0.5, 0.15); if (old) { g.hitstop(0.04); if (!b.red) body(old)!.stun(T.steal.stun) }
  }
  /** Part of somebody's gold rolls over the floor, for whoever comes first. */
  function spill(p: Player, share: number, from: THREE.Vector3) {
    let left = Math.floor(m.points(p) * share); pay(p, -left)
    for (let i = Math.min(10, left); i > 0; i--) {
      const worth = Math.ceil(left / i), a = g.range(0, Math.PI * 2), r = g.range(1.6, 5); left -= worth
      g.pickup({ shape: 'coin', scale: 0.9 + worth * 0.12, pos: inside(new THREE.Vector3(from.x + Math.sin(a) * r, 0, from.z + Math.cos(a) * r)), toss: from.clone(), life: 9, magnet: 1.8, tag: 'gold', get: (who) => pay(who.player, worth) })
    }
  }
  function boom(b = bombs.find((x) => x.who) ?? bombs[0]) {
    if (!b) return
    const p = b.who, c = body(p), at = b.e.pos.clone(); lose(b); next = 1.5
    g.explode(at, { r: T.boom.r, push: T.boom.push, damage: 0 }); g.hitstop(0.08); pig.expression('surprised', 1.4); pig.play('shake')
    if (!p || !c) return
    spill(p, T.drops.boom, at); c.launch([g.range(-3, 3), 10, g.range(-3, 3)]); c.tint('#2a2030', 0.75); c.expression('dizzy', 2.5); g.after(3, () => c.tint(null))
    once(burnt, p)
    const alone = !p.bot && g.players.every((q) => q === p || q.bot); g.hud.toast(alone ? t`Boom! You pay for everybody` : t`Boom! ${p.name} pays for everybody`, { icon: 'bomb', kind: 'bad' })
  }
  function redden(b = bombs.find((x) => !x.red)) {
    if (!b) return
    b.red = true; b.fuse = Math.min(b.fuse, T.fuse.red); b.e.tint(RED, 0.9); g.sfx('alarm', { at: b.e })
    body(b.who)?.expression('scared'); b.who?.hud.warning(t`Pass it on!`)
  }
  g.on('fell', (p: Player) => {      // the match has put them back already; what they carried stays here
    spill(p, T.drops.fall, new THREE.Vector3()); const b = bombs.find((x) => x.who === p)
    if (b) { body(p)!.pace = 1; b.who = undefined; b.from.copy(b.e.pos); b.to = inside(b.from.clone().multiplyScalar(0.5)); b.hop = 1 }
  })
  g.update((dt) => {
    for (const b of bombs) ride(b)
    if (!m?.running) return
    const want = m.time > T.win.second && !g.challenge ? 2 : 1; next -= dt
    if (next <= 0 && bombs.length < want) {      // to the poorest, so that nobody is out of it
      const poor = [...g.players].sort((a, b) => m.points(a) - m.points(b))[0]; next = 1.5; drop(poor.entity!.pos.clone().multiplyScalar(0.6))
      if (want === 2 && !two) { two = true; g.hud.banner(t`Two bombs!`) }
    }
    for (const b of [...bombs]) {
      b.hop = Math.max(0, b.hop - dt / (b.who ? 0.16 : 0.7)); b.safe -= dt; b.back -= dt
      const c = body(b.who), free = (p: Player) => !bombs.some((x) => x.who === p)
      if (!b.who || !c) {
        const p = b.hop <= 0 && g.players.find((p) => free(p) && body(p)!.dist(b.to) < 1.3); if (p) give(b, p)
        if (b.red && (b.fuse -= dt) <= 0) boom(b)
        continue
      }
      b.fuse -= dt; b.held += dt; c.pace = b.red ? T.carry.red : T.carry.gold
      if (!b.red) {
        b.owed += (T.pay.first + b.held * T.pay.more) * dt
        if (b.owed >= 1) { b.owed--; pay(b.who, 1); g.sfx('coin', { at: c, pitch: 1 + Math.min(1, b.held * 0.08) }); g.hud.popup(b.e.pos, '+1', { color: GOLD }) }
        if (b.fuse <= T.fuse.red) redden(b)
      } else if ((b.beep -= dt) <= 0) { b.beep = 0.08 + b.fuse * 0.09; g.sfx('tick', { at: c, pitch: 2 - b.fuse * 0.15 }); c.flash(RED, 0.5, 0.08) }
      if (b.fuse <= 0) { boom(b); continue }
      const other = b.safe <= 0 && g.players.find((p) => free(p) && !(p === b.last && b.back > 0) && body(p)!.dist(c) < 1.35); if (other) give(b, other)
    }
  })
  /** The bomb rides on its carrier's head. It moves in steps, not in g.frame, because the rules look at where it is: so it is there on every machine. */
  function ride(b: Bomb) {
    const c = body(b.who); if (c) b.to.copy(c.pos).setY(c.pos.y + c.height + 0.1 + Math.sin(g.time * 7) * 0.04)
    b.e.pos.lerpVectors(b.from, b.to, 1 - b.hop); b.e.pos.y += Math.sin((1 - b.hop) * Math.PI) * (b.who ? 0.8 : 4)
  }
  g.frame(() => {      // only for the eye, so it is done to the picture of the bomb and not to the bomb: it turns, the red one swells, and the pig never lets it out of sight
    for (const { e, red, fuse } of bombs) { e.object.scale.setScalar(red ? 1 + 0.16 * Math.abs(Math.sin(fuse * 9)) : 1); e.object.rotation.y = g.time * 1.5 }
    pig.look(bombs[0]?.e ?? null)
  })
  /** What a computer thief thinks: after the gold, away from the red, and rid of it when it is on its own head. */
  function mind(p: Player): BotWishOptions | null {
    const me = p.entity!, others = g.players.filter((q) => q !== p).map((q) => q.entity!)
    const mine = bombs.find((b) => b.who === p), b = [...bombs].sort((x, y) => x.e.dist(me) - y.e.dist(me))[0], coin = g.near(me, 7, 'gold')[0]
    if (mine?.red) return { to: s.hunted && s.hunted !== p ? s.hunted.entity : others.filter((q) => q !== body(mine.last) || mine.back <= 0), dash: true }
    if (mine) return { from: others, dash: true }
    if (b?.red && b.e.dist(me) < 6) return { from: body(b.who) ?? b.e, dash: true }
    if (coin) return { to: coin }
    return b && !b.red ? { to: b.who ? b.who.entity! : b.to, dash: !!b.who } : null
  }
  return { bombs, drop, give, redden, boom, mind, pay, /** What somebody has in this round, and has done in it. */ gold: (p: Player) => m.points(p), passed: (p: Player) => passed.get(p) ?? 0, burnt: (p: Player) => burnt.get(p) ?? 0, begin(match: Match) { m = match; while (bombs.length) lose(bombs[0]); for (const e of g.all('gold')) e.remove(); next = 0.6; two = false } }
}
