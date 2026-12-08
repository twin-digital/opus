import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { codeInputs, createCode, createStore, isCodeFileName } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { CodeCheckError, createCodeChecker } from '../check/checker.js'
import type { CodeChecker } from '../check/checker.js'
import { connect, MODEL, modelOf, startFixture, toolContext, wishemPath } from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import { newWishId } from '../wish-id.js'
import { SESSION_CLOSED } from './change.js'
import { FolderError } from './folders.js'
import { checkInputMap, readInputMap, writeInputMap } from './input-map.js'
import { noCodeText } from './read-code.js'
import { NO_PRODUCT } from './target.js'
import type { ToolContext, ToolResult } from './types.js'

// A test runs at most two checks, and the checker stops each check after 10 s.
const TEST_TIMEOUT = 60_000
const CALL_LIMIT_MS = 30_000

const FIXTURE = wishemPath('sample-product/fixtures/input-map')
const SCRIPTS = join(FIXTURE, 'scripts')
const VIEWS = join(FIXTURE, 'views')
const FOLDERS = { product: { scripts: SCRIPTS, views: VIEWS } }
const RUNNER = 'ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14'
const MISSING = 'ct_00000000-0000-4000-8000-000000000000'
const MAP_PATH = 'views/Runner.input.json'
const SECOND = 'The component type ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14 already has the input map Runner.'
const WRONG_NAME = 'The name "player-input" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.'
const WORKBENCH = 'The workbench takes no player input. An input map is only for the product.'

const fixtureText = await readFile(join(VIEWS, 'Runner.input.json'), 'utf8')
const fixtureMap = JSON.parse(fixtureText) as Record<string, unknown>
const runnerCode = await readFile(join(SCRIPTS, 'Runner.ts'), 'utf8')
const writtenText = `${JSON.stringify(fixtureMap, null, 2)}\n`

const hubs: Hub[] = []
const checkers: CodeChecker[] = []
const connections: Connection[] = []
let fixture: Fixture | undefined

afterEach(async () => {
  for (const connection of connections.splice(0)) {
    await connection.close()
  }
  await fixture?.stop()
  fixture = undefined
  for (const hub of hubs.splice(0)) {
    hub.stop()
  }
  for (const checker of checkers.splice(0)) {
    await checker.close()
  }
})

const load = async (folder: string, role: CodeRole): Promise<Record<string, string>> => {
  const files: Record<string, string> = {}
  for (const name of (await readdir(folder)).sort()) {
    if (isCodeFileName(role, name)) {
      files[`${role}/${name}`] = await readFile(join(folder, name), 'utf8')
    }
  }
  return files
}

/**
 * The code files of the fixture. `changes` replaces or removes (null) files.
 */
const codeFiles = async (changes: Record<string, string | null> = {}): Promise<CodePart> => {
  const files = { ...(await load(SCRIPTS, 'scripts')), ...(await load(VIEWS, 'views')) }
  for (const [path, text] of Object.entries(changes)) {
    if (text === null) {
      Reflect.deleteProperty(files, path)
    } else {
      files[path] = text
    }
  }
  return files
}

interface Setup {
  files?: Record<string, string | null>
  folders?: ToolContext['folders']
}

const rig = async (setup: Setup = {}) => {
  const hub = createHub({
    subsystems: [
      createStore({ model: MODEL }),
      createStore({ id: 'product', model: await modelOf(join(FIXTURE, 'model')) }),
      createCode({ id: 'code', files: {} }),
      createCode({ id: 'product-code', files: await codeFiles(setup.files) }),
    ],
  })
  hub.start()
  hubs.push(hub)
  const checker = createCodeChecker()
  checkers.push(checker)
  const context = toolContext(hub, setup.folders ?? FOLDERS, checker)
  return { hub, context, productCode: () => hub.read()['product-code'] as CodePart }
}

const errorText = (result: ToolResult): string => {
  expect(result.ok).toBe(false)
  return result.ok ? '' : result.text
}

