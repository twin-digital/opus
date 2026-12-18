import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  POSITION_TYPE_ID,
  POSITION_X_FIELD_ID,
  POSITION_Y_FIELD_ID,
  validateModel,
  type ComponentTypeDefinition,
} from '@thrashplay/wishem-core'
import { PROJECT_GUIDE_FILE } from '@thrashplay/wishem-agent/project-guide'
import { imageType } from '@thrashplay/wishem-image-pipeline'
import { modelFolder, scriptsFolder } from '@thrashplay/wishem-workbench'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newProject, newProjectWith, writeLayout } from './new-project.js'
import { ProjectError } from './project-paths.js'
import { WORKSPACE_FILES } from './workspace.js'

const IMAGE_FILE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json'
const POSITION_FILE = 'ct_5994c154-8574-4b2e-a8ce-732c5d4c3159.json'
const SAMPLE_IMAGE = join(import.meta.dirname, '..', '..', '..', 'sample-product', 'model', 'definitions', IMAGE_FILE)

const failAfterLayout = async (staging: string, root: string) => {
  await writeLayout(staging, root)
  throw new Error('injected fault')
}

const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const temp = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-new-unit-'))
  folders.push(folder)
  return folder
}

const tree = async (root: string, base = ''): Promise<string[]> => {
  const out: string[] = []
  for (const entry of await readdir(join(root, base), { withFileTypes: true })) {
    const path = join(base, entry.name)
    out.push(entry.isDirectory() ? `${path}/` : path)
    if (entry.isDirectory()) {
      out.push(...(await tree(root, path)))
    }
  }
  return out.sort()
}

