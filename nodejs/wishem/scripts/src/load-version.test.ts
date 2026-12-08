// @vitest-environment node
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ScriptError, changedScripts } from './index.js'
import { loadScriptSet, readScriptDigests } from './node.js'

/**
 * The source of `task`: a script in a temporary folder cannot resolve the package name.
 */
const TASK_URL = new URL('./task.ts', import.meta.url).href

const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'

const colorsText = (first: string) => `export const COLORS = ['${first}', '#b91c1c']\n`
const colorText = "import { COLORS } from './colors.ts'\nexport default { start: () => ({ color: COLORS[0] }) }\n"
const countText = (n: number) => `export default { start: () => ({ count: ${n} }) }\n`

describe('the load of a folder with a version of each load', () => {
  let folder = ''

  // One step: a temporary file and a rename.
  const write = (file: string, text: string) => {
    const temporary = `${folder}-${file}.tmp`
    writeFileSync(temporary, text)
    renameSync(temporary, join(folder, file))
  }
  const sidecars = () => {
    write('Color.script.json', JSON.stringify({ componentType: COLOR, props: { color: 'fld_c' } }))
    write('Count.script.json', JSON.stringify({ componentType: COUNTER, props: { count: 'fld_n' } }))
  }
  const run = (scripts: Awaited<ReturnType<typeof loadScriptSet>>, name: string) => {
    const handler = scripts.scripts.find((script) => script.name === name)?.handlers.start as () => unknown
    return handler()
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-load-'))
    sidecars()
    write('colors.ts', colorsText('#1d4ed8'))
    write('Color.ts', colorText)
    write('Count.ts', countText(1))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  /**
   * A `Color.ts` that saves a file when it runs: after the digest read, and before the load reads `Count`.
   */
  const saveDuringLoad = (file: string, text: string) =>
    `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(join(folder, file))}, ${JSON.stringify(text)})\nexport default {}\n`

  it.each([
    ['a code file', 'Count.ts', countText(2)],
    ['a sidecar', 'Count.script.json', JSON.stringify({ componentType: COUNTER, props: { count: 'fld_m' } })],
  ])('gives the digest of the text that it loaded when %s changes during the load', async (_what, file, text) => {
    write('Color.ts', saveDuringLoad(file, text))

    const set = await loadScriptSet(folder)

    expect(set.digest).toBe((await readScriptDigests(folder)).digest)
    expect(set.digests).toEqual((await readScriptDigests(folder)).digests)
  })

  it('gives the digest of a helper file that changes during the load', async () => {
    write('Aaa.script.json', JSON.stringify({ componentType: 'ct_11111111-1111-4111-8111-111111111111', props: {} }))
    write('Aaa.ts', saveDuringLoad('colors.ts', colorsText('#000000')))

    const set = await loadScriptSet(folder)

    expect(run(set, 'Color')).toEqual({ color: '#000000' })
    expect(set.digest).toBe((await readScriptDigests(folder)).digest)
  })

  it('fails the load of a script with a bad time limit of a task, with the text of the limit', async () => {
    write(
      'Count.ts',
      `import { task } from ${JSON.stringify(TASK_URL)}\nexport default { start: task(async () => undefined, { timeLimit: 0 }) }\n`,
    )
    await expect(loadScriptSet(folder)).rejects.toThrow(
      new ScriptError(
        'Count.ts: the code file cannot be loaded: The time limit of a task is an integer from 1 to 3600 seconds.',
      ),
    )
  })

  it('gives equal digests for two loads of the same files', async () => {
    const first = await loadScriptSet(folder)
    const second = await loadScriptSet(folder)
    expect(second.digests).toEqual(first.digests)
    expect(second.digest).toBe(first.digest)
    expect(first.digest).toMatch(/^[0-9a-f]{64}$/)
  })

  it('runs a changed code file at the second load and keeps the code of the first load', async () => {
    const first = await loadScriptSet(folder)
    write('Count.ts', countText(10))
    const second = await loadScriptSet(folder)
    expect(run(first, 'Count')).toEqual({ count: 1 })
    expect(run(second, 'Count')).toEqual({ count: 10 })
    expect(second.digests.Count).not.toBe(first.digests.Count)
    expect(second.digests.Color).toBe(first.digests.Color)
    expect(second.digest).not.toBe(first.digest)
    expect(changedScripts(first, second)).toEqual(['Count'])
  })

  it('runs a changed helper file at the second load and keeps the value of the first load', async () => {
    const first = await loadScriptSet(folder)
    write('colors.ts', colorsText('#000000'))
    const second = await loadScriptSet(folder)
    expect(run(first, 'Color')).toEqual({ color: '#1d4ed8' })
    expect(run(second, 'Color')).toEqual({ color: '#000000' })
    expect(changedScripts(first, second)).toEqual(['Color', 'Count'])
  })

  it('loads after a failed load', async () => {
    await loadScriptSet(folder)
    write('Count.ts', 'export default {{{\n')
    await expect(loadScriptSet(folder)).rejects.toThrow(/^Count\.ts: the code file cannot be loaded/)
    write('Count.ts', countText(10))
    expect(run(await loadScriptSet(folder), 'Count')).toEqual({ count: 10 })
  })

  it('loads after a failed load of a helper file', async () => {
    write('colors.ts', "throw new Error('boom')\n")
    await expect(loadScriptSet(folder)).rejects.toThrow(/^Color\.ts: the code file cannot be loaded/)
    write('colors.ts', colorsText('#000000'))
    expect(run(await loadScriptSet(folder), 'Color')).toEqual({ color: '#000000' })
  })

  it('runs the changed code at the third load after a load of the same content', async () => {
    await loadScriptSet(folder)
    await loadScriptSet(folder)
    write('Count.ts', countText(10))
    expect(run(await loadScriptSet(folder), 'Count')).toEqual({ count: 10 })
  })
})
