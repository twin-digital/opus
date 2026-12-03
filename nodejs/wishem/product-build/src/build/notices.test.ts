import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BuildError } from './build-error.js'
import { writeNotices } from './notices.js'

describe('writeNotices', () => {
  let root: string
  let out: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-notices-'))
    out = join(root, 'out')
    await mkdir(out)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const pkg = async (path: string, name: string, version: string, license?: string, folder = 'lib') => {
    const dir = join(root, 'node_modules', path)
    await mkdir(join(dir, folder), { recursive: true })
    await writeFile(join(dir, 'package.json'), JSON.stringify({ name, version }))
    await writeFile(join(dir, folder, 'index.js'), '')
    if (license !== undefined) {
      await writeFile(join(dir, 'LICENSE'), license)
    }
    return join(dir, folder, 'index.js')
  }

  it('writes the text of each licence file of a package', async () => {
    const a = await pkg('dual', 'dual', '1.0.0', 'LICENSE TEXT')
    await writeFile(join(root, 'node_modules', 'dual', 'LICENSE-APACHE'), 'APACHE TEXT')
    await writeFile(join(root, 'node_modules', 'dual', 'README.md'), 'README TEXT')

    await writeNotices(out, [a])

    const text = await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    expect(text).toContain('LICENSE TEXT')
    expect(text).toContain('APACHE TEXT')
    expect(text).not.toContain('README TEXT')
  })

  it('writes NOTICE.txt with the line All rights reserved. and the name Wishem', async () => {
    await writeNotices(out, [])

    const text = await readFile(join(out, 'NOTICE.txt'), 'utf8')
    expect(text).toContain('Wishem')
    expect(text.split('\n')).toContain('All rights reserved.')
  })

  it('writes one entry for each third-party package, with name, version, and licence text', async () => {
    const a = await pkg('a', 'a', '1.2.3', 'LICENSE OF A')
    const b = await pkg('@s/b', '@s/b', '4.5.6', 'LICENSE OF B')
    const workspace = join(root, 'nodejs', 'wishem', 'hub', 'src', 'hub.ts')

    await writeNotices(out, [
      a,
      `\0${a}?commonjs-proxy`,
      a.replace('index', 'other'),
      b,
      workspace,
      '\0vite/preload-helper.js',
    ])

    const text = await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    expect(text.match(/^a 1\.2\.3$/gm)).toHaveLength(1)
    expect(text).toContain('@s/b 4.5.6')
    expect(text).toContain('LICENSE OF A')
    expect(text).toContain('LICENSE OF B')
    expect(text).not.toContain('hub')
  })

  it('writes the entries in the order of name and version, with the layout of the file', async () => {
    const b2 = await pkg('b2', 'b', '2.0.0', 'LICENSE B2\n')
    const b10 = await pkg('b10', 'b', '10.0.0', 'LICENSE B10')
    const a = await pkg('a', 'a', '9.0.0', 'LICENSE A')

    await writeNotices(out, [b2, b10, a])

    const separator = `\n${'-'.repeat(60)}\n\n`
    expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toBe(
      ['a 9.0.0\n\nLICENSE A\n', 'b 10.0.0\n\nLICENSE B10\n', 'b 2.0.0\n\nLICENSE B2\n'].join(separator),
    )
  })

  it('writes one entry for each version of a package', async () => {
    const one = await pkg('x1', 'x', '1.0.0', 'LICENSE ONE')
    const two = await pkg('x2', 'x', '2.0.0', 'LICENSE TWO')

    await writeNotices(out, [one, two])

    const text = await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    expect(text).toContain('x 1.0.0')
    expect(text).toContain('x 2.0.0')
  })

  it('lists a package of a scope that only starts like the Wishem scope', async () => {
    const other = await pkg('@thrashplay/other', '@thrashplay/other', '1.0.0', 'LICENSE OTHER')
    const near = await pkg('@thrashplay/wishemx', '@thrashplay/wishemx', '1.0.0', 'LICENSE NEAR')

    await writeNotices(out, [other, near])

    const text = await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    expect(text).toContain('@thrashplay/other 1.0.0')
    expect(text).toContain('@thrashplay/wishemx 1.0.0')
  })

  it.each([['COPYING'], ['LICENSE.md'], ['LICENCE-MIT'], ['license.txt']])(
    'reads the licence file %s',
    async (file) => {
      const id = await pkg('p', 'p', '1.0.0')
      await writeFile(join(root, 'node_modules', 'p', file), `TEXT OF ${file}`)

      await writeNotices(out, [id])

      expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toContain(`TEXT OF ${file}`)
    },
  )

  it('joins the text of the licence files in the order of the names', async () => {
    const id = await pkg('p', 'p', '1.0.0')
    for (const file of ['LICENSE.md', 'LICENSE-MIT', 'LICENSE', 'COPYING.txt']) {
      await writeFile(join(root, 'node_modules', 'p', file), `TEXT OF ${file}`)
    }

    await writeNotices(out, [id])

    expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toBe(
      'p 1.0.0\n\nTEXT OF COPYING.txt\n\nTEXT OF LICENSE\n\nTEXT OF LICENSE-MIT\n\nTEXT OF LICENSE.md\n',
    )
  })

  it('reads no file with a name that only contains the word licence', async () => {
    const id = await pkg('p', 'p', '1.0.0', 'REAL TEXT')
    for (const file of ['SUBLICENSE.md', 'LICENSEPLATE.txt']) {
      await writeFile(join(root, 'node_modules', 'p', file), `TEXT OF ${file}`)
    }

    await writeNotices(out, [id])

    expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toBe('p 1.0.0\n\nREAL TEXT\n')
  })

  it('names the version of a package with no licence file', async () => {
    const id = await pkg('nolicense', 'nolicense', '0.1.0')

    const error = await writeNotices(out, [id]).catch((caught: unknown) => caught)

    expect((error as BuildError).lines).toEqual(['wishem: the package nolicense 0.1.0 has no licence file'])
  })

  it('names a package with no version with the name and (no version)', async () => {
    const id = await pkg('plain', 'plain', '1.0.0', 'LICENSE PLAIN')
    await writeFile(join(root, 'node_modules', 'plain', 'package.json'), JSON.stringify({ name: 'plain' }))

    await writeNotices(out, [id])

    expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toBe('plain (no version)\n\nLICENSE PLAIN\n')
  })

  it.each([
    ['a package with no name and no version', 'bare', '{}', 'bare (no version)'],
    ['a scoped package with no name', '@scope/bare', '{"version":3}', '@scope/bare (no version)'],
  ])('uses the base name of the folder for %s', async (_title, path, manifest, expected) => {
    const id = await pkg(path, 'x', '1.0.0', 'LICENSE BARE')
    await writeFile(join(root, 'node_modules', path, 'package.json'), manifest)

    await writeNotices(out, [id])

    expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toBe(`${expected}\n\nLICENSE BARE\n`)
  })

  it('writes a note with no third-party package', async () => {
    await writeNotices(out, [])

    expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toBe(
      'This product holds no third-party package.\n',
    )
  })

  it('rejects with the reason notice for a package with no licence file', async () => {
    const id = await pkg('nolicense', 'nolicense', '0.1.0')

    const error = await writeNotices(out, [id]).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).reason).toBe('notice')
    expect((error as BuildError).message).toContain('nolicense')
  })

  it('gives no entry and no error for a Wishem package in node_modules', async () => {
    const hub = await pkg('@thrashplay/wishem-hub', '@thrashplay/wishem-hub', '1.0.0', undefined, 'src')
    const core = await pkg('@thrashplay/wishem-core', '@thrashplay/wishem-core', '1.0.0', undefined, 'dist')
    const react = await pkg('react', 'react', '19.0.0', 'LICENSE OF REACT')

    await writeNotices(out, [hub, core, react])

    const text = await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    expect(text).not.toContain('wishem-')
    expect(text).toContain('react 19.0.0')
    expect(text).toContain('LICENSE OF REACT')
  })

  it('gives an entry to a package with a name that only looks like the Wishem prefix', async () => {
    const near = await pkg('@thrashplay/wishem', '@thrashplay/wishem', '1.0.0', 'LICENSE OF NEAR')
    const other = await pkg('@other/wishem-hub', '@other/wishem-hub', '2.0.0', 'LICENSE OF OTHER')
    const bare = await pkg('wishem-hub', 'wishem-hub', '3.0.0', 'LICENSE OF BARE')
    const inner = await pkg('inner', 'x@thrashplay/wishem-hub', '4.0.0', 'LICENSE OF INNER')

    await writeNotices(out, [near, other, bare, inner])

    const text = await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    expect(text).toContain('@thrashplay/wishem 1.0.0')
    expect(text).toContain('@other/wishem-hub 2.0.0')
    expect(text).toContain('wishem-hub 3.0.0')
    expect(text).toContain('x@thrashplay/wishem-hub 4.0.0')
  })

  it('writes the given note when no package gives an entry', async () => {
    await writeNotices(out, [], { noThirdPartyNote: 'The archive holds none.\n' })

    expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toBe('The archive holds none.\n')
  })

  it('writes the default notice when no option is given', async () => {
    await writeNotices(out, [])

    expect(await readFile(join(out, 'NOTICE.txt'), 'utf8')).toBe(
      'Wishem and the code of this product.\nAll rights reserved.\n\nThe files of this folder also hold code of other packages. THIRD-PARTY-NOTICES.txt gives the licence of each package.\n',
    )
  })

  it('writes an empty given notice and an empty given note as they are', async () => {
    await writeNotices(out, [], { notice: '', noThirdPartyNote: '' })

    expect(await readFile(join(out, 'NOTICE.txt'), 'utf8')).toBe('')
    expect(await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toBe('')
  })

  it('writes the given notice as it is', async () => {
    await writeNotices(out, [], { notice: 'Given text\n  as is' })

    expect(await readFile(join(out, 'NOTICE.txt'), 'utf8')).toBe('Given text\n  as is')
  })
})
