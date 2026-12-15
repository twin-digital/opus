// @vitest-environment node
/**
 * The sources of the actions of a person, and the option `isPerson` of the update subsystem of the workbench construct.
 */
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AGENT_ID, AGENT_RUNNER_ID } from '@thrashplay/wishem-agent/wishes'
import { newWishId } from '@thrashplay/wishem-agent'
import { CONSTRUCT_MANAGER_ID } from '@thrashplay/wishem-construct-manager'
import type { ScriptHostOptions } from '@thrashplay/wishem-construct-manager/node'
import { PACKAGES_FILES_ID, PROBLEMS_REPORTER_ID } from '@thrashplay/wishem-core'
import { PRODUCT_FILES_ID } from '@thrashplay/wishem-host-nodejs'
import { HUB_ID, type Hub, type Port } from '@thrashplay/wishem-hub'
import { RECONCILER_SOURCE } from '@thrashplay/wishem-image-pipeline'
import { BUILD_RUNNER_ID } from '@thrashplay/wishem-product-build/part'
import { TASK_STORAGE_ID, UPDATE_ID } from '@thrashplay/wishem-update'
import { EXPORT_RUNNER_ID } from '@thrashplay/wishem-windows-export/part'
import { describe, expect, it, vi } from 'vitest'
import { inputSender } from '../scripts/call-tools.js'
import { isPerson } from '../scripts/pipelines.js'
import { startWorkbench } from '../scripts/start.js'

const seen = vi.hoisted(() => ({ host: undefined as ScriptHostOptions | undefined }))

vi.mock('@thrashplay/wishem-construct-manager/node', async (importActual) => ({
  ...(await importActual<typeof import('@thrashplay/wishem-construct-manager/node')>()),
  // The start ends here, so the test starts no process.
  startScriptHost: (options: ScriptHostOptions) => {
    seen.host = options
    return Promise.reject(new Error('the test ends the start'))
  },
}))

/**
 * The source of the port that `call-tools.ts` attaches.
 */
const callToolsSource = async (): Promise<string> => {
  let source = ''
  const attach: Hub['attach'] = ({ id }) => {
    source = id
    return { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) } as unknown as Port
  }
  await inputSender({ attach }).send({ type: 'update/send', payload: {} })
  return source
}

describe('isPerson', () => {
  it('is true for the input source of a page', () => {
    expect(isPerson('page-0123456789abcdef-input')).toBe(true)
  })

  it('is true for the source of a wish', () => {
    expect(isPerson(newWishId())).toBe(true)
  })

  it('is true for the source of call-tools', async () => {
    expect(isPerson(await callToolsSource())).toBe(true)
  })

  it.each([
    RECONCILER_SOURCE,
    `${RECONCILER_SOURCE}-reader`,
    UPDATE_ID,
    HUB_ID,
    AGENT_ID,
    AGENT_RUNNER_ID,
    BUILD_RUNNER_ID,
    EXPORT_RUNNER_ID,
    CONSTRUCT_MANAGER_ID,
    TASK_STORAGE_ID,
    PRODUCT_FILES_ID,
    PACKAGES_FILES_ID,
    PROBLEMS_REPORTER_ID,
    // The IDs that no entry exports.
    'change-runner',
    'task-runner',
    'scripts',
    'files',
    'code-files',
    'product-code-files',
    'clock',
    'session-log',
  ])('is false for the subsystem %s', (source) => {
    expect(isPerson(source)).toBe(false)
  })

  it.each(['page-0123456789abcdef', 'page-controls', 'call-tools-reader', 'wish-1'])('is false for %s', (source) => {
    expect(isPerson(source)).toBe(false)
  })
})

describe('the start of the workbench', () => {
  it('gives isPerson to the update subsystem of the workbench construct', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'wishem-person-sources-'))
    try {
      cpSync(join(import.meta.dirname, '..', 'tests', 'fixtures', 'tasks-status'), folder, { recursive: true })
      await expect(
        startWorkbench({
          model: join(folder, 'workbench', 'model'),
          scripts: join(folder, 'workbench', 'scripts'),
          viewTypes: false,
          port: 0,
          hubPort: 0,
          secretsFile: join(folder, 'secrets.json'),
          log: () => undefined,
        }),
      ).rejects.toThrow('the workbench scripts are not correct')
      expect(seen.host?.isPerson).toBeTypeOf('function')
      expect(seen.host?.isPerson).toBe(isPerson)
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }, 30_000)
})
