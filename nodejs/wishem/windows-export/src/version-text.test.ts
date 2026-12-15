import { NtExecutable, NtExecutableResource, Resource } from 'resedit'
import { describe, expect, it } from 'vitest'
import { fakeExecutable } from './testing.js'
import { setVersionText } from './version-text.js'

const read = (bytes: Uint8Array) => {
  const resources = NtExecutableResource.from(NtExecutable.from(bytes, { ignoreCert: true }))
  const [version] = Resource.VersionInfo.fromEntries(resources.entries)
  return version
}

describe('setVersionText', () => {
  it('starts from a fake executable with the version text of GitHub, Inc.', () => {
    const version = read(fakeExecutable())
    const [language] = version.getAllLanguagesForStringValues()
    expect(version.getStringValues(language).CompanyName).toBe('GitHub, Inc.')
  })

  it('writes the name in five strings of each language', () => {
    const version = read(setVersionText(fakeExecutable(), 'My Game'))
    const languages = version.getAllLanguagesForStringValues()
    expect(languages).toHaveLength(2)
    for (const language of languages) {
      expect(version.getStringValues(language)).toMatchObject({
        ProductName: 'My Game',
        FileDescription: 'My Game',
        InternalName: 'My Game',
        CompanyName: 'My Game',
        OriginalFilename: 'My Game.exe',
      })
    }
  })

  it('writes 1.0.0.0 as the file version and the product version', () => {
    const { fixedInfo } = read(setVersionText(fakeExecutable(), 'My Game'))
    expect([
      fixedInfo.fileVersionMS,
      fixedInfo.fileVersionLS,
      fixedInfo.productVersionMS,
      fixedInfo.productVersionLS,
    ]).toEqual([0x0001_0000, 0, 0x0001_0000, 0])
  })
})
