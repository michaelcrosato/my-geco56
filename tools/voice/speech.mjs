// From a line of dialogue to speech: what is said aloud, how it is pronounced (eSpeak NG), and the Kokoro model that speaks it.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

export const RATE = 24000
/** The model counts time in frames of this many samples. */
const FRAME = 600

// ---- what is said ----
/** Written one way, spoken another. The values are spoken as they stand; those in slashes are sounds. */
const ALOUD = {
  hmm: '/hˈʌm/', hm: '/hˈʌm/', mmm: '/mˈʌm/', mm: '/mˈʌm/', mhm: '/əmhˈʌm/', pfft: '/pfˈʌt/', pff: '/pfˈʌ/', brr: '/bɹˈɜː/', grr: '/ɡɹˈɜː/', shh: '/ʃˈʃ/', sh: '/ʃˈʃ/', psst: '/psˈst/', zz: '/zˈz/', tch: '/tˈʃ/', tsk: '/tˈʌsk/',
  lich: '/lˈɪtʃ/', liches: '/lˈɪtʃɪz/', vs: 'versus', sos: 'S O S', wip: 'W I P', mr: 'mister', mrs: 'missis', ms: 'miss', dr: 'doctor', st: 'saint', lt: 'lieutenant', sgt: 'sergeant', capt: 'captain', cpt: 'captain', prof: 'professor', jr: 'junior', sr: 'senior', no: 'no',
}
const UNITS = { km: 'kilometers', m: 'meters', cm: 'centimeters', kg: 'kilograms', g: 'grams', l: 'liters', s: 'seconds', sec: 'seconds', min: 'minutes', h: 'hours', ms: 'milliseconds', mph: 'miles per hour', 'km/h': 'kilometers per hour', 'm/s': 'meters per second', hp: 'H P', xp: 'X P', x: 'times' }
const SMALL = new Set('a am an and are as at be big but by can did do for get go got had has he her him his hit how i if in is it its let me my new no not now of off old on one or our out run see she so stop the they this to too two up us was way we who why win with yes you your'.split(' '))
/** One written word (between spaces) as it is spoken: '' for a picture, several words for a number. */
export function aloud(word, shout = false) {
  let w = word.replace(/[“”„«»]/g, '"').replace(/[‘’`´]/g, "'").replace(/\*/g, '').replace(/\[(\w+)\]/g, (_, a) => a.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()).replace(/:[a-z]\w*:/g, '').replace(/\.{2,}/g, '…').replace(/^[-–—]+$|--+/g, '—').replace(/→|⇒/g, ',')
  w = w.replace(/[^\p{L}\p{M}\p{N}\s.,;:!?…—–'()%&+#/$£€°@×-]/gu, '')
  const [, head, mid, tail] = /^(['(]*)(.*?)([.,;:!?…—')]*)$/s.exec(w); let m = mid
  if (/^[-–]?$/.test(m)) return m ? '—' : tail && /[,;:—…]/.test(tail) && !/\p{L}|\d/u.test(w) ? tail[0] : tail.replace(/[')]/g, '')
  if (/\d/.test(m)) {
    m = m.replace(/(\d),(?=\d{3})/g, '$1').replace(/^([$£€])(\d+)(?:\.(\d\d))?$/, (_, c, a, b) => `${a} ${c === '$' ? 'dollar' : c === '£' ? 'pound' : 'euro'}${a === '1' ? '' : 's'}${b ? ` ${+b}` : ''}`).replace(/^#(?=\d)/, 'number ').replace(/^[x×](\d+)$/, 'times $1').replace(/^(\d+)[x×]$/, '$1 times').replace(/^(\d+)[x×](\d+)$/, '$1 by $2')
    m = m.replace(/^(\d+)\/(\d+)$/, (_, a, b) => +a < +b && a !== '24' ? `${a} of ${b}` : `${a} ${b}`).replace(/^(\d+)[-–](\d+)$/, '$1 to $2').replace(/^\+(\d)/, 'plus $1').replace(/^[-–−](\d)/, 'minus $1').replace(/^(\d{1,2}):(\d\d)$/, (_, a, b) => +b ? `${a} ${b[0] === '0' ? 'oh ' + b[1] : b}` : `${a} o'clock`).replace(/^(1[1-9])(\d\d)(s?)$/, (all, a, b, s) => b === '00' ? `${a} hundred${s}` : +b < 10 ? `${a} oh ${+b}${s}` : `${a} ${b}${s}`)
    m = m.replace(/^([\d.]+)([a-z/]+)$/i, (all, n, u) => UNITS[u.toLowerCase()] ? `${n} ${UNITS[u.toLowerCase()]}` : all).replace(/(\p{L})(\d)/gu, '$1 $2')
  } else {
    const low = m.toLowerCase(), bare = low.replace(/(\p{L})\1{2,}/gu, (run, c, at) => c === 'o' ? (at + run.length < low.length && !/^(al|d$|t$)/.test(low.slice(at + run.length)) ? 'oo' : 'o') : c === 'e' && at + run.length === low.length ? 'ee' : /[hmrz]/.test(c) ? c + c : c)
    const laugh = /^(m[wu]a)?((?:h[aeio]){2,})h?$/.exec(bare), title = /^(mr|mrs|ms|dr|st|lt|sgt|capt|cpt|prof)$/.test(low), said = laugh ? `/${laugh[1] ? 'mwɑː' : ''}${laugh[2].match(/../g).map((h, i, l) => 'h' + (i === l.length - 1 ? 'ˈ' : '') + { a: 'ɑː', e: 'ɛ', i: 'iː', o: 'oʊ' }[h[1]]).join('')}/` : ALOUD[bare] ?? ALOUD[low]
    if (said) return said + tail.replace(/^\.(?!.)/, title ? '' : '.').replace(/[')]/g, '')
    if (bare !== low) m = bare
    else if (m === m.toUpperCase() && m !== low && (shout || SMALL.has(low) || low.length > 4 && /[aeiouy]/.test(low))) m = low
    m = m.replace(/^&$/, 'and').replace(/^@(?=.)/, 'at ').replace(/(\p{L})\/(?=\p{L})/gu, '$1 or ')
  }
  return m + tail.replace(/[')]/g, '')
}
/** The written words of a text, one for every space in it, each as it is spoken. */
export function script(text) {
  const words = text.trim().split(/\s/), caps = words.filter((w) => /^\W*\p{Lu}{2,}/u.test(w) && !/\p{Ll}/u.test(w)).length, all = words.filter((w) => /\p{L}{2}/u.test(w)).length
  const out = words.map((w) => aloud(w, caps > 1 && caps > all * 0.6))
  // 5 km: the unit stands on its own. (sighs) is an instruction to the actor.
  for (let i = 1; i < out.length; i++) { const u = /^([a-z/]+)([.,;:!?…]*)$/i.exec(out[i]); if (u && /\d$/.test(out[i - 1]) && UNITS[u[1]] && u[1] !== 'x') out[i] = UNITS[u[1]] + u[2] }
  const aside = /^\s*\(([a-z ]+)\)/.exec(text); if (aside && aside[1].split(' ').length < 5 && words.length > aside[1].split(' ').length) for (let i = 0; i < aside[1].split(' ').length; i++) out[i] = ''
  return out
}

// ---- how it is pronounced ----
/** eSpeak's signs in the ones the model knows. */
const SIGNS = [[/ʲ/g, 'j'], [/r/g, 'ɹ'], [/x|ç/g, 'k'], [/ɬ/g, 'l'], [/(?<=nˈaɪn)ti(?!ː)/g, 'di']]
const known = (p) => { for (const [a, b] of SIGNS) p = p.replace(a, b); return p }

export class Speaker {
  constructor(ort, session, phonemize, vocab, folder) { Object.assign(this, { ort, session, phonemize, vocab, folder }); this.styles = new Map() }
  /** Loads the model from the folder ./setup filled. With others at work beside it, idle threads sleep instead of waiting awake. */
  static async load(dir, threads, others = false) {
    const need = createRequire(path.join(dir, 'x.js')), ort = need('onnxruntime-node'), quiet = ['uncaughtException', 'unhandledRejection'].map((e) => [e, process.listeners(e)]), { phonemize } = await import(pathToFileURL(need.resolve('phonemizer')).href)
    // eSpeak's wrapper answers every error with its whole source.
    for (const [e, l] of quiet) for (const f of process.listeners(e)) if (!l.includes(f)) process.off(e, f)
    const session = await ort.InferenceSession.create(path.join(dir, 'model', 'model_quantized.onnx'), { intraOpNumThreads: threads, interOpNumThreads: 1, graphOptimizationLevel: 'all', logSeverityLevel: 3, ...(others ? { extra: { session: { intra_op: { allow_spinning: '0' } } } } : {}) })
    return new Speaker(ort, session, phonemize, JSON.parse(fs.readFileSync(path.join(dir, 'model', 'tokenizer.json'), 'utf8')).model.vocab, path.join(dir, 'model'))
  }
  style(id, length) { let s = this.styles.get(id); if (!s) { const b = fs.readFileSync(path.join(this.folder, 'voices', id + '.bin')); this.styles.set(id, s = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))) } const n = Math.min(509, Math.max(0, length)) * 256; return s.slice(n, n + 256) }

  /** Sentences, each a list of [sound, word it belongs to]. */
  async read(words, gb) {
    const sentences = []; let now = [], clause = []
    const flush = async () => {
      if (!clause.length) return
      const said = clause; clause = []; let run = []
      const speak = async () => { if (!run.length) return; const part = run; run = []; await this.pronounce(part, gb, now) }
      // Words given as sounds stand between those that eSpeak pronounces.
      for (const c of said) if (c.text[0] === '/') { await speak(); if (now.length) now.push([' ', c.i]); for (const s of c.text.slice(1, -1)) now.push([s, c.i]) } else run.push(c)
      await speak()
    }
    for (const [i, w] of words.entries()) {
      if (!w) continue
      const [, mid, tail] = /^…?(.*?)([.,;:!?…—]*)$/s.exec(w)
      if (mid) for (const text of mid[0] === '/' ? [mid] : mid.split(/\s+/)) clause.push({ text, i })
      if (tail) { await flush(); for (const c of tail) now.push([c, i]); if (/[.!?…]/.test(tail)) { sentences.push(now); now = [] } }
    }
    await flush(); if (now.length) sentences.push(now); return sentences.filter((s) => s.some(([c]) => /\p{L}/u.test(c)))
  }
  async pronounce(part, gb, out) {
    const sounds = known((await this.phonemize(part.map((p) => p.text).join(' '), gb ? 'en' : 'en-us')).join(' ')).split(/\s+/).filter(Boolean)
    if (part.length === 1 && part[0].text === 'a') sounds[0] = 'ɐ'
    // eSpeak runs small words together (on the → onðə): then the lengths tell which word a sound belongs to.
    const same = sounds.length === part.length, len = (l) => l.reduce((a, x) => a + x.length + 1, 0), total = len(sounds), letters = len(part.map((p) => p.text)); let at = 0
    sounds.forEach((s, k) => {
      let word = part[k]; if (!same) { const mid = (at + s.length / 2) / total * letters; let sum = 0; word = part.find((p) => (sum += p.text.length + 1) >= mid) ?? part.at(-1); at += s.length + 1 }
      if (out.length) out.push([' ', word.i]); for (const c of s) out.push([c, word.i])
    })
  }
  /** Speaks words with a voice. Gives the samples, and when each word begins, in seconds. */
  async speak(words, id, speed = 1) {
    // A word or two on their own come out mumbled: a speech recogniser mistook nearly one in four, and one in twenty when a sentence went before. That sentence is cut away again.
    if (words.join('').replace(/[^\p{L}\p{N}]/gu, '').length > 17) return this.say(words, id, speed)
    const { x, starts } = await this.say([...LEAD, ...words], id, speed), first = starts[LEAD.length] * RATE, w = 240; let at = 0, low = Infinity; for (let i = Math.max(0, Math.round(first - RATE * 0.3)); i < first + 0.03 * RATE; i += w / 4) { let e = 0; for (let k = i; k < i + w; k++) e += (x[k] ?? 0) ** 2; if (e < low) { low = e; at = i + w / 2 } }
    const rest = x.slice(Math.round(at)), [from, to] = edges(rest), cutAt = (Math.round(at) + from) / RATE; return { x: rest.slice(from, to), starts: starts.slice(LEAD.length).map((t) => Math.max(0, t - cutAt)) }
  }
  async say(words, id, speed) {
    const sentences = await this.read(words, id[0] === 'b'), chunks = []; for (const s of sentences) for (const part of cut(s)) { const c = chunks.at(-1); if (c && c.length + part.length < 200) c.push([' ', part[0][1]], ...part); else chunks.push([...part]) }
    const pieces = [], starts = words.map(() => -1); let at = 0
    for (const chunk of chunks) {
      const signs = chunk.filter(([c]) => c in this.vocab && c !== '$'), ids = [0, ...signs.map(([c]) => this.vocab[c]), 0], { Tensor } = this.ort
      const out = await this.session.run({ input_ids: new Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]), style: new Tensor('float32', this.style(id, ids.length - 2), [1, 256]), speed: new Tensor('float32', Float32Array.of(speed), [1]) })
      const x = Float32Array.from(out.waveform.data), long = Array.from(out.durations.data, (d) => Math.max(1, Math.round(Number(d))) * FRAME), when = []; let t = long[0]; signs.forEach((_, k) => { when.push(t); t += long[k + 1] })
      // What is heard runs ahead of the model's own timing, by a tenth of a second, and by three tenths when it speaks slowly.
      const letter = (c) => /\p{L}/u.test(c), first = Math.max(0, signs.findIndex(([c]) => letter(c))), ahead = Math.min(RATE * 0.5, Math.max(0, when[first] - firm(x))); for (let k = 0; k < when.length; k++) when[k] = Math.max(0, when[k] - ahead)
      const last = signs.findLastIndex(([c]) => letter(c)); if (/[ptkbdɡ]/.test(signs[last]?.[0])) soften(x, when[last], /[bdɡ]/.test(signs[last][0]) ? 0.5 : 0.75)
      const [from, to] = edges(x); if (pieces.length) { pieces.push(new Float32Array(Math.round(RATE * 0.3 / speed))); at += pieces.at(-1).length }
      const rests = pauses(x, signs, when, speed), later = (k) => rests.reduce((a, r) => a + (r.next <= k ? r.add : 0), 0)
      signs.forEach(([c, w], k) => { if (starts[w] < 0 && !/[\s.,;:!?…—]/.test(c)) starts[w] = Math.max(0, at + when[k] + later(k) - from) / RATE })
      let done = from; for (const r of rests) { if (r.at <= from || r.at >= to) continue; const part = x.slice(done, r.at), f = Math.min(part.length, 360); for (let i = 0; i < f; i++) part[part.length - 1 - i] *= i / f; pieces.push(part, new Float32Array(r.add)); at += part.length + r.add; done = r.at; for (let i = 0; i < 240 && done + i < to; i++) x[done + i] *= i / 240 }
      pieces.push(x.slice(done, to)); at += to - done
    }
    const x = new Float32Array(at); at = 0; for (const p of pieces) { x.set(p, at); at += p.length }
    // A picture or a silent word begins with the word after it.
    let next = x.length / RATE; for (let i = starts.length - 1; i >= 0; i--) if (starts[i] < 0) starts[i] = next; else next = starts[i] = Math.min(next, starts[i]); return { x, starts }
  }
}
const LEAD = ['Listen', 'to', 'me,', 'my', 'friend.']
/** Seconds of silence a sign asks for at least. The model hurries over most of them: Get down! Grenade! */
const REST = { '.': 0.32, '!': 0.32, '?': 0.32, '…': 0.5, '—': 0.24, ';': 0.2, ':': 0.2, ',': 0.1 }
/** Where silence has to be put in, and how much: at the quietest moment between two words. */
function pauses(x, signs, when, speed) {
  const w = 120, loud = (i) => { let s = 0; for (let k = i * w; k < Math.min(x.length, (i + 1) * w); k++) s += x[k] * x[k]; return Math.sqrt(s / w) }, n = Math.floor(x.length / w), e = Array.from({ length: n }, (_, i) => loud(i)), top = Math.max(...e, 1e-6), out = []
  signs.forEach(([c], k) => {
    const next = signs.findIndex(([d], j) => j > k && /\p{L}|ˈ|ˌ/u.test(d)); if (!REST[c] || next < 0 || signs.slice(k + 1, next).some(([d]) => REST[d] >= REST[c])) return
    const a = Math.max(0, Math.floor((when[k] - 1200) / w)), b = Math.min(n - 1, Math.ceil((when[next] + 600) / w)); let low = a; for (let i = a; i <= b; i++) if (e[i] < e[low]) low = i
    let i = low, j = low; while (i > 0 && e[i - 1] < top * 0.03) i--; while (j < n - 1 && e[j + 1] < top * 0.03) j++; const add = Math.round(REST[c] / speed * RATE) - (e[low] < top * 0.03 ? (j - i + 1) * w : 0); if (add > 500) out.push({ at: Math.round((i + j + 1) / 2 * w), add, next })
  }); return out
}
/** A sentence too long for the model, in parts that end at a pause. */
function cut(s, most = 420) { const out = []; while (s.length > most) { let k = most; while (k > 40 && !/[,;:—]/.test(s[k][0])) k--; if (k <= 40) { k = most; while (k > 40 && s[k][0] !== ' ') k-- } out.push(s.slice(0, k + 1)); s = s.slice(k + 1) } out.push(s); return out }
/** The model lets the last t or d of a sentence hiss like an s: grenade → grenades. This lets it go as people do. */
function soften(x, from, by) {
  const w = 120, e = [], a = Math.max(0, from - 2 * w); for (let i = a; i + w <= x.length; i += w) { let s = 0; for (let k = i; k < i + w; k++) s += x[k] * x[k]; e.push(s) }
  let low = 0; for (let i = 1; i < Math.min(e.length, 45); i++) if (e[i] < e[low]) low = i; let on = low; while (on < e.length && e[on] < e[low] * 6 + 1e-4) on++
  if (on >= e.length || on - low > 30) return; const start = a + on * w; for (let i = start; i < x.length; i++) x[i] *= (1 - (1 - by) * Math.min(1, (i - start) / 120)) * Math.exp(-Math.max(0, i - start - RATE * 0.03) / (RATE * 0.02))
}
/** Where the first word is clearly heard. */
function firm(x) { const w = 240, e = []; for (let i = 0; i + w <= x.length; i += w) { let s = 0; for (let k = i; k < i + w; k++) s += x[k] * x[k]; e.push(s) } const top = Math.max(...e, 1e-9); return Math.max(0, e.findIndex((v) => v > top * 0.0036)) * w }
/** Where the sound begins and ends. */
function edges(x) {
  const w = 120, e = []; for (let i = 0; i + w <= x.length; i += w) { let s = 0; for (let k = i; k < i + w; k++) s += x[k] * x[k]; e.push(Math.sqrt(s / w)) }
  const top = Math.max(...e, 1e-6); let a = 0, b = e.length - 1; while (a < b && e[a] < top * 0.012) a++; while (b > a && e[b] < top * 0.008) b--
  return [Math.max(0, a * w - 360), Math.min(x.length, (b + 1) * w + 1200)]
}
