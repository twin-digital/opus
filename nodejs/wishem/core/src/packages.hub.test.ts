import { createHub } from '@thrashplay/wishem-hub'
import type { HubRecord, Input, SubmitResult } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { isEqual } from './equality.js'
import type { ModelError } from './errors.js'
import { PACKAGE_LIMITS, PACKAGES_FILES_ID, PACKAGES_ID, createPackages, packagesInputs } from './packages.js'
import type { InstallState, InstalledVersions, PackageFiles, PackagesPart } from './packages.js'

const text = (object: Record<string, unknown>) => JSON.stringify(object, null, 2) + '\n'

const EMPTY: InstalledVersions = { workbench: {}, product: {} }

const filesOf = (overrides: Partial<Record<keyof PackageFiles, string | null>> = {}): PackageFiles => ({
  'workbench/package.json': text({ name: 'workbench', dependencies: { png: '^1.0.0' } }),
  'product/package.json': text({ name: 'product' }),
  'pnpm-lock.yaml': null,
  ...overrides,
})

const start = (options: { files?: PackageFiles; install?: InstallState; record?: HubRecord } = {}) => {
  const hub = createHub({
    subsystems: [
      createPackages({
        files: options.files ?? filesOf(),
        ...(options.install === undefined ? {} : { install: options.install }),
      }),
    ],
    ...(options.record === undefined ? {} : { record: options.record }),
  })
  const page = hub.attach({ id: 'page-input', kind: 'input' })
  const storage = hub.attach({ id: PACKAGES_FILES_ID, kind: 'input' })
  hub.start()
  return {
    hub,
    page,
    storage,
    part: () => hub.read()[PACKAGES_ID] as PackagesPart,
  }
}

const refusal = (result: SubmitResult) => {
  if (result.ok) {
    throw new Error('The input was applied')
  }
  expect(result.reason).toBe('invalid')
  return result.problems
}

const add = (name: string, range: string, side: string): Input => ({
  type: 'packages/add',
  payload: { name, range, side },
})

describe('the first part', () => {
  it('holds the three texts, the install state, and empty installed versions', () => {
    const files = filesOf()
    const { part: read } = start({ files, install: { status: 'installed' } })
    expect(read()).toEqual({ files, install: { status: 'installed' }, installed: EMPTY })
  })

  it('has the status pending by default', () => {
    expect(start().part().install).toEqual({ status: 'pending' })
  })

  it('is frozen', () => {
    const read = start().part()
    expect(Object.isFrozen(read)).toBe(true)
    expect(Object.isFrozen(read.files)).toBe(true)
    expect(Object.isFrozen(read.install)).toBe(true)
    expect(Object.isFrozen(read.installed.product)).toBe(true)
  })

  it('has the subsystem ID packages', () => {
    expect(createPackages({ files: filesOf() }).id).toBe('packages')
    expect(PACKAGES_FILES_ID).toBe('packages-files')
  })

  it('refuses a first text over the limit', () => {
    const files = filesOf({ 'pnpm-lock.yaml': 'a'.repeat(PACKAGE_LIMITS.lockfileBytes + 1) })
    try {
      createPackages({ files })
      expect.unreachable()
    } catch (error) {
      expect((error as ModelError).problems[0]?.message).toBe(
        'The text of pnpm-lock.yaml has 4194305 bytes, and the limit is 4194304.',
      )
    }
  })
})

