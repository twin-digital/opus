// @vitest-environment node
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { makeLayout, NOISE, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import type { LayoutPackage } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bundleErrorPackage, packageLine, reasonLine, stackPackage } from './package-line.js'
import { productSources } from './product-sources.js'
import type { ProductSources } from './product-sources.js'

describe('reasonLine', () => {
  it('keeps a plain one-line reason', () => {
    expect(reasonLine('ENOENT: no such file')).toBe('ENOENT: no such file')
  })

  it('removes the CSI sequences of a colour', () => {
    expect(reasonLine('\u001b[31mred\u001b[0m text')).toBe('red text')
  })

  it('removes an OSC title sequence that ends with BEL, and one that ends with ESC and a backslash', () => {
    expect(reasonLine('a\u001b]0;title\u0007b\u001b]2;other\u001b\\c')).toBe('abc')
  })

  it('writes a NUL as \\u{0}', () => {
    expect(reasonLine('Invalid Character `\u0000`')).toBe('Invalid Character `\\u{0}`')
  })

  it('writes a carriage return in the middle as \\u{d}, and trims one at the end', () => {
    expect(reasonLine('one\rtwo\r\nthree')).toBe('one\\u{d}two')
  })

  it('writes other C0 controls, DEL, and C1 controls as \\u{hex}', () => {
    expect(reasonLine('a\u0001b\u007fc\u0085d\u009be')).toBe('a\\u{1}b\\u{7f}c\\u{85}d\\u{9b}e')
  })

  it('writes a lone ESC as \\u{1b}', () => {
    expect(reasonLine('a\u001bb')).toBe('a\\u{1b}b')
  })

  it('gives no control character and no ESC for a hostile text', () => {
    const line = reasonLine('x\u001b]0;\u0007\u0000\r\u0008\u001b[2Jy')

    // eslint-disable-next-line no-control-regex
    expect(line).not.toMatch(/[\u0000-\u001f\u007f-\u009f]/)
    expect(line).toBe('x\\u{0}\\u{d}\\u{8}y')
  })

  it('takes the first line that is not empty after a line "Caused by:"', () => {
    expect(reasonLine('Build failed with 1 error:\nsome file\nCaused by:\n\n  real reason\nmore')).toBe('real reason')
  })

  it('takes the first line that does not start with "Build failed with" when no line "Caused by:" exists', () => {
    expect(reasonLine('\nBuild failed with 1 error:\n  [PARSE_ERROR] bad thing\nmore')).toBe('[PARSE_ERROR] bad thing')
  })

  it('takes the first line that is not empty when the text has only "Build failed with" lines', () => {
    expect(reasonLine('Build failed with 1 error:')).toBe('Build failed with 1 error:')
  })

  it('takes the first line when "Caused by:" is the last line', () => {
    expect(reasonLine('first\nCaused by:')).toBe('first')
  })

  it('gives an empty text for an empty text', () => {
    expect(reasonLine('')).toBe('')
  })

  it('keeps 500 characters and cuts a longer text with "..."', () => {
    expect(reasonLine('a'.repeat(500))).toBe('a'.repeat(500))
    expect(reasonLine('a'.repeat(501))).toBe(`${'a'.repeat(500)}...`)
  })

  it('counts an escape as its text when it cuts', () => {
    const line = reasonLine('\u0000'.repeat(300))

    expect(line).toBe(`${'\\u{0}'.repeat(100)}...`)
  })

  it('does not cut a surrogate pair in two', () => {
    const line = reasonLine(`${'a'.repeat(499)}😀`)

    expect(line).toBe(`${'a'.repeat(499)}...`)
    expect(line.isWellFormed()).toBe(true)
  })
})

describe('packageLine', () => {
  let root: string

  const packageIn = async (name: string, manifest: object) => {
    const folder = join(root, name)
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'package.json'), JSON.stringify(manifest))
    return folder
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-package-line-'))
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('names the package with its name and version from package.json', async () => {
    const folder = await packageIn('a', { name: 'noise', version: '1.2.3' })

    expect(packageLine(folder, 'it broke')).toBe(
      'wishem: the package noise 1.2.3 cannot run in the product construct: it broke',
    )
  })

  it('uses the base name of the folder and "(no version)" when the fields are no strings', async () => {
    const folder = await packageIn('plain', { name: 5, version: null })

    expect(packageLine(folder, 'r')).toBe(
      'wishem: the package plain (no version) cannot run in the product construct: r',
    )
  })

  it('uses two segments of the folder for a scope', async () => {
    const folder = await packageIn('@scope/thing', {})

    expect(packageLine(folder, 'r')).toBe(
      'wishem: the package @scope/thing (no version) cannot run in the product construct: r',
    )
  })

  it('uses the base name of the folder when package.json cannot be read', () => {
    expect(packageLine(join(root, 'missing'), 'r')).toBe(
      'wishem: the package missing (no version) cannot run in the product construct: r',
    )
  })

  it('writes the control characters of the name and the version as text', async () => {
    const folder = await packageIn('c', { name: 'a\u001b[31mb\u0000', version: '1\r2' })

    expect(packageLine(folder, 'r')).toBe(
      'wishem: the package ab\\u{0} 1\\u{d}2 cannot run in the product construct: r',
    )
  })
})