describe('newProject', () => {
  it('quotes a path with a space in the cd lines of README.txt', async () => {
    const target = join(await temp(), 'empty game')
    await newProject(target)
    const text = await readFile(join(target, 'README.txt'), 'utf8')
    expect(text).toContain(`  cd '${target}'\n`)
    expect(text).not.toContain(`  cd ${target}\n`)
  })

  it('writes the layout with the exact files', async () => {
    const target = join(await temp(), 'my-game')
    const paths = await newProject(target)
    expect(paths.root).toBe(target)
    expect(paths.productScripts).toBe(join(target, 'product', 'scripts'))
    const own = (await tree(target)).filter(
      (path) => !path.startsWith('workbench/model/') || path === 'workbench/model/',
    )
    expect(own).toEqual(
      [
        '.gitignore',
        'PROJECT-GUIDE.md',
        'README.txt',
        'pnpm-workspace.yaml',
        'product/',
        'product/model/',
        'product/model/definitions/',
        `product/model/definitions/${IMAGE_FILE}`,
        `product/model/definitions/${POSITION_FILE}`,
        'product/model/state.json',
        'product/package.json',
        'product/scripts/',
        'product/tests/',
        'product/views/',
        'product/views/react/',
        'workbench/',
        'workbench/model/',
        'workbench/package.json',
        'workbench/scripts/',
        'workbench/scripts/AppBar.script.gen.ts',
        'workbench/scripts/AppBar.script.json',
        'workbench/scripts/AppBar.ts',
        'workbench/views/',
        'workbench/views/react/',
      ].sort(),
    )
    expect(await readFile(join(target, 'product', 'model', 'state.json'), 'utf8')).toBe('{ "entities": [] }\n')
    expect(await readFile(join(target, '.gitignore'), 'utf8')).toBe('.wishem/\nbuild/\nnode_modules/\n')
    for (const [path, text] of Object.entries(WORKSPACE_FILES)) {
      expect(await readFile(join(target, path), 'utf8')).toBe(text)
    }
    expect(existsSync(join(target, 'package.json'))).toBe(false)
    expect(existsSync(join(target, 'pnpm-lock.yaml'))).toBe(false)
    expect(existsSync(join(target, 'node_modules'))).toBe(false)
    expect(await readdir(join(target, 'product', 'model', 'definitions'))).toEqual([IMAGE_FILE, POSITION_FILE])
    expect(await readdir(join(target, 'product', 'views', 'react'))).toEqual([])
    expect(await readdir(join(target, 'workbench', 'views', 'react'))).toEqual([])
    expect(await readdir(join(target, 'product', 'scripts'))).toEqual([])
    expect(await readdir(join(target, 'product', 'tests'))).toEqual([])
    expect(paths.productTests).toBe(join(target, 'product', 'tests'))
  })

  it('writes the type Image of the sample product with the fields width and height, and it is valid', async () => {
    const target = join(await temp(), 'my-game')
    await newProject(target)
    const text = await readFile(join(target, 'product', 'model', 'definitions', IMAGE_FILE), 'utf8')
    const written = JSON.parse(text) as ComponentTypeDefinition
    const sample = JSON.parse(await readFile(SAMPLE_IMAGE, 'utf8')) as ComponentTypeDefinition
    expect(written).toEqual({
      ...sample,
      fields: [
        ...sample.fields,
        { id: expect.stringMatching(/^fld_/) as string, label: 'width', type: 'number' },
        { id: expect.stringMatching(/^fld_/) as string, label: 'height', type: 'number' },
      ],
    })
    expect(imageType({ definitions: [written], entities: [], assets: [] })?.id).toBe(written.id)
    const result = validateModel({ definitions: [written], entities: [] })
    expect(result).toMatchObject({ ok: true, warnings: [] })
  })

  it('writes the type Position with the IDs of core, and the model with two types is valid', async () => {
    const target = join(await temp(), 'my-game')
    await newProject(target)
    const read = async (file: string): Promise<unknown> =>
      JSON.parse(await readFile(join(target, 'product', 'model', 'definitions', file), 'utf8'))
    expect(POSITION_FILE).toBe(`${POSITION_TYPE_ID}.json`)
    const position = await read(POSITION_FILE)
    expect(position).toEqual({
      id: POSITION_TYPE_ID,
      label: 'Position',
      fields: [
        { id: POSITION_X_FIELD_ID, label: 'x', type: 'number' },
        { id: POSITION_Y_FIELD_ID, label: 'y', type: 'number' },
      ],
    })
    const result = validateModel({ definitions: [await read(IMAGE_FILE), position], entities: [] })
    expect(result).toMatchObject({ ok: true, warnings: [] })
  })

  it('writes a README.txt with the commands and the paths of the project', async () => {
    const target = join(await temp(), 'my-game')
    await newProject(target)
    expect(await readFile(join(target, 'README.txt'), 'utf8')).toBe(
      [
        'This is a Wishem project.',
        'Read PROJECT-GUIDE.md: how to make a game in the page, and the format of each file of the project.',
        'Make a new ID for a file that you write by hand: wishem id <entity|component|component-type|field|asset>',
        '',
        'Start the workbench:',
        `  cd ${target}`,
        '  wishem workbench',
        '',
        'Run the kept play-tests of the product:',
        `  cd ${target}`,
        '  wishem test',
        '',
        'Build the product:',
        `  cd ${target}`,
        '  wishem build --product product/model --product-scripts product/scripts --product-views product/views/react --name my-game --out build/my-game',
        '',
        'To build again to the same folder, add --replace to the build command.',
        '',
      ].join('\n'),
    )
  })

  it('writes PROJECT-GUIDE.md with the bytes of the guide of the agent package', async () => {
    const target = join(await temp(), 'my-game')
    await newProject(target)
    const written = await readFile(join(target, 'PROJECT-GUIDE.md'))
    expect(written.equals(await readFile(PROJECT_GUIDE_FILE))).toBe(true)
  })

  it('writes the two lines about the guide and wishem id after the first line of README.txt', async () => {
    const target = join(await temp(), 'my-game')
    await newProject(target)
    const text = (await readFile(join(target, 'README.txt'), 'utf8')).split('\n')
    expect(text[0]).toBe('This is a Wishem project.')
    expect(text[1]).toBe(
      'Read PROJECT-GUIDE.md: how to make a game in the page, and the format of each file of the project.',
    )
    expect(text[2]).toBe(
      'Make a new ID for a file that you write by hand: wishem id <entity|component|component-type|field|asset>',
    )
  })

  it('takes the guide path as a parameter of writeLayout', async () => {
    const folder = await temp()
    const guide = join(folder, 'other.md')
    await writeFile(guide, 'other guide')
    const staging = join(folder, 'staging')
    await writeLayout(staging, '/root', guide)
    expect(await readFile(join(staging, 'PROJECT-GUIDE.md'), 'utf8')).toBe('other guide')
  })

  it('leaves no folder my-game when the guide file does not exist', async () => {
    const base = await temp()
    const target = join(base, 'my-game')
    const missing = join(base, 'no-such-guide.md')
    await expect(newProjectWith((staging, root) => writeLayout(staging, root, missing), target)).rejects.toThrow(
      /ENOENT/,
    )
    expect(existsSync(target)).toBe(false)
    expect(await readdir(base)).toEqual([])
  })

  it('copies the model folder of the workbench', async () => {
    const target = join(await temp(), 'my-game')
    await newProject(target)
    const copy = join(target, 'workbench', 'model')
    expect(await tree(copy)).toEqual(await tree(modelFolder))
    expect(await readFile(join(copy, 'state.json'), 'utf8')).toBe(
      await readFile(join(modelFolder, 'state.json'), 'utf8'),
    )
  })

  it('copies the three files of the scripts folder of the workbench', async () => {
    const target = join(await temp(), 'my-game')
    const paths = await newProject(target)
    const copy = join(target, 'workbench', 'scripts')
    expect(paths.workbenchScripts).toBe(copy)
    expect((await readdir(copy)).sort()).toEqual(['AppBar.script.gen.ts', 'AppBar.script.json', 'AppBar.ts'])
    for (const name of await readdir(scriptsFolder)) {
      expect(await readFile(join(copy, name), 'utf8')).toBe(await readFile(join(scriptsFolder, name), 'utf8'))
    }
  })

  it('refuses a folder that is not empty and changes nothing', async () => {
    const target = await temp()
    await writeFile(join(target, 'mine.txt'), 'keep')
    await mkdir(join(target, 'sub'))
    const error = await newProject(target).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ProjectError)
    expect((error as InstanceType<typeof ProjectError>).reason).toBe('exists')
    expect((error as Error).message).toBe(`${target} exists and is not empty`)
    expect(await tree(target)).toEqual(['mine.txt', 'sub/'])
    expect(await readFile(join(target, 'mine.txt'), 'utf8')).toBe('keep')
    expect((await readdir(join(target, '..'))).filter((name) => name.includes('.new-'))).toEqual([])
  })

  it('replaces an empty folder', async () => {
    const target = await temp()
    const paths = await newProject(target)
    expect(paths.root).toBe(target)
    expect(existsSync(join(target, 'product', 'scripts'))).toBe(true)
  })

  it('leaves no folder after a write that fails in the middle', async () => {
    const parent = await temp()
    const target = join(parent, 'my-game')
    await expect(newProjectWith(failAfterLayout, target)).rejects.toThrow('injected fault')
    expect(existsSync(target)).toBe(false)
    expect(await readdir(parent)).toEqual([])
  })

  it('removes the parent folders that it made after a write that fails', async () => {
    const base = await temp()
    const target = join(base, 'a', 'b', 'my-game')
    await expect(newProjectWith(failAfterLayout, target)).rejects.toThrow('injected fault')
    expect(await readdir(base)).toEqual([])
  })

  it('keeps a parent folder that exists after a write that fails', async () => {
    const base = await temp()
    await mkdir(join(base, 'a'))
    await writeFile(join(base, 'a', 'mine.txt'), 'keep')
    await expect(newProjectWith(failAfterLayout, join(base, 'a', 'b', 'my-game'))).rejects.toThrow()
    expect(await tree(base)).toEqual(['a/', 'a/mine.txt'])
  })

  it('makes the parent folders of a new project', async () => {
    const base = await temp()
    const paths = await newProject(join(base, 'a', 'b', 'my-game'))
    expect(existsSync(join(paths.root, 'product', 'scripts'))).toBe(true)
  })

  it('refuses a file with a ProjectError and changes nothing', async () => {
    const base = await temp()
    const file = join(base, 'game')
    await writeFile(file, 'keep')
    const error = await newProject(file).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ProjectError)
    expect((error as ProjectError).reason).toBe('exists')
    expect((error as Error).message).toBe(`${file} is not a folder, or a part of its path is a file`)
    expect(await readdir(base)).toEqual(['game'])
  })

  it('refuses a path below a file with a ProjectError', async () => {
    const base = await temp()
    await writeFile(join(base, 'game'), 'keep')
    const error = await newProject(join(base, 'game', 'sub')).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ProjectError)
    expect(await readdir(base)).toEqual(['game'])
  })
})

