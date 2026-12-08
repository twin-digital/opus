import { createRequire } from 'node:module'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { blocksOf } from '../../tests/markdown-blocks.js'
import { wishemPath } from '../test-support.js'
import type { CodeRequest } from './problems.js'
import { checkViewOnDisk } from './view-test-support.js'

const TIMEOUT = 60_000

const readJsonFolder = async (folder: string): Promise<ComponentTypeDefinition[]> =>
  Promise.all(
    (await readdir(folder))
      .sort()
      .map(async (name) => JSON.parse(await readFile(join(folder, name), 'utf8')) as ComponentTypeDefinition),
  )

interface Sidecar {
  name: string
  text: string
  kind: string
  componentType: string
}

const sidecarsOf = async (folder: string): Promise<Sidecar[]> =>
  Promise.all(
    (await readdir(folder))
      .filter((file) => file.endsWith('.view.json'))
      .sort()
      .map(async (file) => {
        const text = await readFile(join(folder, file), 'utf8')
        const data = JSON.parse(text) as { kind: string; componentType: string }
        return { name: file.slice(0, -'.view.json'.length), text, kind: data.kind, componentType: data.componentType }
      }),
  )

const requestOf = async (
  sidecar: Sidecar,
  all: readonly Sidecar[],
  folder: string,
  root: string,
  definitions: readonly ComponentTypeDefinition[],
): Promise<CodeRequest> => ({
  kind: 'view',
  name: sidecar.name,
  code: await readFile(join(folder, `${sidecar.name}.tsx`), 'utf8'),
  sidecar: sidecar.text,
  definitions,
  folder,
  root,
  others: all
    .filter((other) => other.name !== sidecar.name && other.kind === 'react')
    .map(({ name, componentType }) => ({ name, componentType })),
})

describe('the views of sample-product/views/react', () => {
  it(
    'give no problem',
    async () => {
      const folder = wishemPath('sample-product/views/react/').replace(/\/$/, '')
      const definitions = await readJsonFolder(wishemPath('sample-product/model/definitions/'))
      const all = await sidecarsOf(folder)
      expect(all.map(({ name }) => name)).toEqual(['ClearColor', 'Count', 'Sprite'])
      for (const sidecar of all) {
        const result = await checkViewOnDisk(await requestOf(sidecar, all, folder, folder, definitions))
        expect({ name: sidecar.name, problems: result.problems }).toEqual({ name: sidecar.name, problems: [] })
      }
    },
    TIMEOUT,
  )
})

describe('the view AppBar of the workbench page', () => {
  it(
    'gives no problem with the source folder of the page as the import root',
    async () => {
      const root = wishemPath('workbench-app/src/').replace(/\/$/, '')
      const folder = join(root, 'views')
      const definitions = await readJsonFolder(wishemPath('workbench/model/definitions/'))
      const all = await sidecarsOf(folder)
      expect(all.map(({ name }) => name)).toEqual(['AppBar'])
      const result = await checkViewOnDisk(await requestOf(all[0], all, folder, root, definitions))
      expect(result.problems).toEqual([])
    },
    TIMEOUT,
  )
})

const ID = (letter: string) =>
  `${letter.repeat(8)}-${letter.repeat(4)}-4${letter.repeat(3)}-8${letter.repeat(3)}-${letter.repeat(12)}`

interface Fixture {
  sidecar: object
  definition: ComponentTypeDefinition
}

const fixtureOf = (
  letter: string,
  field: string,
  type: ComponentTypeDefinition['fields'][number]['type'],
): Fixture => ({
  sidecar: { kind: 'react', componentType: `ct_${ID(letter)}`, props: { [field]: `fld_${ID(letter)}` } },
  definition: {
    id: `ct_${ID(letter)}`,
    label: 'Example',
    fields: [{ id: `fld_${ID(letter)}`, label: field, type }],
  },
})

const UI = '@thrashplay/wishem-ui'
const toolkitMap = { [UI]: dirname(createRequire(import.meta.url).resolve(`${UI}/package.json`)) }

const guides: { file: string; fixtures: Fixture[]; toolkit?: boolean }[] = [
  {
    file: 'view-api.md',
    toolkit: true,
    fixtures: [
      fixtureOf('8', 'title', 'string'),
      fixtureOf('1', 'title', 'string'),
      fixtureOf('2', 'title', 'string'),
      fixtureOf('3', 'image', 'asset'),
      fixtureOf('6', 'mark', 'string'),
      fixtureOf('a', 'label', 'string'),
      fixtureOf('7', 'source', 'component'),
      fixtureOf('4', 'items', 'reference-list'),
    ],
  },
  { file: 'renderers.md', fixtures: [fixtureOf('5', 'color', 'string')] },
]

describe.each(guides)('the tsx examples of guide/$file', ({ file, fixtures, toolkit }) => {
  it(
    'give no problem',
    async () => {
      const text = await readFile(new URL(`../../guide/${file}`, import.meta.url), 'utf8')
      const examples = blocksOf(text).filter((block) => block.language === 'tsx')
      expect(examples).toHaveLength(fixtures.length)
      for (const [index, example] of examples.entries()) {
        const { sidecar, definition } = fixtures[index]
        const result = await checkViewOnDisk({
          kind: 'view',
          name: 'Example',
          code: example.text,
          sidecar: JSON.stringify(sidecar),
          definitions: [definition],
          folder: '/virtual/guide',
          root: '/virtual/guide',
          others: [],
          ...(toolkit === true ? { viewPackages: toolkitMap } : {}),
        })
        expect({ line: example.line, problems: result.problems }).toEqual({ line: example.line, problems: [] })
      }
    },
    TIMEOUT,
  )
})
