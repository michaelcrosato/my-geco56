// TV remotes. Every maker sends other key numbers for the same buttons; here they all get one name.
import type { MenuKey } from './menu'

const NAMES: Record<number, string> = {
  13: 'ok', 10009: 'back', 461: 'back', 166: 'back', 27: 'back', 8: 'back',
  415: 'play', 19: 'play', 10252: 'play', 179: 'play', 413: 'play', 412: 'rewind', 227: 'rewind', 10232: 'rewind', 177: 'rewind', 417: 'forward', 228: 'forward', 10233: 'forward', 176: 'forward',
  403: 'red', 404: 'green', 405: 'yellow', 406: 'blue', 427: 'chup', 33: 'chup', 428: 'chdown', 34: 'chdown',
  37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown',
}
for (let i = 0; i < 10; i++) NAMES[48 + i] = NAMES[96 + i] = 'Digit' + i
/** Is this page on a television? */
export const isTv = () => /smart-?tv|tizen|web0s|webos|netcast|viera|bravia|aft[a-z]{1,3}\b|googletv|google tv|android tv|crkey|hbbtv|roku|vidaa/i.test(navigator.userAgent)
/** The name of a remote's button, or undefined for keys only a keyboard has. */
export const remoteKey = (e: KeyboardEvent) => NAMES[e.keyCode] ?? (e.key === 'GoBack' || e.key === 'BrowserBack' ? 'back' : undefined)
/** What a remote's button does in menus. */
export const REMOTE_MENU: Record<string, MenuKey> = { ok: 'ok', back: 'back', ArrowLeft: 'left', ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', chup: 'prev', chdown: 'next', play: 'start' }
/** Samsung TVs only send these buttons to pages that ask for them. */
export function wantRemoteKeys() {
  const keys = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaRewind', 'MediaFastForward', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'ChannelUp', 'ChannelDown']
  try { (window as any).tizen?.tvinputdevice?.registerKeyBatch(keys) } catch { /* only apps installed on the TV may ask */ }
}
