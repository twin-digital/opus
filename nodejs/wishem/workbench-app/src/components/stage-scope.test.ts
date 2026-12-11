import { describe, expect, it } from 'vitest'
import {
  GLOBAL_AT_RULES,
  PICTURE_ATTRIBUTE,
  VIEW_SCOPE,
  WORKBENCH_ATTRIBUTE,
  WORKBENCH_SCOPE,
  isGlobalAtRule,
  scopeCssText,
} from './stage-scope.js'

const squash = (css: string) => css.replace(/\s+/g, ' ').trim()

describe('constants', () => {
  it('holds the attributes and the scopes', () => {
    expect(PICTURE_ATTRIBUTE).toBe('data-stage-picture')
    expect(WORKBENCH_ATTRIBUTE).toBe('data-stage-workbench')
    expect(VIEW_SCOPE).toBe('@scope ([data-stage-picture] > *)')
    expect(WORKBENCH_SCOPE).toContain('(:root, [data-stage-workbench])')
    expect(WORKBENCH_SCOPE).toContain('to ([data-stage-picture] > *)')
  })
})

describe('isGlobalAtRule', () => {
  it('is true for each global at-rule of the spec', () => {
    for (const name of [
      'charset',
      'import',
      'namespace',
      'font-face',
      'keyframes',
      'property',
      'counter-style',
      'font-feature-values',
      'font-palette-values',
      'page',
      'view-transition',
      'position-try',
    ]) {
      expect(GLOBAL_AT_RULES, name).toContain(name)
      expect(isGlobalAtRule(name, true), name).toBe(true)
    }
  })

  it('is true for the layer statement and false for the layer block', () => {
    expect(isGlobalAtRule('layer', false)).toBe(true)
    expect(isGlobalAtRule('layer', true)).toBe(false)
  })

  it('is false for the other at-rules', () => {
    for (const name of ['media', 'supports', 'container', 'scope', 'starting-style']) {
      expect(isGlobalAtRule(name, true), name).toBe(false)
    }
  })
})

describe('scopeCssText', () => {
  const input = `@font-face { font-family: Pix; src: url(pix.woff2); }
button { background: red; font-size: 40px; }
body { overflow: hidden; }
@keyframes spin { to { rotate: 1turn; } }
@media (width > 600px) { .a { color: blue; } }`

  it('scopes the runs of the rules and keeps the global at-rules in place', () => {
    expect(squash(scopeCssText(input, VIEW_SCOPE))).toBe(
      squash(`@font-face { font-family: Pix; src: url(pix.woff2); }
@scope ([data-stage-picture] > *) { button { background: red; font-size: 40px; } body { overflow: hidden; } }
@keyframes spin { to { rotate: 1turn; } }
@scope ([data-stage-picture] > *) { @media (width > 600px) { .a { color: blue; } } }`),
    )
  })

  it('keeps each global at-rule of the spec in place', () => {
    const css = [
      '@charset "utf-8";',
      '@import url(a.css);',
      '@namespace svg url(x);',
      '@font-face { font-family: A; }',
      '@keyframes k { to { top: 0 } }',
      '@property --a { syntax: "*"; inherits: false; }',
      '@counter-style c { system: cyclic; }',
      '@font-feature-values F { @styleset { x: 1 } }',
      '@font-palette-values --p { font-family: A; }',
      '@page { margin: 1cm }',
      '@view-transition { navigation: auto }',
      '@position-try --t { top: 0 }',
    ]
    expect(squash(scopeCssText(css.join('\n'), VIEW_SCOPE))).toBe(squash(css.join('\n')))
  })

  it('puts the rules in a layer block in the scope inside the layer', () => {
    expect(squash(scopeCssText('@layer base { *, ::before { margin: 0 } }', WORKBENCH_SCOPE))).toBe(
      `@layer base { ${WORKBENCH_SCOPE} { *, ::before { margin: 0 } } }`,
    )
  })

  it('keeps a layer statement in place', () => {
    expect(squash(scopeCssText('@layer a, b;\n.x { top: 0 }', VIEW_SCOPE))).toBe(
      `@layer a, b; ${VIEW_SCOPE} { .x { top: 0 } }`,
    )
  })

  it('does not end a block at a brace in a string, in a comment, or after an escape', () => {
    const css = '.a::after { content: "}"; } /* } */ .b::after { content: \'{\'; } .c\\} { top: 0 }'
    expect(squash(scopeCssText(css, VIEW_SCOPE))).toBe(`${VIEW_SCOPE} { ${squash(css)} }`)
  })

  it('gives no block to a run of only comments', () => {
    expect(scopeCssText('/* a */\n  /* b */', VIEW_SCOPE)).toBe('/* a */\n  /* b */')
    expect(scopeCssText('@font-face { font-family: A } /* c */', VIEW_SCOPE)).not.toContain('@scope')
  })

  it('returns an empty output for an empty input', () => {
    expect(scopeCssText('', VIEW_SCOPE)).toBe('')
    expect(scopeCssText('  \n', VIEW_SCOPE)).not.toContain('@scope')
  })

  it('is idempotent', () => {
    for (const scope of [VIEW_SCOPE, WORKBENCH_SCOPE]) {
      const css = `${input}\n@layer a { .z { top: 0 } }\n@layer a, b;`
      const once = scopeCssText(css, scope)
      expect(scopeCssText(once, scope)).toBe(once)
    }
  })

  describe('rootRewrite', () => {
    const rewrite = (selector: string) => {
      const out = scopeCssText(`${selector} { top: 0 }`, WORKBENCH_SCOPE, true)
      return squash(out).slice(WORKBENCH_SCOPE.length + 3, -' { top: 0 } }'.length)
    }

    it('turns the selectors :root and html of a list into :scope selectors', () => {
      expect(rewrite(':root, :host')).toBe(':root:scope, :host')
      expect(rewrite('html')).toBe('html:scope')
      expect(rewrite('a, html , :root')).toBe('a, html:scope , :root:scope')
    })

    it('keeps the other selectors', () => {
      expect(rewrite(':root.x')).toBe(':root.x')
      expect(rewrite('body')).toBe('body')
      expect(rewrite('.html')).toBe('.html')
    })

    it('rewrites a rule in a layer block', () => {
      expect(squash(scopeCssText('@layer base { html { top: 0 } }', WORKBENCH_SCOPE, true))).toContain('html:scope {')
    })

    it('changes no selector without rootRewrite', () => {
      const out = scopeCssText(':root, html { top: 0 }', WORKBENCH_SCOPE)
      expect(out).toContain(':root, html {')
      expect(out).not.toContain(':scope {')
    })
  })
})
