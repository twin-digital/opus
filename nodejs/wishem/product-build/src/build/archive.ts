import { basename, dirname } from 'node:path'
import { create } from 'tar'

/**
 * Writes `archive` (a `.tar.gz` file) that holds `folder` under the name `name`. The default name is the name of
 * `folder`. The archive holds no file of `folder` that has a name in `skip`.
 */
export const writeArchive = async (
  folder: string,
  archive: string,
  name = basename(folder),
  skip: readonly string[] = [],
): Promise<void> => {
  const own = basename(folder)
  await create(
    {
      gzip: true,
      file: archive,
      cwd: dirname(folder),
      portable: true,
      filter: (path) => !skip.includes(path.slice(own.length + 1)),
      onWriteEntry: (entry) => {
        entry.path = `${name}${entry.path.slice(own.length)}`
      },
    },
    [own],
  )
}
