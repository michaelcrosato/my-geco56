/**
 * A canvas for a picture that goes to the graphics card or is read again, and what paints on it. Its pixels stay with the processor. The browser keeps others on the card, and whoever wants
 * one from there waits until the card is through with all it was given before: a quarter of a second for a soft shadow of 64 pixels, if shaders are on their way.
 */
export function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!] as const }
