import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, normalize, sep } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { nodeVersionProblem } from './node-version.js'

const BIN = join(import.meta.dirname, '..', '..', 'bin', 'wishem.js')
const DEFINITION = /^product\/model\/definitions\/.+\.json$/

/**
 * Measured on a quiet machine: `wishem new` 0.1 s, `wishem test` 0.4 s, `wishem build` 0.9 s, the start of `run.mjs` under 1 s.
 * Each limit is at least 3 times that and below the test timeout.
 */
const NEW_MS = 10_000
const TEST_COMMAND_MS = 30_000
const BUILD_MS = 60_000
const START_MS = 30_000
const TEST_MS = 150_000

interface Result {
  code: number | null
  output: string
}

const folders: string[] = []
const groups: number[] = []

const killGroup = (pid: number) => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // The group has ended.
  }
}

afterEach(async () => {
  groups.splice(0).forEach(killGroup)
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const temp = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-guide-example-'))
  folders.push(folder)
  return folder
}

/**
 * Starts a process in its own process group. It writes each line of its output to `onLine`.
 */
const start = (args: string[], cwd: string, onLine?: (line: string) => void) => {
  const child = spawn(process.execPath, args, { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  if (child.pid !== undefined) {
    groups.push(child.pid)
  }
  let output = ''
  let partial = ''
  const take = (chunk: Buffer) => {
    const text = chunk.toString()
    output += text
    const parts = (partial + text).split('\n')
    partial = parts.pop() ?? ''
    parts.forEach((line) => onLine?.(line))
  }
  child.stdout.on('data', take)
  child.stderr.on('data', take)
  return { child, output: () => output }
}

/**
 * Runs `wishem` to its end. The group is killed at `limit`.
 */
const wishem = (args: string[], cwd: string, limit: number): Promise<Result> =>
  new Promise((resolve) => {
    const running = start([BIN, ...args], cwd)
    const timer = setTimeout(() => {
      if (running.child.pid !== undefined) {
        killGroup(running.child.pid)
      }
    }, limit)
    running.child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, output: running.output() })
    })
  })

const succeeds = async (args: string[], cwd: string, limit: number) => {
  const result = await wishem(args, cwd, limit)
  if (result.code !== 0) {
    throw new Error(`wishem ${args.join(' ')} ended with ${String(result.code)}:\n${result.output}`)
  }
  return result
}

interface ExampleFile {
  path: string
  text: string
}

/**
 * Reads the blocks with a line "File: `<path>`" before them. One empty line can stand between the line and the fence.
 */
const exampleFiles = (guide: string): ExampleFile[] => {
  const lines = guide.split('\n')
  const files: ExampleFile[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const path = /^File: `([^`]+)`$/.exec(lines[index])?.[1]
    if (path === undefined) {
      continue
    }
    let open = index + 1
    if (lines[open] === '') {
      open += 1
    }
    if (!/^```\w*$/.test(lines[open])) {
      throw new Error(`The line "File: \`${path}\`" has no fenced block after it`)
    }
    const close = lines.indexOf('```', open + 1)
    if (close === -1) {
      throw new Error(`The block of ${path} has no end`)
    }
    files.push({ path, text: `${lines.slice(open + 1, close).join('\n')}\n` })
  }
  return files
}

const refuseOutside = (path: string) => {
  if (isAbsolute(path) || normalize(path).split(sep).includes('..')) {
    throw new Error(`The guide names the path ${path}, which is outside the project`)
  }
}

/**
 * Makes a new project and writes each example file of its guide. `change` can edit a file before it is written.
 */
const exampleProject = async (change: (file: ExampleFile) => string = (file) => file.text) => {
  const root = join(await temp(), 'my-game')
  await succeeds(['new', root], dirname(root), NEW_MS)
  const files = exampleFiles(await readFile(join(root, 'PROJECT-GUIDE.md'), 'utf8'))
  for (const file of files) {
    refuseOutside(file.path)
    await mkdir(dirname(join(root, file.path)), { recursive: true })
    await writeFile(join(root, file.path), change(file))
  }
  return { root, files }
}

/**
 * Starts `run.mjs` of a build. `page` resolves with the address of its page line, or with `undefined` at the limit or at its end.
 */
const startRunMjs = (out: string) => {
  let found: (address: string | undefined) => void = () => undefined
  const page = new Promise<string | undefined>((resolve) => {
    found = resolve
  })
  const running = start([join(out, 'run.mjs'), '--port', '0'], out, (line) => {
    if (line.startsWith('wishem: page at ')) {
      found(line.slice('wishem: page at '.length))
    }
  })
  const timer = setTimeout(() => {
    found(undefined)
  }, START_MS)
  running.child.on('close', () => {
    clearTimeout(timer)
    found(undefined)
  })
  return { page, output: running.output }
}

const buildCommand = (readme: string) => {
  const line = readme.split('\n').find((candidate) => candidate.trim().startsWith('wishem build '))
  if (line === undefined) {
    throw new Error('README.txt has no wishem build command')
  }
  return line.trim().split(' ').slice(1)
}

describe.skipIf(nodeVersionProblem(process.versions.node) !== undefined)('the example of PROJECT-GUIDE.md', () => {
  it('refuses a path that is absolute or has ..', () => {
    expect(() => {
      refuseOutside('/etc/passwd')
    }).toThrow(/outside the project/)
    expect(() => {
      refuseOutside('product/../../x')
    }).toThrow(/outside the project/)
    expect(() => {
      refuseOutside('product/scripts/Player.ts')
    }).not.toThrow()
  })

  it('reads a File: line with one empty line or none before the fence', () => {
    const text = ['File: `a/b.json`', '', '```json', '{}', '```', 'File: `c.ts`', '```ts', 'let x', '```'].join('\n')
    expect(exampleFiles(text)).toEqual([
      { path: 'a/b.json', text: '{}\n' },
      { path: 'c.ts', text: 'let x\n' },
    ])
  })

  it(
    'passes wishem test and builds a game that starts, in a new project',
    async () => {
      const { root, files } = await exampleProject()
      expect(files.map((file) => file.path)).toContain('product/tests/coin.playtest.json')
      const test = await succeeds(['test'], root, TEST_COMMAND_MS)
      expect(test.output).toContain('pass coin')

      const readme = await readFile(join(root, 'README.txt'), 'utf8')
      const build = await succeeds(buildCommand(readme), root, BUILD_MS)
      expect(build.code).toBe(0)
      const out = join(root, 'build', 'my-game')
      expect(existsSync(join(out, 'run.mjs'))).toBe(true)

      const running = startRunMjs(out)
      const address = await running.page
      expect(address, running.output()).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/)
    },
    TEST_MS,
  )

  it(
    'fails wishem test, with its output in the message, for a field of the type integer',
    async () => {
      const { root } = await exampleProject((file) =>
        DEFINITION.test(file.path) ? file.text.replace('"type": "number"', '"type": "integer"') : file.text,
      )
      const failure = await succeeds(['test'], root, TEST_COMMAND_MS).catch((error: unknown) => error as Error)
      expect(failure).toBeInstanceOf(Error)
      const message = (failure as Error).message
      expect(message).toContain('wishem test ended with')
      const direct = await wishem(['test'], root, TEST_COMMAND_MS)
      expect(direct.code).not.toBe(0)
      expect(direct.output).not.toBe('')
      expect(message).toContain(direct.output)
    },
    TEST_MS,
  )
})
