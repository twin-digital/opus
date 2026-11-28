import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const sample = path.join(packageRoot, '..', 'sample-product')
const MODEL = path.join(sample, 'model')
const VIEWS = path.join(sample, 'views', 'react')
const CODE = '@thrashplay/wishem-sample-product'
const START = 'usage: wishem start <folder> [--product <folder>] [--product-code <module>] [--port <number>]'
const BUILD =
  '       wishem build --product <folder> --out <folder> [--product-code <module>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>]'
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

  const run = async (args: string[], limitMs = RUN_MS): Promise<Result> => {
    const child = spawn(process.execPath, [cli, ...args], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    if (child.pid !== undefined) {
      groups.push(child.pid)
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
        '--product-code',
        CODE,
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
        `wishem: product code ${CODE}`,
        `wishem: views ${VIEWS}`,
        'wishem: 2 component types, 1 entity',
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
      expect(result.stderr).toEqual(['wishem: a build needs --product-views or --godot-views', START, BUILD])
    },
    QUICK_MS + 5_000,
  )

  it(
    'prints the usage with start and build and exits with 2 for a subcommand that is not known',
    async () => {
      const result = await run(['make'], QUICK_MS)

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual([START, BUILD])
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
      expect(result.stderr).toEqual([`wishem: ${out} exists`])
      expect(await readFile(path.join(out, 'keep.txt'), 'utf8')).toBe('keep')
    },
    QUICK_MS + 5_000,
  )

  it(
    'prints the line of the spec for product code that does not exist',
    async () => {
      const result = await run(
        [
          'build',
          '--product',
          MODEL,
          '--product-views',
          VIEWS,
          '--product-code',
          './missing.js',
          '--out',
          path.join(root, 'x'),
        ],
        QUICK_MS,
      )

      expect(result.code).toBe(1)
      expect(result.stderr[0]).toMatch(/^wishem: the product code \.\/missing\.js cannot be loaded: /)
    },
    QUICK_MS + 5_000,
  )
})
