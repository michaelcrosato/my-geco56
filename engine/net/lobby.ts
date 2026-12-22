import type { Net } from './net'
/** The screen for opening and joining rooms. */
export class Lobby {
  private arrived = false
  constructor(readonly net: Net) {}
  /** @internal once the first scene stands: a link with a room code goes straight there */
  arrive() { if (this.arrived) return; this.arrived = true; const code = /[#&]room=([a-z]{4})/i.exec(location.hash)?.[1]; if (code && this.net.enabled) this.net.join(code) }
}
