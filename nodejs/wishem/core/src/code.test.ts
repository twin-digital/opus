import { createHub } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { CODE_LIMITS, codeInputs, createCode, isCodeFileName, isCodePath, setFilesType } from './code.js'
import type { CodePart, CodeRole } from './code.js'
import type { ModelError } from './errors.js'

const start = (files?: CodePart, id = 'code') => {
  const hub = createHub({ subsystems: [createCode({ id, ...(files === undefined ? {} : { files }) })] })
  const form = hub.attach({ id: 'form', kind: 'input' })
  hub.start()
  const inputs = codeInputs(id)
  return {
    hub,
    form,
    inputs,
    part: () => hub.read()[id] as CodePart,
    set: (files: Record<string, string | null>) => form.submit(inputs.setFiles(files)),
  }
}

interface Refused {
  ok: false
  reason: string
  problems: { message: string; path: unknown[] }[]
}

const problemsOf = (run: () => unknown) => {
  try {
    run()
  } catch (error) {
    return (error as ModelError).problems
  }
  return undefined
}

const numbered = (count: number, text = '') => {
  const files: Record<string, string> = {}
  for (let index = 0; index < count; index += 1) {
    files[`scripts/f${String(index)}.ts`] = text
  }
  return files
}

describe('isCodeFileName', () => {
  it.each<[CodeRole, string]>([
    ['scripts', 'Color.ts'],
    ['scripts', 'Color.script.json'],
    ['scripts', 'colors.mjs'],
    ['scripts', 'colors.gen.ts'],
    ['scripts', 'My script.ts'],
    ['scripts', 'a.mts'],
    ['scripts', 'a.cts'],
    ['scripts', 'a.js'],
    ['scripts', 'a.cjs'],
    ['scripts', 'a.json'],
    ['views', 'Count.tsx'],
    ['views', 'Count.view.json'],
    ['views', 'count.css'],
    ['views', 'a.ts'],
    ['views', 'a.mts'],
    ['views', 'a.js'],
    ['views', 'a.jsx'],
    ['views', 'a.mjs'],
    ['views', 'a.json'],
    ['views', 'ring.svg'],
    ['views', 'colors.gen.ts'],
  ])('accepts %s %j', (role, name) => {
    expect(isCodeFileName(role, name)).toBe(true)
  })

  it.each<[CodeRole, string]>([
    ['scripts', 'Color.script.gen.ts'],
    ['scripts', 'Color.test.ts'],
    ['scripts', '.Color.ts'],
    ['scripts', ' Color.ts'],
    ['scripts', '\tColor.ts'],
    ['scripts', 'Color.ts~'],
    ['scripts', '#Color.ts#'],
    ['scripts', '.Color.ts.swp'],
    ['scripts', '4913'],
    ['scripts', 'notes.md'],
    ['scripts', 'sub/Color.ts'],
    ['scripts', '..'],
    ['scripts', 'a:b.ts'],
    ['scripts', 'a*b.ts'],
    ['scripts', 'a?b.ts'],
    ['scripts', 'a"b.ts'],
    ['scripts', 'a<b.ts'],
    ['scripts', 'a>b.ts'],
    ['scripts', 'a|b.ts'],
    ['scripts', 'a\\b.ts'],
    ['scripts', 'a\u0001b.ts'],
    ['scripts', 'a\u007fb.ts'],
    ['scripts', '.ts'],
    ['scripts', ''],
    ['scripts', 'Color.TS'],
    ['scripts', 'Count.tsx'],
    ['scripts', 'a.css'],
    ['scripts', 'Color.test.tsx'],
    ['scripts', 'Color.view.gen.ts'],
    ['views', 'Count.view.gen.ts'],
    ['views', 'Color.script.gen.ts'],
    ['views', 'ring.png'],
    ['views', 'Count.test.tsx'],
    ['views', 'Count.test.ts'],
    ['views', 'Count.TSX'],
  ])('refuses %s %j', (role, name) => {
    expect(isCodeFileName(role, name)).toBe(false)
  })

  it('accepts 128 characters and refuses 129', () => {
    expect(isCodeFileName('scripts', `${'a'.repeat(125)}.ts`)).toBe(true)
    expect(isCodeFileName('scripts', `${'a'.repeat(126)}.ts`)).toBe(false)
    expect(isCodeFileName('views', `${'a'.repeat(123)}.json`)).toBe(true)
    expect(isCodeFileName('views', `${'a'.repeat(124)}.json`)).toBe(false)
  })
})

