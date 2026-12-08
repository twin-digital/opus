import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { script, updateOf, useReloadFixture } from './script-permissions.reload-support.js'

const SECRET = 'wishem-reload-test-secret-2b9d'

describe('a reloaded script runs with the permission model of its process (reads, child process, worker)', () => {
  const fixture = useReloadFixture()

  /**
   * Starts a script that reads nothing, changes it to `reload`, and gives the state after the reload.
   */
  const reloadWith = async (reload: string, head = '') => {
    const construct = await fixture.start(script('start: () => undefined'))
    await writeFile(join(await fixture.folder(), 'secret.txt'), SECRET)
    await fixture.write('Probe.ts', script(`start: () => undefined, reload: () => { ${reload} }`, head))
    return fixture.reloaded(construct, 2)
  }

  it('gives a fault with ERR_ACCESS_DENIED when reload reads a file', { timeout: 35000 }, async () => {
    const path = JSON.stringify(join(await fixture.folder(), 'secret.txt'))
    const state = await reloadWith(
      `return { color: readFileSync(${path}, 'utf8') }`,
      "import { readFileSync } from 'node:fs'",
    )
    expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(state.store)).not.toContain(SECRET)
  })

  it('gives a fault with ERR_ACCESS_DENIED when reload starts a child process', { timeout: 35000 }, async () => {
    const state = await reloadWith("spawnSync('node', ['--version'])", "import { spawnSync } from 'node:child_process'")
    expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
  })

  it('gives a fault with ERR_ACCESS_DENIED when reload starts a worker thread', { timeout: 35000 }, async () => {
    const worker = join(await fixture.folder(), 'worker.mjs')
    await writeFile(worker, 'export {}\n')
    const state = await reloadWith(
      `new Worker(${JSON.stringify(worker)})`,
      "import { Worker } from 'node:worker_threads'",
    )
    expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
  })

  it(
    'gives the reason of a failed reload with ERR_ACCESS_DENIED when a code file reads a file at load',
    {
      timeout: 35000,
    },
    async () => {
      const construct = await fixture.start(script('start: () => undefined'))
      const path = JSON.stringify(join(await fixture.folder(), 'secret.txt'))
      await writeFile(join(await fixture.folder(), 'secret.txt'), SECRET)
      await fixture.write(
        'Probe.ts',
        script('start: () => undefined', `import { readFileSync } from 'node:fs'\nreadFileSync(${path}, 'utf8')`),
      )
      const deadline = Date.now() + 15000
      while (updateOf(construct.reader.read()).reloadError === null) {
        if (Date.now() > deadline) {
          throw new Error('timeout: the failed reload')
        }
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      const state = construct.reader.read()
      expect(updateOf(state).reloadError?.message).toContain('ERR_ACCESS_DENIED')
      expect(updateOf(state).reloadError?.message).toContain('Probe.ts')
      expect(updateOf(state).version).toBe(1)
      expect(JSON.stringify(state)).not.toContain(SECRET)
    },
  )
})
