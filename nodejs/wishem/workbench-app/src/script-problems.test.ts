// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { relativeText, scriptProblemRows, SCRIPTS_PROBLEMS_KEY } from '../scripts/script-problems.ts'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const FOLDER = '/work/game/product/scripts'

const made: string[] = []
afterEach(() => {
  for (const folder of made.splice(0)) {
    rmSync(folder, { recursive: true, force: true })
  }
})

describe('SCRIPTS_PROBLEMS_KEY', () => {
  it('is the key scripts', () => {
    expect(SCRIPTS_PROBLEMS_KEY).toBe('scripts')
  })
})

describe('relativeText', () => {
  it('changes a file URL in the folder to a relative path and removes the query', () => {
    expect(
      relativeText(`Cannot find module '${FOLDER}/missing.js' imported from file://${FOLDER}/Count.ts?load=7`, FOLDER),
    ).toBe("Cannot find module 'missing.js' imported from Count.ts")
  })

  it('removes a query of the loader that has no URL', () => {
    expect(relativeText(`${FOLDER}/Count.ts?load=12 failed`, FOLDER)).toBe('Count.ts failed')
  })

  it('changes a path in the folder to a relative path', () => {
    expect(relativeText(`at (${FOLDER}/lib/help.ts), then ${FOLDER}/Count.ts;`, FOLDER)).toBe(
      'at (lib/help.ts), then Count.ts;',
    )
  })

  it('changes the real path when the folder is a symbolic link', () => {
    const base = mkdtempSync(join(tmpdir(), 'script-problems-'))
    made.push(base)
    const real = join(base, 'real')
    mkdirSync(real)
    const link = join(base, 'link')
    symlinkSync(real, link)
    const text = `error in ${join(realpathSync(real), 'Count.ts')} and ${link}/Other.ts`
    expect(relativeText(text, link)).toBe('error in Count.ts and Other.ts')
  })

  it('changes a path in the parent folder to ../ and a relative path', () => {
    expect(
      relativeText(`Cannot find package 'png' imported from ${FOLDER}/../node_modules/png/package.json`, FOLDER),
    ).toBe("Cannot find package 'png' imported from ../node_modules/png/package.json")
    expect(relativeText('see "/work/game/product/node_modules/png/package.json"', FOLDER)).toBe(
      'see "../node_modules/png/package.json"',
    )
  })

  it('changes another absolute path to its last name', () => {
    expect(relativeText('Cannot open /usr/lib/node/thing.js, stop', FOLDER)).toBe('Cannot open thing.js, stop')
  })

  it('changes a Windows path', () => {
    expect(relativeText('Cannot read C:\\x\\y.ts now', 'C:\\game\\scripts')).toBe('Cannot read y.ts now')
    expect(relativeText('Cannot read C:/game/scripts/Count.ts now', 'C:\\game\\scripts')).toBe(
      'Cannot read Count.ts now',
    )
  })

  it('does not change a text with no path', () => {
    expect(relativeText('Count.ts: the text is not valid JSON, 1/2 done', FOLDER)).toBe(
      'Count.ts: the text is not valid JSON, 1/2 done',
    )
  })
})

const context = (
  over: Partial<Parameters<typeof scriptProblemRows>[1]> = {},
): Parameters<typeof scriptProblemRows>[1] => ({
  folder: FOLDER,
  names: ['Count.script.json', 'Count.ts', 'Extra.script.json', 'helper.ts', 'Plain.script.json', 'Plain.ts'],
  componentTypeOf: (script) => (script === 'Count' ? COUNTER : undefined),
  labelOf: (type) => (type === COUNTER ? 'Counter' : undefined),
  ...over,
})

const refused = (message: string, reason: 'load' | 'scripts' = 'scripts') => ({ ok: false as const, reason, message })

