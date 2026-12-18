import { describe, expect, it } from 'vitest'
import { brightness, color, contrast, mix, themes, type Theme } from '../test/token-colors.js'

/**
 * A role, a mix of two colors with a percentage of the first, or a color with a brightness factor.
 */
type ColorSpec = string | { mix: [ColorSpec, ColorSpec, number] } | { brightness: [ColorSpec, number] }

interface StateRow {
  /**
   * The state, as the failure message names it.
   */
  state: string
  foreground: ColorSpec
  background: ColorSpec
}

const resolve = (spec: ColorSpec, theme: Theme): string => {
  if (typeof spec === 'string') {
    return color(spec, theme)
  }
  if ('mix' in spec) {
    const [a, b, percent] = spec.mix
    return mix(resolve(a, theme), resolve(b, theme), percent)
  }
  const [base, factor] = spec.brightness
  return brightness(resolve(base, theme), factor)
}

/**
 * The text that a person reads or uses in each state. A dimmed disabled control is not in the table.
 */
const rows: StateRow[] = [
  { state: 'select trigger with a value, on ground', foreground: 'fg', background: 'ground' },
  { state: 'select trigger placeholder, on ground', foreground: 'fg-muted', background: 'ground' },
  { state: 'select option', foreground: 'fg', background: 'surface' },
  { state: 'select option, highlighted', foreground: 'fg', background: { mix: ['fg', 'surface', 9] } },
  { state: 'maker button, default', foreground: 'on-fill', background: 'maker' },
  {
    state: 'maker button, hover',
    foreground: { brightness: ['on-fill', 1.08] },
    background: { brightness: ['maker', 1.08] },
  },
  {
    state: 'maker button, active',
    foreground: { brightness: ['on-fill', 0.88] },
    background: { brightness: ['maker', 0.88] },
  },
  { state: 'danger button, default', foreground: 'on-fill', background: 'danger' },
  {
    state: 'danger button, hover',
    foreground: { brightness: ['on-fill', 1.08] },
    background: { brightness: ['danger', 1.08] },
  },
  {
    state: 'danger button, active',
    foreground: { brightness: ['on-fill', 0.96] },
    background: { brightness: ['danger', 0.96] },
  },
  { state: 'neutral button, default', foreground: 'fg', background: 'surface' },
  { state: 'neutral button, hover', foreground: 'fg', background: { mix: ['fg', 'surface', 8] } },
  { state: 'neutral button, active', foreground: 'fg', background: { mix: ['fg', 'surface', 14] } },
  { state: 'quiet button, default, on ground', foreground: 'fg-muted', background: 'ground' },
  { state: 'quiet button, default, on surface', foreground: 'fg-muted', background: 'surface' },
  { state: 'quiet button, hover', foreground: 'fg-muted', background: { mix: ['fg', 'surface', 8] } },
  { state: 'quiet button, active', foreground: 'fg-muted', background: { mix: ['fg', 'surface', 14] } },
  { state: 'night button, default', foreground: 'on-night', background: 'night' },
  { state: 'night button, hover', foreground: 'on-night', background: { mix: ['on-night', 'night', 10] } },
  { state: 'night button, active', foreground: 'on-night', background: { mix: ['on-night', 'night', 18] } },
  { state: 'text control placeholder, on ground', foreground: 'fg-muted', background: 'ground' },
  { state: 'read-only text, on ground', foreground: 'fg-muted', background: 'ground' },
  { state: 'read-only text, on surface', foreground: 'fg-muted', background: 'surface' },
  { state: 'prompt box text', foreground: 'maker-text', background: 'ground' },
  { state: 'prompt box placeholder', foreground: 'fg-muted', background: 'ground' },
  { state: 'prompt box hint', foreground: 'fg-muted', background: 'ground' },
  { state: 'prompt box working text', foreground: 'fg-muted', background: 'ground' },
  { state: 'prompt box working status', foreground: 'spirit-text', background: 'ground' },
  { state: 'prompt box waiting status', foreground: 'warning-text', background: 'ground' },
  { state: 'disabled prompt box reason', foreground: 'fg-muted', background: 'ground' },
  { state: 'undo bar note, on ground', foreground: 'fg-muted', background: 'ground' },
  { state: 'undo bar done line, on ground', foreground: 'fg-muted', background: 'ground' },
  { state: 'undo bar disabled reason, on ground', foreground: 'fg-muted', background: 'ground' },
  { state: 'undo bar refusal line, on ground', foreground: 'danger-text', background: 'ground' },
  ...(['ground', 'surface'] as const).flatMap((base): StateRow[] => [
    ...(['success', 'warning', 'danger', 'info'] as const).flatMap((status): StateRow[] => [
      {
        state: `${status} callout title, on ${base}`,
        foreground: `${status}-text`,
        background: { mix: [status, base, 10] },
      },
      {
        state: `${status} callout content, on ${base}`,
        foreground: 'fg',
        background: { mix: [status, base, 10] },
      },
    ]),
    {
      state: `spirit aside signature, on ${base}`,
      foreground: 'spirit-text',
      background: { mix: ['spirit', base, 9] },
    },
    {
      state: `spirit aside text, on ${base}`,
      foreground: 'fg',
      background: { mix: ['spirit', base, 9] },
    },
    { state: `quote source, on ${base}`, foreground: 'fg-muted', background: base },
  ]),
]

describe('the contrast of each state', () => {
  it.each(themes.flatMap((theme) => rows.map((row) => ({ theme, ...row }))))(
    '$theme: $state is at least 4.5',
    ({ theme, state, foreground, background }) => {
      const actual = contrast(resolve(foreground, theme), resolve(background, theme))
      expect(actual, `${state} in ${theme} mode is ${actual.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
    },
  )
})
