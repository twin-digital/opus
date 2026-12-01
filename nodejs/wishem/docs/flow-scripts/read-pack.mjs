// Usage: node read-pack.mjs <change> [--task <n>] [--base <ref>]
// Prints the reads of one task of an OpenSpec change, at most 40 KB. See docs/flow/scripts.md.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fit, isError } from './read-limit.mjs'

const USAGE = 'usage: node read-pack.mjs <change> [--task <n>] [--base <ref>]'
const CAP = /[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+/g

const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

const toLines = (text) => {
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  return lines
}

// The headings of a file, with no heading inside a code fence or an HTML comment.
const parseHeadings = (lines) => {
  const found = []
  let fence
  let comment = false
  lines.forEach((line, index) => {
    const mark = /^\s*(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (mark && mark[1][0] === fence.char && mark[1].length >= fence.length && mark[2].trim() === '')
        fence = undefined
      return
    }
    if (comment) {
      comment = !line.includes('-->')
      return
    }
    if (mark && !(mark[1][0] === '`' && mark[2].includes('`'))) {
      fence = { char: mark[1][0], length: mark[1].length }
      return
    }
    if (line.includes('<!--') && !line.slice(line.indexOf('<!--')).includes('-->')) comment = true
    const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line)
    if (match) found.push({ level: match[1].length, text: match[2], line: index + 1 })
  })
  return found
}

const parseArgs = (argv) => {
  const options = { base: 'origin/main' }
  const positional = []
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--task' || argv[i] === '--base') {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) return undefined
      options[argv[i] === '--task' ? 'task' : 'base'] = value
      i += 1
    } else if (argv[i].startsWith('--')) return undefined
    else positional.push(argv[i])
  }
  return positional.length === 1 ? { ...options, change: positional[0] } : undefined
}

const findChange = (root, change) => {
  const changes = join(root, 'openspec', 'changes')
  if (change !== 'archive' && existsSync(join(changes, change)) && statSync(join(changes, change)).isDirectory()) {
    return `openspec/changes/${change}`
  }
  const archive = join(changes, 'archive')
  if (!existsSync(archive)) return undefined
  const names = readdirSync(archive)
    .filter((name) => name === change || name.endsWith(`-${change}`))
    .toSorted()
  return names.length === 0 ? undefined : `openspec/changes/archive/${names.at(-1)}`
}

// Splits at `,` and `;` outside of parentheses, double quotes, and backticks.
const splitTop = (text) => {
  const pieces = []
  let current = ''
  let depth = 0
  let quote = false
  let tick = false
  for (const char of text) {
    if (char === '`' && !quote) tick = !tick
    else if (char === '"' && !tick) quote = !quote
    else if (!quote && !tick) {
      if (char === '(') depth += 1
      else if (char === ')') depth = Math.max(0, depth - 1)
      else if (depth === 0 && (char === ',' || char === ';')) {
        pieces.push(current.trim())
        current = ''
        continue
      }
    }
    current += char
  }
  pieces.push(current.trim())
  return pieces.filter((piece) => piece !== '')
}

// `top` is the text outside parentheses and double quotes, with no backticks.
const scan = (piece) => {
  let top = ''
  const quotedTop = []
  let depth = 0
  let quote = false
  let tick = false
  let name = ''
  for (const char of piece) {
    if (quote) {
      if (char === '"') {
        quote = false
        if (depth === 0) quotedTop.push(name)
      } else name += char
    } else if (char === '"' && !tick) {
      quote = true
      name = ''
    } else if (char === '`') tick = !tick
    else if (char === '(' && !tick) depth += 1
    else if (char === ')' && !tick) depth = Math.max(0, depth - 1)
    else if (depth === 0) top += char
  }
  return { top, quotedTop }
}

// The text of each top-level parenthesis group.
const groups = (piece) => {
  const found = []
  let depth = 0
  let quote = false
  let tick = false
  let current = ''
  for (const char of piece) {
    if (char === '"' && !tick) quote = !quote
    else if (char === '`' && !quote) tick = !tick
    if (!quote && !tick && char === '(') {
      depth += 1
      if (depth === 1) continue
    } else if (!quote && !tick && char === ')' && depth > 0) {
      depth -= 1
      if (depth === 0) {
        found.push(current.trim())
        current = ''
        continue
      }
    }
    if (depth > 0) current += char
  }
  return found
}

