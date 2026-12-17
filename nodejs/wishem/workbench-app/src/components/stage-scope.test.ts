import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  GLOBAL_AT_RULES,
  PICTURE_ATTRIBUTE,
  VIEW_SCOPE,
  WORKBENCH_ATTRIBUTE,
  WORKBENCH_SCOPE,
  isGlobalAtRule,
  scopeCssText,
  scopeSheet,
  scopeViewStyles,
} from './stage-scope.js'

const squash = (css: string) => css.replace(/\s+/g, ' ').trim()

describe('constants', () => {
  it('holds the attributes and the scopes', () => {
    expect(PICTURE_ATTRIBUTE).toBe('data-stage-picture')
    expect(WORKBENCH_ATTRIBUTE).toBe('data-stage-workbench')
    expect(VIEW_SCOPE).toBe('@scope ([data-stage-picture] > *) to ([data-stage-workbench])')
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
@scope ([data-stage-picture] > *) to ([data-stage-workbench]) { button { background: red; font-size: 40px; } body { overflow: hidden; } }
@keyframes spin { to { rotate: 1turn; } }
@scope ([data-stage-picture] > *) to ([data-stage-workbench]) { @media (width > 600px) { .a { color: blue; } } }`),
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

interface FakeRule {
  cssText: string
  cssRules?: FakeRule[]
}

const fakeList = (texts: (string | FakeRule)[], failOn?: string) => {
  const cssRules: FakeRule[] = texts.map((text) => (typeof text === 'string' ? { cssText: text } : text))
  return {
    cssRules,
    deleteRule: (index: number) => {
      cssRules.splice(index, 1)
    },
    insertRule: (rule: string, index: number) => {
      if (failOn !== undefined && rule.includes(failOn)) {
        throw new Error('bad rule')
      }
      cssRules.splice(index, 0, { cssText: rule })
      return index
    },
  }
}

describe('scopeSheet', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('wraps a style rule in the scope at its index', () => {
    const sheet = fakeList(['a { color: red; }', 'b { color: blue; }'])
    scopeSheet(sheet, VIEW_SCOPE)
    expect(sheet.cssRules.map((rule) => rule.cssText)).toEqual([
      `${VIEW_SCOPE} { a { color: red; } }`,
      `${VIEW_SCOPE} { b { color: blue; } }`,
    ])
  })

  it('keeps a global at-rule and the order of the rules', () => {
    const sheet = fakeList([
      '@import url("x.css");',
      'a { color: red; }',
      '@font-face { font-family: F; }',
      '@layer a, b;',
      '@keyframes k { from { top: 0; } }',
      'b { color: blue; }',
    ])
    scopeSheet(sheet, VIEW_SCOPE)
    expect(sheet.cssRules.map((rule) => rule.cssText)).toEqual([
      '@import url("x.css");',
      `${VIEW_SCOPE} { a { color: red; } }`,
      '@font-face { font-family: F; }',
      '@layer a, b;',
      '@keyframes k { from { top: 0; } }',
      `${VIEW_SCOPE} { b { color: blue; } }`,
    ])
  })

  it('walks inside an @layer block', () => {
    const layer = fakeList(['a { color: red; }'])
    const block = Object.assign(layer, { cssText: '@layer base { a { color: red; } }' })
    const sheet = fakeList([block])
    scopeSheet(sheet, VIEW_SCOPE)
    expect(sheet.cssRules).toHaveLength(1)
    expect(sheet.cssRules[0]).toBe(block)
    expect(layer.cssRules.map((rule) => rule.cssText)).toEqual([`${VIEW_SCOPE} { a { color: red; } }`])
  })

  it('keeps a rule that has the scope', () => {
    const sheet = fakeList([`${VIEW_SCOPE} { a { color: red; } }`])
    scopeSheet(sheet, VIEW_SCOPE)
    expect(sheet.cssRules.map((rule) => rule.cssText)).toEqual([`${VIEW_SCOPE} { a { color: red; } }`])
  })

  it('removes a rule that insertRule refuses and warns once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const sheet = fakeList(['a { color: red; }', 'bad { x: y; }', 'c { color: blue; }'], 'bad')
    scopeSheet(sheet, VIEW_SCOPE)
    expect(sheet.cssRules.map((rule) => rule.cssText)).toEqual([
      `${VIEW_SCOPE} { a { color: red; } }`,
      `${VIEW_SCOPE} { c { color: blue; } }`,
    ])
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

describe('scopeViewStyles', () => {
  const picture = () => {
    const element = document.createElement('div')
    element.setAttribute(PICTURE_ATTRIBUTE, '')
    document.body.append(element)
    return element
  }

  // Gives each sheet of a style element a fake rule list, new for each text.
  const spyOnSheets = () => {
    const sheets = new Map<HTMLStyleElement, { text: string; sheet: ReturnType<typeof fakeList> }>()
    const get = vi.spyOn(HTMLStyleElement.prototype, 'sheet', 'get').mockImplementation(function (
      this: HTMLStyleElement,
    ) {
      const text = this.textContent
      const known = sheets.get(this)
      if (known?.text === text) {
        return known.sheet as unknown as CSSStyleSheet
      }
      const sheet = fakeList(text.split('|').filter((part) => part !== ''))
      sheets.set(this, { text, sheet })
      return sheet as unknown as CSSStyleSheet
    })
    return { get, sheetOf: (style: HTMLStyleElement) => (sheets.get(style) ?? { sheet: fakeList([]) }).sheet }
  }

  const texts = (sheet: ReturnType<typeof fakeList>) => sheet.cssRules.map((rule) => rule.cssText)
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.replaceChildren()
  })

  it('scopes a style element that is present at the start', () => {
    const { sheetOf } = spyOnSheets()
    const root = picture()
    const style = document.createElement('style')
    style.textContent = 'a { x: y; }'
    root.append(style)
    const stop = scopeViewStyles(root)
    expect(texts(sheetOf(style))).toEqual([`${VIEW_SCOPE} { a { x: y; } }`])
    stop()
  })

  it('scopes an added style element and an added subtree with a style element', async () => {
    const { sheetOf } = spyOnSheets()
    const root = picture()
    const stop = scopeViewStyles(root)
    const direct = document.createElement('style')
    direct.textContent = 'a { x: y; }'
    root.append(direct)
    const wrapper = document.createElement('div')
    const nested = document.createElement('style')
    nested.textContent = 'b { x: y; }'
    wrapper.append(nested)
    root.append(wrapper)
    await flush()
    expect(texts(sheetOf(direct))).toEqual([`${VIEW_SCOPE} { a { x: y; } }`])
    expect(texts(sheetOf(nested))).toEqual([`${VIEW_SCOPE} { b { x: y; } }`])
    stop()
  })

  it('scopes the new sheet after a changed text node', async () => {
    const { sheetOf } = spyOnSheets()
    const root = picture()
    const style = document.createElement('style')
    style.textContent = 'a { x: y; }'
    root.append(style)
    const stop = scopeViewStyles(root)
    const before = sheetOf(style)
    ;(style.firstChild as Text).data = 'c { x: y; }'
    await flush()
    expect(sheetOf(style)).not.toBe(before)
    expect(texts(sheetOf(style))).toEqual([`${VIEW_SCOPE} { c { x: y; } }`])
    stop()
  })

  it('scopes the new sheet after a new text of the style element', async () => {
    const { sheetOf } = spyOnSheets()
    const root = picture()
    const style = document.createElement('style')
    style.textContent = 'a { x: y; }'
    root.append(style)
    const stop = scopeViewStyles(root)
    style.textContent = 'd { x: y; }'
    await flush()
    expect(texts(sheetOf(style))).toEqual([`${VIEW_SCOPE} { d { x: y; } }`])
    stop()
  })

  it('walks a sheet that is done no more, also at a second call', () => {
    const { sheetOf } = spyOnSheets()
    const root = picture()
    const style = document.createElement('style')
    style.textContent = 'a { x: y; }'
    root.append(style)
    scopeViewStyles(root)()
    const sheet = sheetOf(style)
    const insert = vi.spyOn(sheet, 'insertRule')
    const remove = vi.spyOn(sheet, 'deleteRule')
    scopeViewStyles(root)()
    expect(insert).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
    expect(texts(sheet)).toEqual([`${VIEW_SCOPE} { a { x: y; } }`])
  })

  it('disconnects the observer when it stops', async () => {
    const { sheetOf } = spyOnSheets()
    const root = picture()
    const stop = scopeViewStyles(root)
    stop()
    const style = document.createElement('style')
    style.textContent = 'a { x: y; }'
    root.append(style)
    await flush()
    expect(texts(sheetOf(style))).toEqual([])
  })
})
