import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FolderError } from '../tools/folders.js'
import type { CodeFiles } from './checker.js'
import { FILE_LIMITS, createFileReader, listOthers } from './read-files.js'

const CT = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const CT2 = 'ct_694d6cb2-97e8-444e-961e-aa76744837fb'

let base: string
let folder: string

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'wishem-read-files-'))
  folder = join(base, 'scripts')
  await mkdir(folder)
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

const reader = (files: Partial<CodeFiles> = {}, kind: 'script' | 'view' = 'script') =>
  createFileReader({
    kind,
    name: 'Color',
    code: 'CODE',
    sidecar: 'SIDECAR',
    files: { folder, ...files },
  })

describe('createFileReader', () => {
  it('answers an asset of a view that texts hold with true, not with its text', async () => {
    const texts = { 'look.css': 'button { background: red }\n', 'logo.svg': '<svg />' }
    expect(await reader({ texts }, 'view').answer(['look.css', 'logo.svg'])).toEqual({
      'look.css': true,
      'logo.svg': true,
    })
  })

  it('answers the code and the sidecar from the arguments, before texts and disk', async () => {
    await writeFile(join(folder, 'Color.ts'), 'disk')
    const answers = await reader({
      texts: { 'Color.ts': 'text', 'Color.script.json': 'text' },
    }).answer(['Color.ts', 'Color.script.json'])
    expect(answers).toEqual({ 'Color.ts': 'CODE', 'Color.script.json': 'SIDECAR' })
  })

  it('answers a text before the disk', async () => {
    await writeFile(join(folder, 'colors.ts'), 'disk')
    expect(await reader({ texts: { 'colors.ts': 'text' } }).answer(['colors.ts'])).toEqual({ 'colors.ts': 'text' })
  })

  it('answers a file of the disk when no text exists', async () => {
    await writeFile(join(folder, 'colors.ts'), 'disk')
    expect(await reader().answer(['colors.ts'])).toEqual({ 'colors.ts': 'disk' })
  })

  it('answers null for a text null, also when the file exists', async () => {
    await writeFile(join(folder, 'colors.ts'), 'disk')
    expect(await reader({ texts: { 'colors.ts': null } }).answer(['colors.ts'])).toEqual({ 'colors.ts': null })
  })

  it('answers null for a file that does not exist', async () => {
    expect(await reader().answer(['missing.ts'])).toEqual({ 'missing.ts': null })
  })

  it('answers null for a folder and for a path below a file', async () => {
    await mkdir(join(folder, 'd'))
    await writeFile(join(folder, 'k'), 'disk')
    expect(await reader().answer(['d', 'k/package.json'])).toEqual({ d: null, 'k/package.json': null })
  })

  it('ignores a text for the generated file', async () => {
    await writeFile(join(folder, 'Color.script.gen.ts'), 'disk')
    expect(await reader({ texts: { 'Color.script.gen.ts': 'text' } }).answer(['Color.script.gen.ts'])).toEqual({
      'Color.script.gen.ts': 'disk',
    })
    expect(await reader({ texts: { 'Color.script.gen.ts': 'text' } }).answer(['Color.script.gen.ts'])).not.toEqual({
      'Color.script.gen.ts': 'text',
    })
  })

  it('treats a folder that does not exist as an empty folder', async () => {
    const missing = join(base, 'missing')
    const files = { folder: missing, texts: { 'colors.ts': 'text' } }
    const fileReader = createFileReader({ kind: 'script', name: 'Color', code: 'C', sidecar: 'S', files })
    expect(await fileReader.answer(['colors.ts', 'other.ts'])).toEqual({ 'colors.ts': 'text', 'other.ts': null })
    expect(await listOthers('script', 'Color', files)).toEqual([])
  })

  it('throws a FolderError for a link out of the root', async () => {
    await writeFile(join(base, 'secret.ts'), 'secret')
    await symlink(join(base, 'secret.ts'), join(folder, 'link.ts'))
    await expect(reader().answer(['link.ts'])).rejects.toBeInstanceOf(FolderError)
  })

  it('answers null for a path with .. and for an absolute path, with no read', async () => {
    await writeFile(join(base, 'secret.ts'), 'secret')
    await writeFile(join(folder, 'a.ts'), 'a')
    const answers = await reader().answer(['../secret.ts', 'sub/../a.ts', join(base, 'secret.ts')])
    expect(answers).toEqual({ '../secret.ts': null, 'sub/../a.ts': null, [join(base, 'secret.ts')]: null })
  })

  it('reads a file of the root outside the folder with importRoot', async () => {
    await mkdir(join(base, 'components'))
    await writeFile(join(base, 'components', 'X.tsx'), 'x')
    const answers = await reader({ importRoot: base }, 'view').answer(['components/X.tsx'])
    expect(answers).toEqual({ 'components/X.tsx': 'x' })
  })

  it('answers the code of a view in a folder below the root', async () => {
    const files = { folder, importRoot: base }
    const answers = await createFileReader({ kind: 'view', name: 'Color', code: 'C', sidecar: 'S', files }).answer([
      'scripts/Color.tsx',
      'scripts/Color.view.json',
    ])
    expect(answers).toEqual({ 'scripts/Color.tsx': 'C', 'scripts/Color.view.json': 'S' })
  })

  it('applies the text of a path below the folder with importRoot', async () => {
    const files = { folder, importRoot: base, texts: { 'colors.ts': 'text' } }
    const answers = await createFileReader({ kind: 'view', name: 'Color', code: 'C', sidecar: 'S', files }).answer([
      'scripts/colors.ts',
    ])
    expect(answers).toEqual({ 'scripts/colors.ts': 'text' })
  })

  it('answers true for an asset that exists, with no text, and null for one that does not', async () => {
    await writeFile(join(folder, 'logo.png'), 'x'.repeat(FILE_LIMITS.fileBytes + 10))
    const answers = await reader({}, 'view').answer(['logo.png', 'none.png'])
    expect(answers).toEqual({ 'logo.png': true, 'none.png': null })
  })

  it('accepts a file at the limit and refuses one byte above', async () => {
    await writeFile(join(folder, 'at.ts'), 'x'.repeat(FILE_LIMITS.fileBytes))
    await writeFile(join(folder, 'above.ts'), 'x'.repeat(FILE_LIMITS.fileBytes + 1))
    expect(Object.keys(await reader().answer(['at.ts']))).toEqual(['at.ts'])
    await expect(reader().answer(['above.ts'])).rejects.toThrow('The file above.ts has more than 262144 bytes.')
  })

  it('applies the limit of a file to a text', async () => {
    const texts = { 'big.ts': 'x'.repeat(FILE_LIMITS.fileBytes + 1) }
    await expect(reader({ texts }).answer(['big.ts'])).rejects.toThrow('The file big.ts has more than 262144 bytes.')
  })

  it('accepts 200 files and refuses the 201st', async () => {
    const texts = Object.fromEntries(Array.from({ length: 201 }, (_, index) => [`f${String(index)}.ts`, 'x']))
    const paths = Object.keys(texts)
    const fileReader = reader({ texts })
    expect(Object.keys(await fileReader.answer(paths.slice(0, 200)))).toHaveLength(200)
    await expect(fileReader.answer(paths.slice(200))).rejects.toThrow('The code imports more than 200 files.')
  })

  it('counts a file with a null answer for no file', async () => {
    const texts = Object.fromEntries(Array.from({ length: 201 }, (_, index) => [`f${String(index)}.ts`, null]))
    expect(Object.keys(await reader({ texts }).answer(Object.keys(texts)))).toHaveLength(201)
  })

  it('accepts 4 MiB together and refuses one byte more', async () => {
    const full = 'x'.repeat(FILE_LIMITS.fileBytes)
    const texts: Record<string, string> = { 'extra.ts': 'x' }
    for (let index = 0; index < 16; index += 1) {
      texts[`f${String(index)}.ts`] = full
    }
    const fileReader = reader({ texts })
    const paths = Array.from({ length: 16 }, (_, index) => `f${String(index)}.ts`)
    expect(Object.keys(await fileReader.answer(paths))).toHaveLength(16)
    await expect(fileReader.answer(['extra.ts'])).rejects.toThrow(
      'The files that the code imports have more than 4194304 bytes.',
    )
  })
})

