// Which library names the build finds in a game's code.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadCatalog } from '../tools/catalog.mjs'
import { chooseAssets } from '../tools/build.mjs'
import { namesIn } from '../tools/names.mjs'

const cat = loadCatalog(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geco-names-'))
const packed = (code) => { const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, code); return [...chooseAssets(namesIn([f], (w) => cat.kinds.some((k) => cat.has(k, w))), cat).chosen.keys()] }
test.after(() => fs.rmSync(dir, { recursive: true }))

test('names are packed where they stand for an asset', () => {
  const got = packed(`g.prop('barrel', { pos: [1, 2] }); g.box({ mat: 'snow' }); g.box({ mat: { base: "brick_red" } }); const list = ['tree_oak_1', 'rock_1']; g.scatter('bush_1 fern_1', {}); g.waves([{ enemies: '4 bandit_m, 2 orc' }]); hero.hold('left', 'shield_round')`)
  for (const k of ['model:barrel', 'material:snow', 'material:brick_red', 'model:tree_oak_1', 'model:rock_1', 'model:bush_1', 'model:fern_1', 'model:bandit_m', 'model:orc', 'model:shield_round']) assert.ok(got.includes(k), `${k} is missing`)
})
test('the same words elsewhere are only words', () => {
  const got = packed(`// g.prop('barrel') was here, it's gone
    g.sky({ weather: 'snow' }); if (kind === 'chest') x(); g.say(npc, 'The barrel fell into the snow and the chest broke'); g.on('death', 'chest', fn); i.pressed('fire'); g.creature('fox', { tag: 'chest' }); game({ controls: ['fire', 'aim'] }); g.hud.toast('chest')`)
  const extra = got.filter((k) => /barrel|snow|chest|fox|fire/.test(k)); assert.deepEqual(extra, [])
})
test('a game that names nothing stays small', () => { const got = packed(`g.box({ size: 1, mat: '#c33' })`), always = packed(''); assert.deepEqual(got, always) })
test('patterns and quotes in comments do not confuse it', () => { const got = packed("const re = /it's \"/g, t = `a ${ on ? 'x' : \"barrel\" } b` // don't\ng.prop('crate_wood')"); assert.ok(got.includes('model:crate_wood')); assert.ok(got.includes('model:barrel')); assert.ok(packed("const s = `${a}`; g.prop('barrel'); g.hud.toast(`Ember ${n} of ${N}`, { icon: 'fire' }); g.prop('chest')").includes('model:chest')) })