describe('packagesInputs', () => {
  it('makes the inputs', () => {
    expect(packagesInputs.add({ name: 'a', range: '1', side: 'product' })).toEqual({
      type: 'packages/add',
      payload: { name: 'a', range: '1', side: 'product' },
    })
    expect(packagesInputs.remove({ name: 'a', side: 'product' })).toEqual({
      type: 'packages/remove',
      payload: { name: 'a', side: 'product' },
    })
    expect(packagesInputs.install()).toEqual({ type: 'packages/install', payload: {} })
    expect(packagesInputs.install({ force: true })).toEqual({ type: 'packages/install', payload: { force: true } })
    expect(packagesInputs.setFiles({ 'pnpm-lock.yaml': null })).toEqual({
      type: 'packages/set-files',
      payload: { files: { 'pnpm-lock.yaml': null } },
    })
    expect(packagesInputs.lock({ lockfile: 'x', basis: { workbench: null, product: null } })).toEqual({
      type: 'packages/lock',
      payload: { lockfile: 'x', basis: { workbench: null, product: null } },
    })
    expect(packagesInputs.report({ install: { status: 'needed' }, installed: EMPTY })).toEqual({
      type: 'packages/report',
      payload: { install: { status: 'needed' }, installed: EMPTY },
    })
  })
})

