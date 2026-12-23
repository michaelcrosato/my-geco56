// Shared by the shader and by what is worked out beforehand (light.ts), so that both agree. By number: nothing or a wide shade, a tray, a bell, a tube.
/** How far down a lamp has to shine before anything of it, and all of it, comes out of its hood; and what the ceiling gets back. */
export const HOODS = { from: [-0.14, 0.02, 0.28, 0.6], full: [0.6, 0.8, 0.92, 0.94], leak: [0, 0, 0.03, 0.02] }
