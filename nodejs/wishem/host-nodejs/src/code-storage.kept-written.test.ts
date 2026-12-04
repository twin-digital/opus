import fs from 'node:fs'
import path from 'node:path'

import { hubInputs } from '@thrashplay/wishem-hub'
import { describe, expect, it, vi } from 'vitest'

import { useControlled } from './test/code.js'

describe('code storage, a rewind past a hand edit of a path that a wish wrote', () => {
  const { state, start, settle, afterJob } = useControlled()

  it('keeps the file and names it', async () => {
    await start({
      prepare: ({ scripts }) => {
        fs.writeFileSync(path.join(scripts, '..', 'target.txt'), 'x')
        fs.symlinkSync(path.join(scripts, '..', 'target.txt'), path.join(scripts, 'Leak.ts'))
      },
    })
    const rig = state.rig
    const leak = path.join(rig.scripts, 'Leak.ts')
    const before = rig.hub.record().length
    expect(rig.part()['scripts/Leak.ts']).toBeUndefined()
    fs.rmSync(leak)
    fs.writeFileSync(leak, 'export const person = 1\n')
    await settle(rig.scripts, 'Leak.ts', () => rig.part()['scripts/Leak.ts'] === 'export const person = 1\n')
    await afterJob(() => rig.send({ 'scripts/Leak.ts': 'export const wish = 1\n' }))
    await rig.until(() => fs.readFileSync(leak, 'utf8') === 'export const wish = 1\n')
    await afterJob(() => rig.person.submit(hubInputs.rewind(before)))
    await vi.advanceTimersByTimeAsync(300)
    expect(rig.part()['scripts/Leak.ts']).toBeUndefined()
    expect(fs.readFileSync(leak, 'utf8')).toBe('export const wish = 1\n')
    expect(rig.lines).toContain(`wishem: ${leak} is not removed: it was not state at that position`)
  })

  it('removes the file of a wish delete and writes no line', async () => {
    await start({
      prepare: ({ scripts }) => {
        fs.writeFileSync(path.join(scripts, '..', 'target.txt'), 'x')
        fs.symlinkSync(path.join(scripts, '..', 'target.txt'), path.join(scripts, 'Leak.ts'))
      },
    })
    const rig = state.rig
    const leak = path.join(rig.scripts, 'Leak.ts')
    fs.rmSync(leak)
    fs.writeFileSync(leak, 'export const person = 1\n')
    await settle(rig.scripts, 'Leak.ts', () => rig.part()['scripts/Leak.ts'] === 'export const person = 1\n')
    await afterJob(() => rig.send({ 'scripts/Leak.ts': 'export const wish = 1\n' }))
    await rig.until(() => fs.readFileSync(leak, 'utf8') === 'export const wish = 1\n')
    await afterJob(() => rig.send({ 'scripts/Leak.ts': null }))
    await rig.until(() => !fs.existsSync(leak))
    await vi.advanceTimersByTimeAsync(300)
    expect(fs.existsSync(leak)).toBe(false)
    expect(rig.lines.filter((line) => line.includes('is not removed'))).toEqual([])
  })
})
