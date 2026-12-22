import type { Game, Player } from './index'
/** Plays the game in a test or in ./geco play. All times are game time, which runs as fast as the computer can. */
export interface Pilot {
  g: Game; p: Player; hero: any
  /** Enters a scene at once, as if chosen from the menu. */ start(scene?: string, params?: any): Promise<void>
  wait(seconds?: number): Promise<void>
  /** Lets time pass until fn() is true; fails after timeout seconds of game time. */ until(fn: () => any, timeout?: number, what?: string): Promise<boolean>
  /** Presses actions for one step. */ press(...actions: string[]): void
  hold(...actions: string[]): void; release(...actions: string[]): void
  /** Pushes the move stick: x right, y forward. */ move(x?: number, y?: number): void
  /** Turns the view: yaw, pitch in radians, or something to look at. */ look(yaw: any, pitch?: number): void
  /** Walks to a tag, an entity or a place, around obstacles. */ goTo(to: any, o?: { near?: number; timeout?: number }): Promise<void>
  /** Fights the nearest thing with a tag until it is gone. */ fight(tag?: any, o?: { timeout?: number }): Promise<void>
  /** Walks to a thing and uses it. */ use(tag: any, action?: string): Promise<void>
  /** Clicks a button by its text. */ click(text: string): Promise<void>
  /** Taps a place in the world, or the screen at x, y in 0..1. */ tap(x: any, y?: number): Promise<void>
  drag(x0: number, y0: number, x1: number, y1: number): Promise<void>
  /** Moves the camera for the next pictures; view() gives it back. */ view(from?: any, at?: any, fov?: number): void
  shot(label?: string): Promise<void>
  log(...values: any[]): void
  expect(value: any, message?: string): void; equal(a: any, b: any, message?: string): void; near(a: number, b: number, by?: number, message?: string): void
}
/** A test. Files in the game's tests folder are run by ./geco test. */
export function test(name: string, fn: (t: Pilot, g: Game) => any, o?: { device?: 'desktop' | 'phone' | 'portrait' | 'tablet' | 'tv'; seed?: number }): void
