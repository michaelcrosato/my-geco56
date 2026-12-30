// A tiny relay for online play that anyone can run: node tools/relay.mjs [game.html] [--port 8787] [--cert file --key file]
// It passes sealed messages on between the players of a room and understands nothing of them. No packages, no storage, no logs.
// Given a game, it serves that as well: everyone in the same home or office network can then play without internet.
// On a server of your own put it behind https (or pass --cert and --key), and tell the game: players: { max: 4, online: true, relay: 'wss://your.server' }.
import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'
import os from 'node:os'
import { createHash } from 'node:crypto'

const LIMITS = { message: 262144, perSecond: 600, bytesPerSecond: 2e6, room: 32, sockets: 20000, waiting: 4e6 }

/** Starts a relay. port 0 picks a free one. Returns { port, url, close() }. */
export async function startRelay({ port = 8787, host = '0.0.0.0', file, cert, key } = {}) {
  const rooms = new Map(); let sockets = 0
  // The game finds the relay it came from by itself.
  const page = () => fs.readFileSync(file, 'utf8').replace(/<head>/i, "<head><script>window.__GECO_RELAY=location.origin.replace(/^http/,'ws')</script>")
  const answer = (req, res) => {
    if (req.method === 'GET' && file && /^\/(index\.html)?(\?.*)?$/.test(req.url)) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }); res.end(page()) }
    else if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('This is a geco56 relay. Games connect to it by themselves.\n') }
    else { res.writeHead(404); res.end() }
  }
  const server = cert ? https.createServer({ cert: fs.readFileSync(cert), key: fs.readFileSync(key) }, answer) : http.createServer(answer)
  server.on('upgrade', (req, sock) => {
    const topic = /^\/([0-9a-f]{40})$/.exec(req.url)?.[1], k = req.headers['sec-websocket-key'], room = rooms.get(topic) ?? new Set()
    if (!topic || !k || req.headers.upgrade?.toLowerCase() !== 'websocket' || room.size >= LIMITS.room || sockets >= LIMITS.sockets) { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return }
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(k + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`)
    sock.setNoDelay(true); sockets++; rooms.set(topic, room); room.add(sock)
    let buf = Buffer.alloc(0), parts = [], heard = Date.now(), count = 0, bytes = 0, second = 0
    const gone = () => { if (!room.delete(sock)) return; sockets--; clearInterval(beat); if (!room.size) rooms.delete(topic); sock.destroy() }
    const beat = setInterval(() => { if (Date.now() - heard > 70000) gone(); else sock.write(Buffer.from([0x89, 0])) }, 25000)
    const take = (op, fin, data) => {
      if (op === 8) return gone(); if (op === 9) return void sock.write(frame(10, data)); if (op === 10) return
      parts.push(data); if (!fin) { if (parts.reduce((n, p) => n + p.length, 0) > LIMITS.message) gone(); return }
      const all = parts.length > 1 ? Buffer.concat(parts) : parts[0]; parts = []; if (!all.length) return
      const now = Math.floor(Date.now() / 1000); if (now !== second) { second = now; count = bytes = 0 } if (++count > LIMITS.perSecond || (bytes += all.length) > LIMITS.bytesPerSecond) return
      const f = frame(2, all); for (const o of room) if (o !== sock && o.writableLength < LIMITS.waiting) o.write(f)
    }
    sock.on('data', (d) => {
      heard = Date.now(); buf = buf.length ? Buffer.concat([buf, d]) : d
      while (buf.length >= 2) {
        const fin = buf[0] >> 7, op = buf[0] & 15, masked = buf[1] >> 7; let n = buf[1] & 127, at = 2
        if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4 } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10 }
        if (!masked || n > LIMITS.message) return gone(); if (buf.length < at + 4 + n) return
        const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) data[i] ^= mask[i & 3]
        buf = buf.subarray(at + 4 + n); take(op, fin, data); if (!room.has(sock)) return
      }
    })
    sock.on('close', gone); sock.on('error', gone)
  })
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, host, ok) })
  port = server.address().port; return { port, url: `${cert ? 'wss' : 'ws'}://localhost:${port}`, close: () => new Promise((r) => { for (const room of rooms.values()) for (const s of room) s.destroy(); server.close(r) }) }
}
function frame(op, data) {
  const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10); if (n >= 65536) { head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2) }
  return Buffer.concat([head, data])
}

if (import.meta.filename === process.argv[1]) {
  const o = {}, args = process.argv.slice(2); for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) o[args[i].slice(2)] = args[++i]; else o.file = args[i]
  if (o.file && !fs.existsSync(o.file)) { console.error(`There is no file ${o.file}.\n  Fix: build the game first with ./geco build <game>, and pass games/<game>/dist/<game>.html.`); process.exit(1) }
  try {
    const r = await startRelay({ ...o, port: Number(o.port ?? 8787) }), here = Object.values(os.networkInterfaces()).flat().filter((x) => x.family === 'IPv4' && !x.internal).map((x) => `${o.cert ? 'https' : 'http'}://${x.address}:${r.port}`)
    console.log(o.file ? `Play at ${here.join(' or ') || `http://localhost:${r.port}`}\nEveryone in this network can open that address and join each other; internet is not needed.` : `Relay on port ${r.port}. In the game: players: { max: 4, online: true, relay: '${here[0]?.replace(/^http/, 'ws') ?? r.url}' }`)
  } catch (e) { console.error(e.code === 'EADDRINUSE' ? `Port ${o.port ?? 8787} is taken.\n  Fix: choose another with --port 8788.` : e.message); process.exit(1) }
}
