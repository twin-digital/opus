import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { checkPin } from '@thrashplay/wishem-trial-game/trial-pin'
import { createPinFixture, git, type PinFixture } from '@thrashplay/wishem-trial-game/trial-pin.fixture'
import { PinError, readPin } from './pin.js'

const TEST_TIMEOUT_MS = 30_000

const cleanups: (() => Promise<void>)[] = []

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()?.()
  }
})

const fixture = async (): Promise<PinFixture> => {
  const made = await createPinFixture()
  cleanups.push(made.cleanup)
  return made
}

const faultsOf = async (promise: Promise<unknown>): Promise<string[]> => {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  )
  expect(error).toBeInstanceOf(PinError)
  return (error as PinError).faults
}

describe('readPin', () => {
  it(
    'gives the pin of a pin that agrees',
    async () => {
      const { repo, folder, pin } = await fixture()
      const result = await readPin(folder, { cwd: repo })
      const check = await checkPin(folder, { repo })
      const sha256 = createHash('sha256')
        .update(await readFile(join(folder, 'trial-pin.json')))
        .digest('hex')
      expect(check.ok).toBe(true)
      expect(result).toEqual({
        trial: pin.trial,
        tag: pin.tag,
        commit: pin.commit,
        sha256,
      })
      if (check.ok) {
        expect(result.sha256).toBe(check.pinSha256)
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'resolves a relative folder against cwd',
    async () => {
      const { repo, folder, pin } = await fixture()
      const result = await readPin(relative(repo, folder), { cwd: repo })
      expect(result.commit).toBe(pin.commit)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses a changed archive byte',
    async () => {
      const { repo, folder, pin } = await fixture()
      await writeFile(join(folder, pin.archive), 'fake archive!\n')
      const faults = await faultsOf(readPin(folder, { cwd: repo }))
      expect(faults).toHaveLength(1)
      expect(faults[0]).toContain('has sha256')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses a deleted tag',
    async () => {
      const { repo, folder, pin } = await fixture()
      await git(repo, 'tag', '-d', pin.tag)
      const faults = await faultsOf(readPin(folder, { cwd: repo }))
      expect(faults).toEqual([`trial-pin: tag ${pin.tag} does not exist`])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'gives two faults in order',
    async () => {
      const { repo, folder, pin } = await fixture()
      await writeFile(join(folder, pin.archive), 'fake archive!\n')
      await git(repo, 'tag', '-d', pin.tag)
      const faults = await faultsOf(readPin(folder, { cwd: repo }))
      expect(faults).toHaveLength(2)
      expect(faults[0]).toContain('has sha256')
      expect(faults[1]).toBe(`trial-pin: tag ${pin.tag} does not exist`)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses a cwd that is not in a repository',
    async () => {
      const { folder } = await fixture()
      const outside = await mkdtemp(join(tmpdir(), 'art-judge-pin-'))
      cleanups.push(() => rm(outside, { recursive: true, force: true }))
      const faults = await faultsOf(readPin(folder, { cwd: outside }))
      expect(faults).toEqual([`wishem-art-judge: --pin needs a git repository at ${outside}`])
    },
    TEST_TIMEOUT_MS,
  )
})
