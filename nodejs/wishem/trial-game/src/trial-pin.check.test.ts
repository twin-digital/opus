import { createHash } from 'node:crypto'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { checkPin } from './index.js'
import { createPinFixture, git, writeFakeInstall, writePinRecord, type PinFixture } from './trial-pin.fixture.js'

const TEST_TIMEOUT_MS = 60_000
const fixtures: PinFixture[] = []

const fixture = async (): Promise<PinFixture> => {
  const made = await createPinFixture()
  fixtures.push(made)
  return made
}

afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((made) => made.cleanup()))
})

const sha256 = (data: Buffer): string => createHash('sha256').update(data).digest('hex')

const faultsOf = async (made: PinFixture): Promise<string[]> => {
  const result = await checkPin(made.folder, { repo: made.repo })
  if (result.ok) {
    throw new Error('the check passed')
  }
  return result.faults
}

describe('checkPin', () => {
  it(
    'passes a pin that agrees and gives the sha256 of the record file',
    async () => {
      const made = await fixture()
      const result = await checkPin(made.folder, { repo: made.repo })
      expect(result).toEqual({
        ok: true,
        pin: made.pin,
        pinSha256: sha256(await readFile(join(made.folder, 'trial-pin.json'))),
      })
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reports a folder with no record',
    async () => {
      const made = await fixture()
      await rm(join(made.folder, 'trial-pin.json'))
      expect(await faultsOf(made)).toEqual([`trial-pin: ${join(made.folder, 'trial-pin.json')} does not exist`])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reports a record that is not a pin record',
    async () => {
      const made = await fixture()
      await writePinRecord(made.folder, { ...made.pin, sha256: 7 })
      expect(await faultsOf(made)).toEqual([`trial-pin: ${join(made.folder, 'trial-pin.json')} is not a pin record`])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reports a changed archive byte',
    async () => {
      const made = await fixture()
      const changed = Buffer.from('fake archive!\n')
      await writeFile(join(made.folder, made.pin.archive), changed)
      expect(await faultsOf(made)).toEqual([
        `trial-pin: ${made.pin.archive} has sha256 ${sha256(changed)}, not ${made.pin.sha256}`,
      ])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reports a different installed version',
    async () => {
      const made = await fixture()
      await writeFakeInstall(made.folder, '9.9.9')
      expect(await faultsOf(made)).toEqual([
        `trial-pin: the installed workbench has version 9.9.9, not ${made.pin.version}`,
      ])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reports a version that does not name the commit',
    async () => {
      const made = await fixture()
      const version = '0.0.0-asset-trial-1.gaaaaaaaaaaaa'
      await writePinRecord(made.folder, { ...made.pin, version })
      await writeFakeInstall(made.folder, version)
      expect(await faultsOf(made)).toEqual([`trial-pin: version ${version} does not name commit ${made.commit}`])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reports a missing tag',
    async () => {
      const made = await fixture()
      await git(made.repo, 'tag', '-d', made.pin.tag)
      expect(await faultsOf(made)).toEqual([`trial-pin: tag ${made.pin.tag} does not exist`])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reports a tag on another commit',
    async () => {
      const made = await fixture()
      await writeFile(join(made.repo, 'file.txt'), 'two\n')
      await git(made.repo, 'commit', '--quiet', '--no-gpg-sign', '-a', '-m', 'two')
      const other = await git(made.repo, 'rev-parse', 'HEAD')
      await git(made.repo, 'tag', '-f', '-a', '--no-sign', made.pin.tag, '-m', 'moved')
      expect(await faultsOf(made)).toEqual([`trial-pin: tag ${made.pin.tag} is on ${other}, not ${made.commit}`])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reports a bin with no wishem actions',
    async () => {
      const made = await fixture()
      await writeFakeInstall(
        made.folder,
        made.pin.version,
        'process.stderr.write("usage: wishem\\n")\nprocess.exit(2)\n',
      )
      expect(await faultsOf(made)).toEqual(['trial-pin: the installed workbench has no wishem actions'])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'gives one line for each of two faults',
    async () => {
      const made = await fixture()
      await writeFakeInstall(made.folder, '9.9.9')
      await git(made.repo, 'tag', '-d', made.pin.tag)
      expect(await faultsOf(made)).toEqual([
        `trial-pin: the installed workbench has version 9.9.9, not ${made.pin.version}`,
        `trial-pin: tag ${made.pin.tag} does not exist`,
      ])
    },
    TEST_TIMEOUT_MS,
  )
})
