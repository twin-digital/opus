export const SESSION_ERRORS_ROUTE = '/@wishem/session/errors'

const SELECTOR = '[role="alert"], [data-shown-error]'
const MAX_TEXT = 500

export interface ShownErrorsOptions {
  root: Element
  post: (text: string) => Promise<void>
  /**
   * Default: `console.warn`.
   */
  warn?: (message: string) => void
}

/**
 * Posts one text to the route of the shown errors. Throws when the route does not answer 2xx.
 */
export const reportShownError = async (text: string): Promise<void> => {
  const response = await fetch(SESSION_ERRORS_ROUTE, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  if (!response.ok) {
    throw new Error(`the route answered ${String(response.status)}`)
  }
}

const textOf = (element: Element): string => element.textContent.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)

const elementOf = (node: Node): Element | null => (node.nodeType === 1 ? (node as Element) : node.parentElement)

/**
 * Reports each element with the role `alert` or the attribute `data-shown-error` that shows a text, with `post`.
 * An element reports one text one time. The text is at most 500 characters, with single white space.
 * A failed post writes one warning and is not tried again. Gives the function that stops the observer.
 */
export const watchShownErrors = ({ root, post, warn = console.warn }: ShownErrorsOptions): (() => void) => {
  const reported = new WeakMap<Element, string>()
  let warned = false

  const fail = (error: unknown) => {
    if (!warned) {
      warned = true
      warn(`The page cannot report a shown error (${error instanceof Error ? error.message : String(error)}).`)
    }
  }
  const report = (element: Element) => {
    const text = textOf(element)
    if (text === '' || reported.get(element) === text) {
      return
    }
    reported.set(element, text)
    try {
      post(text).catch(fail)
    } catch (error) {
      fail(error)
    }
  }
  const outermost = (element: Element): Element => {
    let top = element
    for (let up = top.parentElement?.closest(SELECTOR); up; up = up.parentElement?.closest(SELECTOR)) {
      top = up
    }
    return top
  }
  const candidates = (records: readonly MutationRecord[]): Set<Element> => {
    const found = new Set<Element>()
    const add = (node: Node) => {
      const element = elementOf(node)
      const own = element?.closest(SELECTOR)
      if (own) {
        found.add(outermost(own))
      }
      if (node.nodeType === 1) {
        ;(node as Element).querySelectorAll(SELECTOR).forEach((inner) => found.add(outermost(inner)))
      }
    }
    for (const record of records) {
      add(record.target)
      record.addedNodes.forEach(add)
    }
    return found
  }

  const observer = new MutationObserver((records) => {
    candidates(records).forEach(report)
  })
  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['role', 'data-shown-error'],
  })
  root.querySelectorAll(SELECTOR).forEach(report)
  return () => {
    observer.disconnect()
  }
}
