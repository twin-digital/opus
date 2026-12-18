import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { nodeVersionProblem } from './node-version.js'
import { USAGE } from './usage.js'

const BIN = join(import.meta.dirname, '..', '..', 'bin', 'wishem.js')

// The run takes about 0.3 s. The limit of the run is below the limit of the test.
const RUN_MS = 30_000
const TEST_MS = 60_000

const wishem = (args: string[]): Promise<{ code: unknown; stdout: string; stderr: string[] }> =>
  new Promise((resolve) => {
    const options = { timeout: RUN_MS, killSignal: 'SIGKILL' as const }
    execFile(process.execPath, [BIN, ...args], options, (error, stdout, stderr) => {
      resolve({ code: error === null ? 0 : error.code, stdout, stderr: stderr.split('\n') })
    })
  })

describe('USAGE', () => {
  const line = (command: string) => USAGE.split('\n').find((text) => text.includes(`wishem ${command} `)) ?? ''

  it('gives --product-scripts for wishem start and wishem build', () => {
    expect(line('start')).toContain('[--product-scripts <folder>]')
    expect(line('build')).toContain('[--product-scripts <folder>]')
  })

  it('gives eight lines, one for each subcommand', () => {
    const lines = USAGE.split('\n')
    expect(lines).toHaveLength(8)
    const starts = [
      'usage: wishem new',
      '       wishem workbench',
      '       wishem start',
      '       wishem build',
      '       wishem export',
      '       wishem test',
      '       wishem actions',
      '       wishem id',
    ]
    starts.forEach((start, index) => {
      expect(lines[index]?.startsWith(start)).toBe(true)
    })
  })

  it('gives the options of wishem export', () => {
    expect(line('export')).toBe('       wishem export --build <folder> --out <file.zip> [--replace]')
  })

  it('gives the options of wishem test', () => {
    expect(line('test')).toBe('       wishem test [<folder>]')
  })

  it('gives the options of wishem actions', () => {
    expect(line('actions')).toBe('       wishem actions [<folder>] [--session <id>] [--json]')
  })

  it('gives the kinds of wishem id', () => {
    expect(line('id')).toBe('       wishem id <entity|component|component-type|field|asset>')
  })

  it('names no removed option', () => {
    expect(USAGE).not.toContain('--product-code')
  })
})

describe.skipIf(nodeVersionProblem(process.versions.node) !== undefined)('wishem export as a process', () => {
  it(
    'runs the command of the export, which refuses a call with no --out',
    async () => {
      const result = await wishem(['export', '--build', 'x'])
      expect(result.stderr[0]).toBe('wishem: an export needs --build and --out')
      expect(result.stdout).toBe('')
      expect(result.code).toBe(2)
    },
    TEST_MS,
  )
})
