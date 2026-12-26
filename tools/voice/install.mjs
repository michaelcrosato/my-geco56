// Puts what records speech into .tools/voice: a runtime for neural networks and eSpeak NG from npm, the Kokoro model from Hugging Face.
// 210 MB to fetch and 130 MB to keep, once. A second run sees that everything is there and returns at once.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const HERE = import.meta.dirname, ROOT = path.resolve(HERE, '..', '..')
/** GECO_VOICE_HOME lets several checkouts share one. */
export const HOME = process.env.GECO_VOICE_HOME ? path.resolve(process.env.GECO_VOICE_HOME) : path.join(ROOT, '.tools', 'voice'), MODEL = JSON.parse(fs.readFileSync(path.join(HERE, 'model.json'), 'utf8'))
const stamp = path.join(HOME, 'ready.json'), failed = path.join(HOME, 'failed.json'), read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return undefined } }
/** What has to be there: other libraries, another model or another machine mean another fetch; a new pace for a voice does not. */
const want = createHash('sha1').update(fs.readFileSync(path.join(HERE, 'package-lock.json'))).update(JSON.stringify([MODEL.revision, MODEL.files, Object.values(MODEL.voices).map((v) => v.sha256), process.platform, process.arch])).digest('hex')
/** 'ready', 'missing', or why it does not work here. */
export function state() {
  if (process.env.GECO_VOICE === 'off') return 'switched off with GECO_VOICE=off'
  const s = read(stamp); if (s?.want === want) return s.broken ?? 'ready'
  const f = read(failed); return f?.want === want && Date.now() - f.at < 600000 ? f.why : 'missing'
}

