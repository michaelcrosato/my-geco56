import { tune } from 'geco'

/** Everything that decides how it feels. F2 shows them as sliders. */
export const T = tune({
  lean: [0.2, 0.1, 0.4, 0.01, 'Tray'], quick: [9, 3, 20, 0.5, 'Tray'],
  roll: [8, 3, 16, 0.1, 'Sun'], drag: [1.35, 0.4, 3, 0.05, 'Sun'], bounce: [0.34, 0, 0.9, 0.01, 'Sun'], warmth: [0.82, 0.5, 1.4, 0.01, 'Sun'], dark: [1.1, 0.4, 3, 0.1, 'Sun'],
  melts: [0.9, 0.3, 3, 0.1, 'Ice'], holds: [0.75, 0.3, 2, 0.05, 'Ice'], freezes: [6, 2, 20, 0.5, 'Ice'],
  cat: [1.05, 0.4, 3, 0.05, 'Cats'], swat: [3.6, 1, 8, 0.1, 'Cats'], purrs: [2, 0.5, 6, 0.1, 'Cats'], naps: [4, 0, 12, 0.5, 'Cats'], smells: [5, 2, 12, 0.5, 'Cats'],
  wind: [5, 1, 12, 0.5, 'Wind'], gust: [1.3, 0.4, 3, 0.1, 'Wind'],
})
