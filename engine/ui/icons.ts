import type { Game } from '../game'
import { closest, warn } from '../core/errors'
import { ICONS } from '../input/icons'
const DOT = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="5"/></svg>'
const packed = (g: Game): Record<string, { v?: string; d: string; by?: string }> => (g.assets.manifest['data:icons'] as any)?.inline ?? {}
/** An icon from the library as inline SVG, coloured by CSS currentColor. Any name in assets/icons.json that the game's code mentions is packed in. */
export function iconSvg(g: Game, name: string, size = '1em'): string {
  if (own(g)?.named.has(name)) return own(g)!.html(name, size); const all = packed(g), i = Object.prototype.hasOwnProperty.call(all, name) ? all[name] : Object.hasOwn(ICONS, name) ? { v: '0 0 256 256', d: ICONS[name] } /* those of buttons are always there */ : undefined
  if (!i) {
    const known: string[] | undefined = g.tool.catalog?.icon
    if (known?.includes(name)) warn(`The icon "${name}" is in the library but not in this build, because your code puts its name together while running.`, `Write the name in quotes somewhere in your code, for example in game({ assets: ['${name}'] }).`)
    else if (known || !Object.keys(all).length) { const near = closest(name, known ?? [], 5); warn(`There is no icon called "${name}".`, `${near.length ? `Did you mean ${near.map((n) => `"${n}"`).join(', ')}? ` : ''}Search with: ./geco find icon ${name.replace(/_/g, ' ')}`) }
    return DOT.replace('<svg', `<svg width="${size}" height="${size}"`)
  }
  return `<svg width="${size}" height="${size}" viewBox="${i.v ?? '0 0 512 512'}" fill="currentColor" aria-hidden="true"><path fill-rule="nonzero" d="${i.d}"/></svg>`
}
/** Pictures of the game's own things that have a name: g.picture(soup, { name: 'soup' }). */ const own = (g: Game) => (g as Partial<Game>).ui?.studio.stills
export const hasIcon = (g: Game, name: string) => !!own(g)?.named.has(name) || Object.prototype.hasOwnProperty.call(packed(g), name)
/** Who drew the icons in this build, for the credits. */
export const iconAuthors = (g: Game) => [...new Set(Object.values(packed(g)).map((i) => i.by ?? '').filter(Boolean))]