const run = (cmd, args, o = {}) => new Promise((done, bad) => { const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...o }); let out = ''; p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d }); p.on('error', bad); p.on('close', (code) => code ? bad(new Error(out.trim().split('\n').filter((l) => !/^npm (warn|notice)/i.test(l)).slice(-3).join(' ').slice(0, 300) || `${path.basename(cmd)} ended with ${code}`)) : done(out)) })
/** One process at a time in here; the others wait, and find the work done. */
export async function alone(dir, fn, waiting = () => {}) {
  fs.mkdirSync(dir, { recursive: true }); const lock = path.join(dir, 'busy'); let told = false
  for (;;) {
    try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); break } catch (e) { if (e.code !== 'EEXIST') throw e }
    const pid = +(() => { try { return fs.readFileSync(lock, 'utf8') } catch { return '0' } })(); let lives = false; try { if (pid) { process.kill(pid, 0); lives = true } } catch (e) { lives = e.code === 'EPERM' }
    if (!lives) { let old = 0; try { old = Date.now() - fs.statSync(lock).mtimeMs } catch { continue } if (pid || old > 2000) { fs.rmSync(lock, { force: true }); continue } }
    if (!told) { told = true; waiting() } await new Promise((r) => setTimeout(r, 150))
  }
  const free = () => { try { if (fs.readFileSync(lock, 'utf8') === String(process.pid)) fs.rmSync(lock) } catch { /* gone */ } }
  process.once('exit', free); try { return await fn() } finally { free(); process.off('exit', free) }
}
const digest = (f) => new Promise((done, bad) => { const h = createHash('sha256'); fs.createReadStream(f).on('data', (d) => h.update(d)).on('end', () => done(h.digest('hex'))).on('error', bad) })
/** Fetches a file and checks it. Uses curl if it is there, because it knows the proxies of the machine. */
async function fetchFile(url, file, size, sha) {
  if (fs.existsSync(file) && fs.statSync(file).size === size && await digest(file) === sha) return
  fs.mkdirSync(path.dirname(file), { recursive: true }); const part = `${file}.${process.pid}.part`
  try {
    try { await run('curl', ['-fsSL', '--retry', '2', '--connect-timeout', '20', '--speed-limit', '2000', '--speed-time', '40', '-o', part, url]) } catch (e) { if (e.code !== 'ENOENT') throw e; const r = await fetch(url); if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`); fs.writeFileSync(part, Buffer.from(await r.arrayBuffer())) }
    const got = fs.statSync(part).size; if (got !== size || await digest(part) !== sha) throw new Error(`${path.basename(file)} arrived damaged (${got} of ${size} bytes)`); fs.renameSync(part, file)
  } finally { fs.rmSync(part, { force: true }) }
}
/** Installs what is missing. Gives 'ready' or the reason why not; never throws. */
export async function install(tell = () => {}) {
  if (state() === 'ready') return 'ready'; if (process.env.GECO_VOICE === 'off') return state()
  try {
    return await alone(HOME, async () => {
      if (read(stamp)?.want === want) return state(); tell('Fetching the voices into .tools/voice (210 MB, once) …')
      const lib = path.join(HOME, 'node_modules', 'onnxruntime-node', 'bin'), napi = () => fs.existsSync(lib) ? fs.readdirSync(lib).map((d) => path.join(lib, d, process.platform, process.arch)).find((d) => fs.existsSync(path.join(d, 'onnxruntime_binding.node'))) : undefined, lock = path.join(HOME, 'package-lock.json')
      const libraries = async () => {
        if (napi() && fs.existsSync(lock) && fs.readFileSync(lock, 'utf8') === fs.readFileSync(path.join(HERE, 'package-lock.json'), 'utf8')) return
        for (const f of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(HERE, f), path.join(HOME, f))
        // The scripts of the packages are not run: one of them would fetch 300 MB for graphics cards.
        const beside = path.join(path.dirname(process.execPath), process.platform === 'win32' ? 'npm.cmd' : 'npm'), npm = fs.existsSync(beside) ? beside : 'npm'
        await run(process.platform === 'win32' ? `"${npm}"` : npm /* it lies in Program Files, and there a shell reads the line */, ['ci', '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: HOME, shell: process.platform === 'win32', env: { ...process.env, PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH } }).catch((e) => { throw new Error(`npm could not install the libraries: ${e.message}`) })
        const mine = napi(); if (!mine) throw Object.assign(new Error(`the speech runtime has no build for ${process.platform} ${process.arch}`), { forGood: true })
        for (const v of fs.readdirSync(lib)) for (const p of fs.readdirSync(path.join(lib, v))) for (const a of fs.readdirSync(path.join(lib, v, p))) if (path.join(lib, v, p, a) !== mine) fs.rmSync(path.join(lib, v, p, a), { recursive: true, force: true }); if (process.platform !== 'win32') for (const f of fs.readdirSync(mine)) if (/provider|cuda|tensorrt|directml|dxcompiler/i.test(f)) fs.rmSync(path.join(mine, f))
      }
      const base = `${process.env.HF_ENDPOINT ?? 'https://huggingface.co'}/${MODEL.repo}/resolve/${MODEL.revision}/`, wanted = [...MODEL.files.map((f) => [f.path, path.basename(f.path), f.size, f.sha256]), ...Object.values(MODEL.voices).map((v) => [`voices/${v.id}.bin`, `voices/${v.id}.bin`, MODEL.voiceSize, v.sha256])]
      const files = async () => { let next = 0; await Promise.all(Array.from({ length: 5 }, async () => { while (next < wanted.length) { const [from, to, size, sha] = wanted[next++]; await fetchFile(base + from, path.join(HOME, 'model', to), size, sha) } })).catch((e) => { throw new Error(`the model could not be fetched: ${e.message}`) }) }
      const all = await Promise.allSettled([libraries(), files()]), bad = all.find((r) => r.status === 'rejected'); if (bad) throw bad.reason
      // Does it speak on this machine?
      await run(process.execPath, [path.join(HERE, 'worker.mjs'), '--test', HOME]).catch((e) => { throw Object.assign(new Error(`the speech runtime does not run on this machine: ${e.message}`), { forGood: true }) })
      fs.rmSync(failed, { force: true }); fs.writeFileSync(stamp, JSON.stringify({ want })); return 'ready'
    }, () => tell('Another process is fetching the voices; waiting for it …'))
  } catch (e) { const why = String(e.message).replace(/\s+/g, ' '); try { fs.mkdirSync(HOME, { recursive: true }); if (e.forGood) fs.writeFileSync(stamp, JSON.stringify({ want, broken: why })); else fs.writeFileSync(failed, JSON.stringify({ want, why, at: Date.now() })) } catch { /* a folder that cannot be written */ } return why }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.rmSync(failed, { force: true }); const s = await install((t) => console.log(t))
  if (s !== 'ready' && process.env.GECO_VOICE !== 'off') console.log(`warning: ${s}. Games work all the same, but lines with a recorded voice babble.\n  Fix: run ./setup again when the network reaches registry.npmjs.org and huggingface.co.`)
}
