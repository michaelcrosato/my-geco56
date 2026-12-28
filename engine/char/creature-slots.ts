// What the rows of a creature and the corners of its body say: for whoever grows it, in the page or in a thread, and for whoever draws it.

/** Rows before the bones: as many as nine bones take. */
export const PARAMS = 27
/** Where things are in them. Colours 0 to 11 double as the palette for hard pieces. */
export const SLOT = { main: 0, second: 1, belly: 2, accent: 3, dark: 4, horn: 5, iris: 6, white: 7, pupil: 8, hat: 9, hat2: 10, glow: 11, look: 13, lids: 14, mouth: 15, jaw: 16, cheek: 17, cheekColor: 18, skin: 19, lid: 20, size: 21, inner: 22, lash: 23, extra: 24 } as const
/** Kinds of vertices: soft skin, an eye, a hard piece. */
export const SKIN = 0, EYE = 1, HARD = 2
/** Flavours of hard pieces. */
export const MATTE = 0, GLOSS = 1, METAL = 2, GLOWS = 3, HORN = 4, WING = 5, SCREEN = 6
