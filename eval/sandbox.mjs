// Runs one Claude agent in a sandbox that shows it nothing but its own folder: system folders read-only, an empty home, no other project.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Gives the agent the prompt, waits until it is done, writes stream.jsonl and reply.md into runDir and returns what it used. */
export async function runAgent({ runDir, work, prompt, at = path.join(os.homedir(), 'dev', 'game'), model, effort, hours = 6, binds = [] }) {
  const home = os.homedir(), tmp = path.join(runDir, 'tmp'), ro = (p, to = p) => (fs.existsSync(p) ? ['--ro-bind', p, to] : []), started = Date.now()
  fs.mkdirSync(tmp, { recursive: true }); fs.writeFileSync(path.join(runDir, 'prompt.md'), prompt)
  const sandbox = [
    '--ro-bind', '/usr', '/usr', '--ro-bind', '/etc', '/etc', ...ro('/opt'), ...ro('/sys'), ...ro('/run/systemd/resolve'), ...ro('/snap'),
    '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/sbin', '/sbin', '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64',
    '--dev-bind', '/dev', '/dev', '--proc', '/proc', '--bind', tmp, '/tmp', '--tmpfs', '/dev/shm',
    '--tmpfs', home, ...ro(path.join(home, '.local')), ...ro(path.join(home, '.cache/ms-playwright')), ...ro(path.join(home, '.claude/.credentials.json')),
    '--bind', work, at, ...binds.flatMap(([from, to]) => ro(from, path.join(at, to))), '--chdir', at,
    '--unshare-pid', '--unshare-ipc', '--die-with-parent', '--unsetenv', 'DISPLAY', '--unsetenv', 'WAYLAND_DISPLAY', '--unsetenv', 'ANTHROPIC_API_KEY',
    '--setenv', 'npm_config_cache', '/tmp/npm-cache', '--setenv', 'CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS', '0',
  ]
  for (const k of Object.keys(process.env)) if (/^(CLAUDE|ANTHROPIC|GH_|GITHUB_|npm_)/.test(k) && k !== 'CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS') sandbox.push('--unsetenv', k)
  const claude = ['claude', '-p', '--model', model, '--effort', effort, '--output-format', 'stream-json', '--verbose', '--safe-mode', '--strict-mcp-config', '--permission-mode', 'auto', '--permission-prompts', 'none']
  // A memory group of its own (Linux with systemd): a run that eats up the memory ends itself and nothing else.
  const box = process.env.XDG_RUNTIME_DIR && fs.existsSync('/usr/bin/systemd-run') ? ['systemd-run', '--user', '--scope', '--quiet', '--collect', '-p', 'MemoryMax=55%', '-p', 'MemorySwapMax=2G'] : []
  const out = fs.createWriteStream(path.join(runDir, 'stream.jsonl')), [cmd, ...args] = [...box, 'bwrap', ...sandbox, ...claude], child = spawn(cmd, args, { stdio: ['pipe', 'pipe', fs.openSync(path.join(runDir, 'stderr.log'), 'w')] })
  child.stdin.end(prompt); child.stdout.pipe(out)
  const timer = setTimeout(() => child.kill('SIGTERM'), hours * 3600e3), exit = await new Promise((r) => child.on('close', r)); clearTimeout(timer)

  // Usage as Claude Code reports it (helpers included), and what the agent did with its tools.
  const events = fs.readFileSync(path.join(runDir, 'stream.jsonl'), 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)] } catch { return [] } })
  const results = events.filter((e) => e.type === 'result'), last = results.at(-1) ?? {}, m = Object.values(last.modelUsage ?? {}), sum = (k) => m.reduce((a, x) => a + (x[k] ?? 0), 0), tools = {}
  for (const e of events) if (e.type === 'assistant') for (const c of e.message?.content ?? []) if (c.type === 'tool_use') tools[c.name] = (tools[c.name] ?? 0) + 1
  fs.writeFileSync(path.join(runDir, 'reply.md'), String(last.result ?? ''))
  const u = { model, effort, exit, ok: last.subtype === 'success' && !last.is_error, minutes: +((Date.now() - started) / 60e3).toFixed(1), turns: results.reduce((a, r) => a + (r.num_turns ?? 0), 0), outputTokens: sum('outputTokens'), thinkingTokens: sum('thinkingTokens'), inputTokens: sum('inputTokens'), cacheWriteTokens: sum('cacheCreationInputTokens'), cacheReadTokens: sum('cacheReadInputTokens'), costUsd: +(last.total_cost_usd ?? 0).toFixed(2), tools, denials: (last.permission_denials ?? []).length }
  return { ...u, totalTokens: u.outputTokens + u.inputTokens + u.cacheWriteTokens + u.cacheReadTokens }
}
