import { spawn } from 'node:child_process'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { reapWhenParentDies } from '../test-support/reap.ts'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const sample = path.join(packageRoot, '..', 'sample-product')
const MODEL = path.join(sample, 'model')
const VIEWS = path.join(sample, 'views', 'react')
const SCRIPTS = path.join(sample, 'scripts')
const START = 'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]'
const BUILD =
  '       wishem build --product <folder> --out <folder> [--product-scripts <folder>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>] [--replace]'
const EXPORT = '       wishem export --build <folder> --out <file.zip> [--replace]'
const TEST = '       wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]'
const RUN_MS = 90_000
// A refusal ends in less than 1 s.
const QUICK_MS = 15_000

interface Result {
  code: number | null
  stdout: string[]
  stderr: string[]
}

describe('wishem build (the real command)', () => {
  let root: string
  const groups: number[] = []

  const run = async (args: string[], limitMs = RUN_MS, cwd?: string): Promise<Result> => {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    if (child.pid !== undefined) {
      groups.push(child.pid)
      reapWhenParentDies(child.pid)
    }
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
    const code = await new Promise<number | null>((resolve) => {
      const timer = setTimeout(() => {
        killGroup(child.pid)
        resolve(null)
      }, limitMs)
      child.on('close', (value) => {
        clearTimeout(timer)
        resolve(value)
      })
    })
    const lines = (text: string) => text.split('\n').filter((line) => line !== '')
    return { code, stdout: lines(out), stderr: lines(err) }
  }

  const killGroup = (pid: number | undefined) => {
    if (pid === undefined) {
      return
    }
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      // The group has ended.
    }
  }

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'wishem-cli-build-'))
  })

  afterEach(async () => {
    groups.splice(0).forEach(killGroup)
    await rm(root, { recursive: true, force: true })
  })

  it(
    'builds the sample product and prints the lines of the examples',
    async () => {
      const out = path.join(root, 'sample-product')

      const result = await run([
        'build',
        '--product',
        MODEL,
        '--product-scripts',
        SCRIPTS,
        '--product-views',
        VIEWS,
        '--name',
        'sample-product',
        '--step-ms',
        '500',
        '--out',
        out,
      ])

      expect(result.stderr).toEqual([])
      expect(result.stdout).toEqual([
        `wishem: product ${MODEL}`,
        `wishem: product scripts ${SCRIPTS}`,
        `wishem: views ${VIEWS}`,
        'wishem: 4 component types, 1 entity',
        `wishem: build at ${out}`,
        `wishem: archive at ${out}.tar.gz`,
      ])
      expect(result.code).toBe(0)
      expect(JSON.parse(await readFile(path.join(out, 'product.json'), 'utf8'))).toMatchObject({
        name: 'sample-product',
        stepMs: 500,
      })
    },
    RUN_MS + 10_000,
  )

  it(
    'holds no kept play-test of the project in the build and in the archive',
    async () => {
      const project = path.join(root, 'project')
      await cp(MODEL, path.join(project, 'product', 'model'), { recursive: true })
      await cp(SCRIPTS, path.join(project, 'product', 'scripts'), { recursive: true })
      await cp(VIEWS, path.join(project, 'product', 'views', 'react'), { recursive: true })
      const RULE = 'Zebra rule: three ticks give the count three.'
      await mkdir(path.join(project, 'product', 'tests'), { recursive: true })
      await writeFile(
        path.join(project, 'product', 'tests', 'count-adds-three.playtest.json'),
        JSON.stringify({ rule: RULE, steps: [{ advance: { ticks: 3 } }], expect: [] }),
      )
      const out = path.join(root, 'kept')

      const result = await run(
        [
          'build',
          '--product',
          path.join(project, 'product', 'model'),
          '--product-scripts',
          path.join(project, 'product', 'scripts'),
          '--product-views',
          path.join(project, 'product', 'views', 'react'),
          '--out',
          out,
        ],
        RUN_MS,
        project,
      )

      expect(result.code).toBe(0)
      const files = (await readdir(out, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
      expect(files.length).toBeGreaterThan(0)
      for (const file of files) {
        expect(file.name).not.toContain('playtest')
        expect(await readFile(path.join(file.parentPath, file.name))).not.toContain(Buffer.from('Zebra rule'))
      }
      const archive = gunzipSync(await readFile(`${out}.tar.gz`))
      expect(archive).not.toContain(Buffer.from('playtest'))
      expect(archive).not.toContain(Buffer.from('Zebra rule'))
    },
    RUN_MS + 10_000,
  )

  it(
    'takes the name from --out and the step 50 when --name and --step-ms are absent',
    async () => {
      const out = path.join(root, 'game')

      const result = await run(['build', '--product', MODEL, '--product-views', VIEWS, '--out', out])

      expect(result.code).toBe(0)
      expect(JSON.parse(await readFile(path.join(out, 'product.json'), 'utf8'))).toMatchObject({
        name: 'game',
        stepMs: 50,
      })
    },
    RUN_MS + 10_000,
  )

  it(
    'prints the line and the usage and exits with 2 for no renderer',
    async () => {
      const out = path.join(root, 'none')

      const result = await run(['build', '--product', MODEL, '--out', out], QUICK_MS)

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual([
        'wishem: a build needs --product-views or --godot-views',
        START,
        BUILD,
        EXPORT,
        TEST,
      ])
    },
    QUICK_MS + 5_000,
  )

  it(
    'refuses an option of start for build, with exit code 2',
    async () => {
      const out = path.join(root, 'with-port')

      const result = await run(
        ['build', '--product', MODEL, '--product-views', VIEWS, '--out', out, '--port', '4000'],
        QUICK_MS,
      )

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual(['wishem: --port is not an option of wishem build', START, BUILD, EXPORT, TEST])
      expect(result.stdout).toEqual([])
    },
    QUICK_MS + 5_000,
  )

  it(
    'refuses an option of build for start, with exit code 2',
    async () => {
      const result = await run(['start', root, '--out', path.join(root, 'x')], QUICK_MS)

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual(['wishem: --out is not an option of wishem start', START, BUILD, EXPORT, TEST])
      expect(result.stdout).toEqual([])
    },
    QUICK_MS + 5_000,
  )

  it(
    'prints the usage with start and build and exits with 2 for a subcommand that is not known',
    async () => {
      const result = await run(['make'], QUICK_MS)

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual([START, BUILD, EXPORT, TEST])
    },
    QUICK_MS + 5_000,
  )

  it(
    'exits with 1 and changes no file for an --out that exists',
    async () => {
      const out = path.join(root, 'taken')
      await mkdir(out)
      await writeFile(path.join(out, 'keep.txt'), 'keep')

      const result = await run(['build', '--product', MODEL, '--product-views', VIEWS, '--out', out], QUICK_MS)

      expect(result.code).toBe(1)
      expect(result.stderr).toEqual([
        `wishem: ${out} exists. Add --replace to replace an earlier build, or select another --out.`,
      ])
      expect(await readFile(path.join(out, 'keep.txt'), 'utf8')).toBe('keep')
    },
    QUICK_MS + 5_000,
  )

  it(
    'exits with 1 and changes no file for --replace on a folder that is not a build',
    async () => {
      const out = path.join(root, 'not-a-build')
      await mkdir(out)
      await writeFile(path.join(out, 'keep.txt'), 'keep')

      const result = await run(
        ['build', '--product', MODEL, '--product-views', VIEWS, '--out', out, '--replace'],
        QUICK_MS,
      )

      expect(result.code).toBe(1)
      expect(result.stderr).toEqual([`wishem: ${out} is not a Wishem build, so --replace does not remove it`])
      expect(await readFile(path.join(out, 'keep.txt'), 'utf8')).toBe('keep')
    },
    QUICK_MS + 5_000,
  )

  it(
    'prints the reason for a folder of product scripts that does not exist',
    async () => {
      const result = await run(
        [
          'build',
          '--product',
          MODEL,
          '--product-views',
          VIEWS,
          '--product-scripts',
          './missing',
          '--out',
          path.join(root, 'x'),
        ],
        QUICK_MS,
      )

      expect(result.code).toBe(1)
      expect(result.stderr[0]).toMatch(
        /^wishem: the product scripts are not correct: .*missing: the folder of the scripts cannot be read/,
      )
    },
    QUICK_MS + 5_000,
  )

  it(
    'takes the name from --name before the name of --out',
    async () => {
      const out = path.join(root, 'game')

      const result = await run(
        ['build', '--product', MODEL, '--product-views', VIEWS, '--name', 'custom', '--out', out],
        RUN_MS,
      )

      expect(result.code).toBe(0)
      expect(JSON.parse(await readFile(path.join(out, 'product.json'), 'utf8'))).toMatchObject({ name: 'custom' })
    },
    RUN_MS + 10_000,
  )

  it(
    'prints the absolute path of each folder that is given as a relative path',
    async () => {
      const relative = (folder: string) => path.relative(root, folder)

      const result = await run(
        ['build', '--product', relative(MODEL), '--product-views', relative(VIEWS), '--out', 'built'],
        RUN_MS,
        root,
      )

      expect(result.stderr).toEqual([])
      expect(result.stdout.slice(0, 2)).toEqual([`wishem: product ${MODEL}`, `wishem: views ${VIEWS}`])
      expect(result.stdout.slice(-2)).toEqual([
        `wishem: build at ${path.join(root, 'built')}`,
        `wishem: archive at ${path.join(root, 'built')}.tar.gz`,
      ])
      expect(result.code).toBe(0)
    },
    RUN_MS + 10_000,
  )

  it(
    'accepts --godot-views with no --product-views and prints its absolute path',
    async () => {
      const result = await run(['build', '--product', MODEL, '--godot-views', './gv', '--out', 'built'], QUICK_MS, root)

      expect(result.code).toBe(1)
      expect(result.stdout).toEqual([`wishem: product ${MODEL}`, `wishem: Godot views ${path.join(root, 'gv')}`])
      expect(result.stderr).toEqual([`wishem: the folder ${path.join(root, 'gv')} does not exist`])
    },
    QUICK_MS + 5_000,
  )

  it(
    'prints each line of a build error and exits with 1',
    async () => {
      const empty = path.join(root, 'empty')
      await mkdir(empty)

      const result = await run(
        ['build', '--product', empty, '--product-views', VIEWS, '--out', path.join(root, 'x')],
        QUICK_MS,
      )

      expect(result.code).toBe(1)
      expect(result.stderr).toEqual([
        'wishem: problem in state.json: the file does not exist',
        'wishem: the model is not correct, so nothing was built',
      ])
    },
    QUICK_MS + 5_000,
  )

  it(
    'prints the absolute path of the product scripts, and exits with 1 for a folder that no path names',
    async () => {
      const result = await run(
        [
          'build',
          '--product',
          MODEL,
          '--product-views',
          VIEWS,
          '--product-scripts',
          './nothing',
          '--out',
          path.join(root, 'x'),
        ],
        QUICK_MS,
      )

      expect(result.code).toBe(1)
      expect(result.stdout.slice(0, 2)).toEqual([
        `wishem: product ${MODEL}`,
        `wishem: product scripts ${path.resolve('./nothing')}`,
      ])
      expect(result.stderr).toHaveLength(1)
      expect(result.stderr[0]).toMatch(/^wishem: the product scripts are not correct: /)
    },
    QUICK_MS + 5_000,
  )

  it(
    'exits with 2 and the usage for a second positional argument',
    async () => {
      const result = await run(
        ['build', 'extra', '--product', MODEL, '--product-views', VIEWS, '--out', root],
        QUICK_MS,
      )

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual([START, BUILD, EXPORT, TEST])
    },
    QUICK_MS + 5_000,
  )

  it.each([
    ['--out', ['--product', MODEL, '--product-views', VIEWS]],
    ['--product', ['--product-views', VIEWS, '--out', '/nowhere/x']],
  ])(
    'prints the line and the usage and exits with 2 when %s is absent',
    async (_name, args) => {
      const result = await run(['build', ...args], QUICK_MS)

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual(['wishem: a build needs --product and --out', START, BUILD, EXPORT, TEST])
    },
    QUICK_MS + 5_000,
  )

  it.each(['--product', '--out', '--product-scripts', '--product-views', '--godot-views', '--name'])(
    'prints the usage and exits with 2 for an empty value of %s',
    async (option) => {
      const args = new Map([
        ['--product', MODEL],
        ['--product-views', VIEWS],
        ['--out', path.join(root, 'x')],
      ])
      args.set(option, '')

      const result = await run(['build', ...[...args].flat()], QUICK_MS)

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual([START, BUILD, EXPORT, TEST])
    },
    QUICK_MS + 5_000,
  )

  it.each(['abc', '', '0', '-5', '1.5', '1e3', '0x10', ' 5', '9007199254740993'])(
    'prints the line and the usage and exits with 2 for --step-ms "%s"',
    async (value) => {
      const result = await run(
        ['build', '--product', MODEL, '--product-views', VIEWS, '--out', path.join(root, 'x'), `--step-ms=${value}`],
        QUICK_MS,
      )

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual([
        `wishem: --step-ms must be a number above 0, not "${value}"`,
        START,
        BUILD,
        EXPORT,
        TEST,
      ])
    },
    QUICK_MS + 5_000,
  )
})
