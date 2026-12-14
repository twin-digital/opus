// @vitest-environment node
import { copyFile, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { builtInDefinitions, FILE_TYPE, stageTypesOf } from '@thrashplay/wishem-image-pipeline'
import { readStageFiles, stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { collectAppViews, stageFiles } from './views.js'

const codeOfFile = (files: Readonly<Record<string, string>>) =>
  stageTypesOf(files, builtInDefinitions, true).find(({ componentType }) => componentType === FILE_TYPE)?.code

describe('the views of the page', () => {
  it('holds the view of the stage type File', () => {
    expect(collectAppViews().get(FILE_TYPE)).toMatchObject({ sidecar: 'File.view.json' })
  })

  it('gives the stage type File the code that the workbench process gives it', async () => {
    const page = codeOfFile(stageFiles)
    expect(page).toBeDefined()
    expect(page).toBe(codeOfFile(await readStageFiles()))
  })
})

/**
 * The words of the string literals of each source file of the folder that is not a test.
 */
const wordsOf = async (folder: string): Promise<Set<string>> => {
  const names = (await readdir(folder, { recursive: true })).filter(
    (name) => /\.tsx?$/.test(name) && !name.includes('.test.'),
  )
  const texts = await Promise.all(names.map((name) => readFile(join(folder, name), 'utf8')))
  return new Set(texts.flatMap((text) => text.split(/[\s'"`]+/)))
}

describe('the classes of the view of File', () => {
  it('are classes of the sources that the style sheet of the page scans', async () => {
    // The scan reads the sources of the page and of the toolkit, and not the stages folder.
    const known = new Set([
      ...(await wordsOf(import.meta.dirname)),
      ...(await wordsOf(join(import.meta.dirname, '../../ui/src'))),
    ])
    const view = await readFile(join(stagesFolder, 'views', 'File.tsx'), 'utf8')
    const classes = [...view.matchAll(/className='([^']*)'/g)].flatMap(([, list]) => list.split(' '))
    expect(classes.length).toBeGreaterThan(5)
    expect(classes.filter((name) => !known.has(name))).toEqual([])
  })
})

describe('the views of the page in a workbench archive', () => {
  let root: string | undefined

  afterEach(async () => {
    if (root !== undefined) {
      await rm(root, { recursive: true, force: true })
      root = undefined
    }
  })

  it('takes the view and the stage files of the folder wishem-image-pipeline', async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-views-layout-')))
    const scope = join(root, 'node_modules', '@thrashplay')
    const app = join(scope, 'wishem-workbench-app', 'src')
    const stages = join(scope, 'wishem-image-pipeline', 'stages')
    await mkdir(join(app, 'views'), { recursive: true })
    await mkdir(join(stages, 'views'), { recursive: true })
    await copyFile(join(import.meta.dirname, 'views.ts'), join(app, 'views.ts'))
    for (const name of ['File.ts', 'File.script.json', 'views/File.view.json']) {
      await copyFile(join(stagesFolder, name), join(stages, name))
    }
    await writeFile(join(stages, 'views', 'File.tsx'), 'export default () => null\n')
    await symlink(
      join(import.meta.dirname, '../node_modules/@thrashplay/wishem-renderer-react'),
      join(scope, 'wishem-renderer-react'),
    )

    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true },
      server: { middlewareMode: true, hmr: false, watch: null },
    })
    try {
      const result = await server.transformRequest('/node_modules/@thrashplay/wishem-workbench-app/src/views.ts')
      const code = result?.code ?? ''
      expect(code).toContain('wishem-image-pipeline/stages/views/File.view.json')
      expect(code).toContain('wishem-image-pipeline/stages/views/File.tsx')
      expect(code).toContain('wishem-image-pipeline/stages/File.ts')
    } finally {
      await server.close()
    }
  })
})
