// Test support: a small release with the files that the export reads, changes, or drops.
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { buffer } from 'node:stream/consumers'
import { pathToFileURL } from 'node:url'
import { NtExecutable, NtExecutableResource, Resource } from 'resedit'
import { ZipFile } from 'yazl'
import { ELECTRON_RELEASE } from './release.js'
import type { ElectronRelease } from './release.js'

const LANGUAGES = [1033, 1031]

/**
 * Gives an empty PE executable with a version text of `GitHub, Inc.` in two languages.
 */
export const fakeExecutable = (): Buffer => {
  const executable = NtExecutable.createEmpty()
  const resources = NtExecutableResource.from(executable)
  const version = Resource.VersionInfo.createEmpty()
  version.lang = 1033
  for (const lang of LANGUAGES) {
    version.setStringValues(
      { lang, codepage: 1200 },
      { CompanyName: 'GitHub, Inc.', ProductName: 'Electron', FileDescription: 'Electron' },
    )
  }
  version.outputToResourceEntries(resources.entries)
  resources.outputResource(executable)
  return Buffer.from(executable.generate())
}

/**
 * Writes a fake Electron release into `folder` and gives its description, with a `file:` URL and the SHA-256.
 */
export const writeFakeRelease = async (folder: string): Promise<ElectronRelease> => {
  const zip = new ZipFile()
  const entries: [string, Buffer][] = [
    ['electron.exe', fakeExecutable()],
    ['resources/default_app.asar', Buffer.from('default app')],
    ['LICENSE', Buffer.from('license')],
    ['LICENSES.chromium.html', Buffer.from('<p>licenses</p>')],
    ['locales/en-US.pak', Buffer.from('locale')],
  ]
  for (const [name, bytes] of entries) {
    zip.addBuffer(bytes, name)
  }
  zip.end()
  const bytes = await buffer(zip.outputStream)
  const file = join(folder, ELECTRON_RELEASE.fileName)
  await mkdir(folder, { recursive: true })
  await writeFile(file, bytes)
  return {
    version: ELECTRON_RELEASE.version,
    fileName: ELECTRON_RELEASE.fileName,
    url: pathToFileURL(file).href,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }
}
