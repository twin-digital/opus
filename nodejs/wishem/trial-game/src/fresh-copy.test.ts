import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { encode } from 'fast-png'
import { afterEach, describe, expect, it } from 'vitest'
import { freshCopy, projectFolder } from './index.js'

const run = promisify(execFile)
const SCRIPT = fileURLToPath(new URL('../scripts/fresh-copy.ts', import.meta.url))
const folders: string[] = []

/**
 * The time limit of a child process: 3 times the time of a run, and less than the test timeout.
 */
const CHILD_TIMEOUT = 15_000

/**
 * The bytes of a PNG file of one color, in a made-up size.
 */
const picture = (width: number, height: number, grey = 77): Uint8Array =>
  encode({
    width,
    height,
    channels: 4,
    data: new Uint8Array(width * height * 4).map((_, at) => (at % 4 === 3 ? 255 : grey)),
  })

/**
 * A folder of art files by name. The folder holds the made-up pictures of `files`.
 */
const artFolder = async (files: Record<string, Uint8Array | string>): Promise<string> => {
  const folder = await temporary()
  await Promise.all(Object.entries(files).map(([name, bytes]) => writeFile(join(folder, name), bytes)))
  return folder
}

const temporary = async (): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'trial-game-copy-'))
  folders.push(folder)
  return folder
}

/**
 * The text of each file of a folder, by its path in the folder.
 */
const filesOf = async (folder: string): Promise<Record<string, string>> => {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  const files = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
  return Object.fromEntries(
    await Promise.all(
      files.sort().map(async (file) => [relative(folder, file), (await readFile(file)).toString('base64')] as const),
    ),
  )
}

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

describe('freshCopy', () => {
  it('copies each file of the project to the folder and gives its absolute path', async () => {
    const target = join(await temporary(), 'run-1')

    expect(await freshCopy(target)).toBe(target)

    const copied = await filesOf(target)
    expect(Object.keys(copied)).toContain('asset-slots.json')
    expect(Object.keys(copied)).toContain(join('product', 'model', 'state.json'))
    expect(Object.keys(copied)).toContain(join('workbench', 'model', 'state.json'))
    expect(copied).toEqual(await filesOf(projectFolder))
  })

  it('makes a new folder in the temporary folder when it gets no folder', async () => {
    const target = await freshCopy()
    folders.push(target)

    expect(target.startsWith(join(tmpdir(), 'wishem-trial-game-'))).toBe(true)
    expect(await filesOf(target)).toEqual(await filesOf(projectFolder))
  })

  it('gives two runs the same state: a change of one copy is not in the next copy', async () => {
    const parent = await temporary()
    const first = await freshCopy(join(parent, 'run-1'))
    await writeFile(join(first, 'product', 'model', 'assets', 'player-ship.png'), 'changed')

    const second = await freshCopy(join(parent, 'run-2'))

    expect(await filesOf(second)).toEqual(await filesOf(projectFolder))
  })

  it('refuses a folder that is not empty, and changes no file of it', async () => {
    const target = await temporary()
    await writeFile(join(target, 'keep.txt'), 'keep')

    await expect(freshCopy(target)).rejects.toThrow(`${target} exists and is not empty`)
    expect(await filesOf(target)).toEqual({ 'keep.txt': Buffer.from('keep').toString('base64') })
  })

  it('copies no file that a run of the workbench leaves in the project', async () => {
    const source = join(await temporary(), 'source')
    await freshCopy(source)
    for (const left of ['.wishem/blobs', 'node_modules/pkg', 'build/game', 'product/model/.wishem/blobs']) {
      await mkdir(join(source, left), { recursive: true })
      await writeFile(join(source, left, 'file'), 'left')
    }
    await writeFile(join(source, 'pnpm-lock.yaml'), 'left')
    const target = join(await temporary(), 'run')

    await freshCopy(target, source)

    expect(await filesOf(target)).toEqual(await filesOf(projectFolder))
  })
})

