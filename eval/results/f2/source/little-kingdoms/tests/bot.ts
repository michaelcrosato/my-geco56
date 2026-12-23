// Three kinds of players, for the balance and to prove that all three kingdoms can be held.
// careful thinks ahead, casual is a thoughtful first-timer, clumsy builds anything anywhere.
export async function defend(t: any, g: any, skill: 'careful' | 'casual' | 'clumsy' = 'careful') {
const Q = ({ careful: { think: 0.8, spots: 1, tap: 0.35, hero: 4, late: 0.62 }, casual: { think: 2.6, spots: 5, tap: 0.9, hero: 5, late: 0.72 }, clumsy: { think: 5, spots: 11, tap: 1.8, hero: 99, late: 0.88 } } as any)[skill]
const { K, T, H, rail, L } = g.lk, S = g.sieges[0], B = g.builders[0], st = g.state, lost: string[] = [], at0 = st.lives
const cover = (p: any, r = 4.4) => { let n = 0; for (const w of S.roads) for (let d = 0; d < w.length; d += 0.4) { const q = w.at(d).pos; if (Math.hypot(q.x - p.x, q.z - p.z) < r) n++ } return n / S.roads.length ** 0.5 }
const free = () => g.boards[0].plots.filter((p: any) => !B.on(p)), none = 0
const frost = K.id === 'frost', ORDER = frost ? ['archer', 'cannon', 'fire', 'mage', 'frost', 'archer', 'mage', 'cannon', 'fire', 'archer', 'mage', 'cannon'] : ['archer', 'cannon', 'mage', 'archer', 'frost', 'mage', 'cannon', 'archer', 'fire', 'mage', 'cannon']
const LOOSE = ['archer', 'cannon', 'archer', 'mage', 'cannon', 'frost', 'mage', 'archer', 'fire', 'mint', 'mage']
const FORK: any = { archer: ['longbow', 'volley'], cannon: ['scatter', 'mortar'], mage: ['prism', 'hex'], frost: ['blizzard', 'icicle'], fire: ['forge', 'dragon'], mint: ['treasury', 'bounty'] }
let forks = 0
const place = (id: any) => { const F = free(); if (!F.length) return false; const near = (p: any) => id === 'fire' && frost ? B.built.filter((b: any) => Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 4.4).length * 9 : frost && !B.built.some((b: any) => /fire|forge|dragon/.test(b.kind) && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 4.4) ? -6 : 0; F.sort((a: any, b: any) => cover(b.pos, id === 'fire' ? 3 : 4.4) + near(b) - cover(a.pos, id === 'fire' ? 3 : 4.4) - near(a)); return !!B.build(F[Math.floor(g.range(0, Math.min(F.length, Q.spots)))], id) }
const think = () => {
  const n = B.built.length, two = B.built.filter((b: any) => b.ready && b.stage === 1), fork = B.built.filter((b: any) => b.ready && T.branches(b).length), top = B.built.filter((b: any) => b.ready && b.stage === 3), best = (l: any[]) => l.sort((a: any, b: any) => cover(b.pos) - cover(a.pos))[0]
  if (skill === 'careful') {
    if (n >= 3 && two.length > Math.max(0, 5 - n) ) { const b = best(two); return st.gold >= B.next(b) && B.upgrade(b) }
    const next = K.waves.slice(S.n, S.n + 3).map((w: any) => w.foes).join(' '); if (/wasp|moth|empress/.test(next) && n >= 4 && B.built.filter((b: any) => /archer|longbow|volley/.test(b.kind)).length < (frost ? 4 : 2) && free().length) { if (st.gold >= 50) place('archer'); return } if (n >= 5 && fork.length && (n >= 9 || forks < n - 4)) { const b = best(fork), id = FORK[b.kind][forks % 3 === 2 ? 1 : 0]; if (st.gold >= T.price(id)) { forks++; T.branch(b, id) } return }
    if (n >= 7 && top.length && forks > 3 && n > 6 + B.built.filter((b: any) => b.stage > 3).length) { const b = top.sort((a: any, c: any) => c.gun?.total - a.gun?.total)[0]; if (st.gold >= B.next(b)) B.upgrade(b); return }
    if (free().length && n < 11) { const id = ORDER[n % ORDER.length]; if (st.gold >= B.kinds[id].stages[0].cost) place(id); return }
    if (top.length) { const b = best(top); if (st.gold >= B.next(b)) B.upgrade(b); return } return
  }
  if (skill === 'casual') {
    const roll = g.range(0, 1); if (n < 3 || (roll < 0.45 && free().length)) { const id = LOOSE[n % LOOSE.length]; if (st.gold >= B.kinds[id].stages[0].cost) place(id); return }
    const l = [...two, ...fork, ...top], b = l[Math.floor(g.range(0, l.length))]; if (!b) return; const two2 = T.branches(b); if (two2.length) { T.branch(b, two2[Math.floor(g.range(0, 2))]) } else if (B.next(b) && st.gold >= B.next(b)) B.upgrade(b); return
  }
  const ids = Object.keys(B.kinds), id = ids[Math.floor(g.range(0, ids.length))]; if (free().length && g.range(0, 1) < 0.75) { if (st.gold >= B.kinds[id].stages[0].cost) place(id) } else if (two.length && st.gold >= B.next(two[0])) B.upgrade(two[0])
}
let nt = 0, tt = 0, arm: any; g.on('giant', (a: any) => { arm = a }); g.on('giant_gone', () => { arm = undefined }); let was = st.lives; const bossy: string[] = []; g.on('leak', (e: any) => { if (e.is('boss')) bossy.push(e.data.kind + ' ' + Math.round(e.hp / e.maxHp * 100) + '%') })
g.on('wave_clear', (n: number) => { if (st.lives !== was) lost.push(`${n}:${was - st.lives}`); was = st.lives })
const t0 = g.time
while (!g.over && g.time - t0 < 1500) {
  await t.wait(0.25); if (g.over) break
  if (g.time > nt) { nt = g.time + Q.think; think(); if (skill === 'careful') think() }
  if (g.time > tt) { tt = g.time + Q.tap; if (arm && arm.data.$can()) arm.data.$run(); else if (L.list[0]) L.list[0].data.$held?.() }
  if (H.rest <= 0 && H.state === 'home') { let best, most = 0; for (const e of S.foes) { if (e.is('flying') || !e.alive || !e._route) continue; const f = e.along / e._route.r.length, c = S.foes.filter((x: any) => x.alive && !x.is('flying') && x.dist(e) < 1.9).length + (f > Q.late ? 6 : 0) + (e.is('boss') ? 3 : 0); if (c > most) { most = c; best = e } } if (best && most >= Q.hero) { const r = best._route.r.at(best.along + 0.9).pos; H.launch(r.x, r.z) } }
  if (rail && rail.rest <= 0 && skill !== 'clumsy') { let c = 0; for (const e of S.foes) if (!e.is('flying')) { const [a, b] = K.rail, dx = b[0] - a[0], dz = b[1] - a[1], q = Math.abs((e.pos.x - a[0]) * dz - (e.pos.z - a[1]) * dx) / Math.hypot(dx, dz); if (q < 1.4) c += e.is('boss') ? 4 : 1 } if (c >= (skill === 'careful' ? 3 : 4)) rail.now() }
}
void none; void at0; return { won: !!(g.over && g.won), wave: S.n, lives: st.lives, lost: lost.join(' '), boss: bossy.join(' ') }
}
