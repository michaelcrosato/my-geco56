// The list of songs: a row for each with stars and record, what it is like beside it, and a taste of the one that is lit.
import type { Game } from '../../game'
import type { RhythmCall } from '../rhythm'
import { SongPlayer } from '../../audio/player'
import type { Song } from '../../audio/songs'
import { hardness, type RhythmLevel } from './chart'
import type { Layer } from '../../ui/nav'
import { styles } from '../../ui/mirror'
import { clock, num, shown, t as text } from '../../ui/lines'
import { esc } from '../../ui/ui'

const CSS = `.ui-rl{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:calc(var(--u)*26);width:min(94%,calc(var(--u)*1010));height:min(74%,calc(var(--u)*560));margin:calc(var(--u)*14) auto;text-align:left}.ui-rl-list{overflow-y:auto;display:flex;flex-direction:column;gap:calc(var(--u)*7);padding:calc(var(--u)*6);scrollbar-width:thin;touch-action:pan-y}
.ui-rl-row{flex:none;display:grid;grid-template-columns:calc(var(--u)*9) minmax(0,1fr) auto;gap:calc(var(--u)*13);align-items:center;padding:calc(var(--u)*9) calc(var(--u)*15) calc(var(--u)*9) calc(var(--u)*9);border-radius:calc(var(--g-round,12px)*.8);background:var(--g-paper);color:var(--g-ink);cursor:pointer;opacity:.86;transition:transform .14s,opacity .14s;border:0}.ui-rl-row.ui-on{opacity:1;transform:translateX(calc(var(--u)*8));box-shadow:0 0 0 calc(var(--u)*2.5) var(--c)}.ui-rl-row>i{align-self:stretch;border-radius:9em;background:linear-gradient(var(--c),var(--d))}.ui-rl-row span{text-align:left;min-width:0}.ui-rl-row b{display:block;font:700 calc(var(--u)*21)/1.15 var(--g-title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ui-rl-row small{font-size:calc(var(--u)*13.5);opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.ui-rl-st{display:flex;gap:1px;color:#ffc53a}.ui-rl-st svg,.ui-rl-st i{width:calc(var(--u)*17);height:calc(var(--u)*17)}.ui-rl-st .ui-no{opacity:.22;color:var(--g-ink)}.ui-rl-row.ui-off{opacity:.5}
.ui-rl-card{position:relative;border-radius:var(--g-round,14px);background:linear-gradient(160deg,var(--e),#05060c);color:#fff;padding:calc(var(--u)*24);display:flex;flex-direction:column;overflow:hidden}.ui-rl-card h3{margin:0;font:800 calc(var(--u)*37)/1.02 var(--g-title);text-wrap:balance}.ui-rl-card p{margin:calc(var(--u)*7) 0 0;opacity:.82;font-size:calc(var(--u)*17)}.ui-rl-eq{flex:1;min-height:calc(var(--u)*34);display:flex;align-items:flex-end;gap:2px;margin:calc(var(--u)*14) 0}.ui-rl-eq i{flex:1;background:linear-gradient(var(--c),var(--d));border-radius:2px 2px 0 0;height:100%;transform-origin:50% 100%;transform:scaleY(.06)}
.ui-rl-facts{display:flex;gap:calc(var(--u)*22);font-size:calc(var(--u)*14);opacity:.95}.ui-rl-facts b{display:block;font:800 calc(var(--u)*22)/1.1 var(--g-title)}.ui-rl-lv{display:flex;gap:calc(var(--u)*6);margin-top:calc(var(--u)*16)}.ui-rl-lv button{flex:1;border:0;border-radius:calc(var(--u)*9);padding:calc(var(--u)*8) 0;font:700 calc(var(--u)*14)/1.15 var(--g-font);background:#ffffff1f;color:#fff;cursor:pointer;min-width:0}.ui-rl-lv button.ui-y{background:var(--c);color:#0a0a12}.ui-rl-lv small{display:block;font-weight:600;opacity:.8;font-size:.86em}.ui-rl-best{margin-top:calc(var(--u)*13);font-size:calc(var(--u)*15);min-height:1.3em}
.ui-rl.ui-tall{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;height:80%;gap:calc(var(--u)*12)}.ui-rl.ui-tall .ui-rl-eq{display:none}.ui-rl.ui-tall .ui-rl-card{padding:calc(var(--u)*17)}.ui-rl.ui-tall h3{font-size:calc(var(--u)*27)}.ui-rl.ui-tall .ui-rl-facts{margin-top:calc(var(--u)*11)}.ui-rl.ui-low{height:min(76%,calc(var(--u)*330));margin:0 auto}.ui-rl.ui-low .ui-rl-card{padding:calc(var(--u)*14)}.ui-rl.ui-low .ui-rl-eq{display:none}.ui-rl.ui-low h3{font-size:calc(var(--u)*25)}.ui-rl.ui-low .ui-rl-facts{margin-top:auto}.ui-rl.ui-low .ui-rl-lv{margin-top:calc(var(--u)*9)}.ui-rl.ui-low .ui-rl-best{margin-top:calc(var(--u)*6)}`
const NAME: Record<string, string> = { easy: text`Easy`, normal: text`Normal`, hard: text`Hard`, expert: text`Expert` }

