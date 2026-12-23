// The list of songs: a row for each with stars and record, what it is like beside it, and a taste of the one that is lit.
import type { Game } from '../../game'
import type { RhythmCall } from '../rhythm'
import { SongPlayer } from '../../audio/player'
import type { Song } from '../../audio/songs'
import { hardness, type RhythmLevel } from './chart'
import type { Layer } from '../../ui/nav'

const CSS = `.rl{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:calc(var(--u)*26);width:min(94%,calc(var(--u)*1010));height:min(74%,calc(var(--u)*560));margin:calc(var(--u)*14) auto;text-align:left}.rl-list{overflow-y:auto;display:flex;flex-direction:column;gap:calc(var(--u)*7);padding:calc(var(--u)*6);scrollbar-width:thin;touch-action:pan-y}
.rl-row{flex:none;display:grid;grid-template-columns:calc(var(--u)*9) minmax(0,1fr) auto;gap:calc(var(--u)*13);align-items:center;padding:calc(var(--u)*9) calc(var(--u)*15) calc(var(--u)*9) calc(var(--u)*9);border-radius:calc(var(--g-round,12px)*.8);background:var(--g-paper);color:var(--g-ink);cursor:pointer;opacity:.86;transition:transform .14s,opacity .14s;border:0}.rl-row.on{opacity:1;transform:translateX(calc(var(--u)*8));box-shadow:0 0 0 calc(var(--u)*2.5) var(--c)}.rl-row>i{align-self:stretch;border-radius:9em;background:linear-gradient(var(--c),var(--d))}.rl-row span{text-align:left;min-width:0}.rl-row b{display:block;font:700 calc(var(--u)*21)/1.15 var(--g-title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rl-row small{font-size:calc(var(--u)*13.5);opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.rl-st{display:flex;gap:1px;color:#ffc53a}.rl-st svg,.rl-st i{width:calc(var(--u)*17);height:calc(var(--u)*17)}.rl-st .no{opacity:.22;color:var(--g-ink)}.rl-row.off{opacity:.5}
.rl-card{position:relative;border-radius:var(--g-round,14px);background:linear-gradient(160deg,var(--e),#05060c);color:#fff;padding:calc(var(--u)*24);display:flex;flex-direction:column;overflow:hidden}.rl-card h3{margin:0;font:800 calc(var(--u)*37)/1.02 var(--g-title);text-wrap:balance}.rl-card p{margin:calc(var(--u)*7) 0 0;opacity:.82;font-size:calc(var(--u)*17)}.rl-eq{flex:1;min-height:calc(var(--u)*34);display:flex;align-items:flex-end;gap:2px;margin:calc(var(--u)*14) 0}.rl-eq i{flex:1;background:linear-gradient(var(--c),var(--d));border-radius:2px 2px 0 0;height:100%;transform-origin:50% 100%;transform:scaleY(.06)}
.rl-facts{display:flex;gap:calc(var(--u)*22);font-size:calc(var(--u)*14);opacity:.95}.rl-facts b{display:block;font:800 calc(var(--u)*22)/1.1 var(--g-title)}.rl-lv{display:flex;gap:calc(var(--u)*6);margin-top:calc(var(--u)*16)}.rl-lv button{flex:1;border:0;border-radius:calc(var(--u)*9);padding:calc(var(--u)*8) 0;font:700 calc(var(--u)*14)/1.15 var(--g-font);background:#ffffff1f;color:#fff;cursor:pointer;min-width:0}.rl-lv button.y{background:var(--c);color:#0a0a12}.rl-lv small{display:block;font-weight:600;opacity:.8;font-size:.86em}.rl-best{margin-top:calc(var(--u)*13);font-size:calc(var(--u)*15);min-height:1.3em}
.rl.tall{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;height:80%;gap:calc(var(--u)*12)}.rl.tall .rl-eq{display:none}.rl.tall .rl-card{padding:calc(var(--u)*17)}.rl.tall h3{font-size:calc(var(--u)*27)}.rl.tall .rl-facts{margin-top:calc(var(--u)*11)}.rl.low{height:min(76%,calc(var(--u)*330));margin:0 auto}.rl.low .rl-card{padding:calc(var(--u)*14)}.rl.low .rl-eq{display:none}.rl.low h3{font-size:calc(var(--u)*25)}.rl.low .rl-facts{margin-top:auto}.rl.low .rl-lv{margin-top:calc(var(--u)*9)}.rl.low .rl-best{margin-top:calc(var(--u)*6)}`
const NAME: Record<string, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard', expert: 'Expert' }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

