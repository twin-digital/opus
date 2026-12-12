// Shell words: split a command line into simple commands and strip the wrappers of a command.

const WRAPPERS = new Set([
  'if',
  'then',
  'else',
  'elif',
  'do',
  'while',
  'until',
  '!',
  '{',
  'command',
  'exec',
  'env',
  'sudo',
  'nohup',
  'time',
  'timeout',
  'xargs',
  'setsid',
])
const VALUE_OPTIONS = {
  sudo: new Set(['-u', '-g', '-C']),
  timeout: new Set(['-s', '-k']),
  env: new Set(['-u', '-C']),
  xargs: new Set(['-I', '-n', '-P', '-L', '-d']),
}
const HEREDOC = /^<<(-?)\s*(?:'([^']*)'|"([^"]*)"|([^\s;|&()<>]+))/

/** Returns the index after the bodies of the heredocs, from the start of the next line. */
const skipBodies = (text, from, pending) => {
  let i = from
  for (const { delimiter, dash } of pending) {
    while (i < text.length) {
      let end = text.indexOf('\n', i)
      if (end < 0) end = text.length
      const line = dash ? text.slice(i, end).replace(/^\t+/, '') : text.slice(i, end)
      i = end + 1
      if (line === delimiter) break
    }
  }
  return i
}

/** Returns the index of the character that closes a substitution, outside quotes and heredoc bodies. */
const findEnd = (text, start, close) => {
  let depth = 1
  let end = start
  let double = false
  const heredocs = []
  for (; end < text.length; end++) {
    const c = text[end]
    if (c === '\\') {
      end++
      continue
    }
    if (double) {
      if (c === '"') double = false
      else if (c === '$' && text[end + 1] === '(') end = findEnd(text, end + 2, ')')
      continue
    }
    if (c === '"') {
      double = true
      continue
    }
    if (c === "'") {
      const q = text.indexOf("'", end + 1)
      end = q < 0 ? text.length : q
      continue
    }
    if (c === '\n' && heredocs.length) {
      end = skipBodies(text, end + 1, heredocs.splice(0)) - 1
      continue
    }
    if (c === '<' && text[end + 1] === '<' && text[end + 2] !== '<' && text[end - 1] !== '<') {
      const match = HEREDOC.exec(text.slice(end))
      if (match) {
        heredocs.push({ delimiter: match[2] ?? match[3] ?? match[4], dash: match[1] === '-' })
        end += match[0].length - 1
        continue
      }
    }
    if (close === ')' && c === '(') depth++
    if (c === close && --depth === 0) break
  }
  return end
}

/** Returns the last part of a path. */
export const base = (word) => word.split('/').pop()

/**
 * Splits a command line into simple commands (lists of words). Quotes are removed,
 * a substitution gives its own commands, and a heredoc body gives no command.
 */
export const split = (text) => {
  const commands = []
  let words = []
  let word = null
  let pending = []
  let quoted = false
  const endWord = () => {
    if (word !== null) words.push(word)
    word = null
  }
  const endCommand = () => {
    endWord()
    if (words.length) commands.push(words)
    words = []
  }
  const substitution = (start, close) => {
    const end = findEnd(text, start, close)
    commands.push(...split(text.slice(start, end)))
    word = `${word ?? ''}$`
    return end
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\\') {
      i++
      if (text[i] !== '\n') word = (word ?? '') + (text[i] ?? '')
    } else if (c === '$' && text[i + 1] === '(') i = substitution(i + 2, ')')
    else if (c === '`') i = substitution(i + 1, '`')
    else if (c === '"') {
      quoted = !quoted
      word ??= ''
    } else if (quoted) word += c
    else if (c === "'") {
      const end = text.indexOf("'", i + 1)
      word = (word ?? '') + text.slice(i + 1, end < 0 ? undefined : end)
      i = end < 0 ? text.length : end
    } else if (c === '<' && text[i + 1] === '<' && text[i + 2] !== '<' && text[i - 1] !== '<') {
      const match = HEREDOC.exec(text.slice(i))
      if (match) {
        const delimiter = match[2] ?? match[3] ?? match[4]
        pending.push({ delimiter, dash: match[1] === '-' })
        endWord()
        words.push(`<<${delimiter}`)
        i += match[0].length - 1
      } else word = (word ?? '') + c
    } else if (c === '\n') {
      endCommand()
      if (pending.length) {
        i = skipBodies(text, i + 1, pending) - 1
        pending = []
      }
    } else if (';|&()'.includes(c)) endCommand()
    else if (/\s/.test(c)) endWord()
    else word = (word ?? '') + c
  }
  endCommand()
  return commands
}

/** Removes the assignments, keywords, and wrappers (with their options) in front of the program. */
export const strip = (words) => {
  let i = 0
  let wrapper = null
  for (; i < words.length; i++) {
    const word = words[i]
    if (WRAPPERS.has(base(word))) wrapper = base(word)
    else if (/^\w+=/.test(word)) continue
    else if (wrapper !== null && VALUE_OPTIONS[wrapper]?.has(word)) i++
    else if (wrapper !== null && /^(-|\d+[smh]?$)/.test(word)) continue
    else break
  }
  return words.slice(i)
}