describe('listOthers', () => {
  const sidecar = (componentType: string, extra: object = {}) => JSON.stringify({ componentType, props: {}, ...extra })

  it('lists the script sidecars of the folder and of the texts, with their component types', async () => {
    await writeFile(join(folder, 'Other.script.json'), sidecar(CT))
    await writeFile(join(folder, 'Gone.script.json'), sidecar(CT))
    await writeFile(join(folder, 'Color.script.json'), sidecar(CT))
    const others = await listOthers('script', 'Color', {
      folder,
      texts: { 'New.script.json': sidecar(CT2), 'Gone.script.json': null },
    })
    expect(others).toEqual([
      { name: 'New', componentType: CT2 },
      { name: 'Other', componentType: CT },
    ])
  })

  it('takes a text before the file of a sidecar', async () => {
    await writeFile(join(folder, 'Other.script.json'), sidecar(CT))
    const others = await listOthers('script', 'Color', { folder, texts: { 'Other.script.json': sidecar(CT2) } })
    expect(others).toEqual([{ name: 'Other', componentType: CT2 }])
  })

  it('leaves out the sidecar of the checked name, a sidecar that does not parse, and a script sidecar with no props', async () => {
    await writeFile(join(folder, 'Color.script.json'), sidecar(CT))
    await writeFile(join(folder, 'Broken.script.json'), '{ not json')
    await writeFile(join(folder, 'NoProps.script.json'), JSON.stringify({ componentType: CT }))
    await writeFile(join(folder, 'Bad name.script.json'), sidecar(CT))
    expect(await listOthers('script', 'Color', { folder })).toEqual([])
  })

  it('lists only the sidecars of the kind react for a view', async () => {
    await writeFile(join(folder, 'A.view.json'), sidecar(CT, { kind: 'react' }))
    await writeFile(join(folder, 'B.view.json'), sidecar(CT, { kind: 'pixi' }))
    await writeFile(join(folder, 'C.script.json'), sidecar(CT))
    expect(await listOthers('view', 'Color', { folder })).toEqual([{ name: 'A', componentType: CT }])
  })

  it('accepts a sidecar at its limit and refuses one byte above', async () => {
    const pad = (size: number) => {
      const text = sidecar(CT)
      return text.slice(0, -1) + ' '.repeat(size - text.length) + '}'
    }
    await writeFile(join(folder, 'At.script.json'), pad(FILE_LIMITS.sidecarBytes))
    expect(await listOthers('script', 'Color', { folder })).toEqual([{ name: 'At', componentType: CT }])
    await writeFile(join(folder, 'Above.script.json'), pad(FILE_LIMITS.sidecarBytes + 1))
    await expect(listOthers('script', 'Color', { folder })).rejects.toThrow(
      'The file Above.script.json has more than 65536 bytes.',
    )
  })

  it('refuses a text of a sidecar above the limit', async () => {
    const texts = { 'Big.script.json': sidecar(CT) + ' '.repeat(FILE_LIMITS.sidecarBytes) }
    await expect(listOthers('script', 'Color', { folder, texts })).rejects.toThrow(
      'The file Big.script.json has more than 65536 bytes.',
    )
  })

  it('throws a FolderError for a folder that exists and cannot be read', async () => {
    await writeFile(join(base, 'file'), 'x')
    await expect(listOthers('script', 'Color', { folder: join(base, 'file') })).rejects.toBeInstanceOf(FolderError)
  })
})