describe('isCodePath', () => {
  it.each(['scripts/Color.ts', 'views/Count.tsx', 'views/count.css', 'scripts/colors.gen.ts', 'views/__proto__.ts'])(
    'accepts %j',
    (path) => {
      expect(isCodePath(path)).toBe(true)
    },
  )

  it.each([
    'scripts/x.ts/',
    'Scripts/x.ts',
    'scripts//x.ts',
    'scripts/../x.ts',
    'scripts/lib/x.ts',
    '/scripts/x.ts',
    'scripts/x.ts\n',
    'scripts/Color.script.gen.ts',
    'views/Color.script.gen.ts',
    'scripts/Count.tsx',
    'views/Count.view.gen.ts',
    'x.ts',
    'scripts',
    'scripts/',
    '',
  ])('refuses %j', (path) => {
    expect(isCodePath(path)).toBe(false)
  })

  it('refuses 129 characters in the name', () => {
    expect(isCodePath(`scripts/${'a'.repeat(125)}.ts`)).toBe(true)
    expect(isCodePath(`scripts/${'a'.repeat(126)}.ts`)).toBe(false)
  })
})

describe('the names', () => {
  it('gives the ids and the limits', () => {
    expect(setFilesType('code')).toBe('code/set-files')
    expect(codeInputs('product-code').setFiles({ 'scripts/a.ts': 'x' })).toEqual({
      type: 'product-code/set-files',
      payload: { files: { 'scripts/a.ts': 'x' } },
    })
    expect(CODE_LIMITS).toEqual({ fileBytes: 262144, totalBytes: 4194304, files: 1000 })
  })
})

describe('createCode', () => {
  it('holds the first files and an empty record', () => {
    const { hub, part } = start({ 'scripts/Color.ts': 'export {}', 'scripts/Color.script.json': '{}' })
    expect(part()).toEqual({ 'scripts/Color.ts': 'export {}', 'scripts/Color.script.json': '{}' })
    expect(hub.record()).toEqual([])
    expect(Object.isFrozen(part())).toBe(true)
  })

  it('holds no file by default', () => {
    const { part } = start(undefined, 'product-code')
    expect(part()).toEqual({})
  })

  it('has the own key of a name that is __proto__', () => {
    const { part } = start({ ['views/__proto__.ts']: 'x' })
    expect(Object.hasOwn(part(), 'views/__proto__.ts')).toBe(true)
    expect(Object.keys(part())).toEqual(['views/__proto__.ts'])
  })

  it('names the path of a first file that is not correct', () => {
    const problems = problemsOf(() => createCode({ id: 'code', files: { 'scripts/../x.ts': 'x' } }))
    expect(problems).toHaveLength(1)
    expect(problems?.[0]?.severity).toBe('error')
    expect(problems?.[0]?.path).toEqual(['files', 'scripts/../x.ts'])
    expect(problems?.[0]?.message).toContain('scripts/../x.ts')
  })

  it('gives one problem for each wrong first file', () => {
    const problems = problemsOf(() =>
      createCode({
        id: 'code',
        files: {
          'scripts/a.ts': 'ok',
          'scripts/b/c.ts': 'x',
          'scripts/d.ts': 'a\u0000b',
          'scripts/e.ts': '\ud800',
          'scripts/f.ts': 'x'.repeat(CODE_LIMITS.fileBytes + 1),
          'scripts/g.ts': 1 as unknown as string,
        },
      }),
    )
    expect(problems?.map((problem) => problem.path)).toEqual([
      ['files', 'scripts/b/c.ts'],
      ['files', 'scripts/d.ts'],
      ['files', 'scripts/e.ts'],
      ['files', 'scripts/f.ts'],
      ['files', 'scripts/g.ts'],
    ])
    expect(problems?.every((problem) => problem.severity === 'error')).toBe(true)
  })

  it('refuses first files that pass the total or the number of files', () => {
    expect(problemsOf(() => createCode({ id: 'code', files: numbered(16, 'x'.repeat(262144)) }))).toBeUndefined()
    expect(problemsOf(() => createCode({ id: 'code', files: numbered(17, 'x'.repeat(262144)) }))).toHaveLength(1)
    expect(problemsOf(() => createCode({ id: 'code', files: numbered(1000) }))).toBeUndefined()
    expect(problemsOf(() => createCode({ id: 'code', files: numbered(1001) }))).toHaveLength(1)
  })
})

