import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { colorOf, script, updateOf, useReloadFixture } from './script-permissions.reload-support.js'

const ENV_SECRET = 'wishem-reload-env-secret-5e1a'

const SNAPSHOT =
  'JSON.stringify({ pid: process.pid, argv: process.execArgv, child: process.permission.has("child"), worker: process.permission.has("worker"), write: process.permission.has("fs.write") })'

describe('a reloaded script runs with the permission model of its process (write, environment, flags)', () => {
  const fixture = useReloadFixture()

  it(
    'gives a fault with ERR_ACCESS_DENIED when reload writes a file in the scripts folder',
    {
      timeout: 40000,
    },
    async () => {
      const construct = await fixture.start(script('start: () => undefined'))
      const target = join(await fixture.folder(), 'scripts', 'written.txt')
      await fixture.write(
        'Probe.ts',
        script(
          `start: () => undefined, reload: () => { writeFileSync(${JSON.stringify(target)}, 'x') }`,
          "import { writeFileSync } from 'node:fs'",
        ),
      )
      const state = await fixture.reloaded(construct, 2)
      expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
      await expect(access(target)).rejects.toThrow()
    },
  )

  it('gives reload no variable of the parent environment', { timeout: 40000 }, async () => {
    process.env.WISHEM_TEST_SECRET = ENV_SECRET
    try {
      const construct = await fixture.start(script('start: () => undefined'))
      await fixture.write(
        'Probe.ts',
        script("start: () => undefined, reload: () => ({ color: process.env.WISHEM_TEST_SECRET ?? 'none' })"),
      )
      const state = await fixture.reloaded(construct, 2)
      expect(updateOf(state).fault).toBeNull()
      expect(colorOf(state)).toBe('none')
      expect(JSON.stringify(state)).not.toContain(ENV_SECRET)
    } finally {
      delete process.env.WISHEM_TEST_SECRET
    }
  })

  it('runs reload in the same process with the same flags and permissions as start', { timeout: 40000 }, async () => {
    const construct = await fixture.start(script(`start: () => ({ color: ${SNAPSHOT} })`))
    const atStart = JSON.parse(String(colorOf(construct.reader.read()))) as Record<string, unknown>
    await fixture.write(
      'Probe.ts',
      script(`start: () => ({ color: ${SNAPSHOT} }), reload: () => ({ color: ${SNAPSHOT} })`),
    )
    const state = await fixture.reloaded(construct, 2)
    expect(updateOf(state).fault).toBeNull()
    const atReload = JSON.parse(String(colorOf(state))) as typeof atStart
    expect(atReload).toEqual(atStart)
    expect(atReload.argv).toContain('--permission')
    expect(atReload).toMatchObject({ child: false, worker: false, write: false })
  })
})
