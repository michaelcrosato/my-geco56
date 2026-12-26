# Fires to rest at, a flask, shells, and a hook on a rope
> `g.rest(place)` heals, keeps what was reached and brings foes back · `hero.flask = { of: 3 }` has too few sips · `foe.ward({ breaks: 'fire' })` a shell that one kind of blow breaks · `g.hook(hero)` flies to posts, swings and pulls.

```ts
import { game } from 'geco'

game({
  title: 'Tea on the Ridge', look: 'storybook', controls: ['attack', 'heavy', 'block', 'roll', 'jump', 'lock', 'interact', 'flask', 'hook'],
  play(g) {
    const s = g.state; s.shards = 0; g.plane({ size: 70, mat: 'olive' }); g.box({ pos: [0, 2, 26], size: [12, 4, 12], mat: 'cliff' })
    const hero = g.character('knight_f', { pos: [0, -4], control: true, hp: 100, hold: 'sword_1', fight: true })
    hero.flask = { of: 3, heals: 40 }
    g.hook(hero); g.hook.post([0, 4, 21.5]); g.hook.post([9, 8, 9])      // a post on the cliff, a ring in the air
    g.rest([3, -3], { name: 'Mill Bridge', money: 'shards', upgrades: [
      { id: 'heart', label: 'Stout heart', icon: 'heart', text: '25 more health', cost: [4, 10], run: (who, level) => { who.maxHp = 100 + 25 * level } },
      { id: 'sips', label: 'Larger flask', icon: 'water_flask', cost: 6, run: (who) => { who.flask.of = 4 } } ] })
    const ogre = g.character('orc', { pos: [0, 9], hp: 80, tag: 'enemy', brain: 'melee' }); ogre.ward({ breaks: 'heavy', back: 12 })
    g.on('death', 'enemy', (e) => g.loot(e, { coin: 4 }, () => s.shards++)); hero.on('death', () => g.lose()); g.hud.bar('health', hero)
  },
})
```

## What happens by itself, and its switch

| | |
|---|---|
| A fire smoulders until somebody lights it: a gust, a pillar of light, its name | `lit: true`; `flame: false` for a bed or a bench |
| All who play are healed, cured and on their feet, stamina and flask are full | `heals: 30`, `heals: false` |
| Fallen foes with a mind stand at their places again, with all you have hung on them; the others go home. Not bosses, those tagged `once`, those of `g.waves` | `foes: 'grunt'` a tag, `foes: () => …` your own, `foes: false` |
| "Try again" and Continue go on from here | `saves: false` |
| Upgrades are bought here; their levels are `g.state.upgrades`, and hold after Continue | `upgrades`, `money: 'shards'` for `g.state.shards` |
| – | `travel: true` goes to other fires that burn |
| A button shows the sips; one drinks when hurt, walking slowly. A blow or a roll before it works keeps the sip | `seconds: 0.6`; `icon`, `label`, `action` |
| A shell says over the foe what breaks it | `say: 'It needs a bell'`, `say: false` |
| Whoever wore it stands dazed | `daze: 0` |
| The hook shows a sign on what it would catch | `hook.on = false`: nobody has it yet |

## Shells
`e.ward({ blocks: 0.8, breaks: 'fire' })` on anything with health, heroes too. `breaks`: `fire` (also what burns or explodes), `ice`, `poison`, `heavy`, `blast`, `shot`, `stomp`, `pound`, `thrown`, `hook`, `parry`, several in a list, or a kind of your own: `e.hurt(5, { from, kind: 'bell' })`. An attack that leaves something behind counts as well: `strike({ afflict: 'burn' })`. `holds: 60` takes that much of it first; without `breaks` any blow counts. `back: 12` is seconds until it is there again. `e.ward()` is the shell: `on`, `left`, `break()`, `mend()`; `e.ward(null)` takes it away.

## The hook
A press throws it at the best thing near where one looks, a little too early or beside it counts too.
- **Posts** (tag `post`, or `posts: ['branch', 'lamp']`): with a floor beside them he lands there, and runs on with the stick held; `jump` just before leaps higher. What hangs in the open flings him past; with the button held he swings on it, and letting go on the way up carries farthest. The next one can be thrown at in the air.
- **`g.hook.post(at)`** makes one: `[x, z]` or a point on the ground a post, `[x, y, z]` in the air a ring. Any entity will do; `data.hook = [0, 2, 0]` is where it takes hold.
- **Light things and foes** (`pulls: ['crate', 'enemy', 'pickup']`) come to him: crates of `g.carry` into his hands, pickups at once, foes dazed. Giants, bosses and what stands fast draw him to them. Tagged `nohook` it slips off.
- **Distances**: `reach` 14. A flight and what follows cross 16 m on foot; rings 11 m apart make a chain.
- `hook.on = true` gives it later, `hook.reach = 18` makes it longer, `hook.throw(post)` throws it by code.

It works for characters, creatures and own models, from above and from the side. `g.autopilot`, `g.bot` and tests cross gaps by it: `await t.goTo('chest')`, or one throw: `await t.hook('post')`, `await t.hook(ring, 0.8)` holds on for so long.

**Events**: `g.on('lit', (who, fire) => …)`, `g.on('rest', …)` · `hero.on('drink')` · `foe.on('ward', (w) => w.on)`, `foe.on('reset')` when he is at his place again · `hero.on('hook', (what) => …)`, `'swing'`; what is caught hears `hooked`, and `reached` once they are together.

## Pitfalls
- Upgrades run again after Continue: set values, do not add to them.
- A fire near foes who hunt: they are sent home, but `brain: { relentless: true }` comes back at once.
- Posts need a clear line from his chest, and a floor or room below: 3 m under a ring are enough to swing.
