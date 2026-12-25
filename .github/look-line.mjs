// For a while only: can two pages of one browser on this machine reach each other directly (WebRTC), with hidden addresses and with plain ones?
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { browser, closeBrowser } from '../tools/browser.mjs'
await browser(); await closeBrowser(); const { exe, args } = JSON.parse(fs.readFileSync('.cache/browser3.json', 'utf8'))
for (const [name, more] of [['as it is', []], ['plain addresses', ['--disable-features=WebRtcHideLocalIpsWithMdns']], ['loopback too', ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection']]]) {
  const b = await chromium.launch({ executablePath: exe, args: [...args, ...more] }), ctx = await b.newContext(), pages = [await ctx.newPage(), await ctx.newPage()]
  for (const [i, p] of pages.entries()) { await p.exposeFunction('tell', (what, x) => pages[1 - i].evaluate(([w, x]) => window.hear(w, x), [what, x]).catch((e) => console.log('  !', String(e).slice(0, 120)))); await p.goto('data:text/html,<p>') }
  for (const p of pages) await p.evaluate(() => {
    const pc = window.pc = new RTCPeerConnection({ iceServers: [] }), early = []; window.said = []; pc.onicecandidate = (e) => { if (e.candidate) { window.said.push(e.candidate.candidate); tell('ice', e.candidate.toJSON()) } }
    window.hear = async (w, x) => { if (w === 'ice') { if (!pc.remoteDescription) early.push(x); else await pc.addIceCandidate(x).catch((e) => window.said.push('! ' + e)) ; return } await pc.setRemoteDescription(x); for (const c of early.splice(0)) await pc.addIceCandidate(c).catch((e) => window.said.push('! ' + e)); if (x.type === 'offer') { await pc.setLocalDescription(); tell('sdp', pc.localDescription.toJSON()) } }
    pc.ondatachannel = (e) => { window.open_ = true }
  })
  await pages[0].evaluate(async () => { const c = window.pc.createDataChannel('x'); c.onopen = () => { window.open_ = true }; await window.pc.setLocalDescription(); tell('sdp', window.pc.localDescription.toJSON()) }); const t = Date.now(); let open = false
  while (!open && Date.now() - t < 12000) { await new Promise((r) => setTimeout(r, 200)); open = await pages[0].evaluate(() => !!window.open_) }
  console.log(`${name}: ${open ? `a direct line after ${Date.now() - t} ms` : 'no direct line'}, ${await pages[0].evaluate(() => `${pc.iceConnectionState} ${pc.connectionState}`)}`); for (const p of pages) console.log('  ', (await p.evaluate(() => window.said)).map((x) => x.replace(/^candidate:\S+ /, '').slice(0, 90)).join(' | ')); await b.close()
}
process.exit(0)