/** Gives the shell a screen in place of the cards of the levels. */
export function songList(g: Game, R: RhythmCall) {
  return (items: { id: string; locked: boolean | string; stars?: number }[], at: string, then: (id: string) => void) => {
    const ui = (g as any).ui, S = ui.shell, esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!), all = R.songs, songs = items.map((i, n) => ({ ...i, song: all.find((s) => s.id === i.id) ?? all[n] })).filter((x) => x.song)
    if (!document.getElementById('geco-songs')) { const s = document.createElement('style'); s.id = 'geco-songs'; s.textContent = CSS; document.head.appendChild(s) }
    const make = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e }, el = make('ui-screen ui-songs'), under = ui.under(), veil = make('ui-veil'), box = make('rl'), rows = make('rl-list'), card = make('rl-card'); veil.style.setProperty('--v', '0.72'); el.dataset.layer = ''; el.append(veil, make('', esc(S.word('levels')), 'h2'), box); box.append(rows, card)
    const levels: RhythmLevel[] = S.o.options.difficulty?.choices?.map((c: any) => c.id) ?? ['normal'], level = () => (levels.includes(g.option('difficulty') as RhythmLevel) ? g.option('difficulty') : levels[0]) as RhythmLevel, best = (s: Song) => g.save.songs?.[s.id]?.[level()], hard = new Map<string, number>(), how = (s: Song, l: RhythmLevel) => { const k = s.id + l; let h = hard.get(k); if (!h) hard.set(k, h = hardness(R.chart(s, l), s)); return h }
    let lit = 0, open = true, taste: SongPlayer | undefined, due = 0, tasted = -1, eq = new Float32Array(24), read = 0; const starsOf = (n: number) => [0, 1, 2].map((i) => `<i class="${i < n ? '' : 'no'}">${ui.icon('star')}</i>`).join('')
    const line = (i: number) => { const { song: s, locked } = songs[i], b = best(s); return `<i></i><span><b>${esc(s.name)}</b><small>${typeof locked === 'string' ? esc(locked) : esc(s.place || s.about)}</small></span><span class="rl-st">${locked ? ui.icon('lock') : starsOf(b?.stars ?? 0)}</span>` }
    const list = songs.map((x, i) => {
      const b = make(`rl-row ${x.locked ? 'off' : ''}`, line(i), 'button'); b.dataset.f = ''; b.dataset.id = x.id; b.style.setProperty('--c', x.song.colors[0]); b.style.setProperty('--d', x.song.colors[1]); b.setAttribute('aria-label', x.song.name); rows.appendChild(b)
      // Left and right change the level without leaving the song.
      ;(b as any)._adjust = (dx: number) => { if (!dx) return false; set(levels[(levels.indexOf(level()) + dx + levels.length) % levels.length]); return true }; b.addEventListener('light', () => show(i)); b.addEventListener('pick', () => { const id = songs[i].id; close(); then(id) }); return b
    })
    const set = (l: RhythmLevel) => { S.setOption('difficulty', l); list.forEach((b, i) => { b.innerHTML = line(i) }); show(lit, true) }
    const show = (i: number, same = false) => {
      const { song: s } = songs[i], b = best(s), L = level(); if (!same) { due = 0.45; read = 0 } lit = i; card.style.setProperty('--c', s.colors[0]); card.style.setProperty('--d', s.colors[1]); card.style.setProperty('--e', s.colors[2]); box.style.setProperty('--c', s.colors[0])
      card.innerHTML = `<h3>${esc(s.name)}</h3><p>${esc([s.by, s.place].filter(Boolean).join(' · ') || s.about)}</p><div class="rl-eq">${'<i></i>'.repeat(24)}</div><div class="rl-facts"><span><b>${Math.round(s.bpm)}</b>beats a minute</span><span><b>${clock(s.seconds)}</b>long</span><span><b>${how(s, L)}<small> / 10</small></b>hard</span></div><div class="rl-lv">${levels.map((l) => `<button type="button" tabindex="-1" data-l="${l}" class="${l === L ? 'y' : ''}">${NAME[l]}<small>${how(s, l)}</small></button>`).join('')}</div><div class="rl-best">${b ? `Best <b>${b.score.toLocaleString('en')}</b> · ${(b.accuracy * 100).toFixed(1)} %${b.full ? ' · nothing missed' : ''}` : 'Not played on this level yet'}</div>`
      card.querySelectorAll<HTMLElement>('[data-l]').forEach((x) => x.addEventListener('click', (e) => { e.stopPropagation(); ui.sound('ui_move'); set(x.dataset.l as RhythmLevel) }))
    }
    // A taste: the chorus of the song that is lit, softly, once somebody has looked at it for a moment.
    const behind = g.rhythm.now, hush = (on: boolean) => behind?._mute(on), ctx = g.audio.ctx
    const stop = (window as any).setInterval?.(() => {
      if (!open) return; due -= 0.05; const s = songs[lit].song, from = s.sections.find((x) => x.name === 'chorus')?.at ?? 0
      if (due <= 0 && tasted !== lit) { tasted = lit; taste?.end(0.35); hush(true); taste = new SongPlayer(g, s, g.audio.music.kit, { volume: 0.7 }) }
      if (taste && !g.tool.hold) { if (!taste.on) { if (taste.ready(from) && ctx.state === 'running') { taste.play(taste.time(from) - 0.05, ctx.currentTime + 0.1, 0.7); read = 0 } } else { taste.frame(); const b = s.beat(taste.at(ctx.currentTime)); if (b > from + 32 * 1.01) { taste.stop(0.8) } const l = s.notes(Math.max(read, b - 0.5), b); read = Math.max(read, b); for (const n of l) if (n.p) { const k = Math.max(0, Math.min(23, Math.round((n.p - 33) / 60 * 23))); eq[k] = 1; if (k) eq[k - 1] = Math.max(eq[k - 1], 0.6); if (k < 23) eq[k + 1] = Math.max(eq[k + 1], 0.6) } } }
      card.querySelectorAll<HTMLElement>('.rl-eq i').forEach((e, i) => { eq[i] *= 0.86; e.style.transform = `scaleY(${(0.06 + eq[i] * 0.9).toFixed(2)})` })
    }, 50)
    const unfit = ui.onFit(() => { box.classList.toggle('tall', !!ui.tall); box.classList.toggle('low', !!ui.short && !ui.tall) })
    const close = () => { if (!open) return; open = false; clearInterval(stop); unfit(); taste?.end(0.3); hush(false); ui.nav.close(layer); under?.classList.remove('under'); el.classList.add('out'); ui.later(0.16, () => el.remove()) }
    const back = S.button(S.word('back'), 'back', () => close(), 'sub ui-backbtn'); back.dataset.f = 'back'; el.appendChild(back); ui.put(el); under?.classList.add('under')
    const layer: Layer = { el, at: null, picks: true, back: close }; const first = Math.max(0, songs.findIndex((x) => x.id === at && !x.locked)); g.onEnd(close); ui.nav.open(layer, list[first]); show(first); list[first].scrollIntoView({ block: 'nearest' }); S.hints()
  }
}
