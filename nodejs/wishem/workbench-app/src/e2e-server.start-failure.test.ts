// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const RUN_MS = 60_000
const TEST_MS = 90_000

// No other Vitest file starts these modes, but `test:ui` does: do not run the two at the same time in one checkout.
const newFolders = (mode: string) =>
  readdirSync(root).filter((name) => new RegExp(`^\\.e2e-${mode}-(?:[a-z-]+-)?[A-Za-z0-9]{6}$`).test(name))

const run = (args: string[]) =>
  spawnSync(process.execPath, ['scripts/e2e-server.ts', ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: RUN_MS,
    killSignal: 'SIGKILL',
  })

describe('e2e-server with a start that fails', () => {
  it.each(['list', 'write-tools', 'agent-ring', 'packages', 'agent-packages', 'asset-list', 'tasks'])(
    'leaves no new folder of --%s when the workbench does not start',
    { timeout: TEST_MS },
    (mode) => {
      const before = newFolders(mode)

      const result = run([`--${mode}`, '--port', '99999'])

      expect(result.status).toBe(1)
      expect(result.stderr).toContain('99999')
      expect(newFolders(mode)).toEqual(before)
    },
  )

  it('leaves no new folder when a copy fails before the start of the workbench', { timeout: TEST_MS }, () => {
    const temporary = mkdtempSync(join(tmpdir(), 'wishem-e2e-start-failure-'))
    const file = join(temporary, 'not-a-folder')
    writeFileSync(file, '')
    const before = newFolders('image-list')

    const result = run(['--image-list', '--port', '0', '--model-copy', file])
    rmSync(temporary, { recursive: true, force: true })

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('ERR_FS_CP_DIR_TO_NON_DIR')
    expect(newFolders('image-list')).toEqual(before)
  })
})
