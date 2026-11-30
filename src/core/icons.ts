// Icons shapes can carry (`icon=bell`): Lucide line icons and brand logos, from icons.json
// (built by scripts/icons.ts). They're drawn in the shape's color, in front of its text.

import data from './icons.json' with { type: 'json' }

/** A line icon is its SVG elements (drawn with a stroke); a brand logo is one filled path. */
const ICONS = data as unknown as Record<string, [string, Record<string, string>][] | string>

export const ICON_NAMES = Object.keys(ICONS)

export const hasIcon = (name: string) => name in ICONS

/** Brand logos (github, stripe, ...) as opposed to line icons. */
export const isBrand = (name: string) => typeof ICONS[name] === 'string'

const n = (v: number) => Math.round(v * 100) / 100

/** An icon as SVG: `size` px square, its top-left corner at (x, y). */
export function iconSvg(name: string, x: number, y: number, size: number, color: string): string {
  const icon = ICONS[name]
  if (!icon) return ''
  const place = `transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})"`
  if (typeof icon === 'string') return `<path ${place} d="${icon}" fill="${color}"/>`
  const elements = icon.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')
  return `<g ${place} fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${elements}</g>`
}
