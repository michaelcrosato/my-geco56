// What 52in1 tells a game about its player, from the first script on (https://52in1.com/lib/hub/catalogue.md, Settings and the DualSense). On a page of its own a game finds nothing of it.

export interface Three { x: number; y: number; z: number }
/** What the hub passes on of a DualSense, as far as the player allows it. It holds the controller itself: a game in it never opens one. */
export interface HubDualSense {
  connected: boolean; lightbar: boolean; triggers: boolean; motion: boolean; touchpad: boolean; speaker: boolean
  /** The hub turns the right stick along with the controller, until the game reads gyro or accel. */ aim: boolean
  gyro: Three; accel: Three; touches: { id: number; x: number; y: number }[]
  light(color: string | null): void; trigger(which: 'left' | 'right' | 'both', effect: object | null): void; openSpeaker(ctx: BaseAudioContext): Promise<AudioNode | null>
}
export interface HubSettings {
  /** 0 to 1, times the game's own volumes. */ music: number; effects: number
  /** The hub scales every shake by it. */ vibration: number
  /** Games may use the microphone. */ mic: boolean; /** Allowed since this game was opened: it hears it once it is opened again. */ micLater?: boolean; /** Switched off at the controller. */ muted?: boolean
  dualsense?: HubDualSense
  addEventListener(type: 'change', fn: () => void): void; openMicrophone(): Promise<MediaStream | null>
}
/** The player's settings in 52in1, where the hub has opened the page. */
export const hubSettings = (): HubSettings | undefined => (globalThis as { AIHubSettings?: HubSettings }).AIHubSettings
