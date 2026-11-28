import { randomBytes } from 'node:crypto'
import { cp, mkdir, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { modelFolder } from '@thrashplay/wishem-workbench'
import { ProjectError, projectPaths, type ProjectPaths } from './project-paths.js'

/** Quotes a path for a shell. */
export const quote = (path: string) => (/^[\w./@%+=:,-]+$/.test(path) ? path : `'${path.replaceAll("'", "'\\''")}'`)

const readme = (root: string, name: string) =>
  [
    'This is a Wishem project.',
    '',
    'Start the workbench:',
    `  cd ${quote(root)}`,
    '  wishem workbench',
    '',
    'Build the product:',
    `  cd ${quote(root)}`,
    `  wishem build --product product/model --product-code ./product/behaviors.mjs --product-views product/views/react --name ${name} --out build/${name}`,
    '',
  ].join('\n')

const writeLayout = async (staging: string, root: string) => {
  await mkdir(join(staging, 'product', 'model', 'definitions'), { recursive: true })
  await mkdir(join(staging, 'product', 'views', 'react'), { recursive: true })
  await cp(modelFolder, join(staging, 'workbench', 'model'), { recursive: true })
  await writeFile(join(staging, 'product', 'model', 'state.json'), '{ "entities": [] }\n')
  await writeFile(join(staging, '.gitignore'), '.wishem/\nbuild/\n')
  await writeFile(join(staging, 'README.txt'), readme(root, basename(root)))
  await writeFile(join(staging, 'product', 'behaviors.mjs'), 'export const behaviors = []\n')
}

/** Writes a new project with an empty product. Rejects with `exists` for a folder that is not empty. */
export const newProject = async (folder: string): Promise<ProjectPaths> => {
  const root = resolve(folder)
  const entries = await readdir(root).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw error
  })
  if (entries !== undefined && entries.length > 0) {
    throw new ProjectError('exists', `${root} exists and is not empty`)
  }
  const staging = join(dirname(root), `${basename(root)}.new-${randomBytes(4).toString('hex')}`)
  try {
    await writeLayout(staging, root)
    if (entries !== undefined) {
      await rmdir(root)
    }
    await rename(staging, root)
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    throw error
  }
  return projectPaths(root)
}