describe('the role tests', () => {
  it('has the code file names of the kept play-tests', () => {
    const names = [
      'count-adds-one.playtest.json',
      'a1.playtest.json',
      'Count.playtest.json',
      '-a.playtest.json',
      'a--b.playtest.json',
      'a.json',
      'count.ts',
    ]
    expect(names.filter((name) => isCodeFileName('tests', name))).toEqual([
      'count-adds-one.playtest.json',
      'a1.playtest.json',
    ])
  })

  it('refuses a name of 65 characters and a name with a trailing hyphen', () => {
    expect(isCodeFileName('tests', `${'a'.repeat(64)}.playtest.json`)).toBe(true)
    expect(isCodeFileName('tests', `${'a'.repeat(65)}.playtest.json`)).toBe(false)
    expect(isCodeFileName('tests', 'a-.playtest.json')).toBe(false)
  })

  it('takes the paths of tests/ and no code file of another role', () => {
    expect(isCodePath('tests/count-adds-one.playtest.json')).toBe(true)
    expect(isCodePath('tests/notes.txt')).toBe(false)
    expect(isCodePath('tests/count.ts')).toBe(false)
    expect(isCodePath('tests/sub/a.playtest.json')).toBe(false)
    expect(isCodePath('scripts/a.playtest.json')).toBe(true)
    expect(isCodeFileName('scripts', 'Count.playtest.json')).toBe(true)
    expect(isCodeFileName('views', 'count-adds-one.playtest.json')).toBe(true)
  })

  it('sets a kept play-test with an input set-files', async () => {
    const { set, part } = start()
    expect(await set({ 'tests/count-adds-one.playtest.json': '{}' })).toMatchObject({ ok: true })
    expect(part()).toEqual({ 'tests/count-adds-one.playtest.json': '{}' })
    expect(await set({ 'tests/Count.playtest.json': '{}' })).toMatchObject({ ok: false })
    expect(await set({ 'tests/count-adds-one.playtest.json': null })).toMatchObject({ ok: true })
    expect(part()).toEqual({})
  })

  it('applies the limits of the code part to the role tests', async () => {
    const { set } = start()
    expect(await set({ 'tests/a.playtest.json': 'x'.repeat(262144) })).toMatchObject({ ok: true })
    expect(await set({ 'tests/b.playtest.json': 'x'.repeat(262145) })).toMatchObject({ ok: false })
  })
})

