import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ModelError, problemsInputs, validateModel } from '@thrashplay/wishem-core'
import type { ProblemsPart } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink, WebSocketLike } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { formatProblem } from './format.js'
import { readModelFolder } from './read-model-folder.js'
import { startConstruct } from './start-construct.js'
import type { Construct } from './start-construct.js'
import { comp } from './test/components.js'

const HEALTH = 'ct_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const COIN = 'ct_2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const MAX = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const NOTE = 'fld_2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const VALUE = 'fld_3a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const E1 = 'e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const E2 = 'e_2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'

const WAIT_MS = 5000
const TEST_MS = 60_000

const health = {
  id: HEALTH,
  label: 'Health',
  fields: [
    { id: MAX, label: 'Max', type: 'number' },
    { id: NOTE, label: 'Note', type: 'string' },
  ],
}
const coin = { id: COIN, label: 'Coin', fields: [{ id: VALUE, label: 'Value', type: 'number' }] }
const stateOf = (max: unknown = 10) => ({
  entities: [
    { id: E1, enabled: true, components: [comp(E1, HEALTH, { [MAX]: max as number, [NOTE]: 'a' })] },
    { id: E2, enabled: true, components: [comp(E2, COIN, { [VALUE]: 1 })] },
  ],
})
const pretty = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