const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }

// A qualifier of a spec reference: a known one selects, an unknown one is `unapplied`.
const specQualifier = (group) => {
  const from = /^from\s+"([^"]+)"$/i.exec(group)
  if (from) return { from: from[1] }
  const first = /^the first (\d+|one|two|three|four|five|six|seven|eight|nine|ten) requirements?$/i.exec(group)
  if (first) return { first: NUMBERS[first[1].toLowerCase()] ?? Number(first[1]) }
  if (/^the last requirement$/i.test(group)) return { last: true }
  if (/^(all\b|the deltas?$)/i.test(group)) return {}
  if (/^(?:(?:scenarios?|requirements?)\s+)?"[^"]*"(?:\s*(?:,|and|or)\s*"[^"]*")*$/i.test(group)) {
    return { names: [...group.matchAll(/"([^"]*)"/g)].map((match) => match[1]) }
  }
  return { unapplied: group }
}

// The text of a spec piece, outside quotes and parentheses, that no rule uses.
const leftover = (top, caps) => {
  let rest = top
  for (const cap of caps) rest = rest.replaceAll(cap, ' ')
  rest = rest.replace(/\b(?:specs?|requirements?|scenarios?|and|or)\b/gi, ' ')
  rest = rest.replace(/[\s,;.:]+/g, ' ').trim()
  return rest === '' ? undefined : rest
}

// The text of a design piece that is no name, as a qualifier that the script does not apply.
const designQualifier = (top, parens) => {
  const rest = top
    .replace(/\bD\d+[a-z]?\b/g, '')
    .replace(/\bof this file\b/g, '')
    .replace(/\btest guide\b/gi, '')
    .trim()
  const plain = /^[\s,;.]*(?:\b(?:and|or)\b[\s,;.]*)*$/i.test(rest) ? '' : rest
  const all = [plain, ...parens.filter((group) => !/^all\b/i.test(group))].filter((text) => text !== '')
  return all.length > 0 ? all.join('; ') : undefined
}

/**
 * Parses a `Read:` line into references. A reference is one of:
 * `{ kind: 'design' | 'tasks', name, unapplied }`, `{ kind: 'spec', caps, names, from, first, last, unapplied }`,
 * `{ kind: 'skip' | 'unplaced', text }`.
 */
export const parseRead = (body) => {
  const refs = []
  let mode = 'design'
  let lastCaps = []
  for (const piece of splitTop(body)) {
    let rest = piece
    if (/^design-record\.md\b/.test(rest)) {
      mode = 'record'
      refs.push({ kind: 'skip', text: piece })
      continue
    }
    const prefix = /^design\.md\b\s*/.exec(rest)
    const specPrefix = /^specs?\b\s*/i.exec(rest)
    if (prefix) {
      mode = 'design'
      rest = rest.slice(prefix[0].length)
    } else if (specPrefix) {
      mode = 'spec'
      rest = rest.slice(specPrefix[0].length)
    }
    const { top, quotedTop } = scan(rest)
    const parens = groups(rest)
    const caps = top.match(CAP) ?? []
    const specRef = (useCaps) => {
      const ref = { kind: 'spec', caps: useCaps, names: [...quotedTop], unapplied: [], extra: leftover(top, useCaps) }
      for (const group of parens) {
        const { names, unapplied, ...select } = specQualifier(group)
        if (names) ref.names.push(...names)
        if (unapplied) ref.unapplied.push(unapplied)
        Object.assign(ref, select)
      }
      return ref
    }
    if (caps.length > 0) {
      mode = 'spec'
      lastCaps = caps
      refs.push(specRef(caps))
    } else if (/\btest guide\b/i.test(top)) {
      refs.push({ kind: 'design', name: 'The test guide', unapplied: designQualifier(top, parens) })
    } else if (mode === 'record') {
      refs.push({ kind: 'skip', text: piece })
    } else if (mode === 'spec') {
      if (lastCaps.length > 0 && (quotedTop.length > 0 || parens.length > 0)) refs.push(specRef(lastCaps))
      else refs.push({ kind: 'unplaced', text: piece })
    } else {
      const names = [...(top.match(/\bD\d+[a-z]?\b/g) ?? []), ...quotedTop]
      const kind = /\bof this file\b/.test(top) ? 'tasks' : 'design'
      if (names.length === 0) refs.push({ kind: 'unplaced', text: piece })
      const unapplied = designQualifier(top, parens)
      for (const name of names) refs.push({ kind, name, unapplied })
    }
  }
  return refs
}