const check = (context: ToolContext, inputMap: Record<string, unknown>, name = 'Runner') =>
  checkInputMap(context, { target: 'product', name, inputMap })

const write = (context: ToolContext, inputMap: Record<string, unknown>, name = 'Runner') =>
  writeInputMap(context, { target: 'product', name, inputMap })

const failsWith = (message: string, path: (string | number)[]) => ({
  ok: true,
  value: { passes: false, problems: [{ message, path }] },
})

const PASSES = { ok: true, value: { passes: true, problems: [] } }

const withActions = (actions: unknown) => ({ ...fixtureMap, actions })

const SEVENTEEN = Object.fromEntries(
  Array.from('ABCDEFGHIJKLMNOPQ', (letter) => [`press${letter}`, { button: [`Key${letter}`] }]),
)

describe('readInputMap', () => {
  it('gives the text and the parsed input map', async () => {
    const { context } = await rig()
    expect(await readInputMap(context, { target: 'product', name: 'Runner' })).toEqual({
      ok: true,
      value: { text: fixtureText, inputMap: fixtureMap },
    })
  })

  it('gives no inputMap for a text that is not JSON', async () => {
    const { context } = await rig({ files: { [MAP_PATH]: '{' } })
    expect(await readInputMap(context, { target: 'product', name: 'Runner' })).toEqual({
      ok: true,
      value: { text: '{' },
    })
  })

  it('reads no file of the disk', async () => {
    const { context } = await rig({ files: { [MAP_PATH]: null } })
    const result = await readInputMap(context, { target: 'product', name: 'Runner' })
    expect(errorText(result)).toBe('The input map Runner does not exist.')
  })

  it('refuses the workbench', async () => {
    const { context } = await rig()
    const result = await readInputMap(context, { target: 'workbench', name: 'Runner' })
    expect(errorText(result)).toBe(WORKBENCH)
  })
})

describe('the name and the target of the three tools', () => {
  it.each([
    ['readInputMap', readInputMap],
    ['checkInputMap', checkInputMap],
    ['writeInputMap', writeInputMap],
  ] as const)('%s refuses a wrong name before the target, and sends no input', async (_, tool) => {
    const { hub, context } = await rig()
    for (const target of ['product', 'workbench'] as const) {
      const result = await tool(context, { target, name: 'player-input', inputMap: fixtureMap })
      expect(errorText(result)).toBe(WRONG_NAME)
    }
    expect(hub.record()).toEqual([])
  })

  it.each([
    ['checkInputMap', checkInputMap],
    ['writeInputMap', writeInputMap],
  ] as const)('%s refuses the workbench', async (_, tool) => {
    const { hub, context } = await rig()
    const result = await tool(context, { target: 'workbench', name: 'Runner', inputMap: fixtureMap })
    expect(errorText(result)).toBe(WORKBENCH)
    expect(hub.record()).toEqual([])
  })
})

