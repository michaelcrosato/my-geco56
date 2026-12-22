// Turns the old FBX and Blender files that the characters need into GLB, once. Needs Blender 5 (5.0 or newer) on this machine.
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { F, ROOT, WORK } from './src.mjs'
const Q = F.quaternius, PACKS = [['animated-dinosaurs/Dinosaur Animated Pack - Dec 2018/FBX', 'dinosaurs'], ['animated-fish/FBX', 'fish'], ['animated-knight/FBX', 'knight', /Knight|Helmet|Shoulder/], ['animated-monster/FBX', 'monster'], ['animated-monster/Blend', 'monster', /Bat|Dragon/, '_b'], ['animated-robot/FBX', 'robot'], ['easy-enemy/Easy Animated Enemy Pack - Jan 2019/Blends', 'enemy', null, '_b'], ['farm-animals/Blends', 'farm', null, '_b']]
export function convert({ again = false } = {}) {
  const jobs = PACKS.flatMap(([dir, kind, only, tail = '']) => fs.readdirSync(Q + dir).filter((f) => /\.(fbx|blend)$/.test(f) && (!only || only.test(f))).map((f) => ({ in: path.join(Q + dir, f), out: `${WORK}/fbx/${kind}_${f.replace(/\.\w+$/, '').replace(/\W+/g, '_')}${tail}.glb` }))).filter((j) => again || !fs.existsSync(j.out)); if (!jobs.length) return 0
  const blender = process.env.BLENDER ?? 'blender', v = spawnSync(blender, ['--version'], { encoding: 'utf8' }); if (v.error) throw new Error(`${jobs.length} old files need Blender once.\n  Fix: install Blender 5, or set BLENDER=/path/to/blender`)
  const lib = path.join(ROOT, '.cache/pylib'); if (!fs.existsSync(lib + '/numpy')) execFileSync('uv', ['pip', 'install', '--target', lib, 'numpy'], { stdio: 'inherit' }) // the exporter of distribution builds lacks it
  const list = path.join(WORK, 'jobs.json'); fs.mkdirSync(WORK, { recursive: true }); fs.writeFileSync(list, JSON.stringify(jobs)); const out = execFileSync(blender, ['-b', '--factory-startup', '-Y', '-P', path.join(import.meta.dirname, 'convert.py'), '--', list], { encoding: 'utf8', maxBuffer: 1 << 28 }), bad = out.split('\n').filter((l) => l.startsWith('FAIL')); if (bad.length) throw new Error(bad.join('\n')); return jobs.length
}
