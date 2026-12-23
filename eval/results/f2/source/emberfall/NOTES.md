# Emberfall
- `data.ts` every number and place · `land.ts` shape of the valley · `ash.ts` the ash look: colour returns in rings round lit fires · `models.ts` own models, light pillar, flame · `foes.ts` enemies, ash armour, firelight · `boss.ts` Vaelgrim · `main.ts` hero, fires, beacons, quests, HUD, endings.
- The one rule: fire strips ash armour (Emberfall, Flamewake, Sunguard, or the light of any lit fire).
- Brazier and beacon flames use `blaze()` and not `g.fx`: after *Continue* looping library effects may stay unseen.
- Flask and lock-on use the actions `inventory` and `view`, so that they stand above the stick on phones.