describe('the input set-files', () => {
  it('adds and removes the code and the sidecar of a script', async () => {
    const { hub, set, part } = start()
    expect(await set({ 'scripts/Color.ts': 'a', 'scripts/Color.script.json': '{}' })).toMatchObject({ ok: true })
    expect(part()).toEqual({ 'scripts/Color.ts': 'a', 'scripts/Color.script.json': '{}' })
    expect(await set({ 'scripts/Color.ts': null, 'scripts/Color.script.json': null })).toMatchObject({ ok: true })
    expect(part()).toEqual({})
    expect(hub.record()).toHaveLength(2)
  })

  it('keeps the same part for no change', async () => {
    const { set, part } = start({ 'scripts/a.ts': 'x' })
    const before = part()
    expect(await set({ 'scripts/a.ts': 'x', 'scripts/missing.ts': null })).toMatchObject({ ok: true })
    expect(part()).toBe(before)
  })

  it('changes only the named files and keeps the other texts', async () => {
    const { set, part } = start({ 'scripts/a.ts': 'x', 'views/b.css': 'y' })
    await set({ 'scripts/a.ts': 'z' })
    expect(part()).toEqual({ 'scripts/a.ts': 'z', 'views/b.css': 'y' })
    expect(Object.isFrozen(part())).toBe(true)
  })

  it('refuses a wrong path with a problem at the second path and changes nothing', async () => {
    const { set, part } = start()
    const result = (await set({ 'scripts/Color.ts': 'a', 'scripts/lib/x.ts': 'b' })) as Refused
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(result.problems).toHaveLength(1)
    expect(result.problems[0]?.path).toEqual(['payload', 'files', 'scripts/lib/x.ts'])
    expect(result.problems[0]?.message).toContain('scripts/lib/x.ts')
    expect(part()).toEqual({})
  })

  it('refuses a removal with a wrong path', async () => {
    const { set } = start()
    expect(await set({ 'scripts/lib/x.ts': null })).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('accepts a text of 262144 bytes and refuses one of 262145 bytes', async () => {
    const { set, part } = start()
    expect(await set({ 'scripts/a.ts': 'x'.repeat(262144) })).toMatchObject({ ok: true })
    const result = (await set({ 'scripts/b.ts': 'x'.repeat(262145) })) as Refused
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(result.problems[0]?.path).toEqual(['payload', 'files', 'scripts/b.ts'])
    expect(result.problems[0]?.message).toContain('262144')
    expect(Object.keys(part())).toEqual(['scripts/a.ts'])
  })

  it('counts bytes of UTF-8 and not characters', async () => {
    const { set } = start()
    expect(await set({ 'scripts/a.ts': 'é'.repeat(131072) })).toMatchObject({ ok: true })
    expect(await set({ 'scripts/b.ts': 'é'.repeat(131073) })).toMatchObject({ ok: false })
    expect(await set({ 'scripts/c.ts': '€'.repeat(87381) })).toMatchObject({ ok: true })
    expect(await set({ 'scripts/d.ts': '€'.repeat(87382) })).toMatchObject({ ok: false })
    expect(await set({ 'scripts/e.ts': '😀'.repeat(65536) })).toMatchObject({ ok: true })
    expect(await set({ 'scripts/f.ts': '😀'.repeat(65537) })).toMatchObject({ ok: false })
  })

  it('accepts a result of 4194304 bytes and refuses one more byte', async () => {
    const { set, part } = start()
    expect(await set(numbered(16, 'é'.repeat(131072)))).toMatchObject({ ok: true })
    const result = (await set({ 'scripts/extra.ts': 'x' })) as Refused
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(result.problems[0]?.message).toContain('4194304')
    expect(Object.keys(part())).toHaveLength(16)
    expect(await set({ 'scripts/f0.ts': 'x'.repeat(262144) })).toMatchObject({ ok: true })
    expect(await set({ 'scripts/f0.ts': 'é'.repeat(131072) })).toMatchObject({ ok: true })
    expect(await set({ 'scripts/f1.ts': null, 'scripts/extra.ts': 'x' })).toMatchObject({ ok: true })
    expect(await set({ 'scripts/more.ts': 'x'.repeat(262144) })).toMatchObject({ ok: false })
  })

  it('accepts 1000 files and refuses 1001', async () => {
    const { set, part } = start()
    expect(await set(numbered(1000))).toMatchObject({ ok: true })
    const result = (await set({ 'scripts/extra.ts': '' })) as Refused
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(result.problems[0]?.message).toContain('1000')
    expect(Object.keys(part())).toHaveLength(1000)
  })

  it('accepts a removal and an addition in one input at the limit of the files', async () => {
    const { set, part } = start(numbered(1000))
    expect(await set({ 'scripts/f0.ts': null, 'scripts/extra.ts': 'x' })).toMatchObject({ ok: true })
    expect(Object.keys(part())).toHaveLength(1000)
    expect(part()['scripts/extra.ts']).toBe('x')
    expect(await set({ 'scripts/g1.ts': '', 'scripts/g2.ts': null })).toMatchObject({ ok: false })
  })

  it('refuses a lone surrogate and U+0000 with a problem that names the path', async () => {
    const { set } = start()
    for (const text of ['a\ud800b', '\udc00', 'a\u0000b']) {
      const result = (await set({ 'scripts/a.ts': text })) as Refused
      expect(result).toMatchObject({ ok: false, reason: 'invalid' })
      expect(result.problems[0]?.path).toEqual(['payload', 'files', 'scripts/a.ts'])
    }
    expect(await set({ 'scripts/a.ts': '😀' })).toMatchObject({ ok: true })
  })

  it('refuses a value that is not a text or null', async () => {
    const { form } = start()
    for (const value of [1, true, undefined, {}, []]) {
      const result = await form.submit({ type: 'code/set-files', payload: { files: { 'scripts/a.ts': value } } })
      expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    }
  })

  it('refuses a payload that is not correct', async () => {
    const { form, part } = start({ 'scripts/a.ts': 'x' })
    const bad: unknown[] = [
      undefined,
      null,
      'files',
      1,
      [],
      {},
      { files: [] },
      { files: ['x'] },
      { files: null },
      { files: 'x' },
      { files: 1 },
      { files: {} },
      { other: { 'scripts/a.ts': 'y' } },
      Object.create({ files: { 'scripts/a.ts': 'y' } }) as unknown,
    ]
    for (const payload of bad) {
      const result = await form.submit({ type: 'code/set-files', payload })
      expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    }
    expect(part()).toEqual({ 'scripts/a.ts': 'x' })
  })

  it('ignores an inherited key of files', async () => {
    const { form } = start()
    const files = Object.create({ 'scripts/lib/x.ts': 'y' }) as Record<string, string>
    files['scripts/b.ts'] = 'z'
    expect(await form.submit({ type: 'code/set-files', payload: { files } })).toMatchObject({ ok: true })
  })

  it('takes a file named __proto__ as an own key', async () => {
    const { form, part } = start()
    const files = JSON.parse('{"views/__proto__.ts": "x"}') as Record<string, string>
    await form.submit({ type: 'code/set-files', payload: { files } })
    expect(Object.hasOwn(part(), 'views/__proto__.ts')).toBe(true)
    expect(Object.getPrototypeOf(part())).toBe(Object.prototype)
  })

  it('refuses an input of a different type', async () => {
    const { form } = start()
    expect(await form.submit({ type: 'code/other', payload: { files: {} } })).toMatchObject({ ok: false })
  })

  it('gives one problem for each wrong file', async () => {
    const { set } = start()
    const result = (await set({ 'scripts/a/b.ts': 'x', 'scripts/c.ts': 'a\u0000', 'scripts/d.ts': 'ok' })) as Refused
    expect(result.problems).toHaveLength(2)
  })

  it('does not change the part when an input is refused after a good file', async () => {
    const { set, part } = start({ 'scripts/a.ts': 'x' })
    await set({ 'scripts/a.ts': 'y', 'scripts/b.ts': 'a\u0000' })
    expect(part()).toEqual({ 'scripts/a.ts': 'x' })
  })
})
