// Fetches single files of the public-domain (CC0) sample libraries VSCO 2 CE and VCSL into .cache/src/instruments.
import fs from 'node:fs'
import path from 'node:path'
export const SRC = path.resolve(import.meta.dirname, '../.cache/src/instruments')
const REPO = { vsco: 'sgossner/VSCO-2-CE/master', vcsl: 'sgossner/VCSL/master' }
export async function sample(lib, file) {
  const out = path.join(SRC, lib, file); if (fs.existsSync(out) && fs.statSync(out).size > 1000) return out
  const url = `https://raw.githubusercontent.com/${REPO[lib]}/${file.split('/').map(encodeURIComponent).join('/')}`
  for (let i = 0; i < 4; i++) try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); const b = Buffer.from(await r.arrayBuffer()); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out + '.part', b); fs.renameSync(out + '.part', out); return out } catch (e) { if (i === 3 || /^Error: 404/.test(String(e))) throw e; await new Promise((r) => setTimeout(r, 1500 * (i + 1))) }
}
/** Runs jobs some at a time. */
export async function pool(list, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k) } })); return out }