/** Gives the shell a screen in place of the cards of the levels. */
export function songList(g: Game, R: RhythmCall) {
  return (items: { id: string; locked: boolean | string; stars?: number }[], at: string, then: (id: string) => void) => {
    const ui = (g as any).ui, S = ui.shell, all = R.songs, songs = items.map((i, n) => ({ ...i, song: all.find((s) => s.id === i.id) ?? all[n] })).filter((x) => x.song)
    styles('geco-songs', CSS)
    const make = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e }, el = make('ui-screen ui-songs'), under = ui.under(), veil = make('ui-veil'), box = make('ui-rl'), rows = make('ui-rl-list'), card = make('ui-rl-card'); veil.style.setProperty('--v', '0.72'); el.dataset.layer = ''; el.append(veil, make('', esc(S.word('levels')), 'h2'), box); box.append(rows, card)
    const levels: RhythmLevel[] = S.o.options.difficulty?.choices?.map((c: any) => c.id) ?? ['normal'], level = () => (levels.includes(g.option('difficulty') as RhythmLevel) ? g.option('difficulty') : levels[0]) as RhythmLevel, best = (s: Song) => g.save.songs?.[s.id]?.[level()], hard = new Map<string, number>(), how = (s: Song, l: RhythmLevel) => { const k = s.id + l; let h = hard.get(k); if (!h) hard.set(k, h = hardness(R.chart(s, l), s)); return h }
    let lit = 0, open = true, taste: SongPlayer | undefined, due = 0, tasted = -1, eq = new Float32Array(24), read = 0; const starsOf = (n: number) => [0, 1, 2].map((i) => `<i class="${i < n ? '' : 'ui-no'}">${ui.icon('star')}</i>`).join('')
    const line = (i: number) => { const { song: s, locked } = songs[i], b = best(s); return `<i></i><span><b>${esc(s.name)}</b><small>${typeof locked === 'string' ? esc(locked) : esc(s.place || s.about)}</small></span><span class="ui-rl-st">${locked ? ui.icon('lock') : starsOf(b?.stars ?? 0)}</span>` }
    const list = songs.map((x, i) => {
      const b = make(`ui-rl-row ${x.locked ? 'ui-off' : ''}`, line(i), 'button'); b.dataset.f = ''; b.dataset.id = x.id; b.style.setProperty('--c', x.song.colors[0]); b.style.setProperty('--d', x.song.colors[1]); b.setAttribute('aria-label', shown(x.song.name)); rows.appendChild(b)
      // Left and right change the level without leaving the song.
      ;(b as any)._adjust = (dx: number) => { if (!dx) return false; set(levels[(levels.indexOf(level()) + dx + levels.length) % levels.length]); return true }; b.addEventListener('light', () => show(i)); b.addEventListener('pick', () => { const id = songs[i].id; close(); then(id) }); return b
    })
    const set = (l: RhythmLevel) => { S.setOption('difficulty', l); list.forEach((b, i) => { b.innerHTML = line(i) }); show(lit, true) }
    const show = (i: number, same = false) => {
      const { song: s } = songs[i], b = best(s), L = level(); if (!same) { due = 0.45; read = 0 } lit = i; card.style.setProperty('--c', s.colors[0]); card.style.setProperty('--d', s.colors[1]); card.style.setProperty('--e', s.colors[2]); box.style.setProperty('--c', s.colors[0])
      card.innerHTML = `<h3>${esc(s.name)}</h3><p>${esc([s.by, s.place].filter(Boolean).join(' · ') || s.about)}</p><div class="ui-rl-eq">${'<i></i>'.repeat(24)}</div><div class="ui-rl-facts"><span><b>${num(Math.round(s.bpm))}</b>${esc(text`beats a minute`)}</span><span><b>${clock(s.seconds)}</b>${esc(text`long` /* 2:15 long */)}</span><span><b>${num(how(s, L))}<small> / ${num(10)}</small></b>${esc(text`hard` /* 7 out of 10 */)}</span></div><div class="ui-rl-lv">${levels.map((l) => `<button type="button" tabindex="-1" data-l="${l}" class="${l === L ? 'ui-y' : ''}">${esc(NAME[l])}<small>${num(how(s, l))}</small></button>`).join('')}</div><div class="ui-rl-best">${b ? `${ui.rich(text`Best *${b.score}*`)} · ${num(b.accuracy * 100, 1)}%${b.full ? ` · ${esc(text`nothing missed`)}` : ''}` : esc(text`Not played on this level yet`)}</div>`
      card.querySelectorAll<HTMLElement>('[data-l]').forEach((x) => x.addEventListener('click', (e) => { e.stopPropagation(); ui.sound('ui_move'); set(x.dataset.l as RhythmLevel) }))
    }
    // A taste: the chorus of the song that is lit, softly, once somebody has looked at it for a moment.
    const behind = g.rhythm.now, hush = (on: boolean) => behind?._mute(on), ctx = g.audio.ctx
    const stop = (window as any).setInterval?.(() => {
      if (!open) return; due -= 0.05; const s = songs[lit].song, from = s.sections.find((x) => x.name === 'chorus')?.at ?? 0
      if (due <= 0 && tasted !== lit) { tasted = lit; taste?.end(0.35); hush(true); taste = new SongPlayer(g, s, g.audio.music.kit, { volume: 0.7 }) }
      if (taste && !g.tool.hold) { if (!taste.on) { if (taste.ready(from) && ctx.state === 'running') { taste.play(taste.time(from) - 0.05, ctx.currentTime + 0.1, 0.7); read = 0 } } else { taste.frame(); const b = s.beat(taste.at(ctx.currentTime)); if (b > from + 32 * 1.01) { taste.stop(0.8) } const l = s.notes(Math.max(read, b - 0.5), b); read = Math.max(read, b); for (const n of l) if (n.p) { const k = Math.max(0, Math.min(23, Math.round((n.p - 33) / 60 * 23))); eq[k] = 1; if (k) eq[k - 1] = Math.max(eq[k - 1], 0.6); if (k < 23) eq[k + 1] = Math.max(eq[k + 1], 0.6) } } }
      card.querySelectorAll<HTMLElement>('.ui-rl-eq i').forEach((e, i) => { eq[i] *= 0.86; e.style.transform = `scaleY(${(0.06 + eq[i] * 0.9).toFixed(2)})` })
    }, 50)
    const unfit = ui.onFit(() => { box.classList.toggle('ui-tall', !!ui.tall); box.classList.toggle('ui-low', !!ui.short && !ui.tall) })
    const close = () => { if (!open) return; open = false; clearInterval(stop); unfit(); taste?.end(0.3); hush(false); ui.nav.close(layer); under?.classList.remove('ui-under'); el.classList.add('ui-out'); ui.later(0.16, () => el.remove()) }
    const back = S.button(S.word('back'), 'back', () => close(), 'ui-minor ui-backbtn'); back.dataset.f = 'back'; el.appendChild(back); ui.put(el); under?.classList.add('ui-under')
    const layer: Layer = { el, at: null, picks: true, back: close }; const first = Math.max(0, songs.findIndex((x) => x.id === at && !x.locked)); g.onEnd(close); ui.nav.open(layer, list[first]); show(first); list[first].scrollIntoView({ block: 'nearest' }); S.hints()
  }
}
