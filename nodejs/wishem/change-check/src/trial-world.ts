import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach } from 'vitest'
import { runCli, type CliOptions } from './trial-cli.js'
import { PALETTE, png } from './test-world.js'

const roots: string[] = []

export const useTrialWorlds = () => {
  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })
}

const FAKE_WISHEM = `#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { join } from 'node:path'
process.exit(existsSync(join(process.argv[3], 'fail-tests')) ? 1 : 0)
`

const FAKE_DRIVER = `#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const project = process.argv[4]
const control = (name) => join(project, name)
if (existsSync(control('driver-fail'))) {
  console.error('state: no open session')
  process.exit(1)
}
let busy = existsSync(control('driver-always-busy'))
let saving = false
if (existsSync(control('driver-busy'))) {
  const left = Number(readFileSync(control('driver-busy'), 'utf8'))
  if (left > 0) {
    busy = true
    writeFileSync(control('driver-busy'), String(left - 1))
  }
}
if (existsSync(control('driver-saving'))) {
  const left = Number(readFileSync(control('driver-saving'), 'utf8'))
  if (left > 0) {
    saving = true
    writeFileSync(control('driver-saving'), String(left - 1))
  }
}
console.log('entities: Game 1a2b')
console.log(saving ? 'Count.step = 5 [saving]' : 'Count.step = 5')
console.log(existsSync(control('driver-task-working')) ? 'tasks: working' : 'tasks: idle')
console.log(busy ? 'agent: busy' : 'agent: idle')
`

export const START_P = ['ot', 'or']
export const START_Q = ['rr', 'rr']
export const OTHER = ['tt', 'tt']

export interface TrialWorld {
  root: string
  project: string
  run: string
  requests: string
  wishem: string
  driver: string
  assets: string
  save: (piece: string, rows: readonly string[]) => void
}

/**
 * Three made-up requests. Each one keeps a piece as it was at the start, so a change of that piece fails it.
 */
export const makeWorld = (): TrialWorld => {
  const root = mkdtempSync(join(tmpdir(), 'trial-world-'))
  roots.push(root)
  const project = join(root, 'project')
  const assets = join(project, 'product', 'model', 'assets')
  const outside = join(root, 'outside')
  mkdirSync(assets, { recursive: true })
  mkdirSync(join(outside, 'ref-1'), { recursive: true })
  mkdirSync(join(outside, 'ref-2'), { recursive: true })
  mkdirSync(join(outside, 'ref-3'), { recursive: true })
  writeFileSync(join(assets, 'p.png'), png(START_P))
  writeFileSync(join(assets, 'q.png'), png(START_Q))
  writeFileSync(join(outside, 'ref-1', 'p.png'), png(START_P))
  writeFileSync(join(outside, 'ref-2', 'q.png'), png(START_Q))
  writeFileSync(join(outside, 'ref-3', 'p.png'), png(START_P))
  const requests = join(outside, 'requests.json')
  writeFileSync(
    requests,
    JSON.stringify({
      sentences: { default: 'A check failed.', damage: 'Another piece also changed.' },
      requests: [
        {
          id: 'one',
          text: 'TEXT-ONE',
          references: 'ref-1',
          sentences: { equals: 'The piece p is not as before.' },
          rules: [
            { rule: 'equals', piece: 'p', state: 'start' },
            { rule: 'general', palette: PALETTE },
          ],
        },
        { id: 'two', text: 'TEXT-TWO', references: 'ref-2', rules: [{ rule: 'equals', piece: 'q', state: 'start' }] },
        {
          id: 'three',
          text: 'TEXT-THREE',
          references: 'ref-3',
          rules: [{ rule: 'equals', piece: 'p', state: 'start' }],
        },
      ],
    }),
  )
  const wishem = join(outside, 'fake-wishem.mjs')
  writeFileSync(wishem, FAKE_WISHEM)
  chmodSync(wishem, 0o755)
  const driver = join(outside, 'fake-driver.mjs')
  writeFileSync(driver, FAKE_DRIVER)
  chmodSync(driver, 0o755)
  return {
    root,
    driver,
    project,
    run: join(root, 'run'),
    requests,
    wishem,
    assets,
    save: (piece, rows) => {
      writeFileSync(join(assets, `${piece}.png`), png(rows))
    },
  }
}

export interface Ran {
  code: number
  out: string
  err: string
}

const QUICK: CliOptions = { quietMs: 40, quietLimitMs: 3000, pollMs: 10 }

export const cli = async (argv: string[], options: CliOptions = {}): Promise<Ran> => {
  let out = ''
  let err = ''
  const code = await runCli(argv, {
    ...QUICK,
    ...options,
    io: {
      out: (text) => {
        out += text
      },
      err: (text) => {
        err += text
      },
    },
  })
  return { code, out, err }
}

export const startRun = (world: TrialWorld, options: CliOptions = {}): Promise<Ran> =>
  cli(
    [
      'start',
      world.run,
      '--project',
      world.project,
      '--requests',
      world.requests,
      '--wishem',
      world.wishem,
      '--driver',
      world.driver,
    ],
    options,
  )
