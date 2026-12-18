/**
 * The scopes of the CSS of the page. The workbench CSS applies to the workbench and to its islands, and not to the
 * picture of the product. The CSS of a view applies only to the picture, and not to an island of the workbench in it. Node.js loads this file with no build step:
 * it uses only erasable syntax and has no relative import.
 */

export const PICTURE_ATTRIBUTE = 'data-stage-picture'
export const WORKBENCH_ATTRIBUTE = 'data-stage-workbench'

const LIMIT = `[${PICTURE_ATTRIBUTE}] > *`

export const WORKBENCH_SCOPE = `@scope (:root, [${WORKBENCH_ATTRIBUTE}]) to (${LIMIT})`
export const VIEW_SCOPE = `@scope (${LIMIT}) to ([${WORKBENCH_ATTRIBUTE}])`

/**
 * The names (with no `@`) of the at-rules that stay outside the scope. The `@layer` statement with no block is also
 * global: see `isGlobalAtRule`.
 */
export const GLOBAL_AT_RULES: readonly string[] = [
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
]

/**
 * True for a global at-rule of the spec. `hasBlock` is false for `@layer a, b;`.
 */
export const isGlobalAtRule = (name: string, hasBlock: boolean): boolean => {
  const base = name.toLowerCase().replace(/^-[a-z]+-/, '')
  return base === 'layer' ? !hasBlock : GLOBAL_AT_RULES.includes(base)
}

interface Item {
  /**
   * The comments and the white space before the item.
   */
  readonly trivia: string
  readonly text: string
  /**
   * The text before the block, or the whole statement.
   */
  readonly prelude: string
  /**
   * The text between the braces, or undefined for a statement.
   */
  readonly body: string | undefined
}

/**
 * Returns the index after the comment, string, or escape that starts at `index`, or `index` when none starts there.
 */
const skipOpaque = (css: string, index: number): number => {
  const char = css[index]
  if (char === '\\') {
    return Math.min(index + 2, css.length)
  }
  if (char === '/' && css[index + 1] === '*') {
    const end = css.indexOf('*/', index + 2)
    return end === -1 ? css.length : end + 2
  }
  if (char === '"' || char === "'") {
    let cursor = index + 1
    while (cursor < css.length && css[cursor] !== char) {
      cursor += css[cursor] === '\\' ? 2 : 1
    }
    return Math.min(cursor + 1, css.length)
  }
  return index
}

/**
 * Returns the index of the first `{` or `;` at depth 0 of the parentheses and brackets, or the length of the text.
 */
const findStop = (css: string, from: number): number => {
  let depth = 0
  let index = from
  while (index < css.length) {
    const next = skipOpaque(css, index)
    if (next !== index) {
      index = next
      continue
    }
    const char = css[index]
    if (char === '(' || char === '[') {
      depth += 1
    } else if (char === ')' || char === ']') {
      depth = Math.max(0, depth - 1)
    } else if (depth === 0 && (char === '{' || char === ';')) {
      return index
    }
    index += 1
  }
  return css.length
}

/**
 * Returns the index of the `}` that closes the block that opens at `open`, or the length of the text.
 */
const findClose = (css: string, open: number): number => {
  let depth = 0
  let index = open
  while (index < css.length) {
    const next = skipOpaque(css, index)
    if (next !== index) {
      index = next
      continue
    }
    const char = css[index]
    if (char === '{') {
      depth += 1
    } else if (char === '}') {
      depth -= 1
      if (depth === 0) {
        return index
      }
    }
    index += 1
  }
  return css.length
}

/**
 * Returns the index of the first character that is not white space or a comment.
 */
const skipTrivia = (css: string, from: number): number => {
  let index = from
  while (index < css.length) {
    if (/\s/.test(css[index] ?? '')) {
      index += 1
    } else if (css[index] === '/' && css[index + 1] === '*') {
      index = skipOpaque(css, index)
    } else {
      break
    }
  }
  return index
}

const split = (css: string): { items: Item[]; tail: string } => {
  const items: Item[] = []
  let index = 0
  for (;;) {
    const start = skipTrivia(css, index)
    if (start >= css.length) {
      return { items, tail: css.slice(index) }
    }
    const stop = findStop(css, start)
    const trivia = css.slice(index, start)
    if (css[stop] === '{') {
      const close = findClose(css, stop)
      items.push({
        trivia,
        text: css.slice(start, close + 1),
        prelude: css.slice(start, stop),
        body: css.slice(stop + 1, close),
      })
      index = Math.min(close + 1, css.length)
    } else {
      const end = Math.min(stop + 1, css.length)
      items.push({ trivia, text: css.slice(start, end), prelude: css.slice(start, stop), body: undefined })
      index = end
    }
  }
}

/**
 * Splits a selector list at the commas of the top level.
 */
const splitList = (list: string): string[] => {
  const parts: string[] = []
  let depth = 0
  let from = 0
  let index = 0
  while (index < list.length) {
    const next = skipOpaque(list, index)
    if (next !== index) {
      index = next
      continue
    }
    const char = list[index]
    if (char === '(' || char === '[') {
      depth += 1
    } else if (char === ')' || char === ']') {
      depth = Math.max(0, depth - 1)
    } else if (char === ',' && depth === 0) {
      parts.push(list.slice(from, index))
      from = index + 1
    }
    index += 1
  }
  parts.push(list.slice(from))
  return parts
}

