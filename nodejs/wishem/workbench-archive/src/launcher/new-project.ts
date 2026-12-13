import { randomBytes } from 'node:crypto'
import { cp, mkdir, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { modelFolder, scriptsFolder } from '@thrashplay/wishem-workbench'
import { withoutStorageFiles } from '../archive/copy-rules.js'
import { ProjectError, projectPaths, type ProjectPaths } from './project-paths.js'
import { writeWorkspace } from './workspace.js'

/**
 * Quotes a path for a shell.
 */
export const quote = (path: string) => (/^[\w./@%+=:,-]+$/.test(path) ? path : `'${path.replaceAll("'", "'\\''")}'`)

const readme = (root: string, name: string) =>
  [
    'This is a Wishem project.',
    '',
    'Start the workbench:',
    `  cd ${quote(root)}`,
    '  wishem workbench',
    '',
    'Run the kept play-tests of the product:',
    `  cd ${quote(root)}`,
    '  wishem test',
    '',
    'Build the product:',
    `  cd ${quote(root)}`,
    `  wishem build --product product/model --product-scripts product/scripts --product-views product/views/react --name ${name} --out build/${name}`,
    '',
    'To build again to the same folder, add --replace to the build command.',
    '',
  ].join('\n')

const IMAGE_TYPE_FILE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json'

/**
 * The text of the sample type `Image`, byte for byte.
 */
const IMAGE_TYPE = `{
  "id": "ct_2835dcbe-2648-4881-90d5-75a8893d41c2",
  "label": "Image",
  "fields": [
    { "id": "fld_88820135-b958-4773-8066-73a2691fafa5", "label": "bytes", "type": "bytes", "accept": ["image/*"] }
  ]
}
`

const SOUND_TYPE_FILE = 'ct_3f09edcf-81a0-4b72-b545-db40349ef241.json'

/**
 * The text of the type `Sound` of a new project.
 */
const SOUND_TYPE = `{
  "id": "ct_3f09edcf-81a0-4b72-b545-db40349ef241",
  "label": "Sound",
  "fields": [
    { "id": "fld_9c718d76-616e-439c-bb2a-199e9b2bfef6", "label": "bytes", "type": "bytes", "accept": ["audio/*"] }
  ]
}
`

const POSITION_TYPE_FILE = 'ct_5994c154-8574-4b2e-a8ce-732c5d4c3159.json'

/**
 * The text of the type `Position`: two number fields.
 */
const POSITION_TYPE = `{
  "id": "ct_5994c154-8574-4b2e-a8ce-732c5d4c3159",
  "label": "Position",
  "fields": [
    { "id": "fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88", "label": "x", "type": "number" },
    { "id": "fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5", "label": "y", "type": "number" }
  ]
}
`

/**
 * Writes the files of a project into `staging`.
 */
export const writeLayout = async (staging: string, root: string) => {
  await mkdir(join(staging, 'product', 'model', 'definitions'), { recursive: true })
  await mkdir(join(staging, 'product', 'views', 'react'), { recursive: true })
  await mkdir(join(staging, 'product', 'scripts'), { recursive: true })
  await mkdir(join(staging, 'product', 'tests'), { recursive: true })
  await mkdir(join(staging, 'workbench', 'views', 'react'), { recursive: true })
  await cp(modelFolder, join(staging, 'workbench', 'model'), { recursive: true, filter: withoutStorageFiles })
  await cp(scriptsFolder, join(staging, 'workbench', 'scripts'), { recursive: true, filter: withoutStorageFiles })
  await writeFile(join(staging, 'product', 'model', 'definitions', IMAGE_TYPE_FILE), IMAGE_TYPE)
  await writeFile(join(staging, 'product', 'model', 'definitions', SOUND_TYPE_FILE), SOUND_TYPE)
  await writeFile(join(staging, 'product', 'model', 'definitions', POSITION_TYPE_FILE), POSITION_TYPE)
  await writeFile(join(staging, 'product', 'model', 'state.json'), '{ "entities": [] }\n')
  await writeFile(join(staging, '.gitignore'), '.wishem/\nbuild/\nnode_modules/\n')
  await writeWorkspace(staging)
  await writeFile(join(staging, 'README.txt'), readme(root, basename(root)))
}

const errorCode = (error: unknown) => (error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined)

/**
 * Removes the folders from `from` up to `top`, as far as they are empty.
 */
const removeEmptyFolders = async (from: string, top: string) => {
  for (let folder = from; ; folder = dirname(folder)) {
    try {
      await rmdir(folder)
    } catch {
      return
    }
    if (folder === top) {
      return
    }
  }
}

/**
 * Writes a new project with `write`. For the tests: the public form is `newProject`.
 */
export const newProjectWith = async (
  write: (staging: string, root: string) => Promise<void>,
  folder: string,
): Promise<ProjectPaths> => {
  const root = resolve(folder)
  const entries = await readdir(root).catch((error: unknown) => {
    if (errorCode(error) === 'ENOENT') {
      return undefined
    }
    if (errorCode(error) === 'ENOTDIR') {
      throw new ProjectError('exists', `${root} is not a folder, or a part of its path is a file`)
    }
    throw error
  })
  if (entries !== undefined && entries.length > 0) {
    throw new ProjectError('exists', `${root} exists and is not empty`)
  }
  const parent = dirname(root)
  const madeFirst = await mkdir(parent, { recursive: true })
  const staging = join(parent, `${basename(root)}.new-${randomBytes(4).toString('hex')}`)
  try {
    await write(staging, root)
    if (entries !== undefined) {
      await rmdir(root)
    }
    await rename(staging, root)
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    if (madeFirst !== undefined) {
      await removeEmptyFolders(parent, madeFirst)
    }
    throw error
  }
  return projectPaths(root)
}

/**
 * Writes a new project with the component types `Image`, `Sound`, and `Position` and no entity.
 * Rejects with `exists` for a folder that is not empty or not a folder.
 */
export const newProject = (folder: string): Promise<ProjectPaths> => newProjectWith(writeLayout, folder)
