import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isSecretName, resolveProjectPath } from './project-paths.js'
import type { ProjectFolder } from './types.js'

let root = ''
let outside = ''
let project: ProjectFolder = { root: '', hidden: [] }

const put = async (path: string, text = 'x'): Promise<void> => {
  await mkdir(dirname(join(root, path)), { recursive: true })
  await writeFile(join(root, path), text)
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'project-paths-'))
  outside = await mkdtemp(join(tmpdir(), 'project-paths-out-'))
  project = { root, hidden: [] }
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
  await rm(outside, { recursive: true, force: true })
})

const refusal = (text: string) => ({ ok: false, text })

describe('resolveProjectPath: the form of the path', () => {
  it.each([
    '',
    '/etc/hostname',
    'C:\\x',
    'C:/x',
    '\\\\server\\share',
    'a\\b',
    'a\0b',
    '../secrets.json',
    'a/../b',
    '..',
  ])('refuses the path %j', async (path) => {
    const result = await resolveProjectPath(project, path)
    expect(result).toEqual(refusal(`The path ${path} is not in the project folder.`))
  })

  it('gives the root for a . path', async () => {
    expect(await resolveProjectPath(project, '.')).toEqual({ ok: true, real: await realpath(root), relative: '' })
  })

  it('removes a . segment and a final slash', async () => {
    await put('src/a.txt')
    const result = await resolveProjectPath(project, './src/./a.txt')
    expect(result).toEqual({ ok: true, real: join(await realpath(root), 'src', 'a.txt'), relative: 'src/a.txt' })
    const folder = await resolveProjectPath(project, 'src/')
    expect(folder).toEqual({ ok: true, real: join(await realpath(root), 'src'), relative: 'src' })
  })
})

describe('resolveProjectPath: links', () => {
  it('refuses a link that leads outside', async () => {
    await writeFile(join(outside, 'target.txt'), 'x')
    await symlink(join(outside, 'target.txt'), join(root, 'notes.txt'))
    expect(await resolveProjectPath(project, 'notes.txt')).toEqual(
      refusal('The file notes.txt is a link to a file outside the project folder.'),
    )
  })

  it('refuses a link to a folder outside', async () => {
    await writeFile(join(outside, 'target.txt'), 'x')
    await symlink(outside, join(root, 'dir'))
    expect(await resolveProjectPath(project, 'dir/target.txt')).toEqual(
      refusal('The file dir/target.txt is a link to a file outside the project folder.'),
    )
  })

  it('permits a link to a file in the project', async () => {
    await put('real.txt')
    await symlink(join(root, 'real.txt'), join(root, 'alias.txt'))
    expect(await resolveProjectPath(project, 'alias.txt')).toEqual({
      ok: true,
      real: join(await realpath(root), 'real.txt'),
      relative: 'alias.txt',
    })
  })

  it('refuses a link in the project to .env', async () => {
    await put('.env')
    await symlink(join(root, '.env'), join(root, 'alias.txt'))
    expect(await resolveProjectPath(project, 'alias.txt')).toEqual(
      refusal('The file alias.txt can hold a secret. The tool does not read it.'),
    )
  })

  it('refuses a link in the project to a hidden folder', async () => {
    await put('node_modules/p/index.js')
    await symlink(join(root, 'node_modules'), join(root, 'mods'))
    expect(await resolveProjectPath(project, 'mods/p/index.js')).toEqual(
      refusal('Git ignores the file mods/p/index.js. The tool does not read it.'),
    )
  })

  it('reports a link loop', async () => {
    await symlink(join(root, 'b'), join(root, 'a'))
    await symlink(join(root, 'a'), join(root, 'b'))
    const result = await resolveProjectPath(project, 'a')
    expect(result.ok).toBe(false)
    expect(!result.ok && result.text).toMatch(/^The file a cannot be read: /)
  })
})

describe('resolveProjectPath: a file that does not exist', () => {
  it('names the file', async () => {
    expect(await resolveProjectPath(project, 'missing.txt')).toEqual(refusal('The file missing.txt does not exist.'))
  })
})

