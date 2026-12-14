import { NtExecutable, NtExecutableResource, Resource } from 'resedit'

/**
 * Gives the bytes of the executable with `name` in its version text and the version 1.0.0.0. The signature of the
 * executable is removed.
 */
export const setVersionText = (bytes: Uint8Array, name: string): Buffer => {
  const executable = NtExecutable.from(bytes, { ignoreCert: true })
  const resources = NtExecutableResource.from(executable)
  const versions = Resource.VersionInfo.fromEntries(resources.entries)
  for (const version of versions) {
    for (const language of version.getAllLanguagesForStringValues()) {
      version.setStringValues(language, {
        ProductName: name,
        FileDescription: name,
        InternalName: name,
        CompanyName: name,
        OriginalFilename: `${name}.exe`,
      })
    }
    version.setFileVersion(1, 0, 0, 0)
    version.setProductVersion(1, 0, 0, 0)
    version.outputToResourceEntries(resources.entries)
  }
  resources.outputResource(executable)
  return Buffer.from(executable.generate())
}
