import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { WorkbenchArchiveError, writeWorkbenchArchive, writeWorkbenchArchiveFrom } from './write-workbench-archive.js'

const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const temp = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-archive-unit-'))
  folders.push(folder)
  return folder
}

interface FixturePackage {
  name: string
  built?: boolean
  dependencies?: Record<string, string>
  /**
   * The version that the folder of the package resolves for each third-party dependency.
   */
  resolved?: Record<string, string>
  /**
   * Further files of the package folder, by relative path.
   */
  files?: Record<string, string>
}

const writeJson = (file: string, value: unknown) => writeFile(file, JSON.stringify(value))

/**
 * A launcher package and the Wishem packages that it depends on, in a temporary folder.
 */
const fixture = async (
  packages: FixturePackage[],
  launcher: { dependencies?: Record<string, string>; resolved?: Record<string, string> } = {},
) => {
  const base = await temp()
  const root = join(base, 'launcher')
  await mkdir(join(root, 'bin'), { recursive: true })
  await mkdir(join(root, 'dist'), { recursive: true })
  await writeFile(join(root, 'bin', 'wishem.js'), '')
  await writeFile(join(root, 'dist', 'launcher.js'), '')
  await mkdir(join(base, 'docs'))
  await writeFile(join(base, 'docs', 'designer-guide.md'), 'GUIDE')
  await writeJson(join(root, 'package.json'), {
    name: '@thrashplay/wishem',
    version: '0.0.0',
    dependencies: {
      ...Object.fromEntries(packages.map((entry) => [entry.name, 'workspace:*'])),
      ...launcher.dependencies,
    },
  })
  await mkdir(join(root, 'node_modules', '@thrashplay'), { recursive: true })
  for (const [name, version] of Object.entries(launcher.resolved ?? {})) {
    await mkdir(join(root, 'node_modules', name), { recursive: true })
    await writeJson(join(root, 'node_modules', name, 'package.json'), { name, version })
  }
  for (const entry of packages) {
    const folder = join(base, entry.name.replace('/', '__'))
    await mkdir(join(folder, 'src'), { recursive: true })
    await writeFile(join(folder, 'src', 'index.ts'), '')
    if (entry.built !== false) {
      await mkdir(join(folder, 'dist'), { recursive: true })
      await writeFile(join(folder, 'dist', 'index.js'), '')
    }
    for (const [path, content] of Object.entries(entry.files ?? {})) {
      await mkdir(dirname(join(folder, path)), { recursive: true })
      await writeFile(join(folder, path), content)
    }
    await writeJson(join(folder, 'package.json'), {
      name: entry.name,
      version: '0.0.0',
      type: 'module',
      exports: { '.': './dist/index.js' },
      dependencies: entry.dependencies,
    })
    for (const [name, version] of Object.entries(entry.resolved ?? {})) {
      await mkdir(join(folder, 'node_modules', name), { recursive: true })
      await writeJson(join(folder, 'node_modules', name, 'package.json'), { name, version })
    }
    await symlink(folder, join(root, 'node_modules', entry.name))
  }
  return { root, out: join(base, 'out'), names: packages.map((entry) => entry.name) }
}

const failure = async (run: () => Promise<unknown>) => {
  try {
    await run()
  } catch (error) {
    return error as WorkbenchArchiveError
  }
  throw new Error('The writer did not refuse.')
}

describe('writeWorkbenchArchive refusals', () => {
  it('refuses a version that is not correct and writes no file', async () => {
    const { root, out, names } = await fixture([{ name: '@thrashplay/wishem-a' }])
    const error = await failure(() => writeWorkbenchArchiveFrom(root, { version: '1.x', out }, names))
    expect(error).toBeInstanceOf(WorkbenchArchiveError)
    expect(error.reason).toBe('version')
    expect(error.message).toBe('wishem: --version must be a version such as 0.1.0, not "1.x"')
    expect(existsSync(out)).toBe(false)
  })

  it('refuses a package with no dist', async () => {
    const { root, out, names } = await fixture([{ name: '@thrashplay/wishem-a', built: false }])
    const error = await failure(() => writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names))
    expect(error.reason).toBe('not-built')
    expect(error.message).toBe('wishem: @thrashplay/wishem-a is not built. Run pnpm build first.')
    expect(existsSync(out)).toBe(false)
  })

  it('refuses an archive that exists and keeps the file', async () => {
    const { root, out, names } = await fixture([{ name: '@thrashplay/wishem-a' }])
    await mkdir(out)
    const archive = join(out, 'wishem-workbench-0.1.0.tgz')
    await writeFile(archive, 'old')
    const error = await failure(() => writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names))
    expect(error.reason).toBe('exists')
    expect(error.message).toBe(`wishem: ${archive} exists`)
    expect(await readFile(archive, 'utf8')).toBe('old')
    expect(await readdir(out)).toEqual(['wishem-workbench-0.1.0.tgz'])
  })

  it('refuses two versions of one third-party package and names both', async () => {
    const { root, out, names } = await fixture([
      { name: '@thrashplay/wishem-a', dependencies: { react: '^19.0.0' }, resolved: { react: '19.1.0' } },
      { name: '@thrashplay/wishem-b', dependencies: { react: '^18.0.0' }, resolved: { react: '18.3.1' } },
    ])
    const error = await failure(() => writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names))
    expect(error.reason).toBe('version-conflict')
    expect(error.message).toContain('react')
    expect(error.message).toContain('19.1.0')
    expect(error.message).toContain('18.3.1')
    expect(error.message).toContain('@thrashplay/wishem-a')
    expect(error.message).toContain('@thrashplay/wishem-b')
    expect(existsSync(out)).toBe(false)
  })
})

