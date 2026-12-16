import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TOOL_NAMES } from './mcp.js'
import { readSystemPrompt, SYSTEM_PROMPT_FILE } from './system-prompt.js'

let folder: string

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

describe('the earlier pictures of an image asset', () => {
  it('names listPipelineStates for a wish that asks for an earlier picture', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('`listPipelineStates`')
    expect(prompt).toMatch(/earlier picture[^.]*`listPipelineStates`/)
    expect(prompt).toMatch(/`collectGarbage`[^.]*`confirm`/)
  })
})

describe('the line of removeAsset', () => {
  it('The system prompt names clear', async () => {
    const line = (await readFile(SYSTEM_PROMPT_FILE, 'utf8')).split('\n').find((l) => l.startsWith('- `removeAsset`'))
    expect(line).toContain('`clear: true`')
  })
})

describe('the line of setAssetName', () => {
  it('The tool list names setAssetName and the empty name', async () => {
    const line = (await readFile(SYSTEM_PROMPT_FILE, 'utf8')).split('\n').find((l) => l.startsWith('- `setAssetName`'))
    expect(line).toContain('An empty name clears it.')
  })
})

describe('the prompt of duplicateEntity', () => {
  it('duplicateEntity has its line directly after removeEntity, and a rule against addEntity with the values', async () => {
    const lines = (await readFile(SYSTEM_PROMPT_FILE, 'utf8')).split('\n')
    const at = lines.findIndex((l) => l.startsWith('- `removeEntity`'))
    expect(lines[at + 1]).toBe(
      '- `duplicateEntity`: adds a copy of an entity directly after it, with new IDs; a component field that names a component of the same entity names the copy.',
    )
    expect(lines.join('\n')).toContain(
      'To copy an entity, call `duplicateEntity`. Do not call `addEntity` with the values of the original.',
    )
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
  it('says that the step send of playTest takes values', async () => {
    expect(await readSystemPrompt()).toContain(
      'The step `send` of `playTest` takes `values`, which the handler reads as `context.event.values`',
    )
  })

  it('puts the keys of the player into an input map, and not into a view', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain(
      'Put the keys of the player into an input map with `writeInputMap`, not into a view. Write the script with the handler first.',
    )
    expect(prompt).toContain('A click or a pointer input with a value')
    expect(prompt).not.toContain('a click, a key')
  })

  it('gives the three reads, and the tools with no target', async () => {
    const prompt = await readSystemPrompt()
    const line = (name: string) => prompt.split('\n').find((text) => text.startsWith(`- \`${name}\`: `)) ?? ''
    expect(line('query')).toContain('the authored state')
    expect(line('playTest')).toContain('a separate copy of the game that ends with the call')
    expect(line('readGame')).toContain('the game that the designer plays now')
    expect(line('readGame')).toContain('`waiting`')
    expect(prompt).toContain(
      'Each tool except `guide`, `playTest`, `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, `readProjectFile`, `addStageType`, `deriveStageType`, and the tools of the image pipeline needs the argument `target`.',
    )
    expect(line('runPlayTests')).toContain('the kept play-tests of the product')
    expect(line('runPlayTests')).toContain('notRun')
  })

  it('gives the two project file tools and the rule to read a named file', async () => {
    const prompt = await readSystemPrompt()
    const line = (name: string) => prompt.split('\n').find((text) => text.startsWith(`- \`${name}\`: `)) ?? ''
    expect(line('listProjectFiles')).toContain('the files of the project folder')
    expect(line('listProjectFiles')).toContain('It changes nothing')
    expect(line('readProjectFile')).toContain('one text file of the project folder')
    expect(line('readProjectFile')).toContain('It changes nothing')
    expect(prompt.indexOf('- `listProjectFiles`')).toBeGreaterThan(prompt.indexOf('- `readGame`'))
    expect(prompt.indexOf('- `readProjectFile`')).toBeLessThan(prompt.indexOf('- `reply`'))
    expect(prompt).toContain(
      'When the wish names a file of the project, read it with `readProjectFile` before you use its content. Do not guess the content. Use `listProjectFiles` to find the file.',
    )
  })

  it('names each tool of the tool server in backticks', async () => {
    const prompt = await readSystemPrompt()
    for (const name of TOOL_NAMES) {
      expect(prompt, name).toContain(`\`${name}\``)
    }
  })

  it('gives the line of each remove tool after the line of editView', async () => {
    const lines = (await readSystemPrompt()).split('\n')
    const editView = lines.findIndex((line) => line.startsWith('- `editView`: '))
    expect(editView).toBeGreaterThan(-1)
    expect(lines.slice(editView + 1, editView + 3)).toEqual([
      '- `removeScript`: removes the code and the sidecar of a script. The undo of the wish brings the files back.',
      '- `removeView`: removes the code and the sidecar of a view. The undo of the wish brings the files back.',
    ])
  })

  it('gives the rule for code of a try in the section Rules', async () => {
    const prompt = await readSystemPrompt()
    const rules = prompt.slice(prompt.indexOf('\n## Rules\n'), prompt.indexOf('\n## Your reply\n'))
    const lines = rules.split('\n')
    const problems = lines.findIndex((line) => line.startsWith('- Correct each problem of a check, and check again.'))
    expect(problems).toBeGreaterThan(-1)
    expect(lines[problems + 1]).toBe(
      '- Try code with `checkScript`, `checkView`, and `playTest`. When you write a script or a view only for a try, remove it with `removeScript` or `removeView` before you call `reply`. The reply names only the files that stay.',
    )
  })

  it('names no tool that the tool server does not have', async () => {
    const prompt = await readSystemPrompt()
    const named = [...prompt.matchAll(/`((?:check|write|add|remove|set|clear|read)[A-Z][A-Za-z]*)`/g)].map(
      (match) => match[1],
    )
    expect(named.filter((name) => !TOOL_NAMES.includes(name))).toEqual([])
  })

  it('does not hold the sentence that sets the live values back', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).not.toContain(
      '`addComponentType`, `addField`, `addComponent`, and `removeComponent` set the live values of a running product back to their authored values. Tell the designer before you call one of them.',
    )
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

  it('tells the agent to use editScript or editView for a small change, and names them in the rule of wish', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain(
      'For a small change of a file that the state has, use `editScript` or `editView`: give only the text that changes, with enough text around it to occur one time. Use `writeScript` or `writeView` for a new file or a large change.',
    )
    expect(prompt).toContain('An edit also checks the code first, and writes nothing when the check finds a problem.')
    expect(prompt).toMatch(
      /give the argument `wish` of `writeScript` or `editScript` for each script that you write or edit/,
    )
  })

  it('gives the rules of a wish from the panel of a component type', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toMatch(/A wish from the panel of a component type is the stored wish of that type/)
    expect(prompt).toMatch(/Call `writeScript` for that script also when the code does not change/)
    expect(prompt).toMatch(/For a type with no script, write a new script/)
    expect(prompt).toMatch(
      /give the argument `wish` of `writeScript` or `editScript` for each script that you write or edit for a type that has no stored wish of the designer/,
    )
  })

  it('says that the reply of a wish from the panel tags the stored wish also when no code changes', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toMatch(
      /writes the stored wish as a change of the wish\. Tag it in the reply \("game" for the product, "workbench" for the workbench\) also when `writeScript` changes no code/,
    )
  })

  it('tells the agent to keep a script with a stored wish of the designer in agreement with it', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toMatch(
      /In a wish from the wish box, keep a script that has a stored wish of the designer in agreement with that wish, or say in the reply that the stored wish of that type no longer agrees/,
    )
  })

  it('tells the agent to read the topic assets before it makes an asset', async () => {
    expect(await readSystemPrompt()).toContain('Read the topic `assets` before you make an asset.')
  })

  it('The prompt: says that an image asset is a pipeline, and names readPipeline and the topic image-pipeline', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('An image asset is a pipeline')
    expect(prompt).toContain('`readPipeline`')
    expect(prompt).toContain('Read the topic `image-pipeline` before you change the picture of an image asset.')
  })

  it('says what setResult and keepOutput do, and names no result stage', async () => {
    const prompt = await readSystemPrompt()
    const line = (name: string) => prompt.split('\n').find((text) => text.startsWith(`- \`${name}\`: `)) ?? ''
    expect(line('setResult')).toContain('the size')
    expect(line('keepOutput')).toContain('with no run')
    for (const term of [/result stage/i, /automatic/i, /manual/i]) {
      expect(prompt).not.toMatch(term)
    }
  })

  it('tells the agent to write a workbench view with the toolkit', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('@thrashplay/wishem-ui')
    expect(prompt).toContain('`view-api`')
    expect(prompt).toContain('The toolkit of a workbench view')
  })

  it('says that only a PNG file can be imported, and that no other file gets an instruction to import it', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('The designer can import only PNG files')
    expect(prompt).toContain('an audio file, say in the reply that it cannot be imported')
    expect(prompt).toContain('Do not tell the designer to import it, and do not add a component type for it.')
  })

  it('gives the rules of a task and of a secret', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('Read the topic `tasks` before you write a task.')
    expect(prompt).toContain('`sidecar.secrets`')
    expect(prompt).toContain('Key of <name>')
    expect(prompt).toContain('Read a key only from `context.secrets`.')
    expect(prompt).not.toContain('not documented')
    expect(prompt).toMatch(/Never ask for the value of a secret/)
    expect(prompt).toMatch(/never write one into code, a field, a sidecar, or a reply/i)
    expect(prompt).not.toContain('fake-key')
  })

  it('has no sentence that asks for or writes the value of a key, except the never rules', async () => {
    const sentences = (await readSystemPrompt())
      .split(/(?<=[.:])\s+|\n/)
      .filter((sentence) => !/^\W*never\b/i.test(sentence))
    const asksForValue = /\b(ask|request|send|paste|provide|enter)\b[^.]*\b(value|key|secret|token)\b/i
    const writesValue = /\b(write|put|store|copy|save)\b[^.]*\b(value of|key value|the key\b|the secret\b)/i
    expect(sentences.filter((sentence) => asksForValue.test(sentence) && /secret|key/i.test(sentence))).toEqual([])
    expect(sentences.filter((sentence) => writesValue.test(sentence))).toEqual([])
  })

  it('tells the agent to ask for a known package in place of its own code', async () => {
    expect(await readSystemPrompt()).toContain(
      'When a wish needs work that a known npm package does, for example smooth noise, the PNG format, or path search, ask for that package with `addPackage`. Do not write that work yourself.',
    )
  })

  it('names no topic generators and no topic image-filters in a rule', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).not.toContain('generators')
    expect(prompt).not.toContain('image-filters')
  })

  it('says that a step of an image asset is a stage type, and not a chain of targets', async () => {
    const prompt = await readSystemPrompt()
    const rules = prompt.slice(prompt.indexOf('\n## Rules\n'), prompt.indexOf('\n## Your reply\n'))
    const rule = rules.split('\n').find((line) => line.startsWith('- A wish for a step, a filter, or a stage')) ?? ''
    expect(rule).toContain('a step, a filter, or a stage of an image makes a stage type')
    expect(rule).toContain('`stage-types`')
    expect(rule).toContain('`addStageType`')
    expect(rule).toContain('Do not build a chain of targets for an image asset')
  })

  it('gives the rules of the package tools', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('`addPackage`')
    expect(prompt).toContain('`removePackage`')
    expect(prompt).toContain('Read the topic `packages` before the first `addPackage`.')
    expect(prompt).toMatch(/Ask for a package only when the wish needs it/)
    expect(prompt).toMatch(
      /After a denial, do not ask for that package again in the wish\. Say in the reply each package that the designer denied/,
    )
  })
})
