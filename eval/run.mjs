#!/usr/bin/env node
// Runs one fresh Claude agent on one brief, in a sandbox that shows it nothing but its own folder.
//   node eval/run.mjs --arm baseline|engine --brief racer [--effort high] [--model claude-opus-5-6] [--label x]
// Each run lands in .eval/<label>/<arm>-<brief>/ : work/ (the agent's folder), stream.jsonl, usage.json.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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
const work = path.join(runDir, 'work'), tmp = path.join(runDir, 'tmp');
fs.mkdirSync(tmp, { recursive: true });

let prompt = fs.readFileSync(path.join(briefDir, `${brief}.md`), 'utf8') + fs.readFileSync(path.join(briefDir, '_common.md'), 'utf8');
if (arm === 'engine') {
  // The engine arm gets a fresh clone of what is committed, set up by its one command, and one extra sentence.
  execFileSync('git', ['clone', '-q', '--no-hardlinks', root, work], { stdio: 'inherit' });
  for (const f of ['eval', 'pipeline/notes/STATUS.md', 'pipeline/notes/findings-t1.md']) fs.rmSync(path.join(work, f), { recursive: true, force: true }); // nothing about the briefs, the other arm or earlier runs
  execFileSync('./setup', { cwd: work, stdio: 'inherit' });
  prompt += '\nBuild it with the game engine in this folder. Read GUIDE.md first.\n';
} else {
  fs.mkdirSync(work);
}
fs.writeFileSync(path.join(runDir, 'prompt.md'), prompt);

// The sandbox: system folders read-only, an empty home, and the run's own folder. No other project is visible.
const home = os.homedir(), at = path.join(home, 'dev', 'game');
const ro = (p) => (fs.existsSync(p) ? ['--ro-bind', p, p] : []);
const sandbox = [
  '--ro-bind', '/usr', '/usr', '--ro-bind', '/etc', '/etc', ...ro('/opt'), ...ro('/sys'), ...ro('/run/systemd/resolve'), ...ro('/snap'),
  '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/sbin', '/sbin', '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64',
  '--dev-bind', '/dev', '/dev', '--proc', '/proc', '--bind', tmp, '/tmp', '--tmpfs', '/dev/shm',
  '--tmpfs', home, ...ro(path.join(home, '.local')), ...ro(path.join(home, '.cache/ms-playwright')),
  ...ro(path.join(home, '.claude/.credentials.json')),
  '--bind', work, at, '--chdir', at,
  '--unshare-pid', '--unshare-ipc', '--die-with-parent',
  '--unsetenv', 'DISPLAY', '--unsetenv', 'WAYLAND_DISPLAY', '--unsetenv', 'ANTHROPIC_API_KEY',
  '--setenv', 'npm_config_cache', '/tmp/npm-cache', '--setenv', 'CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS', '0',
];
for (const k of Object.keys(process.env)) if (/^(CLAUDE|ANTHROPIC|GH_|GITHUB_|npm_)/.test(k) && k !== 'CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS') sandbox.push('--unsetenv', k);

const claude = ['claude', '-p', '--model', model, '--effort', effort, '--output-format', 'stream-json', '--verbose',
  '--safe-mode', '--strict-mcp-config', '--permission-mode', 'auto', '--permission-prompts', 'none'];
const started = Date.now();
const out = fs.createWriteStream(path.join(runDir, 'stream.jsonl'));
const child = spawn('bwrap', [...sandbox, ...claude], { stdio: ['pipe', 'pipe', fs.openSync(path.join(runDir, 'stderr.log'), 'w')] });
child.stdin.end(prompt);
child.stdout.pipe(out);
const timer = setTimeout(() => child.kill('SIGTERM'), hours * 3600e3);
const code = await new Promise((r) => child.on('close', r));
clearTimeout(timer);

// Usage as Claude Code reports it, plus what the agent did with its tools.
const events = fs.readFileSync(path.join(runDir, 'stream.jsonl'), 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const results = events.filter((e) => e.type === 'result');
const last = results.at(-1) ?? {};
const m = Object.values(last.modelUsage ?? {});
const sum = (k) => m.reduce((a, x) => a + (x[k] ?? 0), 0);
const tools = {};
for (const e of events) if (e.type === 'assistant') for (const c of e.message?.content ?? []) if (c.type === 'tool_use') tools[c.name] = (tools[c.name] ?? 0) + 1;
const game = path.join(work, 'game.html');
const usage = {
  arm, brief, model, effort, label, exit: code, ok: last.subtype === 'success' && !last.is_error,
  minutes: +((Date.now() - started) / 60e3).toFixed(1), turns: results.reduce((a, r) => a + (r.num_turns ?? 0), 0),
  outputTokens: sum('outputTokens'), thinkingTokens: sum('thinkingTokens'), inputTokens: sum('inputTokens'),
  cacheWriteTokens: sum('cacheCreationInputTokens'), cacheReadTokens: sum('cacheReadInputTokens'),
  costUsd: +(last.total_cost_usd ?? 0).toFixed(2), tools, denials: (last.permission_denials ?? []).length,
  gameBytes: fs.existsSync(game) ? fs.statSync(game).size : 0,
};
usage.totalTokens = usage.outputTokens + usage.inputTokens + usage.cacheWriteTokens + usage.cacheReadTokens;
fs.writeFileSync(path.join(runDir, 'usage.json'), JSON.stringify(usage, null, 2) + '\n');
fs.writeFileSync(path.join(runDir, 'reply.md'), String(last.result ?? ''));
console.log(JSON.stringify(usage));
