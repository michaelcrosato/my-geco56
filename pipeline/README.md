# How the library was made

Only needed to rebuild `assets/`. Games never touch this folder, and `./setup` does not need it. Every script says at its top what it does and how to run it.

The raw files lie in `.cache/src/<folder>/<pack>/`. They are never committed (about 7 GB). Each folder has a `MANIFEST.json` with the maker, the page, the licence and where that licence is stated.

| Folder in `.cache/src` | What | Where from | How it gets there | Read by |
|---|---|---|---|---|
| `materials` | scanned surfaces, skies, scanned things | Poly Haven, ambientCG | `fetch-surfaces.mjs`, `fetch-polyhaven.mjs` | `materials.mjs`, `models.mjs` |
| `woods` | scanned leaves, bark and twigs | ambientCG, Poly Haven | `fetch-woods.mjs` | `models.mjs` |
| `instruments` | single notes for the composer | VSCO 2 CE and VCSL (github.com/sgossner), Debian's `fluid-soundfont-gm` | `fetch-samples.mjs`; the sound font by hand | `instruments.mjs` |
| `quaternius` | models, people, animals, moves | quaternius.com | by hand | `models.mjs`, `characters.mjs` |
| `kaykit` | models, toy people, moves | kaylousberg.itch.io | by hand | `models.mjs`, `characters.mjs` |
| `kenney` | starter kits | github.com/KenneyNL | `git clone` | `models.mjs`, `characters.mjs` |
| `misc` | 100Avatars, Mesh2Motion, MakeHuman, Unity's flipbooks, fonts, icons | GitHub, static.makehumancommunity.org, unity.com, Google Fonts, game-icons.net | by hand | `characters.mjs`, `materials.mjs`, `fonts.mjs`, `icons.mjs` |
| `sfx`, `music` | recordings | Zenodo, Freesound, archive.org, the U.S. National Park Service, Wikimedia Commons, GitHub | by hand | `audio.mjs` |

`solids.mjs` needs none of that: it reads the finished houses and writes into the catalogue what of them is solid. `models.mjs` runs it at its end; by itself it takes ten seconds.

## Rules for new sources
- Licences: CC0, public domain, MIT, Apache-2.0, or OFL for fonts. Anything that needs a credit must show up in the credits screen of the games that use it, as the CC BY icons do.
- From the maker's own pages, and only where programs are welcome: read `robots.txt` and the terms first. itch.io keeps robots out of its download pages; kenney.nl, opengameart.org and download.blender.org turn AI agents away. A person has to fetch from there.
- The packs of Kay Lousberg and the newer ones of Quaternius came through itch.io's free download pages before this was noticed. Their licence, CC0, allows every use.
- Downloads are untrusted: each in an empty folder of its own, nothing from them is ever run.
- A new source goes into `assets/catalog/*.json` with maker, licence and address; the credits of a game are made from there.