describe('the lookups of a package in a project', () => {
  let base: string
  let project: string
  let sources: ProductSources
  let noise: string
  let png: string
  const OTHER: LayoutPackage = { name: 'other', code: 'export const o = 1\n' }

  const folderOf = async (name: string) =>
    realpath(join(project, 'product', 'node_modules', name)).catch(() => undefined)

  beforeAll(async () => {
    base = await realpath(await mkdtemp(join(tmpdir(), 'wishem-package-lookups-')))
    project = join(base, 'project')
    await mkdir(project)
    await makeLayout(project, [NOISE, PNG, OTHER])
    const found = productSources(join(project, 'product', 'scripts'))
    if (found === undefined) {
      throw new Error('no sources')
    }
    sources = found
    noise = (await folderOf('noise')) ?? ''
    png = await realpath(join(project, 'workbench', 'node_modules', 'png'))
  })

  afterAll(async () => {
    await rm(base, { recursive: true, force: true })
  })

  describe('bundleErrorPackage', () => {
    it('finds the package of an absolute path in the message', () => {
      const error = new Error(`[PARSE_ERROR] bad in ${join(noise, 'index.js')}:1:2`)

      expect(bundleErrorPackage(error, sources)).toBe(noise)
    })

    it('finds the package of the link path product/node_modules/<name>', () => {
      const error = new Error(`bad in ${join(project, 'product', 'node_modules', 'noise', 'index.js')}`)

      expect(bundleErrorPackage(error, sources)).toBe(noise)
    })

    it('finds the package of an id in errors', () => {
      const error = Object.assign(new Error('Build failed with 1 error'), {
        errors: [{ message: 'x' }, { id: join(noise, 'index.js') }],
      })

      expect(bundleErrorPackage(error, sources)).toBe(noise)
    })

    it('resolves a relative path against the current working directory', () => {
      const relativePath = relative(process.cwd(), join(noise, 'index.js'))
      expect(relativePath.startsWith('..')).toBe(true)

      expect(bundleErrorPackage(new Error(`bad in ${relativePath}`), sources)).toBe(noise)
    })

    it('gives no package for a package of the workbench side', () => {
      expect(bundleErrorPackage(new Error(`bad in ${join(png, 'index.js')}`), sources)).toBeUndefined()
    })

    it('gives no package for a package that no side links', async () => {
      const other = await realpath(join(project, 'node_modules', '.pnpm', 'other@1.0.0', 'node_modules', 'other'))

      expect(bundleErrorPackage(new Error(`bad in ${join(other, 'index.js')}`), sources)).toBeUndefined()
    })

    it('gives the first package of the text that a side links', () => {
      const error = new Error(`${join(png, 'index.js')} imports ${join(noise, 'index.js')}`)

      expect(bundleErrorPackage(error, sources)).toBe(noise)
    })

    it('gives no package for a text with no path', () => {
      expect(bundleErrorPackage(new Error('no path'), sources)).toBeUndefined()
      expect(bundleErrorPackage('a string', sources)).toBeUndefined()
      expect(bundleErrorPackage(undefined, sources)).toBeUndefined()
    })
  })

  describe('stackPackage', () => {
    const folderWithMap = async (name: string, mapped: readonly string[], mappings: string) => {
      const folder = join(base, name)
      await mkdir(folder)
      const sourcesList = mapped.map((path) => relative(folder, path))
      await writeFile(
        join(folder, 'construct.mjs.map'),
        JSON.stringify({ version: 3, file: 'construct.mjs', sources: sourcesList, names: [], mappings }),
      )
      return folder
    }
    const frame = (folder: string, line: number) => `    at run (file://${folder}/construct.mjs:${String(line)}:1)`

    it('gives the package of the first frame that the map places in a product package', async () => {
      const script = join(project, 'product', 'scripts', 'Count.ts')
      const folder = await folderWithMap('two', [script, join(noise, 'index.js')], 'AAAA;ACAA')
      const stack = `Error: x\n${frame(folder, 1)}\n${frame(folder, 2)}`

      expect(stackPackage(stack, folder, sources)).toBe(noise)
    })

    it('gives the package of a frame through the link path', async () => {
      const link = join(project, 'product', 'node_modules', 'noise', 'index.js')
      const folder = await folderWithMap('linked', [link], 'AAAA')

      expect(stackPackage(`Error: x\n${frame(folder, 1)}`, folder, sources)).toBe(noise)
    })

    it('gives no package when each frame is in a script', async () => {
      const script = join(project, 'product', 'scripts', 'Count.ts')
      const folder = await folderWithMap('script', [script], 'AAAA')

      expect(stackPackage(`Error: x\n${frame(folder, 1)}`, folder, sources)).toBeUndefined()
    })

    it('gives no package for a package of the workbench side or of no side', async () => {
      const folder = await folderWithMap('workbench', [join(png, 'index.js')], 'AAAA')

      expect(stackPackage(`Error: x\n${frame(folder, 1)}`, folder, sources)).toBeUndefined()
    })

    it('gives no package for a stack with no frame of construct.mjs', async () => {
      const folder = await folderWithMap('none', [join(noise, 'index.js')], 'AAAA')

      expect(stackPackage('Error: x\n    at other (file:///a/b.mjs:1:1)', folder, sources)).toBeUndefined()
      expect(stackPackage('', folder, sources)).toBeUndefined()
    })

    it('gives no package when the map is missing or is not a map', async () => {
      const missing = join(base, 'no-map')
      await mkdir(missing)
      const broken = await folderWithMap('broken', [], 'AAAA')
      await writeFile(join(broken, 'construct.mjs.map'), 'not json')

      expect(stackPackage(`Error: x\n${frame(missing, 1)}`, missing, sources)).toBeUndefined()
      expect(stackPackage(`Error: x\n${frame(broken, 1)}`, broken, sources)).toBeUndefined()
    })

    it('gives no package for a frame that the map does not place', async () => {
      const folder = await folderWithMap('unplaced', [join(noise, 'index.js')], ';AAAA')

      expect(stackPackage(`Error: x\n${frame(folder, 1)}`, folder, sources)).toBeUndefined()
    })
  })
})