describe('scriptProblemRows', () => {
  it('gives no row for a check that passes', () => {
    expect(scriptProblemRows({ ok: true, count: 2 }, context())).toEqual([])
  })

  it('gives a row of a sidecar that is not JSON', () => {
    expect(scriptProblemRows(refused('Count.script.json: the text is not valid JSON'), context())).toEqual([
      {
        severity: 'error',
        message: 'the text is not valid JSON',
        source: 'script',
        file: 'Count.script.json',
        thing: { kind: 'script', script: 'Count', componentType: COUNTER, label: 'Script Count · Counter' },
      },
    ])
  })

  it('gives a row of a sidecar with no code file', () => {
    const [row] = scriptProblemRows(refused('Extra.script.json: the script has no code file Extra.ts'), context())
    expect(row).toMatchObject({
      file: 'Extra.script.json',
      message: 'the script has no code file Extra.ts',
      thing: { kind: 'script', script: 'Extra', label: 'Script Extra' },
    })
    expect(row.thing).not.toHaveProperty('componentType')
  })

  it('gives a row of a code file that cannot be loaded, with no absolute path', () => {
    const [row] = scriptProblemRows(
      refused(
        `Count.ts: the code file cannot be loaded: Cannot find module '${FOLDER}/missing.js' imported from file://${FOLDER}/Count.ts?load=3`,
      ),
      context(),
    )
    expect(row).toMatchObject({
      file: 'Count.ts',
      message: "the code file cannot be loaded: Cannot find module 'missing.js' imported from Count.ts",
      thing: { script: 'Count', label: 'Script Count · Counter' },
    })
    expect(JSON.stringify(row)).not.toContain('/work')
  })

  it('gives a row of a default export that is not handlers', () => {
    const [row] = scriptProblemRows(refused('Plain.ts: the default export is not an object of handlers'), context())
    expect(row).toMatchObject({
      file: 'Plain.ts',
      message: 'the default export is not an object of handlers',
      thing: { kind: 'script', script: 'Plain', label: 'Script Plain' },
    })
  })

  it('gives a row with no file for two sidecars with one component type', () => {
    const message = `The sidecars Count.script.json and Other.script.json have the component type ${COUNTER}.`
    expect(scriptProblemRows(refused(message), context())).toEqual([{ severity: 'error', message, source: 'script' }])
  })

  it('gives a row with no file for a folder that cannot be read', () => {
    const [row] = scriptProblemRows(
      refused(
        `${FOLDER}: the folder of the scripts cannot be read: ENOENT: no such file or directory, scandir '${FOLDER}'`,
      ),
      context(),
    )
    expect(row).not.toHaveProperty('file')
    expect(row).not.toHaveProperty('thing')
    expect(row.message).toBe(
      ".: the folder of the scripts cannot be read: ENOENT: no such file or directory, scandir '.'",
    )
  })

  it('gives a row with no file for a check that does not end', () => {
    expect(scriptProblemRows(refused('The check did not end in 5 seconds.', 'load'), context())).toEqual([
      { severity: 'error', message: 'The check did not end in 5 seconds.', source: 'script' },
    ])
  })

  it('gives the whole message and no file for Error: x and TypeError: y', () => {
    expect(scriptProblemRows(refused('Error: x'), context())).toEqual([
      { severity: 'error', message: 'Error: x', source: 'script' },
    ])
    expect(scriptProblemRows(refused('TypeError: y', 'load'), context())).toEqual([
      { severity: 'error', message: 'TypeError: y', source: 'script' },
    ])
  })

  it('gives no file when the name is not a name of the folder', () => {
    expect(scriptProblemRows(refused('Ghost.ts: the code file cannot be loaded: x'), context())).toEqual([
      { severity: 'error', message: 'Ghost.ts: the code file cannot be loaded: x', source: 'script' },
    ])
  })

  it('gives the file and no thing for a helper file', () => {
    const [row] = scriptProblemRows(refused('helper.ts: the code file cannot be loaded: x'), context())
    expect(row).toEqual({
      severity: 'error',
      message: 'the code file cannot be loaded: x',
      source: 'script',
      file: 'helper.ts',
    })
  })

  it('gives the short ID when the component type has no label', () => {
    const [row] = scriptProblemRows(
      refused('Count.ts: the default export is not an object of handlers'),
      context({ labelOf: () => undefined }),
    )
    expect(row.thing).toEqual({
      kind: 'script',
      script: 'Count',
      componentType: COUNTER,
      label: `Script Count · ${COUNTER.slice(0, 10)}`,
    })
  })

  it('gives the label of the script when the sidecar has no component type', () => {
    const [row] = scriptProblemRows(refused('Plain.ts: the default export is not an object of handlers'), context())
    expect(row.thing).toEqual({ kind: 'script', script: 'Plain', label: 'Script Plain' })
  })
})
