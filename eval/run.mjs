#!/usr/bin/env node
// Runs one fresh Claude agent on one brief, in a sandbox that shows it nothing but its own folder.
//   node eval/run.mjs --arm baseline|engine --brief racer [--effort high] [--model claude-opus-5-6] [--label x]
// Each run lands in .eval/<label>/<arm>-<brief>/ : work/ (the agent's folder), stream.jsonl, usage.json.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { runAgent } from './sandbox.mjs';

const root = path.resolve(import.meta.dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const arm = arg('arm'), brief = arg('brief');
const model = arg('model', 'claude-opus-5-6'), effort = arg('effort', 'high'), label = arg('label', 'r1');
const hours = +arg('hours', 6);
const briefDir = path.resolve(arg('briefs', path.join(import.meta.dirname, 'briefs')));
if (!['baseline', 'engine'].includes(arm) || !fs.existsSync(path.join(briefDir, `${brief}.md`))) {
  const names = fs.readdirSync(briefDir).filter((f) => !f.startsWith('_')).map((f) => f.slice(0, -3));
  console.error(`usage: node eval/run.mjs --arm baseline|engine --brief ${names.join('|')} [--effort high] [--label r1]`);
  process.exit(2);
}

const runDir = path.join(root, '.eval', label, `${arm}-${brief}`);
if (fs.existsSync(runDir)) { console.error(`${runDir} exists already: pick another --label or delete it.`); process.exit(2); }
const work = path.join(runDir, 'work');
fs.mkdirSync(runDir, { recursive: true });

let prompt = fs.readFileSync(path.join(briefDir, `${brief}.md`), 'utf8') + fs.readFileSync(path.join(briefDir, '_common.md'), 'utf8');
if (arm === 'engine') {
  // The engine arm gets a fresh clone of what is committed, set up by its one command, and one extra sentence.
  execFileSync('git', ['clone', '-q', '--no-hardlinks', root, work], { stdio: 'inherit' });
  for (const f of ['.git', 'eval', 'pipeline/notes/STATUS.md', 'pipeline/notes/findings-t1.md']) fs.rmSync(path.join(work, f), { recursive: true, force: true }); // nothing about the briefs, the other arm or earlier runs
  execFileSync('./setup', { cwd: work, stdio: 'inherit' });
  prompt += '\nBuild it with the game engine in this folder. Read GUIDE.md first.\n';
} else {
  fs.mkdirSync(work);
}
const used = await runAgent({ runDir, work, prompt, model, effort, hours }), game = path.join(work, 'game.html');
const usage = { arm, brief, label, ...used, gameBytes: fs.existsSync(game) ? fs.statSync(game).size : 0 };
fs.writeFileSync(path.join(runDir, 'usage.json'), JSON.stringify(usage, null, 2) + '\n');
console.log(JSON.stringify(usage));
