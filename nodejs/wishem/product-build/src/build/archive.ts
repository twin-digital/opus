import { basename, dirname } from 'node:path'
import { create } from 'tar'

/** Writes `archive` (a `.tar.gz` file) that holds `folder` under its own name. */
export const writeArchive = async (folder: string, archive: string): Promise<void> => {
  await create({ gzip: true, file: archive, cwd: dirname(folder), portable: true }, [basename(folder)])
}