const rewriteRoot = (prelude: string): string =>
  splitList(prelude)
    .map((selector) => {
      const trimmed = selector.trim()
      if (trimmed === ':root' || trimmed === 'html') {
        return selector.replace(trimmed, `${trimmed}:scope`)
      }
      return selector
    })
    .join(',')

const atName = (prelude: string): string | undefined => /^@([\w-]+)/.exec(prelude)?.[1]

const CONDITIONAL = new Set(['media', 'supports', 'container'])

/**
 * Rewrites the root selectors of the style rules in a body, also in the conditional at-rules of that body.
 */
const rewriteBody = (body: string): string => {
  const { items, tail } = split(body)
  return (
    items
      .map((item) => {
        const name = atName(item.prelude.trim())
        if (item.body === undefined) {
          return item.trivia + item.text
        }
        if (name === undefined) {
          return `${item.trivia}${rewriteRoot(item.prelude)}{${item.body}}`
        }
        if (CONDITIONAL.has(name.toLowerCase())) {
          return `${item.trivia}${item.prelude}{${rewriteBody(item.body)}}`
        }
        return item.trivia + item.text
      })
      .join('') + tail
  )
}

/**
 * Puts the style rules of the CSS in the scope. Each global at-rule stays in its place. A run of the other items goes
 * in one block of the scope. The body of an `@layer` block gets the same treatment. A block of the same scope stays as
 * it is, so a second call returns the first result. With `rootRewrite`, each selector `:root` becomes `:root:scope`
 * and each selector `html` becomes `html:scope`.
 */
export const scopeCssText = (css: string, scope: string, rootRewrite = false): string => {
  const { items, tail } = split(css)
  let out = ''
  let run: string | undefined
  const flush = () => {
    if (run !== undefined) {
      out += `${scope} {${run}\n}`
      run = undefined
    }
  }
  for (const item of items) {
    const prelude = item.prelude.trim()
    const name = atName(prelude)
    const hasBlock = item.body !== undefined
    if (name !== undefined && isGlobalAtRule(name, hasBlock)) {
      flush()
      out += item.trivia + item.text
    } else if (name?.toLowerCase() === 'layer' && item.body !== undefined) {
      flush()
      out += `${item.trivia}${item.prelude}{${scopeCssText(item.body, scope, rootRewrite)}}`
    } else if (prelude === scope) {
      flush()
      out += item.trivia + item.text
    } else {
      let text = item.text
      if (rootRewrite && item.body !== undefined) {
        text =
          name === undefined ? `${rewriteRoot(item.prelude)}{${item.body}}`
          : CONDITIONAL.has(name.toLowerCase()) ? `${item.prelude}{${rewriteBody(item.body)}}`
          : item.text
      }
      if (run === undefined) {
        out += item.trivia
        run = `\n${text}`
      } else {
        run += item.trivia + text
      }
    }
  }
  flush()
  return out + tail
}

export interface RuleList {
  readonly cssRules: ArrayLike<{ readonly cssText: string; readonly cssRules?: ArrayLike<unknown> }>
  deleteRule(index: number): void
  insertRule(rule: string, index: number): number
}

const AT_RULE = /^@([-\w]+)/

/**
 * Wraps each rule of the sheet in the scope. A global at-rule and a rule with the scope stay. The rules of an `@layer`
 * block get the scope in their layer. A rule that the browser refuses stays out, with one warning.
 */
export const scopeSheet = (sheet: RuleList, scope: string): void => {
  for (let index = sheet.cssRules.length - 1; index >= 0; index -= 1) {
    const rule = sheet.cssRules[index]
    const text = rule.cssText
    if (text.startsWith(scope)) {
      continue
    }
    const name = AT_RULE.exec(text)?.[1]
    if (name !== undefined) {
      if (name.toLowerCase() === 'layer' && rule.cssRules !== undefined) {
        scopeSheet(rule as unknown as RuleList, scope)
        continue
      }
      if (isGlobalAtRule(name, rule.cssRules !== undefined)) {
        continue
      }
    }
    sheet.deleteRule(index)
    try {
      sheet.insertRule(`${scope} { ${text} }`, index)
    } catch {
      console.warn(`The stage dropped a rule of a view that the browser refuses: ${text.slice(0, 80)}`)
    }
  }
}

const done = new WeakSet<object>()

const scopeStyle = (style: HTMLStyleElement): void => {
  const sheet = style.sheet
  if (sheet === null || done.has(sheet)) {
    return
  }
  done.add(sheet)
  scopeSheet(sheet, VIEW_SCOPE)
}

const scopeTree = (node: Node): void => {
  if (node instanceof HTMLStyleElement) {
    scopeStyle(node)
  } else if (node instanceof Element) {
    node.querySelectorAll('style').forEach(scopeStyle)
  }
}

/**
 * Scopes each style element in the picture now and after each change. Returns the stop function.
 */
export const scopeViewStyles = (picture: HTMLElement): (() => void) => {
  picture.querySelectorAll('style').forEach(scopeStyle)
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const target = record.target instanceof Element ? record.target : record.target.parentElement
      const owner = target?.closest('style')
      if (owner) {
        scopeStyle(owner)
      }
      record.addedNodes.forEach(scopeTree)
    }
  })
  observer.observe(picture, { childList: true, characterData: true, subtree: true })
  return () => {
    observer.disconnect()
  }
}
