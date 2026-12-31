// What makes pixels of the packed pictures of a game. The page does it, and so do the threads beside it: nothing in here needs either.

export const PLAIN = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as ImageBitmapOptions
/** A picture as it lies in the page, or as the browser keeps it. */
export type Packed = { text: string; type: string } | { blob: Blob }
/** A picture to unpack: its size in the file, how many times as large it is wanted, and whether somebody still needs the small copy. */
export type Wrapped = Packed & { w: number; h: number; k: number; small: boolean }
export interface Unwrapped { full: ImageBitmap; small?: ImageBitmap; blob: Blob }

export function unbase64(s: string): Uint8Array {
  const f = (Uint8Array as any).fromBase64; if (f) return f.call(Uint8Array, s)
  const bin = atob(s), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out
}
/** What lies packed twice in the page. */
export async function inflated(text: string) { return new Uint8Array(await new Response(new Blob([unbase64(text) as any]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) }
export const blobOf = (p: Packed) => 'blob' in p ? p.blob : new Blob([unbase64(p.text) as any], { type: p.type })
/** Unpacks a picture, k times as large as it is in the file. The browser makes it smaller beside the game when it is told so at once. */
export async function unpack(blob: Blob, w: number, h: number, k: number): Promise<ImageBitmap> {
  const less = (w: number, h: number) => ({ ...PLAIN, resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'medium' }) as ImageBitmapOptions, wide = Math.round(w * k)
  let bmp: ImageBitmap; try { bmp = await createImageBitmap(blob, k < 1 && w ? less(w, h) : PLAIN) } catch { bmp = await createImageBitmap(blob, PLAIN) /* this browser cannot: keep the big one */ }
  if (k < 1 && bmp.width > wide) try { const small = await createImageBitmap(bmp, less(bmp.width, bmp.height)); bmp.close(); bmp = small } catch { /* the same */ }
  return bmp
}
let pen: CanvasRenderingContext2D | undefined
/** A smooth copy of 64 pixels at the most. createImageBitmap makes the same one, but takes four times as long for a picture that is unpacked already. */
export function smallOf(b: ImageBitmap): Promise<ImageBitmap> {
  const k = Math.min(1, 64 / Math.max(b.width, b.height)), w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k)), x = pen ??= (typeof document === 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas')).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  x.canvas.width = w; x.canvas.height = h; x.imageSmoothingQuality = 'medium'; x.drawImage(b, 0, 0, w, h); return createImageBitmap(x.getImageData(0, 0, w, h), PLAIN)
}
export async function unwrap(p: Wrapped): Promise<Unwrapped> { const blob = blobOf(p), full = await unpack(blob, p.w, p.h, p.k); return { full, small: p.small ? await smallOf(full) : undefined, blob } }
