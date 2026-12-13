// Spike #2299: puts builds into an Electron release and writes the folder and the zip. Linux only, no Windows tool.
// Usage: node pack.mjs <platform: win32|linux> <release.zip> <builds folder> <out folder> <node_modules of resedit> <build>...
import { execFileSync } from 'node:child_process'
import { cpSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gameIcon } from './icon.mjs'

const NAME = 'Sample Product'
const [platform, release, builds, out, modules, ...names] = process.argv.slice(2)
const folder = resolve(out)

execFileSync('unzip', ['-q', release, '-d', folder])
cpSync(join(import.meta.dirname, 'app'), join(folder, 'resources', 'app'), { recursive: true })
for (const name of names) {
  cpSync(join(builds, name), join(folder, 'resources', 'app', 'builds', name), { recursive: true })
}

if (platform === 'win32') {
  const ResEdit = await import(pathToFileURL(join(resolve(modules), 'resedit', 'dist', 'index.js')).href)
  const exe = join(folder, `${NAME}.exe`)
  renameSync(join(folder, 'electron.exe'), exe)
  const binary = ResEdit.NtExecutable.from(readFileSync(exe), { ignoreCert: true })
  const resources = ResEdit.NtExecutableResource.from(binary)
  const [group] = ResEdit.Resource.IconGroupEntry.fromEntries(resources.entries)
  const icon = ResEdit.Data.IconFile.from(gameIcon())
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries,
    group.id,
    group.lang,
    icon.icons.map((item) => item.data),
  )
  const [version] = ResEdit.Resource.VersionInfo.fromEntries(resources.entries)
  const [language] = version.getAllLanguagesForStringValues()
  version.setStringValues(language, {
    ProductName: NAME,
    FileDescription: NAME,
    InternalName: NAME,
    OriginalFilename: `${NAME}.exe`,
    CompanyName: NAME,
  })
  version.setFileVersion(1, 0, 0, 0)
  version.setProductVersion(1, 0, 0, 0)
  version.outputToResourceEntries(resources.entries)
  resources.outputResource(binary)
  writeFileSync(exe, Buffer.from(binary.generate()))
} else {
  renameSync(join(folder, 'electron'), join(folder, 'sample-product'))
}

const zip = `${folder}.zip`
execFileSync('zip', ['-q', '-r', '-y', '-9', zip, '.'], { cwd: folder })
console.log(`${zip}: ${String(statSync(zip).size)} bytes`)
