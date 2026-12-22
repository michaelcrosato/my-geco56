// Things that are held: which way they point and where their ends are. See pipeline/notes/kits.md.
/**
 * edge: the source axis that the cutting edge or head faces ('x' means along X, as KayKit has it: heads point to -X).
 * along: the source axis of the blade or barrel, with its sign, when it is not +Y.
 */
export function held(name, edge, { hold, along = '+y', scale } = {}) {
  const gun = /pistol|revolver|rifle|shotgun|sniper|smg|blaster|launcher|crossbow|gun/.test(name), bow = /(^|_)bow/.test(name), shield = /shield/.test(name), turn = []
  if (edge === 'x') turn.push(['y', 90])
  if (gun) { if (along === '+x') turn.push(['y', -90]); if (along === '-x') turn.push(['y', 90]) }
  const o = { origin: 'keep', type: 'weapon', col: shield ? 'hull' : 'box', turn, hold: hold ?? (shield ? 'shield' : bow ? 'bow' : gun ? (/pistol|revolver|smg/.test(name) ? 'gun' : 'long') : /great|two|halberd|spear|staff|scythe|claymore|_long|lance/.test(name) ? 'two' : 'one'), ...(scale ? { scale } : {}) }
  if (gun) o.muzzle = (list, b) => { const p = ends(list, 2, b.hi[2], b.size[2] * 0.02); return p }
  else if (!shield && !bow) o.tip = (list, b) => ends(list, 1, b.hi[1], b.size[1] * 0.02)
  return o
}
/** The middle of everything within reach of one end. */
function ends(list, axis, at, reach) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const g of list) for (let i = 0; i < g.pos.length; i += 3) if (g.pos[i + axis] > at - reach) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.pos[i + k]); hi[k] = Math.max(hi[k], g.pos[i + k]) }
  return lo.map((v, k) => +(k === axis ? at : (v + hi[k]) / 2).toFixed(3))
}
