import { readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { BuildError } from './build-error.js'
import { cleanModuleId } from './module-check.js'

const PRODUCT_NOTICE = `Wishem and the code of this product.
All rights reserved.

The files of this folder also hold code of other packages. THIRD-PARTY-NOTICES.txt gives the licence of each package.
`

const WISHEM_PREFIX = '@thrashplay/wishem-'

const LICENSE_FILE = /^(?:licen[sc]e|copying)(?:[.-].*)?$/i

/**
 * Gives the folder of the package that holds a module, or undefined for a module outside `node_modules`.
 */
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

/**
 * The base name of a package folder, with two segments for a scope.
 */
export const folderName = (folder: string): string => {
  const scope = basename(dirname(folder))
  return scope.startsWith('@') ? `${scope}/${basename(folder)}` : basename(folder)
}

const readNotice = async (folder: string): Promise<Notice | undefined> => {
  const manifest = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as {
    name?: unknown
    version?: unknown
  }
  const name = typeof manifest.name === 'string' ? manifest.name : folderName(folder)
  const version = typeof manifest.version === 'string' ? manifest.version : '(no version)'
  if (name.startsWith(WISHEM_PREFIX)) {
    return undefined
  }
  const files = (await readdir(folder)).sort().filter((file) => LICENSE_FILE.test(file))
  if (files.length === 0) {
    throw new BuildError('notice', `wishem: the package ${name} ${version} has no licence file`)
  }
  return {
    name,
    version,
    license: (await Promise.all(files.map(async (file) => (await readFile(join(folder, file), 'utf8')).trim()))).join(
      '\n\n',
    ),
  }
}

export interface NoticeOptions {
  /**
   * The text of `NOTICE.txt`. The default is the notice of a product build.
   */
  notice?: string
  /**
   * The text of `THIRD-PARTY-NOTICES.txt` when no third-party package gives an entry. The default fits a product build.
   */
  noThirdPartyNote?: string
}

/**
 * Writes `NOTICE.txt` and `THIRD-PARTY-NOTICES.txt` for the packages that the modules come from.
 * A package with a name that starts with `@thrashplay/wishem-` is not a third party.
 */
export const writeNotices = async (
  out: string,
  moduleIds: readonly string[],
  options: NoticeOptions = {},
): Promise<void> => {
  const folders = new Set(
    moduleIds.flatMap((id) => {
      const folder = packageFolder(cleanModuleId(id))
      return folder === undefined ? [] : [folder]
    }),
  )
  const notices = new Map<string, Notice>()
  for (const folder of folders) {
    const notice = await readNotice(folder)
    if (notice === undefined) {
      continue
    }
    notices.set(`${notice.name}@${notice.version}`, notice)
  }
  const entries = [...notices.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
  )
  const text =
    entries.length === 0 ?
      (options.noThirdPartyNote ?? 'This product holds no third-party package.\n')
    : entries.map((entry) => `${entry.name} ${entry.version}\n\n${entry.license}\n`).join(`\n${'-'.repeat(60)}\n\n`)
  await writeFile(join(out, 'NOTICE.txt'), options.notice ?? PRODUCT_NOTICE)
  await writeFile(join(out, 'THIRD-PARTY-NOTICES.txt'), text)
}
