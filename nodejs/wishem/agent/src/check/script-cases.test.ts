import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { blocksOf } from '../../tests/markdown-blocks.js'
import { wishemPath } from '../test-support.js'
import { startCheck } from './check-program.js'
import type { CodeCheck, CodeRequest } from './problems.js'

const TIMEOUT = 60_000

const runCheck = async (request: CodeRequest, read: (path: string) => Promise<string | null>): Promise<CodeCheck> => {
  const running = startCheck(request)
  for (let round = 0; round < 20; round++) {
    const needs = running.needs()
    if (needs.length === 0) {
      break
    }
    const entries = await Promise.all(needs.map(async (path) => [path, await read(path)] as const))
    running.give(Object.fromEntries(entries))
  }
  return running.run()
}

const readJsonFolder = async (folder: string): Promise<ComponentTypeDefinition[]> =>
  Promise.all(
    (await readdir(folder))
      .sort()
      .map(async (name) => JSON.parse(await readFile(join(folder, name), 'utf8')) as ComponentTypeDefinition),
  )

const scriptFolders = [
  { title: 'sample-product/scripts', scripts: 'sample-product/scripts', model: 'sample-product/model/definitions' },
  { title: 'workbench/scripts', scripts: 'workbench/scripts', model: 'workbench/model/definitions' },
]

describe.each(scriptFolders)('the scripts of $title', ({ scripts, model }) => {
  it(
    'give no problem',
    async () => {
      const folder = wishemPath(`${scripts}/`).replace(/\/$/, '')
      const definitions = await readJsonFolder(wishemPath(`${model}/`))
      const sidecars = (await readdir(folder)).filter((name) => name.endsWith('.script.json')).sort()
      const all = await Promise.all(
        sidecars.map(async (file) => {
          const text = await readFile(join(folder, file), 'utf8')
          return {
            name: file.slice(0, -'.script.json'.length),
            text,
            componentType: (JSON.parse(text) as { componentType: string }).componentType,
          }
        }),
      )
      expect(all.length).toBeGreaterThan(0)
      for (const script of all) {
        const result = await runCheck(
          {
            kind: 'script',
            name: script.name,
            code: await readFile(join(folder, `${script.name}.ts`), 'utf8'),
            sidecar: script.text,
            definitions,
            folder,
            root: folder,
            others: all
              .filter((other) => other.name !== script.name)
              .map(({ name, componentType }) => ({ name, componentType })),
          },
          async (path) => {
            try {
              return await readFile(join(folder, path), 'utf8')
            } catch {
              return null
            }
          },
        )
        expect({ name: script.name, problems: result.problems }).toEqual({ name: script.name, problems: [] })
      }
    },
    TIMEOUT,
  )
})

const ID = (letter: string) =>
  `${letter.repeat(8)}-${letter.repeat(4)}-4${letter.repeat(3)}-8${letter.repeat(3)}-${letter.repeat(12)}`

const guideFixtures: { title: string; sidecar: object; definition: ComponentTypeDefinition }[] = [
  {
    title: 'a counter',
    sidecar: { componentType: `ct_${ID('1')}`, props: { count: `fld_${ID('1')}` } },
    definition: {
      id: `ct_${ID('1')}`,
      label: 'Counter',
      fields: [{ id: `fld_${ID('1')}`, label: 'count', type: 'number' }],
    },
  },
  {
    title: 'a total and a seed',
    sidecar: { componentType: `ct_${ID('2')}`, props: { total: `fld_${ID('2')}`, seed: `fld_${ID('3')}` } },
    definition: {
      id: `ct_${ID('2')}`,
      label: 'Stats',
      fields: [
        { id: `fld_${ID('2')}`, label: 'total', type: 'number' },
        { id: `fld_${ID('3')}`, label: 'seed', type: 'number' },
      ],
    },
  },
  {
    title: 'a write through a reference',
    sidecar: { componentType: `ct_${ID('4')}`, props: { target: `fld_${ID('4')}`, prompt: `fld_${ID('5')}` } },
    definition: {
      id: `ct_${ID('4')}`,
      label: 'Prompt',
      fields: [
        { id: `fld_${ID('4')}`, label: 'target', type: 'component', requires: [{ name: 'image', type: 'string' }] },
        { id: `fld_${ID('5')}`, label: 'prompt', type: 'string' },
      ],
    },
  },
  {
    title: 'a push of an image into a list',
    sidecar: { componentType: `ct_${ID('7')}`, props: { target: `fld_${ID('7')}`, image: `fld_${ID('8')}` } },
    definition: {
      id: `ct_${ID('7')}`,
      label: 'Push',
      fields: [
        {
          id: `fld_${ID('7')}`,
          label: 'target',
          type: 'component',
          requires: [{ name: 'images', type: 'image-list' }],
        },
        { id: `fld_${ID('8')}`, label: 'image', type: 'string' },
      ],
    },
  },
]

describe('the ts examples of guide/script-api.md', () => {
  it(
    'give no problem',
    async () => {
      const text = await readFile(new URL('../../guide/script-api.md', import.meta.url), 'utf8')
      const examples = blocksOf(text).filter((block) => block.language === 'ts')
      expect(examples).toHaveLength(guideFixtures.length)
      for (const [index, example] of examples.entries()) {
        const fixture = guideFixtures[index]
        const result = await runCheck(
          {
            kind: 'script',
            name: 'Example',
            code: example.text,
            sidecar: JSON.stringify(fixture.sidecar),
            definitions: [fixture.definition],
            folder: '/virtual/guide',
            root: '/virtual/guide',
            others: [],
          },
          () => Promise.resolve(null),
        )
        expect({ line: example.line, problems: result.problems }).toEqual({ line: example.line, problems: [] })
      }
    },
    TIMEOUT,
  )
})
