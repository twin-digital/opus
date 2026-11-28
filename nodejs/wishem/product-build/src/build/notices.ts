import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BuildError } from './build-error.js'
import { cleanModuleId } from './module-check.js'

const NOTICE = `Wishem and the code of this product.
All rights reserved.

The files of this folder also hold code of other packages. THIRD-PARTY-NOTICES.txt gives the licence of each package.
`

const LICENSE_FILE = /^(?:licen[sc]e|copying)(?:[.-].*)?$/i

/** Gives the folder of the package that holds a module, or undefined for a module outside `node_modules`. */
const packageFolder = (id: string): string | undefined => {
  const marker = '/node_modules/'
  const at = id.lastIndexOf(marker)
  if (at === -1) {
    return undefined
  }
  const rest = id.slice(at + marker.length).split('/')
  const length = rest[0]?.startsWith('@') ? 2 : 1
  return id.slice(0, at + marker.length) + rest.slice(0, length).join('/')
}

interface Notice {
  name: string
  version: string
  license: string
}

const readNotice = async (folder: string): Promise<Notice> => {
  const manifest = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as {
    name: string
    version: string
  }
  const file = (await readdir(folder)).sort().find((name) => LICENSE_FILE.test(name))
  if (file === undefined) {
    throw new BuildError('notice', `wishem: the package ${manifest.name} ${manifest.version} has no licence file`)
  }
  return {
    name: manifest.name,
    version: manifest.version,
    license: (await readFile(join(folder, file), 'utf8')).trim(),
  }
}

/** Writes `NOTICE.txt` and `THIRD-PARTY-NOTICES.txt` for the packages that the modules come from. */
export const writeNotices = async (out: string, moduleIds: readonly string[]): Promise<void> => {
  const folders = new Set(
    moduleIds.flatMap((id) => {
      const folder = packageFolder(cleanModuleId(id))
      return folder === undefined ? [] : [folder]
    }),
  )
  const notices = new Map<string, Notice>()
  for (const folder of folders) {
    const notice = await readNotice(folder)
    notices.set(`${notice.name}@${notice.version}`, notice)
  }
  const entries = [...notices.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
  )
  const text =
    entries.length === 0 ?
      'This product holds no third-party package.\n'
    : entries.map((entry) => `${entry.name} ${entry.version}\n\n${entry.license}\n`).join(`\n${'-'.repeat(60)}\n\n`)
  await writeFile(join(out, 'NOTICE.txt'), NOTICE)
  await writeFile(join(out, 'THIRD-PARTY-NOTICES.txt'), text)
}
