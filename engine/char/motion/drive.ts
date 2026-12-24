// How fast he goes and how he gets there: on the ground, in the air, in water. Until this is written (package 4) today's numbers rule
// (walk-today.ts); the table stands here because the look and the sliders of the Playground go by it too.

/** Metres, seconds, radians. Speeds in shares of his run unless it says m/s. */
export const DRIVE = {
  /** Stick: run · push^log2(run / walk), never below this share of his run. */ least: 0.08,
  /** Sprint blends in between these shares of a push. */ sprint: [0.4, 0.8],
  /** First step at once, then m/s² × (1.15 - .75 · v / asked). */ first: 0.3, gather: 22,
  /** m/s²: stick let go, and a lower stick. */ stop: 24, ease: 16,
  /** Radians a second: standing, at a run, at a sprint; and how much less speed a tight turn asks for, from how many radians left. */ turn: [22, 8, 5.5], tight: [0.3, 1.2],
  /** Stick more than so many radians off his course, above this speed: brakes at m/s², then the first step the new way. */ skid: [2.09, 0.55, 26],
  /** Over his top he loses m/s²; no faster than this share of a sprint, on hills than that. */ bleed: 6, cap: [1.2, 1.7],
  /** Share of speed that a grade of 1 takes uphill, and gives downhill. */ grade: [0.35, 0.1],
  /** In the air: m/s² of the stick, m/s² lost without it, radians a second he comes round, share of the rise left by a tap. */ air: 16, drift: 3.6, round: 6, tap: 0.62,
}
/** Steps a second at a speed, for somebody 1.78 m tall. */
const CADENCE = [[0, 0.2], [0.45, 1.3], [0.95, 1.65], [1.4, 2], [3, 2.6], [5.5, 2.9], [8.25, 3.3], [12, 3.7]] as const
/** How many feet come down in a second at v m/s. Long legs take fewer and longer steps. */
export function stepsAt(v: number, height = 1.78) {
  const k = Math.sqrt(height / 1.78), s = v / k; let i = 1; while (i < CADENCE.length - 1 && s > CADENCE[i][0]) i++
  const lo = CADENCE[i - 1], hi = CADENCE[i]; return Math.max(0, lo[1] + (hi[1] - lo[1]) * (s - lo[0]) / (hi[0] - lo[0])) / k
}
