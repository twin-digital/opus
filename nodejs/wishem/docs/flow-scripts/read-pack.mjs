// Usage: node read-pack.mjs <change> [--task <n>] [--base <ref>]
// Prints the reads of one task of an OpenSpec change in one output of at most 40 KB:
// the section of the task, the diff stat, and each design section and each spec requirement that its `Read:` line names.
// Without --task it prints the proposal, the headings of design.md and tasks.md, the requirement names, and the diff stat.
// A name that it cannot resolve gives one `NOT FOUND:` line and exit 1 at the end. A cut output gives exit 3.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fit } from './read-limit.mjs'

const USAGE = 'usage: node read-pack.mjs <change> [--task <n>] [--base <ref>]'
const CAP = /[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+/g

const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

const toLines = (text) => {
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  return lines
}

// The headings of a file, with no heading inside a code fence.
const parseHeadings = (lines) => {
  const found = []
  let fence = false
  lines.forEach((line, index) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    const match = fence ? null : /^(#{1,6})\s+(.+?)\s*$/.exec(line)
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
  const quotedAll = []
  let depth = 0
  let quote = false
  let tick = false
  let name = ''
  for (const char of piece) {
    if (quote) {
      if (char === '"') {
        quote = false
        quotedAll.push(name)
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
  return { top, quotedTop, quotedAll }
}

/**
 * Parses a `Read:` line into references. A reference is one of:
 * `{ kind: 'design' | 'tasks', name }`, `{ kind: 'spec', caps, names }`, `{ kind: 'skip' | 'unplaced', text }`.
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
    const { top, quotedTop, quotedAll } = scan(rest)
    const caps = top.match(CAP) ?? []
    if (caps.length > 0) {
      mode = 'spec'
      lastCaps = caps
      refs.push({ kind: 'spec', caps, names: quotedAll })
    } else if (/\btest guide\b/i.test(top)) {
      refs.push({ kind: 'design', name: 'The test guide' })
    } else if (mode === 'record') {
      refs.push({ kind: 'skip', text: piece })
    } else if (mode === 'spec') {
      if (lastCaps.length > 0 && quotedAll.length > 0) refs.push({ kind: 'spec', caps: lastCaps, names: quotedAll })
      else refs.push({ kind: 'unplaced', text: piece })
    } else {
      const names = [...(top.match(/\bD\d+[a-z]?\b/g) ?? []), ...quotedTop]
      const kind = /\bof this file\b/.test(top) ? 'tasks' : 'design'
      if (names.length === 0) refs.push({ kind: 'unplaced', text: piece })
      for (const name of names) refs.push({ kind, name })
    }
  }
  return refs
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

  const blocks = []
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
  const add = (block) => {
    if (!blocks.some((other) => other.label === block.label)) blocks.push(block)
  }
  const trimEnd = (lines, start, end) => {
    let last = end
    while (last > start && lines[last - 1].trim() === '') last -= 1
    return last
  }
  const section = (path, file, index, tag) => {
    const heading = file.headings[index]
    const next = file.headings.slice(index + 1).find((other) => other.level <= heading.level)
    const end = trimEnd(file.lines, heading.line, next ? next.line - 1 : file.lines.length)
    add({
      label: `${path}:${heading.line}-${end} (${tag})`,
      first: heading.line,
      lines: file.lines.slice(heading.line - 1, end),
    })
  }
  const whole = (path, file, tag) => {
    add({ label: `${path}:1-${file.lines.length}${tag ? ` (${tag})` : ''}`, first: 1, lines: file.lines })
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
  const designMatch = (name) =>
    /^D\d+[a-z]?$/.test(name) ? (heading) => new RegExp(`^${name}(\\.|:|\\s|$)`).test(heading.text) : sameName(name)

  const printRead = (ref) => {
    if (ref.kind === 'design' || ref.kind === 'tasks') {
      const file = ref.kind === 'design' ? `${dir}/design.md` : `${dir}/tasks.md`
      const base = ref.kind === 'design' ? 'design.md' : 'tasks.md'
      const ok =
        headingSections(file, designMatch(ref.name), ref.name) ||
        (!/^D\d+[a-z]?$/.test(ref.name) && headingSections(file, sameNameLoose(ref.name), ref.name))
      if (!ok) notes.push(`NOT FOUND: ${base} ${/^D\d+[a-z]?$/.test(ref.name) ? ref.name : `"${ref.name}"`}`)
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
  const printSpec = ({ caps, names }) => {
    if (names.length === 0) {
      for (const cap of caps) {
        const [path] = specSources(cap)
        if (path === undefined) notes.push(`NOT FOUND: spec ${cap}`)
        else whole(path, load(path), 'all')
      }
      return
    }
    for (const name of names) {
      const hit = caps
        .flatMap((cap) => specSources(cap))
        .flatMap((path) => [false, true].map((loose) => ({ path, loose })))
        .sort((a, b) => Number(a.loose) - Number(b.loose))
        .map((where) => ({ ...where, index: requirementOf(load(where.path), name, where.loose) }))
        .find((where) => where.index >= 0)
      if (hit) section(hit.path, load(hit.path), hit.index, `requirement: ${name}`)
      else notes.push(`NOT FOUND: spec ${caps.join(', ')} "${name}"`)
    }
  }

  const tasksPath = `${dir}/tasks.md`
  if (options.task === undefined) {
    const proposal = load(`${dir}/proposal.md`)
    if (proposal) whole(`${dir}/proposal.md`, proposal, 'proposal')
    else notes.push(`NOT FOUND: ${dir}/proposal.md`)
    for (const name of ['design.md', 'tasks.md']) {
      const file = load(`${dir}/${name}`)
      if (!file) {
        notes.push(`NOT FOUND: ${dir}/${name}`)
        continue
      }
      const width = String(file.lines.length).length
      add({
        label: `${dir}/${name} headings`,
        first: 1,
        plain: true,
        lines: file.headings.map((h) => `${String(h.line).padStart(width)}  ${'#'.repeat(h.level)} ${h.text}`),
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
    add({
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
      const readLine = body.find((line) => /^Read:/.test(line))
      if (readLine === undefined) notes.push(`NOTE: Task ${options.task} has no Read: line`)
      else for (const ref of parseRead(readLine.slice('Read:'.length))) printRead(ref)
    }
  }

  const stat = diffStat(root, options.base)
  if (stat.error) notes.push(stat.error)
  blocks.splice(Math.min(1, blocks.length), 0, { label: stat.label, first: 1, plain: true, lines: stat.lines })

  const { text, truncated } = fit(blocks, notes)
  const code =
    notes.some((note) => note.startsWith('NOT FOUND:')) ? 1
    : truncated ? 3
    : 0
  return { output: text, code }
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
    lines: lines.length > 0 ? lines : ['(no changes)'],
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = readPack(process.argv.slice(2))
  console.log(output)
  process.exit(code)
}
