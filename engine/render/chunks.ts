// While the engine moves from WebGL to WebGPU: the old names, for modules whose shaders are not translated yet. This file goes when the last of them is.
export { GLOBALS, setColor } from '../gpu/globals'
import { GLOBALS } from '../gpu/globals'
export const AIR_PARS = '', AIR_GLSL = '', AIR_MAP_GLSL = '', GLOBAL_PARS = '', TURN = '', MOVE = ''
export const ownPaint = (_m: unknown) => ({}) as Record<string, any>
export const globalUniforms = () => ({ ...GLOBALS }) as Record<string, any>