describe('packages/add', () => {
  it('adds to the product only and sets pending', async () => {
    const { page, part: read } = start({ install: { status: 'installed' } })
    const before = read()
    expect(
      await page.submit(packagesInputs.add({ name: 'simplex-noise', range: '^4.0.0', side: 'product' })),
    ).toMatchObject({ ok: true })
    expect(JSON.parse(read().files['product/package.json'] ?? '')).toEqual({
      name: 'product',
      dependencies: { 'simplex-noise': '^4.0.0' },
    })
    expect(read().files['workbench/package.json']).toBe(before.files['workbench/package.json'])
    expect(read().install).toEqual({ status: 'pending' })
  })

  it('moves a package out of devDependencies', async () => {
    const product = text({ name: 'p', devDependencies: { noise: '^0.1.0', other: '1.0.0' } })
    const { page, part: read } = start({ files: filesOf({ 'product/package.json': product }) })
    await page.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' }))
    expect(JSON.parse(read().files['product/package.json'] ?? '')).toEqual({
      name: 'p',
      devDependencies: { other: '1.0.0' },
      dependencies: { noise: '^1.0.0' },
    })
  })

  it('sorts the keys of dependencies, keeps the other keys in order, and writes 2 spaces and a final line break', async () => {
    const product = '{"version":"1.0.0","dependencies":{"zeta":"1","beta":"2"},"name":"p","scripts":{"a":"b"}}'
    const { page, part: read } = start({ files: filesOf({ 'product/package.json': product }) })
    await page.submit(packagesInputs.add({ name: 'alpha', range: '3', side: 'product' }))
    expect(read().files['product/package.json']).toBe(
      text({
        version: '1.0.0',
        dependencies: { alpha: '3', beta: '2', zeta: '1' },
        name: 'p',
        scripts: { a: 'b' },
      }),
    )
  })

  it('changes the range of a name that has another range', async () => {
    const product = text({ dependencies: { noise: '^1.0.0' } })
    const { page, part: read } = start({ files: filesOf({ 'product/package.json': product }) })
    expect(await page.submit(packagesInputs.add({ name: 'noise', range: '^2.0.0', side: 'product' }))).toMatchObject({
      ok: true,
    })
    expect(read().files['product/package.json']).toBe(text({ dependencies: { noise: '^2.0.0' } }))
  })

  it('refuses the same package with the same range and keeps the part', async () => {
    const product = text({ dependencies: { noise: '^1.0.0' } })
    const { page, part: read } = start({
      files: filesOf({ 'product/package.json': product }),
      install: { status: 'installed' },
    })
    const before = read()
    const problems = refusal(await page.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' })))
    expect(problems.map((problem) => problem.message)).toEqual(['The product already has noise ^1.0.0.'])
    expect(read()).toBe(before)
  })

  it('names the workbench in the same-package refusal', async () => {
    const { page } = start()
    const problems = refusal(await page.submit(packagesInputs.add({ name: 'png', range: '^1.0.0', side: 'workbench' })))
    expect(problems.map((problem) => problem.message)).toEqual(['The workbench already has png ^1.0.0.'])
  })

  it.each([
    ['a file that is missing', null],
    ['a file that is not valid JSON', '{ "dependencies": '],
    ['a file that is an array', '[]'],
    ['a file that is a text', '"x"'],
    ['dependencies that is an array', '{"dependencies": []}'],
    ['dependencies that is null', '{"dependencies": null}'],
    ['dependencies with a value that is not a text', '{"dependencies": {"a": 1}}'],
    ['devDependencies that is a text', '{"devDependencies": "x"}'],
  ])('refuses %s', async (_label, product) => {
    const { page, part: read } = start({ files: filesOf({ 'product/package.json': product }) })
    const before = read()
    const problems = refusal(await page.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' })))
    expect(problems.map((problem) => problem.message)).toEqual([
      'product/package.json is not a JSON object. Correct the file.',
    ])
    expect(read()).toBe(before)
  })

  it.each([
    '--registry=http://x',
    '-g',
    '../x',
    'a/../../b',
    '/abs',
    'C:\\x',
    '~/x',
    '.',
    '..',
    'X',
    'a b',
    'a;b',
    'a\nb',
    '',
    '@scope/',
    'product',
    'a'.repeat(215),
  ])('refuses the name %j with the path payload.name', async (name) => {
    const { page, part: read } = start()
    const before = read()
    expect(refusal(await page.submit(packagesInputs.add({ name, range: '^1.0.0', side: 'product' })))).toEqual([
      { message: `The name "${name}" is not the name of an npm package.`, path: ['payload', 'name'] },
    ])
    expect(read()).toBe(before)
  })

  it.each(['simplex-noise', '@scope/name', 'lodash.merge'])('accepts the name %j', async (name) => {
    const { page } = start()
    expect(await page.submit(packagesInputs.add({ name, range: '^1.0.0', side: 'product' }))).toMatchObject({
      ok: true,
    })
  })

  it.each([
    'file:../noise',
    'link:/tmp/x',
    'workspace:*',
    'npm:other@1',
    'git+https://example.com/x.git',
    'github:user/repo',
    'user/repo',
    'https://example.com/x.tgz',
    '../noise',
    '.',
    '~/x',
    '--force',
    'beta',
    '1.0.0 && rm',
    '',
    '1'.repeat(65),
  ])('refuses the range %j with the path payload.range', async (range) => {
    const { page } = start()
    expect(refusal(await page.submit(packagesInputs.add({ name: 'noise', range, side: 'product' })))).toEqual([
      {
        message: `The range "${range}" is not a version range of the registry. Use a version, a range such as ^4.0.0, or latest.`,
        path: ['payload', 'range'],
      },
    ])
  })

  it('stores each accepted range as it was sent', async () => {
    const { page, part: read } = start()
    for (const range of [
      '1.0.0',
      '^4.0.0',
      '~1.2',
      '>=1.0.0 <2.0.0',
      '1.x',
      '*',
      '1.0.0 - 2.0.0',
      '^1.0.0 || ^2.0.0',
      'latest',
    ]) {
      expect(await page.submit(packagesInputs.add({ name: 'noise', range, side: 'product' }))).toMatchObject({
        ok: true,
      })
      expect(JSON.parse(read().files['product/package.json'] ?? '')).toMatchObject({ dependencies: { noise: range } })
      expect(await page.submit(packagesInputs.remove({ name: 'noise', side: 'product' }))).toMatchObject({ ok: true })
    }
  })

  it('refuses a side that is not workbench or product', async () => {
    const { page } = start()
    expect(refusal(await page.submit(add('noise', '^1.0.0', 'root')))).toEqual([
      { message: 'The side "root" is not "workbench" or "product".', path: ['payload', 'side'] },
    ])
  })

  it('gives each problem at once', async () => {
    const { page } = start()
    expect(refusal(await page.submit(add('X', 'beta', 'root'))).map((problem) => problem.path)).toEqual([
      ['payload', 'name'],
      ['payload', 'range'],
      ['payload', 'side'],
    ])
  })

  it.each([
    ['a payload that is not an object', 'text'],
    ['a payload that is null', null],
    ['a payload that is an array', []],
  ])('refuses %s', async (_label, payload) => {
    const { page } = start()
    expect(refusal(await page.submit({ type: 'packages/add', payload }))).toHaveLength(1)
  })

  it.each([
    [{ name: 1, range: '1', side: 'product' }, ['payload', 'name']],
    [{ name: 'a', range: 1, side: 'product' }, ['payload', 'range']],
    [{ name: 'a', range: '1', side: 1 }, ['payload', 'side']],
    [{ range: '1', side: 'product' }, ['payload', 'name']],
  ])('refuses the payload %j', async (payload, path) => {
    const { page } = start()
    expect(refusal(await page.submit({ type: 'packages/add', payload })).map((problem) => problem.path)).toEqual([path])
  })

  it('refuses a result over the limit of the manifest', async () => {
    const room = PACKAGE_LIMITS.manifestBytes - text({ name: 'p', note: '' }).length
    const big = text({ name: 'p', note: 'a'.repeat(room) })
    expect(big).toHaveLength(PACKAGE_LIMITS.manifestBytes)
    const { page, part: read } = start({ files: filesOf({ 'product/package.json': big }) })
    const before = read()
    const problems = refusal(await page.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' })))
    expect(problems).toHaveLength(1)
    expect(problems[0]?.message).toMatch(/^The text of product\/package.json has \d+ bytes, and the limit is 262144\.$/)
    expect(read()).toBe(before)
  })
})

describe('packages/remove', () => {
  it('removes from dependencies and sets pending', async () => {
    const product = text({ name: 'p', dependencies: { noise: '1.0.0', keep: '2.0.0' } })
    const { page, part: read } = start({
      files: filesOf({ 'product/package.json': product }),
      install: { status: 'installed' },
    })
    await page.submit(packagesInputs.remove({ name: 'noise', side: 'product' }))
    expect(read().files['product/package.json']).toBe(text({ name: 'p', dependencies: { keep: '2.0.0' } }))
    expect(read().install).toEqual({ status: 'pending' })
  })

  it('removes from devDependencies', async () => {
    const product = text({ devDependencies: { noise: '1.0.0' } })
    const { page, part: read } = start({ files: filesOf({ 'product/package.json': product }) })
    await page.submit(packagesInputs.remove({ name: 'noise', side: 'product' }))
    expect(JSON.parse(read().files['product/package.json'] ?? '')).not.toHaveProperty('devDependencies.noise')
  })

  it('removes from both fields', async () => {
    const product = text({ dependencies: { noise: '1.0.0' }, devDependencies: { noise: '2.0.0' } })
    const { page, part: read } = start({ files: filesOf({ 'product/package.json': product }) })
    await page.submit(packagesInputs.remove({ name: 'noise', side: 'product' }))
    const object = JSON.parse(read().files['product/package.json'] ?? '') as Record<string, Record<string, string>>
    expect(object.dependencies).toEqual({})
    expect(object.devDependencies).toEqual({})
  })

  it('refuses a name that the side does not have', async () => {
    const { page, part: read } = start()
    const before = read()
    const problems = refusal(await page.submit(packagesInputs.remove({ name: 'png', side: 'product' })))
    expect(problems.map((problem) => problem.message)).toEqual(['The product has no package png.'])
    expect(read()).toBe(before)
  })

  it('refuses a file that is not a JSON object', async () => {
    const { page } = start({ files: filesOf({ 'workbench/package.json': '[]' }) })
    const problems = refusal(await page.submit(packagesInputs.remove({ name: 'png', side: 'workbench' })))
    expect(problems.map((problem) => problem.message)).toEqual([
      'workbench/package.json is not a JSON object. Correct the file.',
    ])
  })

  it('refuses a hostile name and a wrong side', async () => {
    const { page } = start()
    const problems = refusal(await page.submit({ type: 'packages/remove', payload: { name: '../x', side: 'root' } }))
    expect(problems.map((problem) => problem.path)).toEqual([
      ['payload', 'name'],
      ['payload', 'side'],
    ])
  })
})

describe('packages/install', () => {
  it('sets pending without force and changes no file', async () => {
    const { page, part: read } = start({ install: { status: 'installed' } })
    const files = read().files
    await page.submit(packagesInputs.install())
    expect(read().install).toEqual({ status: 'pending' })
    expect(read().files).toBe(files)
  })

  it('sets pending with force', async () => {
    const { page, part: read } = start({ install: { status: 'installed' } })
    const files = read().files
    await page.submit(packagesInputs.install({ force: true }))
    expect(read().install).toEqual({ status: 'pending', force: true })
    expect(read().files).toBe(files)
  })

  it('accepts no payload', async () => {
    const { page, part: read } = start({ install: { status: 'failed', message: 'm', lines: [] } })
    expect(await page.submit({ type: 'packages/install' })).toMatchObject({ ok: true })
    expect(read().install).toEqual({ status: 'pending' })
  })

  it.each([{ force: false }, { force: 'yes' }, 'text', []])('refuses the payload %j', async (payload) => {
    const { page } = start()
    expect(refusal(await page.submit({ type: 'packages/install', payload }))).toHaveLength(1)
  })
})

describe('the source of the inputs of the files', () => {
  it.each([
    packagesInputs.setFiles({ 'pnpm-lock.yaml': 'x' }),
    packagesInputs.lock({ lockfile: 'x', basis: { workbench: null, product: null } }),
    packagesInputs.report({ install: { status: 'needed' }, installed: EMPTY }),
  ])('refuses $type from a client', async (input) => {
    const { page, part: read } = start()
    const before = read()
    const problems = refusal(await page.submit(input))
    expect(problems.map((problem) => problem.message)).toEqual([`Only the package storage sends ${input.type}.`])
    expect(read()).toBe(before)
  })

  it('applies them from the storage', async () => {
    const { storage } = start()
    expect(await storage.submit(packagesInputs.setFiles({ 'pnpm-lock.yaml': 'x' }))).toMatchObject({ ok: true })
  })

  it('applies packages/add and packages/install from the storage too', async () => {
    const { storage } = start()
    expect(await storage.submit(packagesInputs.install())).toMatchObject({ ok: true })
    expect(await storage.submit(packagesInputs.add({ name: 'a', range: '1', side: 'product' }))).toMatchObject({
      ok: true,
    })
  })
})

describe('packages/set-files', () => {
  it('sets a file and the status needed', async () => {
    const { storage, part: read } = start({ install: { status: 'installed' } })
    const next = text({ name: 'product', dependencies: { x: '1.0.0' } })
    await storage.submit(packagesInputs.setFiles({ 'product/package.json': next }))
    expect(read().files['product/package.json']).toBe(next)
    expect(read().install).toEqual({ status: 'needed' })
  })

  it('sets a file to null', async () => {
    const { storage, part: read } = start({ install: { status: 'installed' } })
    await storage.submit(packagesInputs.setFiles({ 'workbench/package.json': null }))
    expect(read().files['workbench/package.json']).toBeNull()
    expect(read().install).toEqual({ status: 'needed' })
  })

  it('moves a failed install to needed', async () => {
    const { storage, part: read } = start({ install: { status: 'failed', message: 'm', lines: ['l'] } })
    await storage.submit(packagesInputs.setFiles({ 'pnpm-lock.yaml': 'x' }))
    expect(read().install).toEqual({ status: 'needed' })
  })

  it('keeps the same part for texts that do not change', async () => {
    const { storage, part: read } = start({ install: { status: 'installed' } })
    const before = read()
    expect(
      await storage.submit(
        packagesInputs.setFiles({
          'product/package.json': before.files['product/package.json'],
          'pnpm-lock.yaml': null,
        }),
      ),
    ).toMatchObject({ ok: true })
    expect(read()).toBe(before)
  })

  it('keeps the same part for no file', async () => {
    const { storage, part: read } = start({ install: { status: 'installed' } })
    const before = read()
    await storage.submit(packagesInputs.setFiles({}))
    expect(read()).toBe(before)
  })

  it.each([
    [{ files: { 'other.json': 'x' } }, ['payload', 'files', 'other.json']],
    [{ files: { 'pnpm-lock.yaml': 1 } }, ['payload', 'files', 'pnpm-lock.yaml']],
    [{ files: 'x' }, ['payload', 'files']],
    [{}, ['payload', 'files']],
    ['x', ['payload']],
  ])('refuses the payload %j', async (payload, path) => {
    const { storage, part: read } = start()
    const before = read()
    expect(
      refusal(await storage.submit({ type: 'packages/set-files', payload })).map((problem) => problem.path),
    ).toEqual([path])
    expect(read()).toBe(before)
  })

  it('accepts a manifest of exactly the limit and refuses one byte more', async () => {
    const { storage, part: read } = start()
    const exact = 'a'.repeat(PACKAGE_LIMITS.manifestBytes)
    expect(await storage.submit(packagesInputs.setFiles({ 'product/package.json': exact }))).toMatchObject({ ok: true })
    const over = 'a'.repeat(PACKAGE_LIMITS.manifestBytes + 1)
    const problems = refusal(await storage.submit(packagesInputs.setFiles({ 'workbench/package.json': over })))
    expect(problems).toEqual([
      {
        message: 'The text of workbench/package.json has 262145 bytes, and the limit is 262144.',
        path: ['payload', 'files', 'workbench/package.json'],
      },
    ])
    expect(read().files['workbench/package.json']).not.toBe(over)
  })

  it('counts bytes of UTF-8, not characters', async () => {
    const { storage } = start()
    const fits = '€'.repeat(87_381)
    const over = '€'.repeat(87_382)
    expect(await storage.submit(packagesInputs.setFiles({ 'product/package.json': fits }))).toMatchObject({ ok: true })
    expect(refusal(await storage.submit(packagesInputs.setFiles({ 'product/package.json': over })))).toHaveLength(1)
  })

  it('refuses a lockfile over its limit', async () => {
    const { storage } = start()
    const over = 'a'.repeat(PACKAGE_LIMITS.lockfileBytes + 1)
    expect(
      refusal(await storage.submit(packagesInputs.setFiles({ 'pnpm-lock.yaml': over }))).map((p) => p.message),
    ).toEqual(['The text of pnpm-lock.yaml has 4194305 bytes, and the limit is 4194304.'])
    expect(
      await storage.submit(packagesInputs.setFiles({ 'pnpm-lock.yaml': 'a'.repeat(PACKAGE_LIMITS.lockfileBytes) })),
    ).toMatchObject({ ok: true })
  })
})

describe('packages/lock', () => {
  const basisOf = (read: PackagesPart) => ({
    workbench: read.files['workbench/package.json'],
    product: read.files['product/package.json'],
  })

  it('sets the lockfile for the basis of the part and keeps the install state', async () => {
    const { storage, part: read } = start({ install: { status: 'running' } })
    await storage.submit(packagesInputs.lock({ lockfile: 'lock: 1\n', basis: basisOf(read()) }))
    expect(read().files['pnpm-lock.yaml']).toBe('lock: 1\n')
    expect(read().install).toEqual({ status: 'running' })
  })

  it('sets a null lockfile and takes a null basis for a missing file', async () => {
    const { storage, part: read } = start({ files: filesOf({ 'product/package.json': null, 'pnpm-lock.yaml': 'old' }) })
    await storage.submit(packagesInputs.lock({ lockfile: null, basis: basisOf(read()) }))
    expect(read().files['pnpm-lock.yaml']).toBeNull()
  })

  it('refuses a change during the install and keeps the earlier lockfile', async () => {
    const { storage, page, part: read } = start({ files: filesOf({ 'pnpm-lock.yaml': 'earlier' }) })
    const basis = basisOf(read())
    await page.submit(packagesInputs.add({ name: 'second', range: '1.0.0', side: 'product' }))
    const before = read()
    const problems = refusal(await storage.submit(packagesInputs.lock({ lockfile: 'late', basis })))
    expect(problems.map((problem) => problem.message)).toEqual(['The lockfile is for different package.json files.'])
    expect(read()).toBe(before)
    expect(read().files['pnpm-lock.yaml']).toBe('earlier')
  })

  it('refuses a basis for the wrong side only', async () => {
    const { storage, part: read } = start()
    const basis = { ...basisOf(read()), workbench: 'other' }
    expect(refusal(await storage.submit(packagesInputs.lock({ lockfile: 'x', basis })))).toHaveLength(1)
  })

  it('keeps the same part for the same lockfile', async () => {
    const { storage, part: read } = start({ files: filesOf({ 'pnpm-lock.yaml': 'same' }) })
    const before = read()
    await storage.submit(packagesInputs.lock({ lockfile: 'same', basis: basisOf(before) }))
    expect(read()).toBe(before)
  })

  it.each([
    [{ lockfile: 1, basis: { workbench: null, product: null } }, ['payload', 'lockfile']],
    [{ lockfile: 'x', basis: 'x' }, ['payload', 'basis']],
    [{ lockfile: 'x', basis: { workbench: 1, product: null } }, ['payload', 'basis', 'workbench']],
    [{ lockfile: 'x', basis: { workbench: null } }, ['payload', 'basis', 'product']],
    [{ lockfile: 'x' }, ['payload', 'basis']],
    ['x', ['payload']],
  ])('refuses the payload %j', async (payload, path) => {
    const { storage } = start()
    expect(refusal(await storage.submit({ type: 'packages/lock', payload })).map((problem) => problem.path)).toEqual([
      path,
    ])
  })

  it('refuses a lockfile of 4194305 bytes', async () => {
    const { storage, part: read } = start()
    const lockfile = 'a'.repeat(PACKAGE_LIMITS.lockfileBytes + 1)
    expect(
      refusal(await storage.submit(packagesInputs.lock({ lockfile, basis: basisOf(read()) }))).map((p) => p.message),
    ).toEqual(['The text of pnpm-lock.yaml has 4194305 bytes, and the limit is 4194304.'])
  })
})

describe('packages/report', () => {
  it('replaces the install state and the installed versions', async () => {
    const { storage, part: read } = start()
    const installed = { workbench: { png: '1.2.3' }, product: { noise: '4.0.1', '@s/x': '1.0.0' } }
    await storage.submit(
      packagesInputs.report({
        install: { status: 'installed', restart: [{ side: 'product', name: 'noise' }] },
        installed,
      }),
    )
    expect(read().install).toEqual({ status: 'installed', restart: [{ side: 'product', name: 'noise' }] })
    expect(read().installed).toEqual(installed)
    expect(Object.isFrozen(read().installed.product)).toBe(true)
  })

  it('reports a failed install', async () => {
    const { storage, part: read } = start()
    const install: InstallState = {
      status: 'failed',
      message: 'pnpm ended with the exit code 1.',
      lines: ['ERR_PNPM_FETCH_404 ...'],
    }
    await storage.submit(packagesInputs.report({ install, installed: EMPTY }))
    expect(read().install).toEqual(install)
  })

  it.each<InstallState>([
    { status: 'pending' },
    { status: 'pending', force: true },
    { status: 'running' },
    { status: 'installed' },
    { status: 'needed' },
    { status: 'failed', message: 'm', lines: Array.from({ length: 20 }, (_, index) => String(index)) },
  ])('accepts the install state %j', async (install) => {
    const { storage, part: read } = start()
    expect(await storage.submit(packagesInputs.report({ install, installed: EMPTY }))).toMatchObject({ ok: true })
    expect(read().install).toEqual(install)
  })

  it.each([
    [{ status: 'failed', message: 'm', lines: Array.from({ length: 21 }, () => 'l') }, ['payload', 'install', 'lines']],
    [{ status: 'failed', message: 'm' }, ['payload', 'install', 'lines']],
    [{ status: 'failed', lines: [] }, ['payload', 'install', 'message']],
    [{ status: 'failed', message: 'm', lines: [1] }, ['payload', 'install', 'lines']],
    [{ status: 'done' }, ['payload', 'install', 'status']],
    [{}, ['payload', 'install', 'status']],
    ['installed', ['payload', 'install']],
    [{ status: 'installed', restart: [{ side: 'root', name: 'a' }] }, ['payload', 'install', 'restart']],
    [{ status: 'installed', restart: [{ side: 'product', name: '../x' }] }, ['payload', 'install', 'restart']],
    [{ status: 'installed', restart: 'a' }, ['payload', 'install', 'restart']],
    [{ status: 'pending', force: false }, ['payload', 'install', 'force']],
  ])('refuses the install state %j', async (install, path) => {
    const { storage, part: read } = start()
    const before = read()
    const result = await storage.submit({ type: 'packages/report', payload: { install, installed: EMPTY } })
    expect(refusal(result).map((problem) => problem.path)).toEqual([path])
    expect(read()).toBe(before)
  })

  it.each([
    ['x', ['payload', 'installed']],
    [{ workbench: {} }, ['payload', 'installed', 'product']],
    [{ workbench: {}, product: { a: 1 } }, ['payload', 'installed', 'product', 'a']],
    [{ workbench: [], product: {} }, ['payload', 'installed', 'workbench']],
  ])('refuses the installed versions %j', async (installed, path) => {
    const { storage } = start()
    const result = await storage.submit({
      type: 'packages/report',
      payload: { install: { status: 'installed' }, installed },
    })
    expect(refusal(result).map((problem) => problem.path)).toEqual([path])
  })

  it('keeps the same part for an equal report', async () => {
    const { storage, part: read } = start({ install: { status: 'installed' } })
    const before = read()
    await storage.submit(packagesInputs.report({ install: { status: 'installed' }, installed: EMPTY }))
    expect(read()).toBe(before)
  })
})

describe('an unknown input type', () => {
  it('is not an input of the subsystem', () => {
    const subsystem = createPackages({ files: filesOf() })
    expect([...subsystem.inputs].sort()).toEqual([
      'packages/add',
      'packages/install',
      'packages/lock',
      'packages/remove',
      'packages/report',
      'packages/set-files',
    ])
  })
})

describe('a replay', () => {
  it('gives an equal part from a record as JSON', async () => {
    const files = filesOf()
    const first = start({ files, install: { status: 'installed' } })
    await first.page.submit(packagesInputs.add({ name: 'simplex-noise', range: '^4.0.0', side: 'product' }))
    const text = first.part().files
    await first.storage.submit(
      packagesInputs.lock({
        lockfile: 'lock: 1\n',
        basis: { workbench: text['workbench/package.json'], product: text['product/package.json'] },
      }),
    )
    await first.page.submit(packagesInputs.install({ force: true }))
    await first.storage.submit(
      packagesInputs.report({
        install: { status: 'installed', restart: [{ side: 'product', name: 'simplex-noise' }] },
        installed: { workbench: { png: '1.0.0' }, product: { 'simplex-noise': '4.0.0' } },
      }),
    )
    const record = JSON.parse(
      JSON.stringify({ start: first.hub.recordStart(), inputs: first.hub.record() }),
    ) as HubRecord
    const second = start({ files, install: { status: 'installed' }, record })
    expect(second.part()).toEqual(first.part())
    expect(isEqual(second.part(), first.part())).toBe(true)
    expect(second.part().files['pnpm-lock.yaml']).toBe('lock: 1\n')
  })
})