describe('freshCopy with an art folder', () => {
  const slotPath = (name: string) => join('product', 'model', 'assets', `${name}.png`)

  it('puts each PNG file of the folder over the art of its slot, and changes no other file', async () => {
    const art = await artFolder({ 'enemy-a-2.png': picture(64, 64), 'shield-block-3.png': picture(20, 20) })
    const target = join(await temporary(), 'run')

    await freshCopy(target, undefined, art)

    const copied = await filesOf(target)
    const original = await filesOf(projectFolder)
    const changed = Object.keys(copied).filter((file) => copied[file] !== original[file])
    expect(changed.sort()).toEqual([slotPath('enemy-a-2'), slotPath('shield-block-3')])
    expect(await readFile(join(target, slotPath('enemy-a-2')))).toEqual(Buffer.from(picture(64, 64)))
    expect(await readFile(join(target, slotPath('shield-block-3')))).toEqual(Buffer.from(picture(20, 20)))
  })

  it('refuses a file that is not a slot, and makes no copy', async () => {
    const art = await artFolder({ 'enemy-a-2.png': picture(64, 64), 'enemy-z.png': picture(64, 64) })
    const target = join(await temporary(), 'run')

    await expect(freshCopy(target, undefined, art)).rejects.toThrow('enemy-z.png is not an art slot')
    await expect(readdir(target)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('refuses a file that has the name of a slot but not the extension .png', async () => {
    const art = await artFolder({ 'enemy-a.jpg': picture(64, 64) })

    await expect(freshCopy(join(await temporary(), 'run'), undefined, art)).rejects.toThrow(
      'enemy-a.jpg is not an art slot',
    )
  })

  it('refuses a file of the wrong size, and makes no copy', async () => {
    const art = await artFolder({ 'shield-block-2.png': picture(20, 19) })
    const target = join(await temporary(), 'run')

    await expect(freshCopy(target, undefined, art)).rejects.toThrow(
      'shield-block-2.png is 20 x 19 pixels, and the slot shield-block-2 is 20 x 20 pixels',
    )
    await expect(readdir(target)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('refuses a file that is not a PNG file', async () => {
    const art = await artFolder({ 'enemy-a.png': 'not a picture' })

    await expect(freshCopy(join(await temporary(), 'run'), undefined, art)).rejects.toThrow(
      'enemy-a.png is not a PNG file',
    )
  })

  it('refuses a folder that does not exist', async () => {
    const art = join(await temporary(), 'missing')

    await expect(freshCopy(join(await temporary(), 'run'), undefined, art)).rejects.toThrow(`${art} is not a folder`)
  })

  it('refuses a sub-folder in the art folder', async () => {
    const art = await artFolder({})
    await mkdir(join(art, 'enemy-a.png'))

    await expect(freshCopy(join(await temporary(), 'run'), undefined, art)).rejects.toThrow(
      'enemy-a.png is not an art slot',
    )
  })

  it('keeps the files of the source for a target that is not empty', async () => {
    const target = await temporary()
    await writeFile(join(target, 'keep.txt'), 'keep')
    const art = await artFolder({ 'enemy-a.png': picture(64, 64) })

    await expect(freshCopy(target, undefined, art)).rejects.toThrow(`${target} exists and is not empty`)
    expect(await readdir(target)).toEqual(['keep.txt'])
  })
})

describe('The script fresh-copy', () => {
  it('prints the absolute path of the new folder and nothing else', async () => {
    const target = join(await temporary(), 'run-1')

    const { stdout } = await run(process.execPath, [SCRIPT, target])

    expect(stdout).toBe(`${target}\n`)
    expect(await filesOf(target)).toEqual(await filesOf(projectFolder))
  })

  it('prints one line and ends with exit code 1 for a folder that is not empty', async () => {
    const target = await temporary()
    await writeFile(join(target, 'keep.txt'), 'keep')

    const failed = await run(process.execPath, [SCRIPT, target]).catch((error: unknown) => error)

    expect(failed).toMatchObject({ code: 1, stdout: '', stderr: `fresh-copy: ${target} exists and is not empty\n` })
  })

  it('puts the art of the folder after --art over the art of the copy', async () => {
    const art = await artFolder({ 'enemy-a-2.png': picture(64, 64) })
    const target = join(await temporary(), 'run-1')

    const { stdout } = await run(process.execPath, [SCRIPT, target, '--art', art])

    expect(stdout).toBe(`${target}\n`)
    expect(await readFile(join(target, 'product', 'model', 'assets', 'enemy-a-2.png'))).toEqual(
      Buffer.from(picture(64, 64)),
    )
  })

  it('takes --art before the folder of the copy', async () => {
    const art = await artFolder({ 'enemy-a-2.png': picture(64, 64) })
    const target = join(await temporary(), 'run-1')

    const { stdout } = await run(process.execPath, [SCRIPT, '--art', art, target])

    expect(stdout).toBe(`${target}\n`)
  })

  it('prints one line and ends with exit code 1 for a file that is not a slot', async () => {
    const art = await artFolder({ 'enemy-z.png': picture(64, 64) })
    const target = join(await temporary(), 'run-1')

    const failed = await run(process.execPath, [SCRIPT, target, '--art', art]).catch((error: unknown) => error)

    expect(failed).toMatchObject({ code: 1, stdout: '', stderr: 'fresh-copy: enemy-z.png is not an art slot\n' })
  })

  it('prints one line and ends with exit code 1 for background.png, which is not a slot', async () => {
    const art = await artFolder({ 'background.png': picture(64, 64) })
    const target = join(await temporary(), 'run-1')

    const failed = await run(process.execPath, [SCRIPT, target, '--art', art], { timeout: CHILD_TIMEOUT }).catch(
      (error: unknown) => error,
    )

    expect(failed).toMatchObject({ code: 1, stdout: '', stderr: 'fresh-copy: background.png is not an art slot\n' })
    await expect(readdir(target)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('prints the usage and ends with exit code 2 for --art with no folder', async () => {
    const failed = await run(process.execPath, [SCRIPT, '--art']).catch((error: unknown) => error)

    expect(failed).toMatchObject({
      code: 2,
      stdout: '',
      stderr: 'usage: node scripts/fresh-copy.ts [<folder>] [--art <folder>]\n',
    })
  })
})
