import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const stylesDir = dirname(createRequire(import.meta.url).resolve('@thrashplay/wishem-ui/theme.css'))
const themeCss = readFileSync(join(stylesDir, 'theme.css'), 'utf8')

describe('theme.css', () => {
  it.each(['sm', 'md', 'lg'])('the rounded-%s class reads the radius step of the same name', (step) => {
    expect(themeCss).toMatch(new RegExp(`@utility rounded-${step} \\{\\s*border-radius: var\\(--radius-${step}\\);`))
  })

  it.each(['sm', 'md'])('the shadow-%s class reads the shadow step of the same name', (step) => {
    expect(themeCss).toMatch(new RegExp(`@utility shadow-${step} \\{\\s*box-shadow: var\\(--shadow-${step}\\);`))
  })

  it.each(['color', 'radius', 'shadow'])('the Tailwind default %s scale is removed', (scale) => {
    expect(themeCss).toMatch(new RegExp(`--${scale}-\\*:\\s*initial;`))
  })

  it.each([
    ['hover', 'hover', 'hover'],
    ['active', 'active', 'active'],
    ['focus', 'focus', 'focus'],
    ['focus-visible', 'focus-visible', 'focus'],
  ])('the variant st-%s matches :%s and the force value %s', (name, pseudo, force) => {
    const declaration = new RegExp(
      `@custom-variant st-${name} \\(&:is\\(:${pseudo}, \\[data-force~='${force}'\\], \\[data-force~='${force}'\\] \\*\\)\\);`,
    )
    expect(themeCss).toMatch(declaration)
  })

  it('the variant st-focus-within matches :focus-within and the force value focus-within, not the value focus', () => {
    const declaration =
      "@custom-variant st-focus-within (&:is(:focus-within, [data-force~='focus-within'], [data-force~='focus-within'] *));"
    expect(themeCss).toContain(declaration)
  })
})
