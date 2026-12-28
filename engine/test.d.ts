import type { Game, Player, RaceReport } from './index'
/** Plays the game in a test or in ./geco play. All times are game time, which runs as fast as the computer can. */
export interface Pilot {
  g: Game; p: Player; hero: any
  /** Which player the script steers. 0 is the first, 1 the second. */ who: number
  /** What --each gave this run: { level: 2 }. */ arg: any
  /** Enters a scene at once, as if chosen from the menu: level and mode name entries of the menu, so stars and unlocking count; a name from menu.options sets that option, players: 2 seats a second person at this machine. */ start(scene?: string, params?: any): Promise<void>
  /** Begins one of game({ challenges }) by its id, without the words before it: its clock runs. Then t.until(() => g.over), and g.challenge tells cleared, score and time. */ start(scene: 'challenge', id: string, params?: any): Promise<void>
  wait(seconds?: number): Promise<void>
  /** Presses everything at random, the same way every time. */ mash(seconds?: number, seed?: number): Promise<void>
  /** Lets time pass until fn() is true; fails after timeout seconds. */ until(fn: () => any, timeout?: number, what?: string): Promise<boolean>
  /** Presses actions for one step; 'pause' opens the pause menu, or closes it. */ press(...actions: string[]): void
  hold(...actions: string[]): void; release(...actions: string[]): void
  /** Pushes the move stick: x right, y forward. */ move(x?: number, y?: number): void
  /** Turns the view: yaw, pitch in radians, or something to look at. From above or the side the hero turns and aims there. */ look(yaw: any, pitch?: number): void
  /** Jumps; held longer it goes higher where the game has that. */ jump(seconds?: number): Promise<void>
  /** Walks to a tag, an entity or a place, around obstacles. */ goTo(to: any, o?: { near?: number; timeout?: number }): Promise<void>
  /** Plays with sense by itself: fights, takes, uses, finds the way; in games of building it is command(). */ explore(o?: { until?: string | (() => any); seconds?: number }): Promise<any>
  /** Plays the mission that is on, or the next one of this name, to its end. True when it was done, false when it failed; stops when the computer does not know how to go on. */ mission(name?: string, seconds?: number): Promise<boolean>
  /** Plays a game of building seen from above, g.builder and g.siege, carefully, casually or clumsily. */ command(o?: { clumsy?: boolean; casual?: boolean; seconds?: number; until?: string | (() => any) }): Promise<{ end: string; seconds: number; wave?: number; waves?: number; lives?: number; of?: number; built?: number; gold?: number; killedBy?: string; foes?: any }>
  /** Drives with the player's own buttons, in a race or along a track, as well as somebody of that skill: 0.4 is a beginner, 0.75 knows the game, 1 is an expert. To the finish, for some seconds, or until something is true (a scene, an event or a test). Gives how the race went. */ drive(o?: { skill?: number; seconds?: number; until?: string | (() => any) }): Promise<RaceReport>
  /** Fights the nearest thing with a tag. True when it is gone, false when the hero died first. */ fight(tag?: any, o?: { timeout?: number }): Promise<boolean>
  /** Uses one of g.abilities: aimed, wound up so far (0 to 1). */ cast(name: string, at?: any, power?: number): Promise<void>
  /** Walks to a thing and uses it; what needs holding is held. Fails when the hand gets hold of something else. */ use(tag: any, action?: string): Promise<void>
  /** Enters the right code where a safe or keypad asks for one. */ solve(): Promise<void>
  /** Reads a conversation to its end, or a paper that is open, and gives its lines. Each answer is for one question: its number from 0, or its text. Stops at a question without one. */ read(...answers: (number | string)[]): Promise<string[]>
  /** Clicks a button, or anything else on the page, by its text. What the game has made itself is clicked where it stands; it fails when something lies over it. */ click(text: string): Promise<void>
  /** Taps the nearest thing with a tag, a place in the world, or the screen at x, y in 0..1. */ tap(x: any, y?: number): Promise<void>
  /** Drags with mouse or finger across the screen, all in 0..1. */ drag(x0: number, y0: number, x1: number, y1: number): Promise<void>
  /** Presses a real key by its place, for so many seconds of the game: 'KeyJ', 'Space', 'Escape', 'ShiftLeft+KeyW'. true leaves it down, false lets it go. */ key(code: string, seconds?: number | boolean): Promise<void>
  /** A real controller, 0 to 3, plugged in when it is first named. Without a make it is one of Xbox. */ pad(n?: number, make?: 'xbox' | 'playstation' | 'nintendo'): PilotPad
  /** A real finger at x, y in 0..1 for some seconds; true leaves it there and gives it back. Only with a device that has a touch screen. */ touch(x: number, y: number, seconds?: number): Promise<void>; touch(x: number, y: number, stays: true): Promise<PilotFinger>
  /** The real mouse goes to x, y in 0..1, and with seconds it presses there; true leaves the button down, false lets it go. */ mouse(x: number, y: number, seconds?: number | boolean, button?: 'left' | 'right' | 'middle'): Promise<void>
  /** Rolls the mouse wheel: 1 is one notch away from oneself. */ wheel(notches?: number): Promise<void>
  /** Lets real time pass, for what the page does by the clock on the wall: loading, setTimeout, a loop of its own. The game goes on meanwhile. */ real(seconds?: number): Promise<void>
  /** Goes through every menu once with mouse or finger and presses everything. bad: what broke (error), does nothing or cannot be pressed. */ menus(o?: { /** Of real time at most. Default 60. */ seconds?: number; /** How many of a long list are tried. */ cards?: number }): Promise<{ pressed: number; screens: string[]; starts: number; left: string[]; bad: { text: string; error: boolean }[] }>
  /** Moves the camera for the next pictures; view() gives it back. */ view(from?: any, at?: any, fov?: number): void
  shot(label?: string): Promise<void>
  /** Films the hero, or `of`, as the player sees them: for so many seconds a picture every 3 steps, cut out round them, with the time, the move and the speed. The stick and the buttons stay as they are meanwhile. tall: how many of their heights a picture shows, 2.2 without a word. */ film(seconds?: number, label?: string, o?: { every?: number; tall?: number; of?: any }): Promise<void>
  /** Saves the picture without the display as assets/<name>.jpg of the game, for level cards: image: 'name'. */ picture(name: string, o?: { size?: [number, number] }): Promise<void>
  /** Puts all on the display that may stand there at once, or what you name, over what is there. It stays: do it last. */ crowd(...kinds: ('goal' | 'timer' | 'boss' | 'hint' | 'toast' | 'say' | 'prompt' | 'popup')[]): Promise<boolean>
  /** What lies on what, on the display, under the thumbs and among your own HTML, and letters that are cut. Empty when all is well. */ overlaps(): string[]
  log(...values: any[]): void
  expect(value: any, message?: string): void; equal(a: any, b: any, message?: string): void; near(a: number, b: number, by?: number, message?: string): void
}
/** One controller of a script: await t.pad(0).press('cross'). */
export interface PilotPad {
  /** Presses a button for some seconds, by its name on any make: 'a' or 'cross', 'rt' or 'r2', 'start' or 'options', 'up'. */ press(button: string, seconds?: number): Promise<void>
  /** Holds it, a trigger also part of the way: hold('r2', 0.5). */ hold(button: string, value?: number): void
  /** Lets go of these, or of everything, the sticks too. */ release(...buttons: string[]): void
  /** The left stick: x right, y forward. It stays there. */ move(x?: number, y?: number): void
  /** The right stick: x right, y up. */ look(x?: number, y?: number): void
  unplug(): Promise<void>
}
/** A finger that stays on the screen: const f = await t.touch(0.2, 0.8, true). */
export interface PilotFinger { /** Moves to x, y in 0..1 within some seconds. */ to(x: number, y: number, seconds?: number): Promise<void>; up(): Promise<void> }
export interface TestOptions {
  device?: 'desktop' | 'phone' | 'portrait' | 'tablet'
  seed?: number | string
  /** Scene to begin in, and what it gets. Default 'play'. */ scene?: string; params?: any
  /** Numbers of the game's tune() for this test: { run: 7, 'guard.sight': 14 }. */ tune?: Record<string, number | string | boolean>
  quality?: 'low' | 'medium' | 'high' | 'ultra'
  /** Seconds of real time until it is given up. Default 150. */ limit?: number
}
/** A test. Files in the game's tests folder are run by ./geco test. They may import the game's own files, and see the values the running game uses. */
export function test(name: string, fn: (t: Pilot, g: Game) => any, o?: TestOptions): void
