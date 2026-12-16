import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { scanScripts } from './scan-scripts.js'

let copy: string

beforeEach(async () => {
  copy = await mkdtemp(join(tmpdir(), 'scan-scripts-'))
  await mkdir(join(copy, 'product', 'scripts'), { recursive: true })
  await mkdir(join(copy, 'workbench', 'scripts'), { recursive: true })
})

afterEach(async () => {
  await rm(copy, { recursive: true, force: true })
})

const put = (place: string, name: string, text: string) => writeFile(join(copy, place, 'scripts', name), text)

const sidecar = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ componentType: 'ct_x', props: {}, stage: { each: true, action: 'Wish' }, ...extra })

const builtIn = (name: string, to: string, place = 'workbench') =>
  copyFile(join(stagesFolder, name), join(copy, place, 'scripts', to))

describe('scanScripts', () => {
  it('gives no path for a copy with no scripts', async () => {
    expect(await scanScripts(copy)).toEqual([])
  })

  it('gives no path for a copy with no scripts folders', async () => {
    await rm(join(copy, 'product'), { recursive: true })
    await rm(join(copy, 'workbench'), { recursive: true })
    expect(await scanScripts(copy)).toEqual([])
  })

  it('marks a wished stage with the model key', async () => {
    await put('workbench', 'Wish.script.json', sidecar({ model: true }))
    await put('workbench', 'Wish.ts', 'export default 1\n')
    expect(await scanScripts(copy)).toEqual(['workbench/scripts/Wish.ts'])
  })

  it('marks a sidecar in the product scripts folder', async () => {
    await put('product', 'Ask.script.json', sidecar({ model: true }))
    await put('product', 'Ask.ts', 'export default 1\n')
    expect(await scanScripts(copy)).toEqual(['product/scripts/Ask.ts'])
  })

  it('gives no path for a sidecar with model false or with no model key', async () => {
    await put('workbench', 'A.script.json', sidecar({ model: false }))
    await put('workbench', 'B.script.json', sidecar())
    expect(await scanScripts(copy)).toEqual([])
  })

  it('gives no path for the unchanged built-in Judge and Set judge', async () => {
    for (const name of ['Judge', 'Set judge']) {
      await builtIn(`${name}.script.json`, `${name}.script.json`)
      await builtIn(`${name}.ts`, `${name}.ts`)
    }
    expect(await scanScripts(copy)).toEqual([])
  })

  it('compares the built-in files by content, not by name', async () => {
    await builtIn('Judge.script.json', 'Renamed.script.json')
    await builtIn('Judge.ts', 'Renamed.ts')
    expect(await scanScripts(copy)).toEqual([])
  })

  it('marks a script that is named Judge but has changed code', async () => {
    await builtIn('Judge.script.json', 'Judge.script.json')
    await writeFile(
      join(copy, 'workbench', 'scripts', 'Judge.ts'),
      `${await readFile(join(stagesFolder, 'Judge.ts'), 'utf8')}\n// x\n`,
    )
    expect(await scanScripts(copy)).toEqual(['workbench/scripts/Judge.ts'])
  })

  it('marks a script that is named Judge but has a changed sidecar', async () => {
    const text = await readFile(join(stagesFolder, 'Judge.script.json'), 'utf8')
    await put('workbench', 'Judge.script.json', JSON.stringify({ ...JSON.parse(text), extra: 1 }))
    await builtIn('Judge.ts', 'Judge.ts')
    expect(await scanScripts(copy)).toEqual(['workbench/scripts/Judge.ts'])
  })

  it('marks the sidecar of the Judge with the code of the Set judge', async () => {
    await builtIn('Judge.script.json', 'Judge.script.json')
    await builtIn('Set judge.ts', 'Judge.ts')
    expect(await scanScripts(copy)).toEqual(['workbench/scripts/Judge.ts'])
  })

  it.each([
    ['an import of node:sqlite', "import { DatabaseSync } from 'node:sqlite'\n"],
    ['the text criteria.txt', "const f = 'criteria.txt'\n"],
    ['the text WISHEM_JUDGE_CRITERIA', 'const e = process.env.WISHEM_JUDGE_CRITERIA\n'],
  ])('marks a script with %s', async (_name, code) => {
    await put('product', 'Peek.ts', code)
    expect(await scanScripts(copy)).toEqual(['product/scripts/Peek.ts'])
  })

  it('gives no path for a script with none of the marks', async () => {
    await put('product', 'Calm.ts', "import { join } from 'node:path'\nexport default join('a', 'b')\n")
    expect(await scanScripts(copy)).toEqual([])
  })

  it('gives each path once, in order, for both folders', async () => {
    await put('workbench', 'Z.script.json', sidecar({ model: true }))
    await put('workbench', 'Z.ts', "const f = 'criteria.txt'\n")
    await put('product', 'A.ts', 'WISHEM_JUDGE_CRITERIA\n')
    expect(await scanScripts(copy)).toEqual(['product/scripts/A.ts', 'workbench/scripts/Z.ts'])
  })

  it('marks a sidecar that has no code file with the path of the code file', async () => {
    await put('workbench', 'Lone.script.json', sidecar({ model: true }))
    expect(await scanScripts(copy)).toEqual(['workbench/scripts/Lone.ts'])
  })
})
