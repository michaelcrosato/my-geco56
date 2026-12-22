# Guns and torches
> `hero.arm('rifle')` gives working guns in first or third person; `hero.torch()` a light that follows the eyes.

```ts
game({ title: 'Dark Deck', look: 'horror', controls: ['fire', 'aim', 'reload', 'next', 'light', 'sprint', 'crouch', 'interact'], play(g) {
  const hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', speed: 4, hp: 100 })
  hero.arm({ kind: 'pistol', ammo: 12 }); hero.arm('shotgun'); hero.torch({ battery: 180 })
} })
```
- **Kinds**: pistol revolver smg rifle shotgun sniper launcher laser plasma flame crossbow melee. Each sets damage, rate, magazine, spread, recoil, reload, zoom, sound and a built model; change any of them: `hero.arm({ kind: 'laser', damage: 30, color: '#66ff88', model: 'rifle_scifi_1' })`. A model's barrel points along +Z.
- fire, aim, reload, next, prev and light work by themselves when they are in `controls`.
- `hero.gun` is the one in hand: `loaded, spare, give(12), reloading`. `hero.guns` are all of them. `hero.torch()` returns `{ on, charge }`; set `charge = 1` for a new battery.
- Shots make noise that creatures hear: `g.on('noise', (pos, loudness, by) => …)`.
- HUD: `g.hud.crosshair('dot')`, `g.hud.text('ammo', { value: () => `${hero.gun.loaded} / ${hero.gun.spare}`, at: 'bottom-right' })`.
- Others can shoot too: `robot.arm('laser')`, and a ranged brain uses it (docs: ai).
