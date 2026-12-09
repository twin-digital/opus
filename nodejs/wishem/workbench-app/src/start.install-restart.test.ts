// @vitest-environment node
import { cpSync, mkdtempSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { packagesInputs, type PackagesPart } from '@thrashplay/wishem-core'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { addPackage, makeLayout, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { startWorkbench, type Workbench } from '../scripts/start.js'

const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))

vi.mock('vite', async (importActual) => {
  const actual = await importActual<typeof import('vite')>()
  return {
    searchForWorkspaceRoot: actual.searchForWorkspaceRoot,
    createServer: () =>
      Promise.resolve({
        listen: () => Promise.resolve(),
        httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
        close: () => Promise.resolve(),
      }),
  }
})
vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const WAIT_MS = 15_000
const TEST_MS = 60_000
// Below WAIT_MS, so the host closes its process before the wait ends.
const HOST_START_MS = 12_000

describe('a restart of the workbench scripts while an install runs', { timeout: TEST_MS }, () => {
  let folder = ''
  let workbench: Workbench | undefined

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-install-restart-'))
  })

  afterEach(async () => {
    try {
      await workbench?.close()
    } finally {
      workbench = undefined
      await rm(folder, { recursive: true, force: true })
    }
  })

  it('gives the status installed with no restart at the end of the install', async () => {
    const project = join(folder, 'project')
    const model = join(folder, 'model')
    const scripts = join(project, 'workbench', 'scripts')
    const script = join(scripts, 'Probe.ts')
    const code = 'export default {}\n'
    await mkdir(project, { recursive: true })
    cpSync(baseModel, model, { recursive: true })
    await makeLayout(project, [PNG])
    await writeFile(
      join(scripts, 'Probe.script.json'),
      JSON.stringify({ componentType: 'ct_11111111-1111-4111-8111-111111111111', props: {} }),
    )
    await writeFile(script, code)

    const lines: string[] = []
    let finish: (() => void) | undefined
    workbench = await startWorkbench({
      model,
      scripts,
      startTimeoutMs: HOST_START_MS,
      viewTypes: false,
      port: 0,
      hubPort: 0,
      log: (line) => lines.push(line),
      packages: {
        root: project,
        workspaceText: 'packages:\n  - workbench\n  - product\n',
        npmrcText: undefined,
        first: { ok: true },
        view: () => Promise.resolve({ ok: false, reason: 'fake view' }),
        // The new version is on the disk, and the install ends when the test calls `finish`.
        install: async () => {
          await rm(join(project, 'workbench', 'node_modules', 'png'), { recursive: true, force: true })
          await addPackage(project, { ...PNG, version: '2.0.0' })
          await new Promise<void>((resolve) => {
            finish = resolve
          })
          return { ok: true }
        },
      },
    })
    const construct = await (hostModule.startConstruct.mock.results.at(-1)?.value as Promise<Construct>)
    const part = () => construct.hub.read().packages as PackagesPart

    await construct.hub.attach({ id: 'client', kind: 'input' }).submit(packagesInputs.install())
    await vi.waitFor(
      () => {
        expect(finish).toBeDefined()
      },
      { timeout: WAIT_MS },
    )
    await writeFile(script, code)
    await vi.waitFor(
      () => {
        expect(lines.some((line) => line.startsWith('wishem: the workbench scripts started again'))).toBe(true)
      },
      { timeout: WAIT_MS },
    )
    expect(part().install.status).toBe('running')

    finish?.()
    await vi.waitFor(
      () => {
        expect(part().installed.workbench).toEqual({ png: '2.0.0' })
        expect(part().install).toEqual({ status: 'installed' })
      },
      { timeout: WAIT_MS },
    )
  })
})
