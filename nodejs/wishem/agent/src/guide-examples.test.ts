import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STANDARD_FIELDS } from '@thrashplay/wishem-image-pipeline/stage-types'
import { scriptSidecarTypes } from '@thrashplay/wishem-scripts/script-types'
import ts from 'typescript'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'
import { PROJECT_GUIDE_FILE } from './project-guide.js'
import { blocksOf } from '../tests/markdown-blocks.js'
import type { Block } from '../tests/markdown-blocks.js'

const PACKAGE_FOLDER = fileURLToPath(new URL('..', import.meta.url))

interface MarkdownFile {
  readonly name: string
  readonly text: string
}

const compilerOptions = (): ts.CompilerOptions => {
  const read = ts.readConfigFile(join(PACKAGE_FOLDER, 'tsconfig.json'), ts.sys.readFile)
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, PACKAGE_FOLDER)
  return {
    ...parsed.options,
    jsx: ts.JsxEmit.ReactJSX,
    lib: ['lib.esnext.d.ts', 'lib.dom.d.ts'],
    moduleDetection: ts.ModuleDetectionKind.Force,
    noEmit: true,
    skipLibCheck: true,
  }
}

// A block that starts with this line imports a fixture package. `guide-check.test.ts` checks it.
const FIXTURE_PACKAGE = '// fixture package\n'

// The generated file of a stage script of the topic `stage-types`, which has no setting.
const stageTypes = (name: string, secrets?: readonly string[]): string => {
  const componentType = 'ct_00000000-0000-4000-8000-000000000000'
  const fields = STANDARD_FIELDS.map(({ name, type }, index) => ({
    id: `fld_00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    label: name,
    type,
  }))
  const sidecar = JSON.stringify({ componentType, stage: { each: true }, secrets })
  const definition = { id: componentType, label: name, fields }
  return scriptSidecarTypes(`${name}.script.json`, sidecar, [definition], 'writeScript').text ?? ''
}

const GENERATED = new Map([
  [join(PACKAGE_FOLDER, 'guide', 'Flip.script.gen.ts'), stageTypes('Flip')],
  [join(PACKAGE_FOLDER, 'guide', 'Upscale.script.gen.ts'), stageTypes('Upscale', ['upscaler'])],
])

const PROJECT_GUIDE = 'PROJECT-GUIDE.md'

/**
 * The line `File: \`<path>\`` before a block (Prettier puts one empty line between), or `undefined`.
 */
const filePathOf = (text: string, block: Block): string | undefined => {
  const lines = text.split(/\r?\n/)
  const before = lines[block.line - 2] === '' ? lines[block.line - 3] : lines[block.line - 2]
  return /^File: `([^`]+)`$/.exec(before)?.[1]
}

/**
 * The generated file of each script of the guide of a project, made from its sidecar block and the definition blocks.
 */
const projectGuideGenerated = (file: MarkdownFile): Map<string, string> => {
  const generated = new Map<string, string>()
  const blocks = blocksOf(file.text).flatMap((block) => {
    const path = filePathOf(file.text, block)
    return path === undefined ? [] : [{ block, path }]
  })
  const definitions = blocks
    .filter(({ path, block }) => /^product\/model\/definitions\/.+\.json$/.test(path) && block.language === 'json')
    .map(
      ({ block }) =>
        JSON.parse(block.text) as { id: string; label: string; fields: { id: string; label: string; type: string }[] },
    )
  for (const { path, block } of blocks) {
    const sidecar = /^product\/scripts\/(.+)\.script\.json$/.exec(path)
    if (sidecar?.[1] !== undefined && block.language === 'json') {
      const name = `${sidecar[1]}.script.json`
      const text = scriptSidecarTypes(name, block.text, definitions as never, 'writeScript').text
      generated.set(join(PACKAGE_FOLDER, 'guide', `${sidecar[1]}.script.gen.ts`), text ?? '')
    }
  }
  return generated
}

/**
 * Checks each `ts`, `tsx`, and `json` block. Returns one line for each failure.
 */
const checkMarkdown = (files: readonly MarkdownFile[]): string[] => {
  const failures: string[] = []
  const sources = new Map<string, { file: string; block: Block }>()
  const generatedHere = new Map(GENERATED)
  for (const file of files) {
    if (file.name === PROJECT_GUIDE) {
      for (const [name, text] of projectGuideGenerated(file)) {
        generatedHere.set(name, text)
      }
    }
    for (const block of blocksOf(file.text)) {
      if (block.language === 'json') {
        try {
          JSON.parse(block.text)
        } catch (error) {
          failures.push(`${file.name}:${block.line}: the JSON block is not valid: ${(error as Error).message}`)
        }
      } else if (block.language === 'ts' || block.language === 'tsx') {
        if (block.text.startsWith(FIXTURE_PACKAGE)) {
          continue
        }
        const topic = file.name.replace(/\.md$/, '')
        sources.set(join(PACKAGE_FOLDER, 'guide', `${topic}.${block.line}.${block.language}`), {
          file: file.name,
          block,
        })
      }
    }
  }
  if (sources.size === 0) {
    return failures
  }

  const options = compilerOptions()
  const host = ts.createCompilerHost(options)
  const getSourceFile = host.getSourceFile.bind(host)
  const fileExists = host.fileExists.bind(host)
  const readFileOf = host.readFile.bind(host)
  const textOf = (name: string) => sources.get(name)?.block.text ?? generatedHere.get(name)
  host.fileExists = (name) => sources.has(name) || generatedHere.has(name) || fileExists(name)
  host.readFile = (name) => textOf(name) ?? readFileOf(name)
  host.getSourceFile = (name, languageVersion, ...rest) => {
    const text = textOf(name)
    return text === undefined ?
        getSourceFile(name, languageVersion, ...rest)
      : ts.createSourceFile(name, text, languageVersion, true)
  }

  const program = ts.createProgram([...sources.keys()], options, host)
  for (const [name, { file, block }] of sources) {
    const sourceFile = program.getSourceFile(name)
    const diagnostics =
      sourceFile ? [...program.getSyntacticDiagnostics(sourceFile), ...program.getSemanticDiagnostics(sourceFile)] : []
    for (const diagnostic of diagnostics) {
      const inBlock =
        diagnostic.start === undefined ? 0 : (sourceFile?.getLineAndCharacterOfPosition(diagnostic.start).line ?? 0)
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
      failures.push(`${file}:${block.line + inBlock + 1}: error TS${diagnostic.code}: ${message}`)
    }
  }
  return failures
}

const readMarkdown = async (folder: string): Promise<MarkdownFile[]> => {
  const names = (await readdir(folder)).filter((name) => name.endsWith('.md')).sort()
  return Promise.all(names.map(async (name) => ({ name, text: await readFile(join(folder, name), 'utf8') })))
}

const readProjectGuide = async (): Promise<MarkdownFile> => ({
  name: PROJECT_GUIDE,
  text: await readFile(PROJECT_GUIDE_FILE, 'utf8'),
})

describe('the check of the code examples', () => {
  it('fails for a block with a type error and names the file, the line, and the error', async () => {
    const fixture = fileURLToPath(new URL('../tests/bad-example.md', import.meta.url))
    const text = await readFile(fixture, 'utf8')
    const line = text.split('\n').findIndex((content) => content.includes('label: 42')) + 1
    const failures = checkMarkdown([{ name: 'bad-example.md', text }])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain(`bad-example.md:${line}: error TS2322`)
    expect(failures[0]).toContain("Type 'number' is not assignable to type 'string'")
  }, 60_000)

  it('skips a ts block whose first line is `// fixture package`', () => {
    const text =
      "# Package\n\n```ts\n// fixture package\nimport { step } from 'noise'\nexport const value = step()\n```\n"
    expect(checkMarkdown([{ name: 'packages.md', text }])).toEqual([])
  }, 60_000)

  it('fails for a ts block that imports a package and has no marker line', () => {
    const text = "# Package\n\n```ts\nimport { step } from 'noise'\nexport const value = step()\n```\n"
    expect(checkMarkdown([{ name: 'packages.md', text }])).toHaveLength(1)
  }, 60_000)

  it('fails for a json block that is not valid JSON', () => {
    const failures = checkMarkdown([{ name: 'broken.md', text: '# Broken\n\n```json\n{ "a": }\n```\n' }])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatch(/^broken\.md:3: the JSON block is not valid/)
  })

  it('takes no block of a different language', () => {
    const text = '# Other\n\n```text\nconst x: string = 1\n```\n\n```bash\nnot ts\n```\n'
    expect(checkMarkdown([{ name: 'other.md', text }])).toEqual([])
  })

  it('takes a tsx block', () => {
    const text = [
      '# View',
      '',
      '```tsx',
      'export const View = ({ title }: { title: string }) => <p>{title}</p>',
      'export const bad = <View title={1} />',
      '```',
    ].join('\n')
    const failures = checkMarkdown([{ name: 'view.md', text }])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatch(/^view\.md:5: error TS2322/)
  }, 60_000)
})

