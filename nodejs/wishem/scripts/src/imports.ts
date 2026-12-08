import { packageNameOf } from './package-name.js'

type Token = { kind: 'word' | 'punct'; text: string } | { kind: 'string'; text: string }

const WORD_START = /[\p{ID_Start}$_]/u
const WORD_PART = /[\p{ID_Continue}$_‌‍]/u
const REGEX_AFTER_WORD = new Set([
  'return',
  'typeof',
  'instanceof',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'throw',
  'case',
  'do',
  'else',
  'yield',
  'await',
])

/**
 * Splits code into words, punctuators, and string literals. Comments, templates, and regular expressions give no token.
 */
const tokenize = (code: string): Token[] => {
  const tokens: Token[] = []
  // `'}'` closes a block, `'${'` closes a template substitution.
  const braces: ('}' | '${')[] = []
  let i = 0

  const readTemplate = () => {
    // `i` is after the opening backtick or after the closing brace of a substitution.
    while (i < code.length) {
      const char = code[i]
      if (char === '\\') {
        i += 2
      } else if (char === '`') {
        i += 1
        tokens.push({ kind: 'punct', text: '`' })
        return
      } else if (char === '$' && code[i + 1] === '{') {
        i += 2
        braces.push('${')
        tokens.push({ kind: 'punct', text: '${' })
        return
      } else {
        i += 1
      }
    }
  }

  const regexAllowed = (): boolean => {
    const last = tokens.at(-1)
    if (last === undefined) {
      return true
    }
    if (last.kind === 'string') {
      return false
    }
    if (last.kind === 'word') {
      return REGEX_AFTER_WORD.has(last.text)
    }
    return ![')', ']', '}', '`'].includes(last.text)
  }

  while (i < code.length) {
    const char = code[i]
    const next = code[i + 1]
    if (/\s/u.test(char)) {
      i += 1
    } else if (char === '/' && next === '/') {
      while (i < code.length && code[i] !== '\n') {
        i += 1
      }
    } else if (char === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2)
      i = end === -1 ? code.length : end + 2
    } else if (char === "'" || char === '"') {
      let text = ''
      i += 1
      while (i < code.length && code[i] !== char && code[i] !== '\n') {
        if (code[i] === '\\') {
          text += code[i + 1] ?? ''
          i += 2
        } else {
          text += code[i]
          i += 1
        }
      }
      i += 1
      tokens.push({ kind: 'string', text })
    } else if (char === '`') {
      i += 1
      readTemplate()
    } else if (char === '/' && regexAllowed()) {
      let inClass = false
      i += 1
      while (i < code.length && code[i] !== '\n' && (inClass || code[i] !== '/')) {
        if (code[i] === '\\') {
          i += 1
        } else if (code[i] === '[') {
          inClass = true
        } else if (code[i] === ']') {
          inClass = false
        }
        i += 1
      }
      i += 1
      while (i < code.length && WORD_PART.test(code[i])) {
        i += 1
      }
      tokens.push({ kind: 'punct', text: '/re/' })
    } else if (WORD_START.test(char)) {
      const start = i
      while (i < code.length && WORD_PART.test(code[i])) {
        i += 1
      }
      tokens.push({ kind: 'word', text: code.slice(start, i) })
    } else if (/[0-9]/u.test(char)) {
      while (i < code.length && /[\p{ID_Continue}.]/u.test(code[i])) {
        i += 1
      }
      tokens.push({ kind: 'punct', text: '0' })
    } else {
      i += 1
      if (char === '{') {
        braces.push('}')
      }
      if (char === '}') {
        if (braces.pop() === '${') {
          readTemplate()
          continue
        }
      }
      tokens.push({ kind: 'punct', text: char })
    }
  }
  return tokens
}

// Tokens that can stand between `import` or `export` and `from` in a clause.
const CLAUSE_PUNCT = new Set(['{', '}', ',', '*'])
const CLAUSE_STOP = new Set([
  'const',
  'let',
  'var',
  'function',
  'class',
  'default',
  'async',
  'enum',
  'interface',
  'namespace',
  'abstract',
  'declare',
  'module',
  'global',
  'import',
  'export',
])

const isBare = (specifier: string): boolean =>
  specifier !== '' && !specifier.includes(':') && !/^[./#]/u.test(specifier)

/**
 * Gives the sorted package names that the code imports: static imports, re-exports,
 * `import '<x>'`, and `import('<literal>')`. Comments, strings that are not a specifier,
 * relative and absolute paths, specifiers with `:`, and `#` imports give no name.
 */
export const packageImports = (code: string): string[] => {
  const tokens = tokenize(code)
  const names = new Set<string>()
  const add = (specifier: string) => {
    if (isBare(specifier)) {
      names.add(packageNameOf(specifier))
    }
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    const previous = index > 0 ? tokens[index - 1] : undefined
    if (token.kind !== 'word' || (token.text !== 'import' && token.text !== 'export')) {
      continue
    }
    if (previous?.kind === 'punct' && previous.text === '.') {
      continue
    }
    const following = tokens.at(index + 1)
    if (token.text === 'import' && following?.kind === 'string') {
      add(following.text)
      continue
    }
    if (token.text === 'import' && following?.kind === 'punct' && following.text === '(') {
      const argument = tokens.at(index + 2)
      const after = tokens.at(index + 3)
      if (argument?.kind === 'string' && after?.kind === 'punct' && (after.text === ')' || after.text === ',')) {
        add(argument.text)
      }
      continue
    }
    for (let at = index + 1; at < tokens.length; at += 1) {
      const clause = tokens[at]
      if (clause.kind === 'word' && clause.text === 'from') {
        const source = tokens.at(at + 1)
        if (source?.kind === 'string') {
          add(source.text)
        }
        break
      }
      if (clause.kind === 'word' && CLAUSE_STOP.has(clause.text)) {
        break
      }
      if (clause.kind === 'punct' && !CLAUSE_PUNCT.has(clause.text)) {
        break
      }
    }
  }
  return [...names].sort()
}
