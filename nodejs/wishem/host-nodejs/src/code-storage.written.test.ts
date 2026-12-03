import fs from 'node:fs'
import path from 'node:path'
import { hubInputs } from '@thrashplay/wishem-hub'
import { describe, expect, it, vi } from 'vitest'
import { useControlled } from './test/code.js'

const hooks = vi.hoisted(() => ({ readdir: undefined as undefined | ((f: string) => void) }))
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    readdir: ((f: string, ...r: unknown[]) => {
      hooks.readdir?.(f)
      return (actual.readdir as (...a: unknown[]) => unknown)(f, ...r)
    }) as typeof actual.readdir,
  }
})
const BIG = 256 * 1024
describe('code storage, a path that the storage wrote', () => {
  const { state, start, settle, afterJob } = useControlled()
  const file = (n: string) => path.join(state.rig.scripts, n)
  it('removes a written path on a rewind after a taken hand edit in an unlisted role', async () => {
    hooks.readdir = (f) => {
      if (f.endsWith('scripts')) {
        throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
      }
    }
    await start({ scripts: { 'A.ts': 'a\n' } }, false)
    hooks.readdir = undefined
    const rig = state.rig
    rig.storage.watch()
    await rig.until(() => 'scripts/A.ts' in rig.part())
    const before = rig.hub.record().length
    await afterJob(() => rig.send({ 'scripts/N.ts': 'n1\n' }))
    await rig.until(() => fs.existsSync(file('N.ts')))
    fs.writeFileSync(file('N.ts'), 'n2\n')
    await settle(rig.scripts, 'N.ts', () => rig.part()['scripts/N.ts'] === 'n2\n')
    await afterJob(() => rig.person.submit(hubInputs.rewind(before)))
    await vi.advanceTimersByTimeAsync(300)
    expect(rig.part()['scripts/N.ts']).toBeUndefined()
    expect(fs.existsSync(file('N.ts'))).toBe(false)
  })
  it('keeps a written path that became a file that is not state on a rewind', async () => {
    await start({ scripts: { 'O.ts': 'a\n' } })
    const rig = state.rig
    const before = rig.hub.record().length
    await afterJob(() => rig.send({ 'scripts/N.ts': 'n1\n' }))
    await rig.until(() => fs.existsSync(file('N.ts')))
    fs.writeFileSync(file('N.ts'), 'x'.repeat(BIG + 1))
    await vi.advanceTimersByTimeAsync(300)
    await afterJob(() => rig.person.submit(hubInputs.rewind(before)))
    await vi.advanceTimersByTimeAsync(300)
    expect(rig.part()['scripts/N.ts']).toBeUndefined()
    expect(fs.existsSync(file('N.ts'))).toBe(true)
    expect(fs.statSync(file('N.ts')).size).toBe(BIG + 1)
  })
})
