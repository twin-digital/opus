import { randomBytes } from 'node:crypto'
import { copyFile, cp, mkdir, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { PROJECT_GUIDE_FILE } from '@thrashplay/wishem-agent/project-guide'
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
    'Read PROJECT-GUIDE.md: how to make a game in the page, and the format of each file of the project.',
    'Make a new ID for a file that you write by hand: wishem id <entity|component|component-type|field|asset>',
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
 * The type `Image` of the sample product with the fields `width` and `height`, so that it is an image type.
 */
const IMAGE_TYPE = `{
  "id": "ct_2835dcbe-2648-4881-90d5-75a8893d41c2",
  "label": "Image",
  "fields": [
    { "id": "fld_88820135-b958-4773-8066-73a2691fafa5", "label": "bytes", "type": "bytes", "accept": ["image/*"] },
    { "id": "fld_3d0f6c1e-9a7b-4e52-8c41-6b2f9d0a7e13", "label": "width", "type": "number" },
    { "id": "fld_a4c82f57-1b3d-4c9e-95f0-7e6a1d2b8c44", "label": "height", "type": "number" }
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
 * Writes the files of a project into `staging`. `guide` is the file that becomes `PROJECT-GUIDE.md`.
 */
export const writeLayout = async (staging: string, root: string, guide: string = PROJECT_GUIDE_FILE) => {
  await mkdir(join(staging, 'product', 'model', 'definitions'), { recursive: true })
  await mkdir(join(staging, 'product', 'views', 'react'), { recursive: true })
  await mkdir(join(staging, 'product', 'scripts'), { recursive: true })
  await mkdir(join(staging, 'product', 'tests'), { recursive: true })
  await mkdir(join(staging, 'workbench', 'views', 'react'), { recursive: true })
  await cp(modelFolder, join(staging, 'workbench', 'model'), { recursive: true, filter: withoutStorageFiles })
  await cp(scriptsFolder, join(staging, 'workbench', 'scripts'), { recursive: true, filter: withoutStorageFiles })
  await writeFile(join(staging, 'product', 'model', 'definitions', IMAGE_TYPE_FILE), IMAGE_TYPE)
  await writeFile(join(staging, 'product', 'model', 'definitions', POSITION_TYPE_FILE), POSITION_TYPE)
  await writeFile(join(staging, 'product', 'model', 'state.json'), '{ "entities": [] }\n')
  await writeFile(join(staging, '.gitignore'), '.wishem/\nbuild/\nnode_modules/\n')
  await writeWorkspace(staging)
  await copyFile(guide, join(staging, 'PROJECT-GUIDE.md'))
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
 * Writes a new project with the component types `Image` and `Position` and no entity.
 * Rejects with `exists` for a folder that is not empty or not a folder.
 */
export const newProject = (folder: string): Promise<ProjectPaths> => newProjectWith(writeLayout, folder)
