// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MADE_LINE } from '../tests/made-line.js'

const root = resolve(import.meta.dirname, '..')
const RUN_MS = 60_000
const TEST_MS = 90_000

const run = (args: string[]) =>
  spawnSync(process.execPath, ['--import', './tests/tell-made-folders.ts', 'scripts/e2e-server.ts', ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: RUN_MS,
    killSignal: 'SIGKILL',
  })

/**
 * The folders that the server made in the package. Other servers make folders there at the same time.
 */
const madeBy = (output: string) =>
  output
    .split('\n')
    .filter((line) => line.startsWith(MADE_LINE))
    .map((line) => line.slice(MADE_LINE.length))
    .filter((folder) => dirname(folder) === root)

describe('e2e-server with a start that fails', () => {
  it.each(['list', 'write-tools', 'agent-ring', 'packages', 'agent-packages', 'asset-list', 'tasks'])(
    'leaves no new folder of --%s when the workbench does not start',
    { timeout: TEST_MS },
    (mode) => {
      const result = run([`--${mode}`, '--port', '99999'])

      expect(result.status).toBe(1)
      expect(result.stderr).toContain('99999')
      expect(madeBy(result.stdout)).not.toEqual([])
      expect(madeBy(result.stdout).filter((folder) => existsSync(folder))).toEqual([])
    },
  )

  it('leaves no new folder when a copy fails before the start of the workbench', { timeout: TEST_MS }, () => {
    const temporary = mkdtempSync(join(tmpdir(), 'wishem-e2e-start-failure-'))
    const file = join(temporary, 'not-a-folder')
    writeFileSync(file, '')

    const result = run(['--image-list', '--port', '0', '--model-copy', file])
    rmSync(temporary, { recursive: true, force: true })

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('ERR_FS_CP_DIR_TO_NON_DIR')
    expect(madeBy(result.stdout)).not.toEqual([])
    expect(madeBy(result.stdout).filter((folder) => existsSync(folder))).toEqual([])
  })
})
