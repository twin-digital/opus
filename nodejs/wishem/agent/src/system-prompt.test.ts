import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TOOL_NAMES } from './mcp.js'
import { readSystemPrompt, SYSTEM_PROMPT_FILE } from './system-prompt.js'

let folder: string

const TELL_VERB =
  /\b(warn|tell|ask|confirm|notify|inform|alert|remind|mention|say|flag|announce|advise|heads-up|check with|let\b.*\bknow|give\b.*\bnotice|prompt|request|consult|show|report)/i
const CHANGE_TOOLS = /\b(addComponentType|addField|addComponent|removeComponent)\b/
// Existing sentences about talking to the designer; none is about live values.
const TELL_ALLOWED = ['Tell the designer.', 'When a choice changes what the designer gets, say it.']

/** Gives each sentence that tells or asks the designer, or names a change tool with the designer. */
const tellSentences = (text: string): string[] =>
  text
    .split(/(?<=[.!?:])\s+|\n/)
    .filter((sentence) => /\b(designer|user|person)s?\b/i.test(sentence))
    .filter((sentence) => TELL_VERB.test(sentence) || (/designer/i.test(sentence) && CHANGE_TOOLS.test(sentence)))
    .filter((sentence) => !TELL_ALLOWED.includes(sentence))

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'wishem-prompt-'))
})

afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

describe('SYSTEM_PROMPT_FILE', () => {
  it('is the absolute path of prompt/system.md', async () => {
    expect(isAbsolute(SYSTEM_PROMPT_FILE)).toBe(true)
    expect(SYSTEM_PROMPT_FILE.endsWith(join('prompt', 'system.md'))).toBe(true)
    expect((await readFile(SYSTEM_PROMPT_FILE, 'utf8')).length).toBeGreaterThan(0)
  })
})

describe('readSystemPrompt', () => {
  it('gives the text of the file', async () => {
    expect(await readSystemPrompt()).toBe(await readFile(SYSTEM_PROMPT_FILE, 'utf8'))
  })

  it('gives the new text after an edit of a copy of the file', async () => {
    const copy = join(folder, 'system.md')
    await copyFile(SYSTEM_PROMPT_FILE, copy)
    expect(await readSystemPrompt(copy)).toBe(await readSystemPrompt())
    await writeFile(copy, 'You are a test.\n')
    expect(await readSystemPrompt(copy)).toBe('You are a test.\n')
  })
})

describe('the system prompt', () => {
  it('names each tool of the tool server in backticks', async () => {
    const prompt = await readSystemPrompt()
    for (const name of TOOL_NAMES) {
      expect(prompt, name).toContain(`\`${name}\``)
    }
  })

  it('names no tool that the tool server does not have', async () => {
    const prompt = await readSystemPrompt()
    const named = [...prompt.matchAll(/`((?:check|write|add|remove|set|clear|read)[A-Z][A-Za-z]*)`/g)].map(
      (match) => match[1],
    )
    expect(named.filter((name) => !TOOL_NAMES.includes(name))).toEqual([])
  })

  it('has no sentence that tells or asks the designer, or names a change tool with the designer', async () => {
    const prompt = await readSystemPrompt()
    expect(tellSentences(prompt)).toEqual([])
    expect(prompt).not.toMatch(/live values/i)
  })

  it('gives the rules of the agent', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toMatch(/only through the tools/)
    expect(prompt).toMatch(/Call `guide` before the first change/)
    expect(prompt).toMatch(/`target`/)
    expect(prompt).toMatch(/"game"/)
    expect(prompt).toMatch(/"workbench"/)
    expect(prompt).toMatch(/assumption/)
  })

  it('tells the agent to call reply after the last change and again after a later change', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toMatch(/- `reply`: /)
    expect(prompt).toMatch(/Call `reply` after your last change/)
    expect(prompt).toMatch(/each change with its target/)
    expect(prompt).toMatch(/change after the call of `reply` needs a new call/)
  })

  it('tells the agent to read the topic assets before it makes an asset', async () => {
    expect(await readSystemPrompt()).toContain('Read the topic `assets` before you make an asset.')
  })
})
