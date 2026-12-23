# Turbo Tides
Kart races with a tide. `data.ts` has every number: racers, tracks, tide times, medals.
- `tide.ts`: the water level, the shortcut lamps, surf lanes (boost pads that exist at high tide), how computer drivers take the shortcut, the gauge.
- `hazards.ts`: crabs (Coral Cove), falling rocks (Cinder Caldera), Kraken (Neon Harbour).
- `items.ts`: names for the kit's items, plus the big wave and the moon pearl (turns the tide).
- `scenery.ts`: sandcastle, wreck, skulls, neon wheel; `clearing()` hides kit scenery that is in the way.
- `ceremony.ts`: the podium after a cup. `main.ts`: modes, menus, voices, wiring.
- `tests/pilot.ts` drives through the player's own buttons. Pictures in `assets/` were taken with `t.picture`.
