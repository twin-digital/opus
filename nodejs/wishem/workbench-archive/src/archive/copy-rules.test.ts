import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { copyPackage } from './copy-rules.js'

const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const fixture = async () => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-copy-rules-'))
  folders.push(root)
  const from = join(root, 'from')
  await mkdir(join(from, 'dist'), { recursive: true })
  await mkdir(join(from, 'src'), { recursive: true })
  await writeFile(
    join(from, 'package.json'),
    JSON.stringify({
      name: 'x',
      version: '1.0.0',
      type: 'module',
      private: true,
      license: 'ISC',
      scripts: { build: 'x' },
      dependencies: { y: '1' },
      exports: { '.': './dist/index.js' },
    }),
  )
  return { root, from }
}

const entry = (folder: string, name = 'x') => ({
  name,
  folder,
  manifest: { name: 'x', version: '1.0.0', exports: { '.': './dist/index.js' } },
})

describe('copyPackage', () => {
  it('leaves out every kind of test file', async () => {
    const { root, from } = await fixture()
    const kept = ['index.js', 'index.d.ts', 'index.js.map']
    const dropped = ['a.test.js', 'a.test.d.ts', 'a.test.d.ts.map', 'a.test.js.map', 'a.test.mjs', 'a.test.cts']
    for (const name of [...kept, ...dropped]) {
      await writeFile(join(from, 'dist', name), '')
    }
    await writeFile(join(from, 'src', 'a.test.ts'), '')
    await writeFile(join(from, 'src', 'a.ts'), '')
    const to = join(root, 'to')
    await copyPackage(entry(from), to)
    for (const name of kept) {
      expect(existsSync(join(to, 'dist', name))).toBe(true)
    }
    for (const name of dropped) {
      expect(existsSync(join(to, 'dist', name))).toBe(false)
    }
    expect(existsSync(join(to, 'src', 'a.test.ts'))).toBe(false)
    expect(existsSync(join(to, 'src', 'a.ts'))).toBe(true)
  })

  it('keeps private and license and drops the dependency fields and scripts', async () => {
    const { root, from } = await fixture()
    const to = join(root, 'to')
    await copyPackage(entry(from), to)
    const copy = JSON.parse(await readFile(join(to, 'package.json'), 'utf8')) as Record<string, unknown>
    expect(copy).toEqual({
      name: 'x',
      version: '1.0.0',
      type: 'module',
      private: true,
      license: 'ISC',
      exports: { '.': './dist/index.js' },
    })
  })

  it('copies guide/, project-guide/, and prompt/ of the agent package and drops test files in them', async () => {
    const { root, from } = await fixture()
    await mkdir(join(from, 'guide'))
    await mkdir(join(from, 'prompt'))
    await mkdir(join(from, 'project-guide'))
    await writeFile(join(from, 'project-guide', 'PROJECT-GUIDE.md'), 'PG')
    await writeFile(join(from, 'guide', 'script-api.md'), 'G')
    await writeFile(join(from, 'guide', 'a.test.ts'), '')
    await writeFile(join(from, 'prompt', 'system.md'), 'P')
    const to = join(root, 'to')
    await copyPackage(entry(from, '@thrashplay/wishem-agent'), to)
    expect(await readFile(join(to, 'guide', 'script-api.md'), 'utf8')).toBe('G')
    expect(await readFile(join(to, 'prompt', 'system.md'), 'utf8')).toBe('P')
    expect(await readFile(join(to, 'project-guide', 'PROJECT-GUIDE.md'), 'utf8')).toBe('PG')
    expect(existsSync(join(to, 'guide', 'a.test.ts'))).toBe(false)
  })

  it('copies no guide/ or prompt/ of another package', async () => {
    const { root, from } = await fixture()
    await mkdir(join(from, 'guide'))
    await writeFile(join(from, 'guide', 'script-api.md'), 'G')
    const to = join(root, 'to')
    await copyPackage(entry(from), to)
    expect(existsSync(join(to, 'guide'))).toBe(false)
  })

  it('loads generatePrice from the stages folder of a copy in a node_modules folder', async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-copy-price-')))
    folders.push(root)
    const source = join(import.meta.dirname, '..', '..', '..', 'image-pipeline')
    const to = join(root, 'node_modules', '@thrashplay', 'wishem-image-pipeline')
    await copyPackage(entry(source, '@thrashplay/wishem-image-pipeline'), to)
    await symlink(join(source, 'node_modules'), join(to, 'node_modules'))
    const node = pathToFileURL(join(to, 'dist', 'node.js')).href
    const run = spawnSync(
      'node',
      [
        '-e',
        `import(${JSON.stringify(node)}).then(async (m) => process.stdout.write(String((await m.loadGeneratePrice())({}, false))))`,
      ],
      { encoding: 'utf8', timeout: 10_000 },
    )

    expect([run.status, run.stderr, run.stdout]).toEqual([0, '', '0.00718'])
  })

  it('copies stages/ of the image pipeline, and stagesFolder of the copy names that folder', async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-copy-stages-')))
    folders.push(root)
    const source = join(import.meta.dirname, '..', '..', '..', 'image-pipeline')
    const to = join(root, 'to')
    await copyPackage(entry(source, '@thrashplay/wishem-image-pipeline'), to)
    // The copy holds each file of stages/ of the package.
    expect((await readdir(join(to, 'stages'))).sort()).toEqual((await readdir(join(source, 'stages'))).sort())
    // The page of the archive collects the views of the stage types from here.
    expect((await readdir(join(to, 'stages', 'views'))).sort()).toEqual([
      'Asset.tsx',
      'Asset.view.json',
      'File.tsx',
      'File.view.json',
      'Generate.tsx',
      'Generate.view.json',
      'generate-price.ts',
    ])
    // An installed archive holds the dependencies of the package.
    await symlink(join(source, 'node_modules'), join(to, 'node_modules'))
    const node = pathToFileURL(join(to, 'dist', 'node.js')).href
    const run = spawnSync(
      'node',
      ['-e', `import(${JSON.stringify(node)}).then((m) => process.stdout.write(m.stagesFolder))`],
      { encoding: 'utf8', timeout: 20_000 },
    )
    expect(run.stderr).toBe('')
    expect(run.stdout).toBe(join(to, 'stages'))
  })

  it('copies scripts/ of the workbench package and drops test files in it', async () => {
    const { root, from } = await fixture()
    await mkdir(join(from, 'scripts'))
    await writeFile(join(from, 'scripts', 'AppBar.ts'), 'S')
    await writeFile(join(from, 'scripts', 'AppBar.test.ts'), '')
    const to = join(root, 'to')
    await copyPackage(entry(from, '@thrashplay/wishem-workbench'), to)
    expect(await readFile(join(to, 'scripts', 'AppBar.ts'), 'utf8')).toBe('S')
    expect(existsSync(join(to, 'scripts', 'AppBar.test.ts'))).toBe(false)
  })

  it('copies no scripts/ of another package', async () => {
    const { root, from } = await fixture()
    await mkdir(join(from, 'scripts'))
    await writeFile(join(from, 'scripts', 'AppBar.ts'), 'S')
    const to = join(root, 'to')
    await copyPackage(entry(from), to)
    expect(existsSync(join(to, 'scripts'))).toBe(false)
  })

  it('copies no file of the code storage of the workbench folders', async () => {
    const { root, from } = await fixture()
    await mkdir(join(from, 'model', '.wishem', 'replaced', 't', 'scripts'), { recursive: true })
    await mkdir(join(from, 'scripts'))
    await writeFile(join(from, 'model', 'state.json'), 'M')
    await writeFile(join(from, 'model', '.wishem', 'replaced', 't', 'scripts', 'A.ts'), 'R')
    await writeFile(join(from, 'scripts', 'A.ts'), 'S')
    await writeFile(join(from, 'scripts', '.A.ts.1a2b3c4d.wishem-old'), 'O')
    await writeFile(join(from, 'scripts', '.A.ts.1a2b3c4d.tmp'), 'T')
    const to = join(root, 'to')
    await copyPackage(entry(from, '@thrashplay/wishem-workbench'), to)
    expect(await readFile(join(to, 'model', 'state.json'), 'utf8')).toBe('M')
    expect(await readFile(join(to, 'scripts', 'A.ts'), 'utf8')).toBe('S')
    expect(existsSync(join(to, 'model', '.wishem'))).toBe(false)
    expect(existsSync(join(to, 'scripts', '.A.ts.1a2b3c4d.wishem-old'))).toBe(false)
    expect(existsSync(join(to, 'scripts', '.A.ts.1a2b3c4d.tmp'))).toBe(false)
  })

  it('copies no file of the code storage of the views of the workbench app', async () => {
    const { root, from } = await fixture()
    await mkdir(join(from, 'src', 'views'), { recursive: true })
    await writeFile(join(from, 'src', 'views', 'AppBar.tsx'), 'V')
    await writeFile(join(from, 'src', 'views', '.AppBar.tsx.1a2b3c4d.wishem-old'), 'O')
    await writeFile(join(from, 'src', 'views', '.AppBar.tsx.1a2b3c4d.tmp'), 'T')
    const to = join(root, 'to')
    await copyPackage(entry(from, '@thrashplay/wishem-workbench-app'), to)
    expect(await readFile(join(to, 'src', 'views', 'AppBar.tsx'), 'utf8')).toBe('V')
    expect(existsSync(join(to, 'src', 'views', '.AppBar.tsx.1a2b3c4d.wishem-old'))).toBe(false)
    expect(existsSync(join(to, 'src', 'views', '.AppBar.tsx.1a2b3c4d.tmp'))).toBe(false)
  })
})
