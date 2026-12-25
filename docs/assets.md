# Finding and adding assets
> `./geco find <words>` searches thousands of free models, surfaces, moves, sounds, tracks and icons; use one by writing its name.

- `./geco find wooden barrel` · `./geco find --kind character knight` · `--kind creature|material|sfx|music|clip|icon|weapon|vehicle|tile` · `--style hero|toy|low|real` · `--kit dungeon`
- `./geco look barrel chest_wood tree_oak_1` puts pictures side by side with a 1.8 m post for size.
- **Names pack themselves**: any library name that appears in quotes in your code goes into the file. If you put names together while running (`'tree_' + n`), list them: `game({ assets: ['tree_oak_*'] })`. A word that only happens to be such a name stays out with `assets: ['!lab']`, a family with `'!music:*'`; `assets: { only: ['fox', 'sfx:ui_*'] }` packs nothing else.
- **Styles**: `hero` (plain names: painterly, realistic proportions), `toy_` (chunky, round), `low_` (simple flat colours), `real_` (photo-scanned). Pick one family per game; toy and low mix well, hero and real can, toy and hero look wrong together.
- **Missing something?** Build it with `g.model` (docs: models), grow it with `g.creature` (docs: creatures), or recolour with `mat` and `color`.
- **Your own files**: put `.glb .png .jpg .webp .mp3 .ogg .wav .woff2 .json` into the game's `assets` folder and use them by file name. All of it is packed: do not list it in `assets: […]`. `assets/music/` and `assets/ambience/` set the kind. Keep to licences that allow it, and add `credits` to your menu.
- `./geco build game --assets` lists what is in the file, which word brought it, and what was never used (docs: page).
- Credits for everything you use appear in the game's menu by themselves.