// The `Read:` text of a task body: each `Read:` line with its continuation lines.
const readTexts = (body) => {
  const texts = []
  const head = /^\s*(?:[-*+]\s+)?(?:\*\*|__)?read(?:\*\*|__)?:(?:\*\*|__)?\s*(.*)$/i
  const stop = /^\s*$|^\s*(?:[-*+]|\d+[.)])\s|^#{1,6}\s/
  for (let i = 0; i < body.length; i += 1) {
    const match = head.exec(body[i])
    if (!match) continue
    let text = match[1].trim()
    while (i + 1 < body.length && !stop.test(body[i + 1]) && !head.test(body[i + 1])) {
      i += 1
      text += ` ${body[i].trim()}`
    }
    texts.push(text)
  }
  return texts
}

const capStat = (lines) => {
  if (lines.length <= 61) return lines
  return [...lines.slice(0, 60), `... and ${lines.length - 61} more files`, lines.at(-1)]
}

const diffStat = (root, base) => {
  let mergeBase
  try {
    mergeBase = git(root, ['merge-base', base, 'HEAD']).trim()
  } catch {
    return { label: `diff stat against ${base}`, lines: ['(not available)'], error: `NOT FOUND: base ref ${base}` }
  }
  const lines = toLines(git(root, ['diff', '--stat', mergeBase]))
  return {
    label: `diff stat against ${mergeBase.slice(0, 8)} (merge base with ${base})`,
    lines: lines.length > 0 ? capStat(lines) : ['(no changes)'],
  }
}

