// Pictures of the bodies that a game makes with g.body: each from the front, the side, behind and above, its usual face and four others, in a T and in motion, on one sheet. ./geco look my-game
import { UsageError } from './build.mjs'
import { openGame } from './browser.mjs'
import { sheet } from './sheet.mjs'

/** What is taken of each: a word for it, and the options of g.picture. */
const VIEWS = [['front', { turn: 0, tilt: 0.05 }], ['side', { turn: 1.57, tilt: 0.05 }], ['behind', { turn: 3.14, tilt: 0.05 }], ['above', { turn: 0.5, tilt: 0.95 }], ['face', { view: 'face', turn: 0.4 }], ['in a T', { turn: 0.3, tilt: 0.05, still: true }]], MOVES = ['run', 'crouch'], FACES = [['joy', 'joy'], ['rage', 'rage'], ['sad', 'sad'], ['speaking', 'talk']].map(([l, feel]) => [l, { view: 'face', turn: 0.4, feel }])
/** names: those of them that somebody wants to see; none are all. */
export async function lookBodies(built, names, file, moves = []) {
  const s = await openGame(built, { page: { width: 640, height: 480 }, tool: { scene: 'play', quality: 'high' } }); try {
    if (s.state === 'ready') await s.page.evaluate(() => window.__geco.run(0.2)); const bad = (await s.problems()).find((p) => p.level === 'error'); if (bad) console.log(bad.text)
    const all = await s.page.evaluate(() => { const g = window.__geco?.g; return g ? [...g.assets.models].filter(([n, m]) => m.meta.kin && !n.includes('~')).map(([n]) => n) : [] }), some = names.length ? names : all, lost = names.find((n) => !all.includes(n))
    if (!all.length) throw new UsageError(`${built.game.name} has made no bodies by the time its scene 'play' begins.`, "Make them with g.body('baker', (b) => { … }) in that scene, or name them in game({ bodies: { baker: (b) => { … } } }): ./geco docs bodies"); if (lost) throw new UsageError(`${built.game.name} has no body called "${lost}".`, `It has: ${all.join(', ')}.`)
    const shots = []; for (const n of some) for (const [label, o] of [...VIEWS, ...(moves.length ? moves : MOVES).map((m) => [m, { turn: 0.9, tilt: 0.08, move: m }]), ...FACES]) {
      const png = await s.page.evaluate(async ([n, { still, ...o }, name]) => {
        const g = window.__geco.g, of = still ? () => { const m = g.ui.studio.build(n); m.mixer?.stopAllAction(); return m.root } : n, ask = () => g.picture(of, { size: [384, 480], background: '#cfd6dc', shadow: true, ...o, ...(still ? { name } : {}) })
        try { for (let i = 0; i < 400; i++) { const url = ask(); if (!url.includes('geco-still-')) return url; await window.__geco.run(1 / 60); await new Promise((r) => setTimeout(r, 4)) } } catch (e) { return String(e.message).split('\n')[0] }
      }, [n, o, `body_${n}`]); if (png?.startsWith('data:')) shots.push({ png: Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'), label: `${n}, ${label}` }); else if (png) console.log(png)
    } const each = VIEWS.length + (moves.length || MOVES.length) + FACES.length; return await sheet(shots, file, { columns: each % 2 && some.length > 1 ? each : Math.ceil(each / 2) /* two rows for each */ })
  } finally { await s.close() }
}
