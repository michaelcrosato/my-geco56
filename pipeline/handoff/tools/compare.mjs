// node compare.mjs <game folder> [--at 1] [--params json] [--quality low|medium|high] [--device desktop|phone] [--scene play] [--out file.jpg] [--new worktree] [--only new|old]
// The same small game drawn by the engine as it was (left) and as it is in the worktree you stand in (right). Prints what the new one complains about.
import { execFile, execFileSync } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import { promisify } from 'node:util'
const a = process.argv.slice(2), dir = path.resolve(a[0]), o = {}; for (let i = 1; i < a.length; i += 2) o[a[i].slice(2)] = a[i + 1]
const here = import.meta.dirname, git = (...a) => execFileSync('git', ['rev-parse', ...a]).toString().trim(), WT = path.resolve(o.new ?? git('--show-toplevel')), OLD = path.resolve(process.env.OLD ?? path.join(git('--path-format=absolute', '--git-common-dir'), '../../geco-old')) /* a checkout of the engine to compare with, beside this repository, set up with ./setup: bb4daa1 is the one on three.js */, run = promisify(execFile), tmp = fs.mkdtempSync(path.join(here, 'cmp-')), out = path.resolve(o.out ?? path.join(tmp, '..', `compare-${path.basename(dir)}.jpg`))
const one = async (root, name) => { const r = await run('nice', ['-n', '5', process.execPath, path.join(here, 'one.mjs'), root, dir, path.join(tmp, name + '.png'), JSON.stringify({ at: +(o.at ?? 1), params: JSON.parse(o.params ?? '{}'), quality: o.quality ?? 'low', device: o.device ?? 'desktop', scene: o.scene ?? 'play' })], { cwd: root, maxBuffer: 1e8, timeout: 280000 }).catch((e) => ({ stdout: e.stdout ?? '', stderr: String(e.stderr ?? e).slice(0, 1500) })); return r }
const want = o.only, res = []; if (want !== 'new') res.push(['old', await one(OLD, 'old')]); if (want !== 'old') res.push(['new', await one(WT, 'new')])
for (const [n, r] of res) if (n === 'new' || !fs.existsSync(path.join(tmp, n + '.png'))) { console.log(`--- ${n}`); console.log((r.stdout + (r.stderr ? '\n' + r.stderr : '')).trim().slice(0, 6000)) }
const files = res.map(([n]) => path.join(tmp, n + '.png')).filter((f) => fs.existsSync(f)); if (files.length) { await run('python3', ['-c', `import sys\nfrom PIL import Image\nims=[Image.open(f).convert('RGB') for f in sys.argv[2:]]\nw=sum(i.width for i in ims)+8*(len(ims)-1); s=Image.new('RGB',(w,max(i.height for i in ims)),(255,0,255)); x=0\nfor i in ims: s.paste(i,(x,0)); x+=i.width+8\nif s.width>2200: s=s.resize((2200,int(s.height*2200/s.width)))\ns.save(sys.argv[1],quality=90)`, out, ...files]); console.log(out) }
fs.rmSync(tmp, { recursive: true, force: true })