describe('startConstruct with the option problems', () => {
  let base: string
  let product: string
  let lines: string[]
  let construct: Construct | undefined
  let socket: WebSocket | undefined
  let link: RemoteLink | undefined

  const put = async (folder: string, name: string, content: string) => {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true })
    await writeFile(path.join(folder, name), content)
  }
  const makeFixture = async (folder: string) => {
    await put(folder, `definitions/${HEALTH}.json`, pretty(health))
    await put(folder, `definitions/${COIN}.json`, pretty(coin))
    await put(folder, 'state.json', pretty(stateOf()))
  }
  const problems = () => (construct?.hub.read().problems ?? {}) as ProblemsPart
  const model = () => (problems() as Partial<ProblemsPart>).model ?? []
  const waitFor = (check: () => boolean) =>
    vi.waitFor(
      () => {
        if (!check()) {
          throw new Error('timeout')
        }
      },
      { timeout: WAIT_MS, interval: 25 },
    )
  const holdsNoFolder = () => {
    const text = JSON.stringify(problems())
    expect(text).not.toContain(base)
    expect(text).not.toContain(product)
  }

  beforeEach(async () => {
    lines = []
    construct = undefined
    socket = undefined
    link = undefined
    base = await mkdtemp(path.join(tmpdir(), 'wishem-problems-base-'))
    product = await mkdtemp(path.join(tmpdir(), 'wishem-problems-product-'))
    await makeFixture(base)
    await makeFixture(product)
  })

  afterEach(async () => {
    link?.close()
    socket?.terminate()
    await construct?.close()
    await rm(base, { recursive: true, force: true })
    await rm(product, { recursive: true, force: true })
  })

  it(
    'reports the problems of the product to the part problems, and clears them after a repair',
    async () => {
      construct = await startConstruct({
        folder: base,
        product,
        port: 0,
        problems: true,
        log: (line) => lines.push(line),
      })
      expect(construct.problems).toBeDefined()
      expect(problems()).toEqual({})

      // A missing comma
      const broken = pretty(stateOf()).replace('},\n    {\n      "id": "e_2', '}\n    {\n      "id": "e_2')
      expect(broken).not.toBe(pretty(stateOf()))
      const secondLine = broken.split('\n').findIndex((row) => row.includes(E2))
      await put(product, 'state.json', broken)
      await waitFor(() => model().length === 2)
      expect(model()[0]).toMatchObject({
        severity: 'error',
        source: 'model',
        file: 'state.json',
        line: secondLine,
        column: 5,
      })
      expect(model()[1]).toStrictEqual({
        severity: 'message',
        message: 'The last correct model stays.',
        source: 'model',
      })
      expect(
        lines.some((line) =>
          line.startsWith(
            `wishem: problem in ${path.join(product, 'state.json')}:${String(secondLine)}:5: the text is not valid JSON`,
          ),
        ),
      ).toBe(true)
      expect(lines).toContain('wishem: product: the last correct model stays')
      holdsNoFolder()

      // Text in a number field
      await put(product, 'state.json', pretty(stateOf('ten')))
      await waitFor(() => model()[0]?.thing?.kind === 'field')
      expect(model()[0]).toMatchObject({
        severity: 'error',
        file: 'state.json',
        thing: { kind: 'field', entity: E1, field: MAX, label: 'Entity e_1a2b3c4d · Health · Max' },
      })
      holdsNoFolder()

      // A field type that does not exist
      await put(product, 'state.json', pretty(stateOf()))
      await waitFor(() => Object.keys(problems()).length === 0)
      const money = { ...coin, fields: [{ id: VALUE, label: 'Value', type: 'money' }] }
      await put(product, `definitions/${COIN}.json`, pretty(money))
      await waitFor(() => model()[0]?.file === `definitions/${COIN}.json`)
      expect(model()[0]).toMatchObject({
        severity: 'error',
        thing: { kind: 'component-type', componentType: COIN, field: VALUE },
      })
      expect(model()[0]?.line).toBeGreaterThan(1)
      holdsNoFolder()

      // A warning
      await put(product, `definitions/${COIN}.json`, pretty(coin))
      await waitFor(() => Object.keys(problems()).length === 0)
      await put(
        product,
        'definitions/extra.json',
        pretty({ id: 'ct_9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', label: 'Health', fields: [] }),
      )
      await waitFor(() => model().length === 1)
      expect(model()[0]).toMatchObject({ severity: 'warning', source: 'model' })
      holdsNoFolder()

      // The repair
      await rm(path.join(product, 'definitions', 'extra.json'))
      await waitFor(() => Object.keys(problems()).length === 0)
      expect(problems()).toEqual({})

      // A model folder of the workbench gives nothing to the part
      await put(base, 'state.json', '{')
      await waitFor(() => lines.includes('wishem: the last correct model stays'))
      expect(problems()).toEqual({})
    },
    TEST_MS,
  )

  it(
    'refuses problems/set from a client of the link',
    async () => {
      construct = await startConstruct({
        folder: base,
        product,
        port: 0,
        problems: true,
        log: (line) => lines.push(line),
      })
      socket = new WebSocket(construct.linkUrl)
      link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [
        { id: 'page-input', kind: 'input' },
      ])
      const length = construct.hub.record().length
      const result = await link.ports['page-input'].submit(problemsInputs.set({ key: 'model', problems: [] }))
      expect(result).toMatchObject({ ok: false, reason: 'not-permitted' })
      expect(construct.hub.record()).toHaveLength(length)
    },
    TEST_MS,
  )

  const placeOf = (text: string, needle: string) => {
    const rows = text.slice(0, text.indexOf(needle)).split('\n')
    return `${String(rows.length)}:${String((rows[rows.length - 1] ?? '').length + 1)}`
  }

  it(
    'names the line and the column of a problem at the start',
    async () => {
      const text = pretty(stateOf('ten'))
      await put(base, 'state.json', text)
      const error = await startConstruct({ folder: base, port: 0, log: (line) => lines.push(line) }).catch(
        (caught: unknown) => caught,
      )
      expect(error).toBeInstanceOf(ModelError)
      const checked = validateModel((await readModelFolder(base)).data)
      const message = checked.ok ? undefined : checked.problems[0]?.message
      expect(message).toBeDefined()
      const lines_ = (error as ModelError).problems.map(formatProblem)
      expect(lines_).toEqual([`wishem: problem in state.json:${placeOf(text, '"ten"')}: ${message ?? ''}`])
    },
    TEST_MS,
  )

  it(
    'names the line and the column of a warning at the start',
    async () => {
      const copy = { ...coin, id: 'ct_3a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', fields: [] }
      const text = pretty(copy)
      await put(base, 'definitions/zz-copy.json', text)
      const read = await readModelFolder(base)
      const checked = validateModel(read.data)
      const message = checked.ok ? checked.warnings[0]?.message : undefined
      expect(message).toBeDefined()
      construct = await startConstruct({ folder: base, port: 0, log: (line) => lines.push(line) })
      expect(lines.filter((line) => line.includes('warning'))).toEqual([
        `wishem: warning in definitions/zz-copy.json:${placeOf(text, '"Coin"')}: ${message ?? ''}`,
      ])
    },
    TEST_MS,
  )

  it(
    'has no part problems and no list without the option',
    async () => {
      construct = await startConstruct({ folder: base, product, port: 0, log: (line) => lines.push(line) })
      expect(construct.problems).toBeUndefined()
      expect(construct.hub.read()).not.toHaveProperty('problems')
    },
    TEST_MS,
  )
})