/** Returns `{ output, code }`. */
export const readPack = (argv, { cwd = process.cwd() } = {}) => {
  const options = parseArgs(argv)
  if (options === undefined) return { output: USAGE, code: 2 }
  let root
  try {
    root = realpathSync(git(cwd, ['rev-parse', '--show-toplevel']).trim())
  } catch {
    return { output: 'NOT FOUND: a git repository at the working directory', code: 1 }
  }
  const dir = findChange(root, options.change)
  if (dir === undefined) {
    return { output: `NOT FOUND: change ${options.change} in openspec/changes/ or openspec/changes/archive/`, code: 1 }
  }

  const items = []
  const notes = []
  const cache = new Map()
  const load = (path) => {
    if (!cache.has(path)) {
      const full = join(root, path)
      const lines = existsSync(full) && statSync(full).isFile() ? toLines(readFileSync(full, 'utf8')) : undefined
      cache.set(path, lines && { lines, headings: parseHeadings(lines) })
    }
    return cache.get(path)
  }
  const addRange = (path, from, to, tag) => items.push({ path, from, to, tag })
  const addPlain = (block) => items.push({ block })
  const trimEnd = (lines, start, end) => {
    let last = end
    while (last > start && lines[last - 1].trim() === '') last -= 1
    return last
  }
  const section = (path, file, index, tag, toEnd = false) => {
    const heading = file.headings[index]
    const next = toEnd ? undefined : file.headings.slice(index + 1).find((other) => other.level <= heading.level)
    addRange(path, heading.line, trimEnd(file.lines, heading.line, next ? next.line - 1 : file.lines.length), tag)
  }
  const whole = (path, file, tag) => {
    if (file.lines.length === 0) notes.push(`EMPTY: ${path}`)
    else addRange(path, 1, file.lines.length, tag)
  }

  // Merges the ranges of one file, so that no line prints two times.
  const blocks = () => {
    const out = []
    const done = new Set()
    for (const item of items) {
      if (item.block) {
        out.push(item.block)
        continue
      }
      if (done.has(item.path)) continue
      done.add(item.path)
      const ranges = items
        .filter((other) => other.path === item.path)
        .toSorted((a, b) => a.from - b.from || a.to - b.to)
      const merged = []
      for (const range of ranges) {
        const last = merged.at(-1)
        if (last && range.from <= last.to) {
          last.to = Math.max(last.to, range.to)
          if (!last.tags.includes(range.tag)) last.tags.push(range.tag)
        } else merged.push({ from: range.from, to: range.to, tags: [range.tag] })
      }
      const { lines } = load(item.path)
      for (const range of merged) {
        out.push({
          label: `${item.path}:${range.from}-${range.to} (${range.tags.join('; ')})`,
          first: range.from,
          lines: lines.slice(range.from - 1, range.to),
          path: item.path,
          from: range.from,
          to: range.to,
        })
      }
    }
    return out
  }

  // Prints each heading that matches `matches`. Returns false when none matches.
  const headingSections = (path, matches, tag) => {
    const file = load(path)
    const found = file ? file.headings.flatMap((heading, index) => (matches(heading) ? [index] : [])) : []
    for (const index of found) section(path, file, index, tag)
    return found.length > 0
  }
  const sameName = (name) => (heading) => heading.text === name
  const sameNameLoose = (name) => (heading) => heading.text.toLowerCase() === name.toLowerCase()
  const isD = (name) => /^D\d+[a-z]?$/.test(name)
  const designMatch = (name) =>
    isD(name) ? (heading) => new RegExp(`^${name}(\\.|:|\\s|$)`).test(heading.text) : sameName(name)
  const wholeNote = (label, unapplied) => {
    if (unapplied) notes.push(`WHOLE: ${label} (the qualifier "${unapplied}" is not applied)`)
  }

  const printRead = (ref) => {
    if (ref.kind === 'design' || ref.kind === 'tasks') {
      const base = ref.kind === 'design' ? 'design.md' : 'tasks.md'
      const file = `${dir}/${base}`
      const ok =
        headingSections(file, designMatch(ref.name), ref.name) ||
        (!isD(ref.name) && headingSections(file, sameNameLoose(ref.name), ref.name))
      const label = `${base} ${isD(ref.name) ? ref.name : `"${ref.name}"`}`
      if (!ok) notes.push(`NOT FOUND: ${label}`)
      else wholeNote(label, ref.unapplied)
    } else if (ref.kind === 'spec') {
      printSpec(ref)
    } else if (ref.kind === 'skip') {
      notes.push(`SKIPPED: ${ref.text} (read it only when the task asks a question about it)`)
    } else {
      notes.push(`NOT FOUND: the Read: line has a part that the script cannot place: ${ref.text}`)
    }
  }

  const specSources = (cap) =>
    [`${dir}/specs/${cap}/spec.md`, `openspec/specs/${cap}/spec.md`].filter((path) => load(path) !== undefined)
  const requirementOf = (file, name, loose) => {
    const same = (text) => (loose ? text.toLowerCase() === name.toLowerCase() : text === name)
    const direct = file.headings.findIndex((h) => h.text.startsWith('Requirement:') && same(h.text.slice(12).trim()))
    if (direct >= 0) return direct
    const scenario = file.headings.findIndex((h) => h.text.startsWith('Scenario:') && same(h.text.slice(9).trim()))
    if (scenario < 0) return -1
    for (let i = scenario; i >= 0; i -= 1) if (file.headings[i].text.startsWith('Requirement:')) return i
    return -1
  }
  const findRequirement = (caps, name) =>
    caps
      .flatMap((cap) => specSources(cap))
      .flatMap((path) => [false, true].map((loose) => ({ path, loose })))
      .toSorted((a, b) => Number(a.loose) - Number(b.loose))
      .map((where) => ({ ...where, index: requirementOf(load(where.path), name, where.loose) }))
      .find((where) => where.index >= 0)
  const printSpec = ({ caps, names, from, first, last, extra, unapplied }) => {
    const label = `spec ${caps.join(', ')}`
    const unplaced = unapplied.length > 0 ? unapplied.join('; ') : undefined
    if (extra) notes.push(`NOT APPLIED: ${extra}`)
    const ranged = from !== undefined || first !== undefined || last
    if (!ranged && names.length === 0) {
      for (const cap of caps) {
        const [path] = specSources(cap)
        if (path === undefined) notes.push(`NOT FOUND: spec ${cap}`)
        else whole(path, load(path), 'all')
      }
      wholeNote(label, unplaced)
      return
    }
    for (const cap of ranged ? caps : []) {
      const [path] = specSources(cap)
      if (path === undefined) {
        notes.push(`NOT FOUND: spec ${cap}`)
        continue
      }
      const file = load(path)
      if (from !== undefined) {
        const hit = findRequirement([cap], from)
        if (hit) section(hit.path, load(hit.path), hit.index, `from requirement: ${from}`, true)
        else notes.push(`NOT FOUND: spec ${cap} "${from}"`)
      }
      if (first === undefined && !last) continue
      const all = file.headings.flatMap((h, index) => (h.text.startsWith('Requirement:') ? [index] : []))
      if (first !== undefined && all.length < first)
        notes.push(`NOT FOUND: spec ${cap} has ${all.length} requirements, not ${first}`)
      if (all.length === 0) notes.push(`NOT FOUND: spec ${cap} has no requirement`)
      if (first !== undefined)
        for (const index of all.slice(0, first)) section(path, file, index, `first ${first} requirements`)
      if (last) for (const index of all.slice(-1)) section(path, file, index, 'last requirement')
    }
    for (const name of names) {
      const hit = findRequirement(caps, name)
      if (hit) section(hit.path, load(hit.path), hit.index, `requirement: ${name}`)
      else notes.push(`NOT FOUND: spec ${caps.join(', ')} "${name}"`)
    }
    wholeNote(label, unplaced)
  }

  const tasksPath = `${dir}/tasks.md`
  if (options.task === undefined) {
    const proposal = load(`${dir}/proposal.md`)
    if (proposal) whole(`${dir}/proposal.md`, proposal, 'proposal')
    else notes.push(`NOT FOUND: ${dir}/proposal.md`)
    for (const name of ['design.md', 'tasks.md']) {
      const path = `${dir}/${name}`
      const file = load(path)
      if (!file) {
        notes.push(`NOT FOUND: ${path}`)
        continue
      }
      const width = String(file.lines.length).length
      addPlain({
        label: `${path} headings`,
        first: 1,
        plain: true,
        lines: file.headings.map((h) => `${String(h.line).padStart(width)}  ${'#'.repeat(h.level)} ${h.text}`),
        rest: () => `${path}:1-${file.lines.length}`,
      })
    }
    const specsDir = join(root, dir, 'specs')
    const specLines = []
    if (existsSync(specsDir)) {
      for (const entry of readdirSync(specsDir, { recursive: true }).toSorted()) {
        if (!entry.endsWith('spec.md')) continue
        const file = load(`${dir}/specs/${entry}`)
        const names = file.headings.filter((h) => h.text.startsWith('Requirement:')).map((h) => h.text.slice(12).trim())
        specLines.push(`${entry.replace(/\/spec\.md$/, '')}: ${names.join('; ')}`)
      }
    }
    addPlain({
      label: `${dir}/specs requirement names`,
      first: 1,
      plain: true,
      lines: specLines.length > 0 ? specLines : ['(no delta specs)'],
    })
  } else {
    const file = load(tasksPath)
    const taskHeading = file?.headings.findIndex(
      (h) =>
        h.level === 2 &&
        new RegExp(`^Task ${options.task.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(:|\\s|$)`).test(h.text),
    )
    if (file === undefined || taskHeading < 0) {
      notes.push(`NOT FOUND: task ${options.task} in ${tasksPath}`)
    } else {
      section(tasksPath, file, taskHeading, `Task ${options.task}`)
      const heading = file.headings[taskHeading]
      const next = file.headings.slice(taskHeading + 1).find((other) => other.level <= heading.level)
      const body = file.lines.slice(heading.line, next ? next.line - 1 : file.lines.length)
      const texts = readTexts(body)
      if (texts.length === 0) notes.push(`NOTE: Task ${options.task} has no Read: line`)
      for (const text of texts) {
        const refs = parseRead(text)
        if (refs.length === 0) notes.push(`NOTE: Task ${options.task} has an empty Read: line`)
        for (const ref of refs) printRead(ref)
      }
    }
  }

  const stat = diffStat(root, options.base)
  if (stat.error) notes.push(stat.error)
  const tail = { label: stat.label, first: 1, plain: true, lines: stat.lines }

  const { text, truncated, overflow } = fit(blocks(), notes, { tail })
  return {
    output: text,
    code:
      notes.some(isError) || overflow ? 1
      : truncated ? 3
      : 0,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = readPack(process.argv.slice(2))
  console.log(output)
  process.exit(code)
}
