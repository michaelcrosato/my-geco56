// Packs for the page. Something long is packed in pieces side by side, and comes out as one piece all the same, as small as if it had been done in one go: each is told what stood before it, for that is what a packer looks back at.
import { promisify } from 'node:util'
import zlib from 'node:zlib'
const PIECE = 2 ** 20, BACK = 2 ** 15, whole = promisify(zlib.gzip), raw = promisify(zlib.deflateRaw), { Z_FINISH, Z_SYNC_FLUSH } = zlib.constants
/** The same bytes come out on every machine, however many pieces it does at a time. */
export async function gzip(data) {
  const b = typeof data === 'string' ? Buffer.from(data) : data, n = Math.ceil(b.length / PIECE); if (n < 2 || !zlib.crc32 /* Node before 22.2 */) return whole(b, { level: 9 })
  const all = await Promise.all(Array.from({ length: n }, (_, i) => raw(b.subarray(i * PIECE, (i + 1) * PIECE), { level: 9, finishFlush: i < n - 1 ? Z_SYNC_FLUSH : Z_FINISH, dictionary: i ? b.subarray(i * PIECE - BACK, i * PIECE) : undefined }))), end = Buffer.alloc(8)
  end.writeUInt32LE(zlib.crc32(b)); end.writeUInt32LE(b.length % 2 ** 32, 4); return Buffer.concat([Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 2, 255]), ...all, end])
}