describe('checkInputMap', () => {
  it(
    'passes the map of the fixture and sends no input',
    async () => {
      const { hub, context } = await rig()
      expect(await check(context, fixtureMap)).toEqual(PASSES)
      expect(hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it.each([
    [
      'a component type that does not exist',
      { ...fixtureMap, componentType: MISSING },
      `The component type ${MISSING} does not exist.`,
      ['componentType'],
    ],
    [
      'a key name that is not valid',
      withActions({ sword: { button: ['Tab'] } }),
      'The key "Tab" is not a valid key name.',
      ['actions', 'sword', 'button', 0],
    ],
    [
      'an action name that is not a value name',
      withActions({ 'move-left': { button: ['KeyA'] } }),
      'The action name "move-left" is not a valid name of a value.',
      ['actions', 'move-left'],
    ],
    ['17 values', withActions(SEVENTEEN), 'The input map gives 17 values. The limit is 16.', ['actions']],
    [
      'an event name that is not a custom name',
      { ...fixtureMap, event: 'time/advance' },
      'The event name "time/advance" is not a custom name.',
      ['event'],
    ],
  ])('names %s', async (_, inputMap, message, path) => {
    const { context } = await rig()
    expect(await check(context, inputMap)).toEqual(failsWith(message, path))
  })

  it('stops after the problems of the rules', async () => {
    const { context } = await rig()
    const inputMap = { ...withActions({ sword: { button: ['Tab'] } }), componentType: MISSING }
    expect(await check(context, inputMap)).toEqual(
      failsWith('The key "Tab" is not a valid key name.', ['actions', 'sword', 'button', 0]),
    )
  })

  it(
    'names an event with no handler in the script',
    async () => {
      const { context } = await rig()
      expect(await check(context, { ...fixtureMap, event: 'jump' })).toEqual(
        failsWith('The script Runner has no handler "jump".', ['event']),
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'reads the handlers of the script text of the state',
    async () => {
      const { context } = await rig({ files: { 'scripts/Runner.ts': 'export default {}\n' } })
      expect(await check(context, fixtureMap)).toEqual(
        failsWith('The script Runner has no handler "player-input".', ['event']),
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'takes the handlers of a script that has a type problem',
    async () => {
      const code = `${runnerCode}\nexport const wrong: number = 'text'\n`
      const { context } = await rig({ files: { 'scripts/Runner.ts': code } })
      expect(await check(context, fixtureMap)).toEqual(PASSES)
    },
    TEST_TIMEOUT,
  )

  it('names a component type with no script', async () => {
    const { context } = await rig({ files: { 'scripts/Runner.script.json': null } })
    expect(await check(context, fixtureMap)).toEqual(
      failsWith(`The component type ${RUNNER} has no script. Write the script first.`, ['componentType']),
    )
  })

  it('names a second map of the component type', async () => {
    const { context } = await rig()
    expect(await check(context, fixtureMap, 'Walker')).toEqual(
      failsWith(`The component type ${RUNNER} already has the input map Runner.`, ['componentType']),
    )
  })

  it('names a second map whose name is after the name of the call', async () => {
    const { context } = await rig()
    expect(await check(context, fixtureMap, 'Alpha')).toEqual(failsWith(SECOND, ['componentType']))
  })

  it('names a missing component type before a second map', async () => {
    const inputMap = { ...fixtureMap, componentType: MISSING }
    const { context } = await rig({ files: { 'views/Walker.input.json': JSON.stringify(inputMap) } })
    expect(await check(context, inputMap)).toEqual(
      failsWith(`The component type ${MISSING} does not exist.`, ['componentType']),
    )
  })

  it('names a second map before a missing script', async () => {
    const { context } = await rig({ files: { 'scripts/Runner.script.json': null } })
    expect(await check(context, fixtureMap, 'Walker')).toEqual(failsWith(SECOND, ['componentType']))
  })

  it('names a second map before a missing handler', async () => {
    const { context } = await rig()
    expect(await check(context, { ...fixtureMap, event: 'jump' }, 'Walker')).toEqual(
      failsWith(SECOND, ['componentType']),
    )
  })

  it('names a missing script before a missing handler', async () => {
    const { context } = await rig({ files: { 'scripts/Runner.script.json': null } })
    expect(await check(context, { ...fixtureMap, event: 'jump' })).toEqual(
      failsWith(`The component type ${RUNNER} has no script. Write the script first.`, ['componentType']),
    )
  })

  it(
    'counts no map whose name is not correct',
    async () => {
      const { context } = await rig({ files: { 'views/Old-Runner.input.json': fixtureText, [MAP_PATH]: null } })
      expect(await check(context, fixtureMap)).toEqual(PASSES)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the closed session after the check of the script',
    async () => {
      const { context } = await rig()
      let calls = 0
      const result = await check({ ...context, isOpen: () => (calls += 1) === 1 }, fixtureMap)
      expect(errorText(result)).toBe(SESSION_CLOSED)
    },
    TEST_TIMEOUT,
  )
})

describe('writeInputMap', () => {
  it(
    'writes the file as one input of the wish',
    async () => {
      const { hub, context, productCode } = await rig({ files: { [MAP_PATH]: null } })
      const { actions, event, componentType } = fixtureMap
      const result = await write(context, { actions, event, componentType })
      const [input] = hub.record()
      expect(result).toEqual({
        ok: true,
        text: 'The input map Runner was written.',
        value: { ok: true, seq: input.seq },
      })
      expect(hub.record().map(({ type, source }) => [type, source])).toEqual([['product-code/set-files', context.wish]])
      // The keys of the file have one order.
      expect(productCode()[MAP_PATH]).toBe(writtenText)
    },
    TEST_TIMEOUT,
  )

  it(
    'writes a map when a map with a wrong name has the same component type',
    async () => {
      const files = { 'views/Old-Runner.input.json': fixtureText, [MAP_PATH]: null }
      const { context, productCode } = await rig({ files })
      expect((await write(context, fixtureMap)).ok).toBe(true)
      expect(productCode()[MAP_PATH]).toBe(writtenText)
    },
    TEST_TIMEOUT,
  )

  it(
    'sends no input for the text of the state',
    async () => {
      const { hub, context } = await rig({ files: { [MAP_PATH]: writtenText } })
      expect(await write(context, fixtureMap)).toEqual({ ok: true, value: { ok: true, unchanged: true } })
      expect(hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it('refuses a map with problems, and names each one', async () => {
    const { hub, context, productCode } = await rig()
    const result = await write(context, withActions({ 'move-left': { button: ['Tab'] } }))
    expect(errorText(result)).toBe(
      [
        'The check found problems, so the input map Runner was not written.',
        '- actions.move-left: The action name "move-left" is not a valid name of a value.',
        '- actions.move-left.button.0: The key "Tab" is not a valid key name.',
      ].join('\n'),
    )
    expect(result.value).toMatchObject({ ok: false, passes: false })
    expect(hub.record()).toEqual([])
    expect(productCode()[MAP_PATH]).toBe(fixtureText)
  })

  it('refuses a second map of the component type', async () => {
    const { hub, context } = await rig()
    const result = await write(context, fixtureMap, 'Walker')
    expect(errorText(result)).toContain('already has the input map Runner.')
    expect(hub.record()).toEqual([])
  })

  it('writes no file of a views folder that is only read', async () => {
    const { hub, context } = await rig({ folders: { product: { ...FOLDERS.product, readOnly: ['views'] } } })
    const result = await write(context, fixtureMap)
    expect(errorText(result)).toBe(
      'The views folder of the product is only read, so the input map Runner was not written.',
    )
    expect(hub.record()).toEqual([])
  })
})

describe('the refusals of the input map tools', () => {
  const WRITERS = [
    ['checkInputMap', checkInputMap],
    ['writeInputMap', writeInputMap],
  ] as const
  const TOOLS = [['readInputMap', readInputMap], ...WRITERS] as const
  const args = { target: 'product', name: 'Runner', inputMap: fixtureMap } as const

  it.each(TOOLS)('%s refuses a workbench with no product', async (_, tool) => {
    const { context } = await rig()
    const result = await tool({ ...context, stores: { ...context.stores, product: 'absent' } }, args)
    expect(errorText(result)).toBe(NO_PRODUCT)
  })

  it.each(TOOLS)('%s refuses a product with no views folder', async (_, tool) => {
    const { context } = await rig({ folders: { product: { scripts: SCRIPTS } } })
    expect(errorText(await tool(context, args))).toBe('The product has no views folder.')
  })

  it.each(TOOLS)('%s refuses a product with no code part', async (_, tool) => {
    const { context } = await rig()
    const result = await tool({ ...context, codeParts: { ...context.codeParts, product: 'absent' } }, args)
    expect(errorText(result)).toBe(noCodeText('product'))
  })

  it.each(WRITERS)('%s refuses a product with no scripts folder', async (_, tool) => {
    const { hub, context } = await rig({ folders: { product: { views: VIEWS } } })
    expect(errorText(await tool(context, args))).toBe('The product has no scripts folder.')
    expect(hub.record()).toEqual([])
  })

  it.each([
    ['a CodeCheckError', new CodeCheckError('time', 'The check did not end.')],
    ['a FolderError', new FolderError('The folder is not correct.')],
  ])('gives the text of %s of the check of the script', async (_, error) => {
    const { hub, context } = await rig()
    const checker = { ...context.checker, checkCode: () => Promise.reject(error) }
    for (const [, tool] of WRITERS) {
      expect(errorText(await tool({ ...context, checker }, args))).toBe(error.message)
    }
    expect(hub.record()).toEqual([])
  })

  it('gives the closed session, not an unchanged write, for a session that closes after the check', async () => {
    const { context } = await rig({ files: { [MAP_PATH]: writtenText } })
    // The stub does not call `isOpen`, so the second call is the one after the check.
    const checked = { problems: [], more: 0, warnings: [], handlers: ['player-input'] }
    const checker = { ...context.checker, checkCode: () => Promise.resolve(checked) }
    let calls = 0
    const result = await write({ ...context, checker, isOpen: () => (calls += 1) === 1 }, fixtureMap)
    expect(errorText(result)).toBe(SESSION_CLOSED)
  })
})

describe('a second map that comes while the check runs', () => {
  const refused = (other: string) =>
    [
      'The check found problems, so the input map Runner was not written.',
      `- componentType: The component type ${RUNNER} already has the input map ${other}.`,
    ].join('\n')

  it(
    'stops the write for a hand edit',
    async () => {
      const { hub, context, productCode } = await rig({ files: { [MAP_PATH]: null } })
      const hand = hub.attach({ id: 'hand', kind: 'input' })
      const holdBeforeSubmit = async () => {
        await hand.submit(codeInputs('product-code').setFiles({ 'views/Walker.input.json': fixtureText }))
      }
      const result = await write({ ...context, holdBeforeSubmit }, fixtureMap)
      expect(errorText(result)).toBe(refused('Walker'))
      expect(result.value).toMatchObject({ ok: false, passes: false })
      expect(productCode()[MAP_PATH]).toBeUndefined()
      expect(hub.record().map((input) => input.source)).toEqual(['hand'])
    },
    TEST_TIMEOUT,
  )

  it(
    'lets one of two writes that run at the same time through',
    async () => {
      const { hub, context } = await rig({ files: { [MAP_PATH]: null } })
      const results = await Promise.all([write(context, fixtureMap, 'Walker'), write(context, fixtureMap)])
      expect(results.filter((result) => result.ok)).toHaveLength(1)
      expect(hub.record()).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )
})

describe('the input map tools through the transport', () => {
  it(
    'writes the map and reads it again',
    async () => {
      fixture = await startFixture({
        product: await modelOf(join(FIXTURE, 'model')),
        folders: FOLDERS,
        code: { code: {}, 'product-code': await codeFiles({ [MAP_PATH]: null }) },
      })
      const connection = await connect(fixture.server.openSession(newWishId()))
      connections.push(connection)
      const call = (tool: string, args: Record<string, unknown>) =>
        connection.client.callTool(
          { name: tool, arguments: { target: 'product', name: 'Runner', ...args } },
          { timeout: CALL_LIMIT_MS },
        )
      const written = await call('writeInputMap', { inputMap: fixtureMap })
      expect(written.content).toEqual([{ type: 'text', text: 'The input map Runner was written.' }])
      const read = await call('readInputMap', {})
      expect(read.structuredContent).toEqual({ text: writtenText, inputMap: fixtureMap })
      expect(fixture.hub.record().map((input) => input.type)).toEqual(['product-code/set-files'])
    },
    TEST_TIMEOUT,
  )
})
