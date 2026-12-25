import { texts } from './tongue'

/** Other words for the loading screen and for what stands between two scenes. */
export interface LoadingWordOptions {
  /** While the file comes in. Default 'Reading the file'. */
  read?: string
  /** How much of it is here. Default '{done} of {all} MB'. */
  mb?: string
  /** Models, pictures and letters. Default 'Unpacking'. */
  unpack?: string
  /** While a scene is made, unless it names its own steps. Default 'Building'. */
  build?: string
  /** The last step. Default 'Light and shaders'. */
  light?: string
  /** While g.world works, in a scene that names no steps of its own. Default 'Growing the land'. */
  world?: string
  /** The same for g.level and g.dungeon. Default 'Building the rooms'. */
  level?: string
  /** The same for g.city, g.village and g.town. Default 'Building the houses'. */
  town?: string
  /** The same for g.track. Default 'Laying the track'. */
  track?: string
  /** On a slow line, with {seconds}. */
  slow?: string
  /** When nothing has come in for a while. */
  still?: string
  /** Over whatever keeps the game from starting. Default 'This game could not start'. */
  failed?: string
  /** The button below it. Default 'Try again'. */
  again?: string
  /** Over the technical words. Default 'What went wrong'. */
  detail?: string
  /** What to do when the browser has no 3D. */
  no3d?: string
  /** What to do when the memory is full. */
  memory?: string
  /** What to do when a part of the file is missing. */
  broken?: string
  /** What to do when the browser is too old. */
  old?: string
  /** Told on a second try with smaller pictures. */
  lean?: string
}
export const WORDS: Required<LoadingWordOptions> = texts({ /* on the loading screen */
  read: 'Reading the file', mb: '{done} of {all} MB' /* how much of the file is here */, unpack: 'Unpacking' /* on the loading screen: what is being done now */, build: 'Building' /* on the loading screen: what is being done now */, light: 'Light and shaders',
  world: 'Growing the land', level: 'Building the rooms', town: 'Building the houses', track: 'Laying the track',
  slow: 'The connection is slow. About {seconds} seconds to go.', still: 'Nothing is coming in at the moment. Is there still a connection?',
  failed: 'This game could not start', again: 'Try again' /* button */, detail: 'What went wrong',
  no3d: 'This browser cannot draw 3D pictures, or they are switched off. Open the game in an up-to-date Chrome, Edge, Firefox or Safari, and switch on hardware acceleration in its settings.',
  memory: 'There is not enough memory for it. Close other tabs and programs, then try again.',
  broken: 'Part of the file did not arrive. Load the page again, or download the file once more.',
  old: 'This browser is too old for it. Update the browser, or open the game in another one.',
  lean: 'The last start stopped halfway. This one makes do with smaller pictures.',
})