describe('the guide', () => {
  let files: MarkdownFile[]
  let failures: string[]

  beforeAll(async () => {
    files = [...(await readMarkdown(GUIDE_FOLDER)), await readProjectGuide()]
    failures = checkMarkdown(files)
  }, 120_000)

  it('has topics with code examples', () => {
    const blocks = files.flatMap((file) => blocksOf(file.text))
    expect(blocks.some((block) => block.language === 'ts')).toBe(true)
    expect(blocks.some((block) => block.language === 'tsx')).toBe(true)
    expect(blocks.some((block) => block.language === 'json')).toBe(true)
  })

  it('passes the check in each topic', () => {
    expect(failures).toEqual([])
  })
})

describe('the guide of a project', () => {
  it('passes the type check, and a script that gives a string for a number prop fails with the name of the file', async () => {
    const guide = await readProjectGuide()
    expect(checkMarkdown([guide])).toEqual([])
    const broken = {
      ...guide,
      text: guide.text.replace(
        'score: (score ?? 0) + (caught ? 1 : 0),',
        'score: String((score ?? 0) + (caught ? 1 : 0)),',
      ),
    }
    expect(broken.text).not.toBe(guide.text)
    const failures = checkMarkdown([broken])
    expect(failures.length).toBeGreaterThan(0)
    expect(failures[0]).toMatch(/^PROJECT-GUIDE\.md:\d+: error TS2322/)
  }, 120_000)
})
