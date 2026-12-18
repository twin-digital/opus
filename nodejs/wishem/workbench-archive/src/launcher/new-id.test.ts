import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { validateModel } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nodeVersionProblem } from './node-version.js'
import { ID_KINDS, isIdKind, newId, runId } from './new-id.js'
import type { IdKind } from './new-id.js'
import { USAGE } from './usage.js'

const PREFIX: Record<IdKind, string> = {
  entity: 'e',
  component: 'c',
  'component-type': 'ct',
  field: 'fld',
  asset: 'a',
}
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const KIND_LINE = 'wishem: the kind of an ID is one of entity, component, component-type, field, asset'

describe('newId', () => {
  it.each(ID_KINDS)('gives the prefix and a lowercase UUID for %s', (kind) => {
    expect(newId(kind)).toMatch(new RegExp(`^${PREFIX[kind]}_${UUID}$`))
  })

  it('gives IDs that the validation of the model accepts', () => {
    const type = newId('component-type')
    const field = newId('field')
    const model = {
      definitions: [{ id: type, label: 'Thing', fields: [{ id: field, label: 'title', type: 'string' }] }],
      entities: [{ id: newId('entity'), components: [{ id: newId('component'), type, fields: { [field]: 'x' } }] }],
      assets: [{ id: newId('asset'), components: [] }],
    }
    const result = validateModel(model)
    expect(result.ok ? [] : result.problems).toEqual([])
    expect(result.ok).toBe(true)
  })

  it('gives a different ID at each call', () => {
    expect(newId('field')).not.toBe(newId('field'))
  })

  it('knows the kinds', () => {
    expect([...ID_KINDS]).toEqual(['entity', 'component', 'component-type', 'field', 'asset'])
    expect(isIdKind('asset')).toBe(true)
    expect(isIdKind('player')).toBe(false)
  })
})

describe('runId', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const run = (args: string[]) => {
    const out = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const code = runId(args)
    return {
      code,
      out: out.mock.calls.map((call) => String(call[0])),
      err: err.mock.calls.map((call) => String(call[0])),
    }
  }

  it('prints one line and returns 0 for a kind', () => {
    const result = run(['entity'])
    expect(result.code).toBe(0)
    expect(result.out).toHaveLength(1)
    expect(result.out[0]).toMatch(new RegExp(`^e_${UUID}$`))
    expect(result.err).toEqual([])
  })

  it.each([[['player']], [[]], [['entity', 'x']]])('prints the kinds and the usage and returns 2 for %j', (args) => {
    const result = run(args)
    expect(result.code).toBe(2)
    expect(result.out).toEqual([])
    expect(result.err).toEqual([KIND_LINE, USAGE])
  })
})

const BIN = join(import.meta.dirname, '..', '..', 'bin', 'wishem.js')

// Measured: one run of the bin takes 0.3 s. The limit of a run is above 3 times that, and below the test timeout.
const RUN_MS = 30_000
const TEST_MS = 90_000

const groups: number[] = []

const killGroup = (pid: number) => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // The group has ended.
  }
}

afterEach(() => {
  groups.splice(0).forEach(killGroup)
})

const wishem = (args: string[]): Promise<{ code: number | null; stdout: string[]; stderr: string[] }> =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [BIN, ...args], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    if (child.pid !== undefined) {
      groups.push(child.pid)
    }
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
    const timer = setTimeout(() => {
      if (child.pid !== undefined) {
        killGroup(child.pid)
      }
    }, RUN_MS)
    child.on('close', (code) => {
      clearTimeout(timer)
      const lines = (text: string) => text.split('\n').filter((line) => line !== '')
      resolve({ code, stdout: lines(out), stderr: lines(err) })
    })
  })

describe.skipIf(nodeVersionProblem(process.versions.node) !== undefined)('wishem id as a process', () => {
  it(
    'prints a different ID at each run and ends with exit code 0',
    async () => {
      const first = await wishem(['id', 'entity'])
      const second = await wishem(['id', 'entity'])
      expect(first.code).toBe(0)
      expect(second.code).toBe(0)
      expect(first.stdout[0]).toMatch(new RegExp(`^e_${UUID}$`))
      expect(second.stdout[0]).toMatch(new RegExp(`^e_${UUID}$`))
      expect(first.stdout).not.toEqual(second.stdout)
    },
    TEST_MS,
  )

  it(
    'ends with exit code 2 for a kind that is not known',
    async () => {
      const result = await wishem(['id', 'player'])
      expect(result.code).toBe(2)
      expect(result.stdout).toEqual([])
      expect(result.stderr[0]).toBe(KIND_LINE)
      expect(result.stderr.slice(1).join('\n')).toBe(USAGE)
    },
    TEST_MS,
  )
})
