// @vitest-environment node
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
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
