import { describe, expect, it } from 'vitest'
import { manifestEntries, manifestProblems, packageNameProblem, rangeProblem, sideProblem } from './packages.js'

describe('packageNameProblem', () => {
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
    'a\n',
    '',
    '@scope/',
    '@/x',
    '@scope/a/b',
    'product',
    'workbench',
    'node_modules',
    'favicon.ico',
    '.hidden',
    '_under',
    'a'.repeat(215),
  ])('refuses %j', (name) => {
    expect(packageNameProblem(name)).toBe(`The name "${name}" is not the name of an npm package.`)
  })

  it.each([42, null, undefined, {}, ['a']])('refuses the value %j that is not a text', (name) => {
    expect(packageNameProblem(name)).toBe('The name is not a text.')
  })

  it.each(['simplex-noise', '@scope/name', 'lodash.merge', 'a', 'a~b', '0abc', 'a'.repeat(214)])(
    'accepts %j',
    (name) => {
      expect(packageNameProblem(name)).toBeUndefined()
    },
  )
})

describe('sideProblem', () => {
  it.each(['workbench', 'product'])('accepts %j', (side) => {
    expect(sideProblem(side)).toBeUndefined()
  })

  it.each(['root', '', 'Product', ' product'])('refuses %j', (side) => {
    expect(sideProblem(side)).toBe(`The side "${side}" is not "workbench" or "product".`)
  })

  it.each([1, null, undefined, {}])('refuses the value %j that is not a text', (side) => {
    expect(sideProblem(side)).toBe('The side is not a text.')
  })
})

const RANGE_PROBLEM = 'is not a version range of the registry. Use a version, a range such as ^4.0.0, or latest.'

describe('rangeProblem', () => {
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
    'Latest',
    'latest ',
    '1.0.0 && rm',
    '',
    '1'.repeat(65),
    ' 1.0.0',
    '1.0.0 ',
    '^',
    '^^1.0.0',
    '>= 1.0.0',
    '=>1.0.0',
    '1.0.0 -2.0.0',
    '1.0.0- 2.0.0',
    '1.0.0  -  2.0.0',
    '1.0.0 - 2.0.0 - 3.0.0',
    '1.0.0 - ',
    '1.0.0 - >2.0.0',
    '>1.0.0 - 2.0.0',
    '||',
    '^1.0.0 ||',
    '|| ^1.0.0',
    '^1.0.0 ||| ^2.0.0',
    '1.',
    '1..0',
    '1.2.3.4',
    '1.2-beta',
    '1.2+build',
    '1.2.3-',
    '1.2.3+',
    '1.2.3-be$ta',
    '1.2.3-beta..1',
    '1.2.3-beta+',
    'vv1',
    'v',
    'xx',
    '1.a.0',
    '-1.0.0',
    '.1.0.0',
    '1.0.0\n',
    '1.0.0\t2.0.0',
    '<>1.0.0',
    '~',
    'a.b.c',
  ])('refuses %j', (range) => {
    expect(rangeProblem(range)).toBe(`The range "${range}" ${RANGE_PROBLEM}`)
  })

  it('refuses a range of 65 characters that matches the grammar', () => {
    const range = '1.0.0 - 1.0.' + '0'.repeat(53)
    expect(range).toHaveLength(65)
    expect(rangeProblem(range)).toBe(`The range "${range}" ${RANGE_PROBLEM}`)
  })

  it('accepts a range of 64 characters', () => {
    expect(rangeProblem('1'.repeat(64))).toBeUndefined()
  })

  it.each([1, null, undefined, {}])('refuses the value %j that is not a text', (range) => {
    expect(rangeProblem(range)).toBe('The range is not a text.')
  })

  it.each([
    'latest',
    '1.0.0',
    '^4.0.0',
    '~1.2',
    '>=1.0.0 <2.0.0',
    '>=1.0.0   <2.0.0',
    '1.x',
    '1.X.x',
    '*',
    'x',
    '1',
    '1.2',
    'v1.2.3',
    '=1.2.3',
    '<1.2.3',
    '<=1.2.3',
    '>1.2.3',
    '>=1.2.3',
    '~1.2.3',
    '1.0.0 - 2.0.0',
    '1.0 - 2',
    '^1.0.0 || ^2.0.0',
    '^1.0.0||^2.0.0',
    '^1.0.0  ||  ^2.0.0',
    '1.0.0 - 2.0.0 || 3.x',
    '1.2.3-beta',
    '1.2.3-beta.1',
    '1.2.3-beta-1',
    '1.2.3+build.5',
    '1.2.3-rc.1+build.5',
    '1.2.x-beta',
    '1.0.0-1.0.0',
  ])('accepts %j', (range) => {
    expect(rangeProblem(range)).toBeUndefined()
  })
})

describe('manifestEntries', () => {
  it('lists the entries of the four fields in order', () => {
    const text = JSON.stringify({
      peerDependencies: { p: '^1.0.0' },
      dependencies: { a: '^1.0.0', b: '2.0.0' },
      optionalDependencies: { o: '*' },
      devDependencies: { d: '~3' },
      name: 'x',
    })
    expect(manifestEntries(text)).toEqual([
      { name: 'a', range: '^1.0.0', field: 'dependencies' },
      { name: 'b', range: '2.0.0', field: 'dependencies' },
      { name: 'd', range: '~3', field: 'devDependencies' },
      { name: 'o', range: '*', field: 'optionalDependencies' },
      { name: 'p', range: '^1.0.0', field: 'peerDependencies' },
    ])
  })

  it('lists nothing for an object with no field', () => {
    expect(manifestEntries('{}')).toEqual([])
  })

  it.each([
    null,
    '',
    '{ "dependencies": ',
    '[]',
    '"text"',
    'null',
    '42',
    '{"dependencies": []}',
    '{"dependencies": null}',
    '{"dependencies": {"a": 1}}',
    '{"devDependencies": "x"}',
    '{"optionalDependencies": {"a": null}}',
    '{"peerDependencies": [ "a" ]}',
  ])('gives undefined for %j', (text) => {
    expect(manifestEntries(text)).toBeUndefined()
  })
})

describe('manifestProblems', () => {
  it('gives no problem for a correct text', () => {
    expect(manifestProblems('{"dependencies":{"a":"^1.0.0"},"devDependencies":{"@s/b":"latest"}}', 'product')).toEqual(
      [],
    )
  })

  it.each(['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'])(
    'checks the name and the range in %s',
    (field) => {
      const text = JSON.stringify({ [field]: { '--registry=x': '^1.0.0', ok: 'file:../x', fine: '1.0.0' } })
      expect(manifestProblems(text, 'workbench')).toEqual([
        `workbench/package.json ${field}: The name "--registry=x" is not the name of an npm package.`,
        `workbench/package.json ${field}: The range "file:../x" ${RANGE_PROBLEM}`,
      ])
    },
  )

  it.each([null, '{ "dependencies": ', '[]', '{"dependencies": []}'])('refuses %j as not a JSON object', (text) => {
    expect(manifestProblems(text, 'product')).toEqual(['product/package.json is not a JSON object. Correct the file.'])
  })
})