describe('resolveProjectPath: secret names', () => {
  const names = [
    '.env',
    '.env.local',
    '.env.production',
    '.npmrc',
    '.netrc',
    '.pypirc',
    '.git-credentials',
    'credentials',
    'credentials.json',
    'secrets.json',
    'id_rsa',
    'id_dsa',
    'id_ecdsa',
    'id_ed25519',
    'a.pem',
    'a.key',
    'a.p12',
    'a.pfx',
    'a.jks',
    'a.keystore',
  ]
  const cases = names.flatMap((name) => [name, name.toUpperCase(), `Dir/${name}`])

  it.each(cases)('refuses %s', async (path) => {
    expect(await resolveProjectPath(project, path)).toEqual(
      refusal(`The file ${path} can hold a secret. The tool does not read it.`),
    )
  })

  it('refuses an existing .env', async () => {
    await put('.env')
    expect(await resolveProjectPath(project, '.env')).toEqual(
      refusal('The file .env can hold a secret. The tool does not read it.'),
    )
  })

  it('refuses a folder with a secret name', async () => {
    await put('credentials/a.txt')
    expect(await resolveProjectPath(project, 'credentials/a.txt')).toEqual(
      refusal('The file credentials/a.txt can hold a secret. The tool does not read it.'),
    )
  })

  it('permits a name that only looks similar', async () => {
    await put('env.txt')
    await put('keys.txt')
    await put('monkey.txt')
    expect((await resolveProjectPath(project, 'env.txt')).ok).toBe(true)
    expect((await resolveProjectPath(project, 'keys.txt')).ok).toBe(true)
    expect((await resolveProjectPath(project, 'monkey.txt')).ok).toBe(true)
  })
})

describe('isSecretName', () => {
  it.each(['.ENV', '.env.x', 'Server.PEM', 'ID_RSA'])('accepts %s', (name) => {
    expect(isSecretName(name)).toBe(true)
  })
  it.each(['env', 'readme.md', 'pem', 'key', '.envx'])('rejects %s', (name) => {
    expect(isSecretName(name)).toBe(false)
  })
})

describe('resolveProjectPath: hidden files', () => {
  it('refuses a hidden file', async () => {
    await put('keys/store.json')
    project = { root, hidden: [join(root, 'keys', 'store.json')] }
    expect(await resolveProjectPath(project, 'keys/store.json')).toEqual(
      refusal('The file keys/store.json can hold a secret. The tool does not read it.'),
    )
  })

  it('reports a hidden file that does not exist as missing', async () => {
    await mkdir(join(root, 'keys'))
    project = { root, hidden: [join(root, 'keys', 'store.json')] }
    expect(await resolveProjectPath(project, 'keys/store.json')).toEqual(
      refusal('The file keys/store.json does not exist.'),
    )
  })

  it('refuses the temporary file of a hidden file', async () => {
    await put('keys/store.json.4242.ab12cd34.tmp')
    project = { root, hidden: [join(root, 'keys', 'store.json')] }
    expect(await resolveProjectPath(project, 'keys/store.json.4242.ab12cd34.tmp')).toEqual(
      refusal('The file keys/store.json.4242.ab12cd34.tmp can hold a secret. The tool does not read it.'),
    )
  })

  it('refuses a link to a hidden file', async () => {
    await put('keys/store.json')
    await symlink(join(root, 'keys', 'store.json'), join(root, 'alias.txt'))
    project = { root, hidden: [join(root, 'keys', 'store.json')] }
    expect(await resolveProjectPath(project, 'alias.txt')).toEqual(
      refusal('The file alias.txt can hold a secret. The tool does not read it.'),
    )
  })

  it('matches a hidden path that goes through a link in its folder', async () => {
    await put('real/store.json')
    await symlink(join(root, 'real'), join(root, 'keys'))
    project = { root, hidden: [join(root, 'keys', 'store.json')] }
    expect(await resolveProjectPath(project, 'real/store.json')).toEqual(
      refusal('The file real/store.json can hold a secret. The tool does not read it.'),
    )
  })

  it('permits a file with a similar name in the same folder', async () => {
    await put('keys/store.jsonx')
    await put('keys/other.json')
    project = { root, hidden: [join(root, 'keys', 'store.json')] }
    expect((await resolveProjectPath(project, 'keys/store.jsonx')).ok).toBe(true)
    expect((await resolveProjectPath(project, 'keys/other.json')).ok).toBe(true)
  })

  it('permits a file of the same name in another folder', async () => {
    await put('other/store.json.tmp')
    project = { root, hidden: [join(root, 'keys', 'store.json')] }
    expect((await resolveProjectPath(project, 'other/store.json.tmp')).ok).toBe(true)
  })
})

