// A Markdown file with flat `key: value` frontmatter. The rules, the due items, and the mail use this form.

const value = (raw) => {
  const quoted = /^(["'])(.*)\1\s*(?:#.*)?$/.exec(raw)
  return quoted ? quoted[2] : raw.replace(/(^|\s+)#(\s.*)?$/, '').trim()
}

/** Returns `{ meta, body }`. Throws when the text has no frontmatter, a line is not `key: value`, or a key is there two times. */
export const parse = (text) => {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/.exec(text)
  if (!match) throw new Error('no frontmatter block (--- ... ---) at the start')
  const meta = {}
  for (const [index, raw] of match[1].split(/\r?\n/).entries()) {
    if (raw.trim() === '' || raw.trim().startsWith('#')) continue
    const pair = /^([A-Za-z][\w-]*):(?:\s+(.*))?$/.exec(raw.trimEnd())
    if (!pair) throw new Error(`frontmatter line ${index + 2} is not "key: value": ${raw}`)
    if (pair[1] in meta) throw new Error(`frontmatter key "${pair[1]}" is there two times`)
    meta[pair[1]] = value(pair[2] ?? '')
  }
  return { meta, body: (match[2] ?? '').trim() }
}

const cell = (raw) => {
  const text = String(raw)
    .replace(/\s*\r?\n\s*/g, ' ')
    .trim()
  return /(^|\s)#|^["']|^$/.test(text) ? `"${text.replaceAll('"', "'")}"` : text
}

/** Returns the text of a file from `meta` and `body`. */
export const format = (meta, body) =>
  `---\n${Object.entries(meta)
    .map(([key, raw]) => `${key}: ${cell(raw)}`)
    .join('\n')}\n---\n${body.trim()}\n`

/** Splits a list value: `implementer, fixer` gives two names. */
export const list = (text) =>
  String(text ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
