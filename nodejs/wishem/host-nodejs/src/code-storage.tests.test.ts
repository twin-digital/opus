import fs from 'node:fs'
import path from 'node:path'

import { hubInputs } from '@thrashplay/wishem-hub'
import { describe, expect, it, vi } from 'vitest'

import { readCodeFolders } from './code-folders.js'
import { useControlled } from './test/code.js'

const ONE = '{"rule":"one"}\n'
const TWO = '{"rule":"two"}\n'
const HAND = '{"rule":"hand"}\n'
const NAME = 'count-adds-one.playtest.json'

describe('the code storage with a tests folder', () => {
  const { state, start, settle, afterJob } = useControlled()
  const file = (name: string) => path.join(state.rig.tests, name)

  it('reads the play-test files and no other file at the first read', async () => {
    await start({ tests: { [NAME]: ONE, 'notes.txt': 'notes', 'Count.playtest.json': ONE } })
    expect(state.rig.part()).toEqual({ [`tests/${NAME}`]: ONE })
  })

  it('reads no tests folder when the folders have none', async () => {
    const rig = await start({ scripts: { 'Color.ts': 'a' } })
    const read = await readCodeFolders(rig.folders)
    expect(Object.keys(read.files)).toEqual(['scripts/Color.ts'])
  })

  it('writes the file of a set-files input', async () => {
    await start({ tests: {} })
    await afterJob(() => state.rig.send({ 'tests/count-adds-two.playtest.json': TWO }))
    await state.rig.until(() => fs.existsSync(file('count-adds-two.playtest.json')))
    expect(fs.readFileSync(file('count-adds-two.playtest.json'), 'utf8')).toBe(TWO)
    expect(fs.existsSync(path.join(state.rig.scripts, 'count-adds-two.playtest.json'))).toBe(false)
  })

  it('removes the file of a set-files input with null', async () => {
    await start({ tests: { [NAME]: ONE } })
    await afterJob(() => state.rig.send({ [`tests/${NAME}`]: null }))
    await state.rig.until(() => !fs.existsSync(file(NAME)))
  })

  it('takes a hand edit and a new file, and takes no file notes.txt', async () => {
    await start({ tests: { [NAME]: ONE } })
    fs.writeFileSync(file(NAME), HAND)
    await settle(state.rig.tests, NAME, () => state.rig.part()[`tests/${NAME}`] === HAND)
    fs.writeFileSync(file('notes.txt'), 'notes')
    fs.writeFileSync(file('b.playtest.json'), TWO)
    await settle(state.rig.tests, 'b.playtest.json', () => state.rig.part()['tests/b.playtest.json'] === TWO)
    expect(Object.keys(state.rig.part()).sort()).toEqual(['tests/b.playtest.json', `tests/${NAME}`])
  })

  it('keeps the hand edit that a rewind replaces', async () => {
    await start({ tests: { [NAME]: ONE } })
    fs.writeFileSync(file(NAME), HAND)
    await settle(state.rig.tests, NAME, () => state.rig.part()[`tests/${NAME}`] === HAND)
    const count = state.rig.syncs.length
    await state.rig.person.submit(hubInputs.rewind(0))
    await state.rig.until(() => state.rig.syncs.length > count && fs.readFileSync(file(NAME), 'utf8') === ONE)
    await vi.advanceTimersByTimeAsync(50)
    expect(state.rig.replaced()).toEqual([`tests/${NAME}=${HAND}`])
  })

  it('does not write a tests folder that is read only', async () => {
    await start({ tests: { [NAME]: ONE }, readOnly: ['tests'] })
    await state.rig.send({ [`tests/${NAME}`]: TWO }).catch(() => undefined)
    await vi.advanceTimersByTimeAsync(300)
    expect(fs.readFileSync(file(NAME), 'utf8')).toBe(ONE)
  })
})