describe('writeLayout with files of the code storage', () => {
  it('copies no file of the code storage of the workbench folders', async () => {
    const source = await temp()
    const model = join(source, 'model')
    const scripts = join(source, 'scripts')
    await mkdir(join(model, '.wishem', 'replaced', 't', 'scripts'), { recursive: true })
    await mkdir(scripts)
    await writeFile(join(model, 'state.json'), '{}')
    await writeFile(join(model, '.wishem', 'replaced', 't', 'scripts', 'A.ts'), 'R')
    await writeFile(join(scripts, 'A.ts'), 'S')
    await writeFile(join(scripts, '.A.ts.1a2b3c4d.wishem-old'), 'O')
    await writeFile(join(scripts, '.A.ts.1a2b3c4d.tmp'), 'T')
    vi.resetModules()
    vi.doMock('@thrashplay/wishem-workbench', () => ({ modelFolder: model, scriptsFolder: scripts }))
    try {
      const { writeLayout: write } = await import('./new-project.js')
      const staging = join(await temp(), 'staging')
      await write(staging, '/root')
      expect(await tree(join(staging, 'workbench'))).toEqual([
        'model/',
        'model/state.json',
        'package.json',
        'scripts/',
        'scripts/A.ts',
        'views/',
        'views/react/',
      ])
    } finally {
      vi.doUnmock('@thrashplay/wishem-workbench')
      vi.resetModules()
    }
  })
})

describe('the ignore file of a new project', () => {
  it('ignores a replaced file of the code storage of the product', async () => {
    const folder = await temp()
    await writeLayout(folder, '/root')
    expect(spawnSync('git', ['init', '--quiet'], { cwd: folder }).status).toBe(0)
    const path = 'product/model/.wishem/replaced/t/scripts/Count.ts'
    const ignored = spawnSync('git', ['check-ignore', path], { cwd: folder, encoding: 'utf8' })
    expect(ignored.status).toBe(0)
    expect(ignored.stdout.trim()).toBe(path)
  })
})
