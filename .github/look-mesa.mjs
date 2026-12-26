// Why does the driver that keeps its shaders not start here? Every way to draw with the processor, with what it says.
import { execSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { candidates } from '../tools/browser.mjs'
import { drivers, mesa, proof } from '../tools/soft.mjs'
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() } catch (e) { return `FAILS: ${String(e.stdout ?? '').trim()} ${String(e.stderr ?? e.message).trim().slice(0, 900)}` } }
console.log('mesa():', mesa(), '\n', sh('dpkg -l | grep -i "mesa-vulkan\\|libllvm" | cut -c1-90'), '\n', sh('ls -la /usr/lib/x86_64-linux-gnu/libvulkan_lvp.so')); if (!mesa()) console.log(sh('sudo apt-get install -y --no-install-recommends mesa-vulkan-drivers gcc libc6-dev 2>&1 | tail -15'), '\nnow', mesa())
console.log(sh(`ldd ${mesa() || '/usr/lib/x86_64-linux-gnu/libvulkan_lvp.so'} | grep -i "not found\\|LLVM"`)); const exe = candidates()[0]; console.log(exe)
for (const x of drivers(exe)) {
  console.log('---', x.exe, JSON.stringify(x.env ?? {})); console.log(sh(`ldd ${x.exe.replace(/[^/]*$/, 'libvk_swiftshader.so')} | head -5`))
  try {
    const b = await chromium.launch({ executablePath: x.exe, headless: true, env: { ...process.env, ...x.env }, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-logging=stderr', '--v=0'], logger: { isEnabled: (n, s) => n === 'browser' || s === 'error', log: (n, s, m) => { const t = String(m); if (/vulkan|swiftshader|lavapipe|gpu|error/i.test(t)) console.log('   ', t.slice(0, 300)) } } })
    const p = await b.newPage(); await p.goto(new URL('../tools/blind.js', import.meta.url).href); console.log('adapter', JSON.stringify(await p.evaluate(async () => { const a = await navigator.gpu?.requestAdapter(); return a ? [a.info.vendor, a.info.architecture, a.info.device, a.info.description] : String(navigator.gpu) })))
    console.log('draws as it should:', await p.evaluate(proof).catch((e) => e.message.slice(0, 400))); await b.close()
  } catch (e) { console.log('did not start:', e.message.slice(0, 1500)) }
}
process.exit(0)
