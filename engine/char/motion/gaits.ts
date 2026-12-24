// From tiptoe to a sprint: which legs and which arms go with a speed. Phase 0 is the left foot coming down in every row; how many steps a
// second is the business of the rules (stepsAt in drive.ts), and warping the legs along the way he goes fits their length. Package 2 tunes it.
export interface Gait {
  /** m/s at which it stands for itself; between two rows both mix, except where a row begins. */ at: number
  legs: string | readonly [string, string]; arms?: string
  /** Share of the round each foot is down. */ stand: number
  /** Metres the heels are lifted. */ heel?: number
  /** Second of the left and right footfall, in shares of the round, where the recording hides them. */ down?: readonly [number, number]
  /** Not mixed with the row before: he changes over at the first speed and back at the second. */ change?: readonly [number, number]
}
export const GAITS: readonly Gait[] = [
  { at: 0.45, legs: 'walk_cautious', stand: 0.58, heel: 0.05 }, { at: 0.95, legs: 'walk_relaxed', stand: 0.54 }, { at: 1.4, legs: 'walk_happy', arms: 'walk_relaxed', stand: 0.51 },
  { at: 3, legs: 'rifle_run', arms: 'run_woman', stand: 0.38, change: [2.05, 1.85] }, { at: 5.5, legs: ['run', 'run_woman'], arms: 'run', stand: 0.2 }, { at: 8.25, legs: 'sprint', stand: 0.13, down: [0.115, 0.615] },
]
