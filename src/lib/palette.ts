/**
 * Categorical palette (validated for colour-vision deficiency in fixed order).
 * Each light-mode hue has a matching step tuned for dark surfaces. Colour follows the
 * entity (category / pot), never its rank in a chart.
 */
export const PALETTE: { light: string; dark: string; name: string }[] = [
  { name: 'Blue', light: '#257de0', dark: '#338ced' },
  { name: 'Orange', light: '#f47230', dark: '#e76624' },
  { name: 'Aqua', light: '#00b894', dark: '#00a888' },
  { name: 'Yellow', light: '#f2a600', dark: '#d28e05' },
  { name: 'Magenta', light: '#ee7fac', dark: '#e24d8b' },
  { name: 'Green', light: '#008a17', dark: '#0aac23' },
  { name: 'Violet', light: '#6a4ce2', dark: '#9887ef' },
  { name: 'Red', light: '#ec4647', dark: '#eb6263' },
]

/** Neutral tones for minor categories; these fold into "Other" in charts. */
export const NEUTRALS: { light: string; dark: string; name: string }[] = [
  { name: 'Slate', light: '#64748b', dark: '#94a3b8' },
  { name: 'Stone', light: '#78716c', dark: '#a8a29e' },
  { name: 'Zinc', light: '#71717a', dark: '#a1a1aa' },
]

export const OTHER_COLOR = { light: '#a3a3a3', dark: '#5c5c5c' }

const lightToDark = new Map([...PALETTE, ...NEUTRALS].map((p) => [p.light.toLowerCase(), p.dark]))

export function themed(color: string, dark: boolean): string {
  if (!dark) return color
  return lightToDark.get(color.toLowerCase()) ?? color
}

export function isPaletteColor(color: string): boolean {
  return PALETTE.some((p) => p.light.toLowerCase() === color.toLowerCase())
}

export const ALL_COLORS = [...PALETTE, ...NEUTRALS]