describe('resolveProjectPath: folders that git ignores', () => {
  it.each(['.git', 'node_modules', '.wishem'])('refuses %s at depth 2', async (name) => {
    await put(`a/${name}/f.txt`)
    expect(await resolveProjectPath(project, `a/${name}/f.txt`)).toEqual(
      refusal(`Git ignores the file a/${name}/f.txt. The tool does not read it.`),
    )
    expect(await resolveProjectPath(project, `a/${name}`)).toEqual(
      refusal(`Git ignores the file a/${name}. The tool does not read it.`),
    )
  })

  it.each(['.GIT', 'Node_Modules', '.Wishem'])(
    'refuses %s with upper-case letters, also when it does not exist',
    async (name) => {
      expect(await resolveProjectPath(project, `a/${name}/f.txt`)).toEqual(
        refusal(`Git ignores the file a/${name}/f.txt. The tool does not read it.`),
      )
      await put(`${name}/f.txt`)
      expect(await resolveProjectPath(project, `${name}/f.txt`)).toEqual(
        refusal(`Git ignores the file ${name}/f.txt. The tool does not read it.`),
      )
    },
  )

  it('refuses a hidden file with other case letters in its name', async () => {
    await put('keys/Store.JSON')
    project = { root, hidden: [join(root, 'keys', 'store.json')] }
    expect(await resolveProjectPath(project, 'keys/Store.JSON')).toEqual(
      refusal('The file keys/Store.JSON can hold a secret. The tool does not read it.'),
    )
  })

  it('refuses a hidden folder at the root', async () => {
    await put('.wishem/cache.json')
    expect(await resolveProjectPath(project, '.wishem/cache.json')).toEqual(
      refusal('Git ignores the file .wishem/cache.json. The tool does not read it.'),
    )
  })
})

describe('resolveProjectPath: ignore rules', () => {
  it('applies a rule of the root .gitignore', async () => {
    await put('.gitignore', '*.log\n')
    await put('build.log')
    await put('deep/er/build.log')
    expect(await resolveProjectPath(project, 'build.log')).toEqual(
      refusal('Git ignores the file build.log. The tool does not read it.'),
    )
    expect(await resolveProjectPath(project, 'deep/er/build.log')).toEqual(
      refusal('Git ignores the file deep/er/build.log. The tool does not read it.'),
    )
  })

  it('applies a rule of a .gitignore in a sub folder to its own folder only', async () => {
    await put('sub/.gitignore', 'local.txt\n/top.txt\n')
    await put('sub/local.txt')
    await put('sub/top.txt')
    await put('sub/inner/top.txt')
    await put('local.txt')
    expect(await resolveProjectPath(project, 'sub/local.txt')).toEqual(
      refusal('Git ignores the file sub/local.txt. The tool does not read it.'),
    )
    expect(await resolveProjectPath(project, 'sub/top.txt')).toEqual(
      refusal('Git ignores the file sub/top.txt. The tool does not read it.'),
    )
    expect((await resolveProjectPath(project, 'sub/inner/top.txt')).ok).toBe(true)
    expect((await resolveProjectPath(project, 'local.txt')).ok).toBe(true)
  })

  it('applies a folder rule build/ to the folder and its files', async () => {
    await put('.gitignore', 'build/\n')
    await put('build/out.js')
    await put('src/build/out.js')
    await put('build.txt')
    expect(await resolveProjectPath(project, 'build')).toEqual(
      refusal('Git ignores the file build. The tool does not read it.'),
    )
    expect(await resolveProjectPath(project, 'build/out.js')).toEqual(
      refusal('Git ignores the file build/out.js. The tool does not read it.'),
    )
    expect(await resolveProjectPath(project, 'src/build/out.js')).toEqual(
      refusal('Git ignores the file src/build/out.js. The tool does not read it.'),
    )
    expect((await resolveProjectPath(project, 'build.txt')).ok).toBe(true)
  })

  it('applies a negation rule of a sub folder', async () => {
    await put('.gitignore', '*.log\n')
    await put('sub/.gitignore', '!keep.log\n')
    await put('sub/keep.log')
    expect((await resolveProjectPath(project, 'sub/keep.log')).ok).toBe(true)
  })

  it('reads .gitignore at each call', async () => {
    await put('a.txt')
    expect((await resolveProjectPath(project, 'a.txt')).ok).toBe(true)
    await put('.gitignore', 'a.txt\n')
    expect((await resolveProjectPath(project, 'a.txt')).ok).toBe(false)
  })

  it('works when the project has no .gitignore', async () => {
    await put('a.txt')
    expect((await resolveProjectPath(project, 'a.txt')).ok).toBe(true)
  })
})
