export type JsonPath = readonly (string | number)[]

export interface JsonPosition {
  line: number
  column: number
}

interface Trie {
  children: Map<string | number, Trie>
  /**
   * The number of wanted paths that end here.
   */
  ends: number
  /**
   * The indexes of the wanted paths that pass here or end here.
   */
  through: number[]
}

const STOP = -1

const newTrie = (): Trie => ({ children: new Map(), ends: 0, through: [] })

const buildTrie = (paths: readonly JsonPath[]): Trie => {
  const root = newTrie()
  paths.forEach((path, index) => {
    let node = root
    node.through.push(index)
    for (const step of path) {
      let next = node.children.get(step)
      if (next === undefined) {
        next = newTrie()
        node.children.set(step, next)
      }
      node = next
      node.through.push(index)
    }
    node.ends += 1
  })
  return root
}

/**
 * The line and the column, from 1, of an offset of a text.
 */
export const positionAt = (text: string, offset: number): JsonPosition => {
  let line = 1
  let lineStart = 0
  for (let at = text.indexOf('\n'); at !== -1 && at < offset; at = text.indexOf('\n', at + 1)) {
    line += 1
    lineStart = at + 1
  }
  return { line, column: offset - lineStart + 1 }
}

/**
 * The offset after the string that starts at `start` (the quote).
 */
const stringEnd = (text: string, start: number): number => {
  let quote = text.indexOf('"', start + 1)
  while (quote !== -1) {
    let slashes = 0
    while (text.charCodeAt(quote - 1 - slashes) === 92) {
      slashes += 1
    }
    if (slashes % 2 === 0) {
      return quote + 1
    }
    quote = text.indexOf('"', quote + 1)
  }
  return STOP
}

const isSpace = (code: number): boolean => code === 32 || code === 10 || code === 13 || code === 9

const skipSpace = (text: string, from: number): number => {
  let at = from
  while (isSpace(text.charCodeAt(at))) {
    at += 1
  }
  return at
}

/**
 * The offset after the container whose inside starts at `from`, at a depth of 1.
 */
/* istanbul ignore next -- hot loop, measured by the timing test */
const containerEnd = (text: string, from: number): number => {
  let depth = 1
  const length = text.length
  for (let at = from; at < length; at += 1) {
    const code = text.charCodeAt(at)
    if (code === 34) {
      at = text.indexOf('"', at + 1)
      if (at === -1) {
        return STOP
      }
      let slashes = 0
      while (text.charCodeAt(at - 1 - slashes) === 92) {
        slashes += 1
      }
      while (slashes % 2 === 1) {
        at = text.indexOf('"', at + 1)
        if (at === -1) {
          return STOP
        }
        slashes = 0
        while (text.charCodeAt(at - 1 - slashes) === 92) {
          slashes += 1
        }
      }
    } else if (code === 123 || code === 91) {
      depth += 1
    } else if ((code === 125 || code === 93) && --depth === 0) {
      return at + 1
    }
  }
  return STOP
}

/**
 * The offset after the value that starts at `at`.
 */
const valueEnd = (text: string, at: number): number => {
  const code = text.charCodeAt(at)
  if (code === 34) {
    return stringEnd(text, at)
  }
  if (code === 123 || code === 91) {
    return containerEnd(text, at + 1)
  }
  let end = at
  while (end < text.length) {
    const next = text.charCodeAt(end)
    if (next === 44 || next === 125 || next === 93 || isSpace(next)) {
      break
    }
    end += 1
  }
  return end > at ? end : STOP
}

const keyOf = (text: string, start: number, end: number): string => {
  const raw = text.slice(start, end)
  return raw.includes('\\') ? (JSON.parse(raw) as string) : raw.slice(1, -1)
}

/**
 * For each path: the position of the deepest value on the path, or undefined when the text has no value of the path,
 * not even the root. One pass reads only the containers that a wanted path enters. The text must be valid JSON. For
 * a key that appears twice, the first one counts.
 */
export const locateJsonPaths = (text: string, paths: readonly JsonPath[]): (JsonPosition | undefined)[] => {
  const offsets: (number | undefined)[] = paths.map(() => undefined)
  let remaining = paths.length

  /**
   * Returns the offset after the value at `at`, or STOP when no more reading is needed or possible.
   */
  const visit = (at: number, trie: Trie): number => {
    for (const index of trie.through) {
      offsets[index] = at
    }
    remaining -= trie.ends
    if (remaining === 0) {
      return STOP
    }
    const open = text[at]
    const wanted = [...trie.children.keys()].filter((key) => typeof key === (open === '{' ? 'string' : 'number'))
    if ((open !== '{' && open !== '[') || wanted.length === 0) {
      return valueEnd(text, at)
    }
    const close = open === '{' ? '}' : ']'
    const seen = new Set<string | number>()
    let cursor = skipSpace(text, at + 1)
    let index = 0
    while (text[cursor] !== close) {
      let key: string | number = index
      if (open === '{') {
        if (text[cursor] !== '"') {
          return STOP
        }
        const end = stringEnd(text, cursor)
        if (end === STOP) {
          return STOP
        }
        key = keyOf(text, cursor, end)
        cursor = skipSpace(text, end)
        if (text[cursor] !== ':') {
          return STOP
        }
        cursor = skipSpace(text, cursor + 1)
      }
      const child = seen.has(key) ? undefined : trie.children.get(key)
      let next: number
      if (child === undefined) {
        next = valueEnd(text, cursor)
      } else {
        seen.add(key)
        next = visit(cursor, child)
        if (remaining === 0) {
          return STOP
        }
      }
      if (next === STOP) {
        return STOP
      }
      cursor = skipSpace(text, next)
      index += 1
      if (child !== undefined && seen.size === wanted.length) {
        return containerEnd(text, cursor)
      }
      if (text[cursor] === ',') {
        cursor = skipSpace(text, cursor + 1)
      } else if (text[cursor] !== close) {
        return STOP
      }
    }
    return cursor + 1
  }

  const start = skipSpace(text, 0)
  if (start < text.length) {
    visit(start, buildTrie(paths))
  }
  return offsets.map((offset) => (offset === undefined ? undefined : positionAt(text, offset)))
}
