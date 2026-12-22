import type { Game } from '../game'
/** An icon from the library as inline SVG, coloured by CSS currentColor. Any name in assets/icons.json that the game's code mentions is packed in. */
export function iconSvg(g: Game, name: string, size = '1em'): string {
  const all = (g.assets.manifest['data:icons'] as any)?.inline ?? {}, i = all[name]
  if (!i) return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="5"/></svg>`
  return `<svg width="${size}" height="${size}" viewBox="${i.v ?? '0 0 512 512'}" fill="currentColor" aria-hidden="true"><path d="${i.d}"/></svg>`
}
export const hasIcon = (g: Game, name: string) => !!(g.assets.manifest['data:icons'] as any)?.inline?.[name]