const unpack = async (archive: string, top: string) => {
  const into = await temp()
  execFileSync('tar', ['-xzf', archive, '-C', into])
  return join(into, top)
}

describe('writeWorkbenchArchive result', () => {
  const written = async () => {
    const { root, out, names } = await fixture([
      { name: '@thrashplay/wishem-a', dependencies: { react: '^19.0.0' }, resolved: { react: '19.1.0' } },
      { name: '@thrashplay/wishem-b', dependencies: { vite: '^7.0.0' }, resolved: { vite: '7.2.4' } },
    ])
    const result = await writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names)
    return { result, top: await unpack(result.archive, 'wishem-workbench-0.1.0') }
  }

  it('writes a package.json with exact versions, the bundled packages, private, and the bin', async () => {
    const { top } = await written()
    const manifest = JSON.parse(await readFile(join(top, 'package.json'), 'utf8')) as Record<string, unknown>
    expect(manifest).toEqual({
      name: '@thrashplay/wishem',
      version: '0.1.0',
      private: true,
      type: 'module',
      bin: { wishem: 'bin/wishem.js' },
      engines: { node: '>=26' },
      dependencies: {
        '@thrashplay/wishem-a': '0.0.0',
        '@thrashplay/wishem-b': '0.0.0',
        react: '19.1.0',
        vite: '7.2.4',
      },
      bundleDependencies: ['@thrashplay/wishem-a', '@thrashplay/wishem-b'],
    })
  })

  it('copies the guide and the Wishem packages, and writes the notices of an archive', async () => {
    const { result, top } = await written()
    expect(result.packages).toEqual(['@thrashplay/wishem-a', '@thrashplay/wishem-b'])
    expect(result.dependencies).toEqual({ react: '19.1.0', vite: '7.2.4' })
    expect(await readFile(join(top, 'GUIDE.md'), 'utf8')).toBe('GUIDE')
    expect(existsSync(join(top, 'node_modules', '@thrashplay', 'wishem-a', 'dist', 'index.js'))).toBe(true)
    expect(existsSync(join(top, 'node_modules', 'react'))).toBe(false)
    const notices = await readFile(join(top, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    expect(notices).toContain('This archive holds no third-party package.')
    expect(notices).toContain('npm installs')
    expect(notices).not.toContain('This product')
  })
})

describe('writeWorkbenchArchive start of the closure', () => {
  it('holds only the closure of the launcher packages', async () => {
    const { root, out } = await fixture([{ name: '@thrashplay/wishem-a' }, { name: '@thrashplay/wishem-b' }])
    const result = await writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, ['@thrashplay/wishem-a'])
    const top = await unpack(result.archive, 'wishem-workbench-0.1.0')
    const manifest = JSON.parse(await readFile(join(top, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
      bundleDependencies: string[]
    }
    expect(result.packages).toEqual(['@thrashplay/wishem-a'])
    expect(manifest.bundleDependencies).toEqual(['@thrashplay/wishem-a'])
    expect(manifest.dependencies).toHaveProperty('@thrashplay/wishem-a')
    expect(manifest.dependencies).not.toHaveProperty('@thrashplay/wishem-b')
    expect(existsSync(join(top, 'node_modules', '@thrashplay', 'wishem-a'))).toBe(true)
    expect(existsSync(join(top, 'node_modules', '@thrashplay', 'wishem-b'))).toBe(false)
  })
})

describe('writeWorkbenchArchive pnpm', () => {
  it.each(['11.25.0', '^11.0.0'])('pins pnpm to the installed version for the range %s', async (range) => {
    const { root, out, names } = await fixture([{ name: '@thrashplay/wishem-a' }], {
      dependencies: { pnpm: range },
      resolved: { pnpm: '11.25.0' },
    })
    const result = await writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names)
    const top = await unpack(result.archive, 'wishem-workbench-0.1.0')
    const manifest = JSON.parse(await readFile(join(top, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
    }
    expect(manifest.dependencies.pnpm).toBe('11.25.0')
    expect(result.dependencies.pnpm).toBe('11.25.0')
  })
})

describe('writeWorkbenchArchive agent package', () => {
  const AGENT = '@thrashplay/wishem-agent'
  const writtenAgent = async () => {
    const { root, out, names } = await fixture([
      {
        name: AGENT,
        dependencies: {
          '@modelcontextprotocol/server': '^2.0.0',
          '@modelcontextprotocol/node': '^2.0.0',
          zod: '^4.0.0',
        },
        resolved: {
          '@modelcontextprotocol/server': '2.0.1',
          '@modelcontextprotocol/node': '2.0.2',
          zod: '4.1.0',
          '@types/react': '19.2.7',
          '@types/react-dom': '19.2.4',
        },
        files: {
          'guide/script-api.md': 'GUIDE',
          'guide/script-api.test.md': 'X',
          'prompt/system.md': 'PROMPT',
          'src/tool.test.ts': '',
        },
      },
    ])
    const result = await writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names)
    return unpack(result.archive, 'wishem-workbench-0.1.0')
  }

  it('holds the guide topics and the system prompt of the agent package, and no test file', async () => {
    const top = await writtenAgent()
    const agent = join(top, 'node_modules', '@thrashplay', 'wishem-agent')
    expect(await readFile(join(agent, 'guide', 'script-api.md'), 'utf8')).toBe('GUIDE')
    expect(await readFile(join(agent, 'prompt', 'system.md'), 'utf8')).toBe('PROMPT')
    expect(existsSync(join(agent, 'src', 'tool.test.ts'))).toBe(false)
  })

  it('gives an exact version of each third-party package of the tool server', async () => {
    const top = await writtenAgent()
    const manifest = JSON.parse(await readFile(join(top, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
    }
    expect(manifest.dependencies).toMatchObject({
      '@modelcontextprotocol/server': '2.0.1',
      '@modelcontextprotocol/node': '2.0.2',
      zod: '4.1.0',
    })
    expect(manifest.dependencies).not.toHaveProperty('@modelcontextprotocol/client')
  })
})

describe('writeWorkbenchArchive workbench package', () => {
  const WORKBENCH = '@thrashplay/wishem-workbench'

  it('holds the model folder and the scripts folder of the workbench package, and no test file', async () => {
    const { root, out, names } = await fixture([
      {
        name: WORKBENCH,
        files: {
          'model/state.json': '{}',
          'scripts/AppBar.ts': 'TS',
          'scripts/AppBar.script.json': 'JSON',
          'scripts/AppBar.script.gen.ts': 'GEN',
          'scripts/AppBar.test.ts': 'X',
        },
      },
    ])
    const result = await writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names)
    const top = await unpack(result.archive, 'wishem-workbench-0.1.0')
    const workbench = join(top, 'node_modules', '@thrashplay', 'wishem-workbench')
    expect(await readFile(join(workbench, 'model', 'state.json'), 'utf8')).toBe('{}')
    expect((await readdir(join(workbench, 'scripts'))).sort()).toEqual([
      'AppBar.script.gen.ts',
      'AppBar.script.json',
      'AppBar.ts',
    ])
    expect(await readFile(join(workbench, 'scripts', 'AppBar.ts'), 'utf8')).toBe('TS')
  })
})

describe('writeWorkbenchArchive type packages', () => {
  const AGENT = '@thrashplay/wishem-agent'
  const agentFixture = (resolved: Record<string, string>, more: FixturePackage[] = []) =>
    fixture([
      {
        name: AGENT,
        dependencies: { typescript: '6.0.3' },
        resolved: { typescript: '6.0.3', ...resolved },
        files: { 'dist/check/process.js': 'P', 'dist/check/worker.js': 'W' },
      },
      ...more,
    ])

  it('gives an exact version of typescript and of each type package, and holds no file of them', async () => {
    const { root, out, names } = await agentFixture({ '@types/react': '19.2.7', '@types/react-dom': '19.2.4' })
    const result = await writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names)
    const top = await unpack(result.archive, 'wishem-workbench-0.1.0')
    const manifest = JSON.parse(await readFile(join(top, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
    }
    expect(manifest.dependencies).toMatchObject({
      typescript: '6.0.3',
      '@types/react': '19.2.7',
      '@types/react-dom': '19.2.4',
    })
    expect(result.dependencies).toEqual({ '@types/react': '19.2.7', '@types/react-dom': '19.2.4', typescript: '6.0.3' })
    const agent = join(top, 'node_modules', '@thrashplay', 'wishem-agent')
    expect(existsSync(join(agent, 'dist', 'check', 'process.js'))).toBe(true)
    expect(existsSync(join(agent, 'dist', 'check', 'worker.js'))).toBe(true)
    for (const name of ['typescript', '@types/react', '@types/react-dom']) {
      expect(existsSync(join(top, 'node_modules', name))).toBe(false)
      expect(existsSync(join(agent, 'node_modules', name))).toBe(false)
    }
  })

  it('refuses a type package with two versions and names both', async () => {
    const { root, out, names } = await agentFixture({ '@types/react': '19.2.7', '@types/react-dom': '19.2.4' }, [
      {
        name: '@thrashplay/wishem-b',
        dependencies: { '@types/react': '^18.0.0' },
        resolved: { '@types/react': '18.3.1' },
      },
    ])
    const error = await failure(() => writeWorkbenchArchiveFrom(root, { version: '0.1.0', out }, names))
    expect(error.reason).toBe('version-conflict')
    expect(error.message).toContain('@types/react')
    expect(error.message).toContain('19.2.7')
    expect(error.message).toContain('18.3.1')
    expect(existsSync(out)).toBe(false)
  })
})
