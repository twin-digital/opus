import { codeInputs, createStore } from '@thrashplay/wishem-core'
import type { CodePart, ComponentTypeDefinition, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { readBuiltInStage, type BuiltInStage } from '@thrashplay/wishem-image-pipeline/node'
import { STAGE_FIELDS, wishCodeMark } from '@thrashplay/wishem-scripts'
import { afterEach, describe, expect, it } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import { MODEL, startAgentFixture, toolContext, waitFor, wishemPath, within } from '../test-support.js'
import type { AgentFixture } from '../test-support.js'
import { agentInputs } from '../wishes/wish-list.js'
import { addStageTypeSchema, deriveStageTypeSchema } from './schemas.js'
import { addStageType, deriveStageType, deriveStageTypeWith } from './stage-types.js'
import { rig, TEST_TIMEOUT, WB_SCRIPTS, WB_VIEWS, type Rig, type Setup } from './write-code-test-support.js'
import { writeScript } from './write-code.js'
import type { ToolContext, ToolResult } from './types.js'

const hubs: Hub[] = []

afterEach(() => {
  for (const hub of hubs.splice(0)) {
    hub.stop()
  }
})

const setup = (): { hub: Hub; context: ToolContext } => {
  const hub = createHub({ subsystems: [createStore({ model: MODEL })] })
  hub.start()
  hubs.push(hub)
  return { hub, context: toolContext(hub) }
}

const call = (context: ToolContext, args: Record<string, unknown>) =>
  addStageType(context, addStageTypeSchema.parse(args))

const definitionsOf = (hub: Hub): readonly ComponentTypeDefinition[] => (hub.read().store as Model).definitions

interface Added {
  componentType: string
  fields: Record<string, string>
  sidecar: unknown
}

const added = (result: ToolResult): Added => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value as unknown as Added
}

const STANDARD_TYPES = [
  ['name', 'string'],
  ['input', 'image-list'],
  ['output', 'image-list'],
  ['runs', 'image-list'],
  ['run', 'number'],
  ['made', 'string'],
  ['taken', 'image-list'],
  ['problem', 'string'],
  ['spent', 'number'],
]

describe('addStageType adds a stage type', () => {
  it('adds the standard fields and then the setting, as one input of the wish', async () => {
    const { hub, context } = setup()

    const result = added(
      await call(context, { label: 'Scale', each: true, settings: [{ label: 'factor', type: 'number' }] }),
    )

    const definition = definitionsOf(hub).find(({ id }) => id === result.componentType)
    expect(definition?.label).toBe('Scale')
    expect(definition?.fields.map((field) => [field.label, field.type])).toEqual([
      ...STANDARD_TYPES,
      ['factor', 'number'],
    ])
    expect(definition?.fields.map((field) => field.label).slice(0, 9)).toEqual([...STAGE_FIELDS])
    expect(result.fields).toEqual(
      Object.fromEntries((definition?.fields ?? []).map((field) => [field.label, field.id])),
    )
    expect(result.sidecar).toEqual({ componentType: result.componentType, stage: { each: true } })
    expect(hub.record().map((input) => [input.type, input.source])).toEqual([
      ['store/add-component-type', context.wish],
    ])
  })

  it('gives the price as the cost of the key stage', async () => {
    const { context } = setup()

    const result = added(await call(context, { label: 'Upscale', cost: 0.02 }))

    expect(result.sidecar).toEqual({ componentType: result.componentType, stage: { cost: 0.02 } })
  })

  it('gives an empty key stage with no each and no cost', async () => {
    const { context } = setup()

    const result = added(await call(context, { label: 'Flip' }))

    expect(result.sidecar).toEqual({ componentType: result.componentType, stage: {} })
  })

  it('keeps accept and requires of a setting', async () => {
    const { hub, context } = setup()

    const result = added(
      await call(context, {
        label: 'Mask',
        settings: [
          { label: 'mask', type: 'bytes', accept: ['image/*'] },
          { label: 'style', type: 'asset', requires: MODEL.definitions[0]?.id },
        ],
      }),
    )

    const fields = definitionsOf(hub).find(({ id }) => id === result.componentType)?.fields ?? []
    expect(fields.at(-2)).toMatchObject({ label: 'mask', accept: ['image/*'] })
    expect(fields.at(-1)).toMatchObject({ label: 'style', requires: MODEL.definitions[0]?.id })
  })

  it('takes no argument run and no target', () => {
    expect(Object.keys(addStageTypeSchema.shape)).toEqual(['label', 'cost', 'each', 'settings'])
  })
})

describe('the refusals of addStageType', () => {
  const refused = async (context: ToolContext, hub: Hub, args: Record<string, unknown>) => {
    const result = await call(context, args)
    expect(hub.record()).toEqual([])
    return result
  }

  it('refuses a setting with the label of a standard field', async () => {
    const { hub, context } = setup()

    expect(await refused(context, hub, { label: 'Flip', settings: [{ label: 'input', type: 'string' }] })).toEqual({
      ok: false,
      text: 'settings.0.label: "input" is a standard field of a stage.',
    })
  })

  it('names the place of the setting that it refuses', async () => {
    const { hub, context } = setup()

    const settings = [
      { label: 'factor', type: 'number' },
      { label: 'spent', type: 'number' },
    ]

    expect(await refused(context, hub, { label: 'Flip', settings })).toEqual({
      ok: false,
      text: 'settings.1.label: "spent" is a standard field of a stage.',
    })
  })

  it('refuses the label Result', async () => {
    const { hub, context } = setup()

    expect(await refused(context, hub, { label: 'Result' })).toEqual({
      ok: false,
      text: 'label: The name Result is the name of the result of the pipeline.',
    })
  })

  it('refuses a label that a component type of the workbench has', async () => {
    const { hub, context } = setup()

    expect(await refused(context, hub, { label: 'AppBar' })).toEqual({
      ok: false,
      text: 'label: The workbench has a component type with the label AppBar.',
    })
  })
})

// A call with two checks takes about 5 s.
const WAIT_MS = 30_000

// The workbench gives its views the toolkit.
const VIEW_PACKAGES = { '@thrashplay/wishem-ui': wishemPath('ui') }

const workbenchRig = (setup: Setup = {}) =>
  rig({
    folders: { workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, viewPackages: VIEW_PACKAGES } },
    ...setup,
  })

const builtInFile = async (): Promise<BuiltInStage> => {
  const found = await readBuiltInStage('File')
  if (found === undefined) {
    throw new Error('File is not a stage type.')
  }
  return found
}

const derive = (r: Rig, args: Record<string, unknown>, tool = deriveStageType) =>
  within(tool(r.context, deriveStageTypeSchema.parse(args)), WAIT_MS)

const derived = (result: ToolResult) => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value as unknown as { componentType: string; script: string; view?: string; seq: number }
}

const workbenchCode = (r: Rig): CodePart => r.hub.read().code as CodePart

const json = (r: Rig, path: string): unknown => JSON.parse(workbenchCode(r)[path]) as unknown

const fieldId = (definition: ComponentTypeDefinition | undefined, label: string): string =>
  definition?.fields.find((field) => field.label === label)?.id ?? 'none'

describe('deriveStageType copies a stage type of Wishem', () => {
  it(
    'adds the type, the script, and the view of File as inputs of the wish',
    async () => {
      const r = await workbenchRig()
      const original = await builtInFile()

      const result = derived(await derive(r, { from: 'File', label: 'My file' }))

      expect(r.hub.record().map((input) => [input.type, input.source])).toEqual([
        ['store/add-component-type', r.context.wish],
        ['code/set-files', r.context.wish],
        ['code/set-files', r.context.wish],
      ])
      expect(result).toMatchObject({ ok: true, script: 'MyFile', view: 'MyFile', seq: r.hub.record().at(-1)?.seq })
      const definition = definitionsOf(r.hub).find(({ id }) => id === result.componentType)
      expect(definition?.label).toBe('My file')
      expect(definition?.fields.map(({ id: _id, ...field }) => field)).toEqual(
        original.definition.fields.map(({ id: _id, ...field }) => field),
      )
      const oldIds = new Set(original.definition.fields.map((field) => field.id))
      expect(result.componentType).not.toBe(original.definition.id)
      expect(definition?.fields.filter((field) => oldIds.has(field.id))).toEqual([])

      expect(workbenchCode(r)['scripts/MyFile.ts']).toBe(original.script.code)
      const props = Object.fromEntries(
        Object.keys(original.script.sidecar.props).map((label) => [label, fieldId(definition, label)]),
      )
      const text = 'A copy of the stage type File.'
      expect(json(r, 'scripts/MyFile.script.json')).toEqual({
        componentType: result.componentType,
        props,
        stage: { from: 'File' },
        wish: { text, by: 'agent' },
        wishCode: wishCodeMark(text, original.script.code),
      })
      expect(workbenchCode(r)['views/MyFile.tsx']).toBe(original.view?.code)
      expect(json(r, 'views/MyFile.view.json')).toEqual({
        kind: 'react',
        componentType: result.componentType,
        props: { file: fieldId(definition, 'file') },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'lets a later write change the copy, with no change of the original',
    async () => {
      const r = await workbenchRig()
      derived(await derive(r, { from: 'File', label: 'My file' }))
      const code = `${workbenchCode(r)['scripts/MyFile.ts']}// changed\n`

      const written = await within(
        writeScript(r.context, { target: 'workbench', name: 'MyFile', code, wish: 'The file, changed.' }),
        WAIT_MS,
      )

      expect(written.ok).toBe(true)
      expect(workbenchCode(r)['scripts/MyFile.ts']).toBe(code)
      expect((await builtInFile()).script.code).not.toContain('// changed')
      expect(Object.keys(workbenchCode(r))).not.toContain('scripts/File.ts')
    },
    TEST_TIMEOUT,
  )

  it(
    'stores the wish of the agent in a wish from the panel of a different type',
    async () => {
      const r = await workbenchRig({
        place: { kind: 'component-type', target: 'workbench', componentType: MODEL.definitions[0]?.id ?? '' },
      })

      derived(await derive(r, { from: 'File', label: 'My file' }))

      expect(json(r, 'scripts/MyFile.script.json')).toMatchObject({
        wish: { text: 'A copy of the stage type File.', by: 'agent' },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the secrets of the original',
    async () => {
      const r = await workbenchRig()
      const original = await builtInFile()
      const tool = deriveStageTypeWith(() =>
        Promise.resolve({
          ...original,
          script: { ...original.script, sidecar: { ...original.script.sidecar, secrets: ['upscaler'] } },
        }),
      )

      derived(await derive(r, { from: 'File', label: 'My file' }, tool))

      expect(json(r, 'scripts/MyFile.script.json')).toMatchObject({ secrets: ['upscaler'] })
    },
    TEST_TIMEOUT,
  )

  it(
    'copies a helper file of the view folder, skips a file with the same content, and refuses one with a different content',
    async () => {
      const original = await builtInFile()
      const view = original.view
      if (view === undefined) {
        throw new Error('File has no view.')
      }
      const code = view.code.replace('No file.', '{EMPTY}')
      const texts = "export const EMPTY = 'No file.'\n"
      const tool = deriveStageTypeWith(() =>
        Promise.resolve({
          ...original,
          view: { ...view, code: `import { EMPTY } from './texts.js'\n${code}`, helpers: { 'texts.ts': texts } },
        }),
      )
      const r = await workbenchRig()

      derived(await derive(r, { from: 'File', label: 'My file' }, tool))
      expect(workbenchCode(r)['views/texts.ts']).toBe(texts)

      const before = r.hub.record().length
      derived(await derive(r, { from: 'File', label: 'Other file' }, tool))
      expect(workbenchCode(r)['views/texts.ts']).toBe(texts)
      const view2 = r.hub.record().slice(before)
      expect(view2.map((input) => input.type)).toEqual(['store/add-component-type', 'code/set-files', 'code/set-files'])
      expect(Object.keys((view2[2]?.payload as { files: object }).files)).not.toContain('views/texts.ts')

      const own = "export const EMPTY = 'Nothing.'\n"
      const edited = await within(
        r.hub
          .attach({ id: 'code-storage', kind: 'input' })
          .submit(codeInputs('code').setFiles({ 'views/texts.ts': own })),
        WAIT_MS,
      )
      expect(edited.ok).toBe(true)
      const recorded = r.hub.record().length
      expect(await derive(r, { from: 'File', label: 'Third file' }, tool)).toEqual({
        ok: false,
        text: 'The file views/texts.ts of the workbench has a different content, so the stage type was not made.',
      })
      expect(r.hub.record()).toHaveLength(recorded)
      expect(workbenchCode(r)['views/texts.ts']).toBe(own)
    },
    TEST_TIMEOUT,
  )

  it(
    'copies a helper file of the script folder, skips a file with the same content, and refuses one with a different content',
    async () => {
      const original = await builtInFile()
      const steps = 'export const PREFIX = "The picture "\n'
      const code = original.script.code.replace('`The picture ${file}', '`${PREFIX}${file}')
      const tool = deriveStageTypeWith(() =>
        Promise.resolve({
          ...original,
          script: {
            ...original.script,
            code: `import { PREFIX } from './steps.ts'\n${code}`,
            helpers: { 'steps.ts': steps },
          },
        }),
      )
      const r = await workbenchRig()

      derived(await derive(r, { from: 'File', label: 'My file' }, tool))
      expect(workbenchCode(r)['scripts/steps.ts']).toBe(steps)

      const before = r.hub.record().length
      derived(await derive(r, { from: 'File', label: 'Other file' }, tool))
      const second = r.hub.record().slice(before)
      const written = second.flatMap((input) => Object.keys((input.payload as { files?: object }).files ?? {}))
      expect(written).not.toContain('scripts/steps.ts')
      expect(written).toContain('scripts/OtherFile.ts')

      const own = 'export const PREFIX = "Nothing "\n'
      const edited = await within(
        r.hub
          .attach({ id: 'code-storage', kind: 'input' })
          .submit(codeInputs('code').setFiles({ 'scripts/steps.ts': own })),
        WAIT_MS,
      )
      expect(edited.ok).toBe(true)
      const recorded = r.hub.record().length
      expect(await derive(r, { from: 'File', label: 'Third file' }, tool)).toEqual({
        ok: false,
        text: 'The file scripts/steps.ts of the workbench has a different content, so the stage type was not made.',
      })
      expect(r.hub.record()).toHaveLength(recorded)
      expect(workbenchCode(r)['scripts/steps.ts']).toBe(own)
    },
    TEST_TIMEOUT,
  )

  it(
    'names the applied inputs when a write fails after the type input',
    async () => {
      const r = await workbenchRig()
      const original = await builtInFile()
      const tool = deriveStageTypeWith(() =>
        Promise.resolve({
          ...original,
          view: { ...original.view, code: 'const x: number = "a"\n', sidecar: original.view?.sidecar, helpers: {} },
        }),
      )

      const result = await derive(r, { from: 'File', label: 'My file' }, tool)

      const componentType = definitionsOf(r.hub).find(({ label }) => label === 'My file')?.id ?? 'none'
      expect(result).toMatchObject({ ok: false })
      const text = result.ok ? '' : result.text
      expect(text).toContain('The check found problems, so the view MyFile was not written.')
      expect(text).toContain(
        `Applied by this call: the component type "My file" (${componentType}), the script MyFile. Undo the wish, or remove them.`,
      )
      expect(Object.keys(workbenchCode(r))).not.toContain('views/MyFile.tsx')
    },
    TEST_TIMEOUT,
  )
})

describe('the refusals of deriveStageType', () => {
  const refused = async (args: Record<string, unknown>, text: string) => {
    const r = await workbenchRig()
    expect(await derive(r, args)).toEqual({ ok: false, text })
    expect(r.hub.record()).toEqual([])
  }

  it.each(['Pipeline', 'Flip'])(
    'refuses the from %s',
    async (from) => {
      await refused({ from, label: 'My result' }, `from: ${from} is not a stage type that comes with Wishem.`)
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['AppBar', 'label: The workbench has a component type with the label AppBar.'],
    ['Result', 'label: The name Result is the name of the result of the pipeline.'],
    ['File', 'label: The name File comes with Wishem.'],
    ['app bar', 'label: The workbench has a script or a view with the name AppBar.'],
    ['appbar', 'label: The workbench has a script or a view with the name Appbar.'],
    ['2 files', 'label: The label "2 files" gives no name for a script. A name starts with a letter.'],
  ])(
    'refuses the label %s',
    async (label, text) => {
      await refused({ from: 'File', label }, text)
    },
    TEST_TIMEOUT,
  )
})

describe('the undo of a wish with deriveStageType', () => {
  let agent: AgentFixture | undefined

  afterEach(async () => {
    try {
      await within(agent?.stop() ?? Promise.resolve(), 10_000)
    } finally {
      agent = undefined
    }
  }, 20_000)

  it('removes the type, the script, and the view', { timeout: 200_000 }, async () => {
    const f = await within(
      startAgentFixture({
        viewPackages: VIEW_PACKAGES,
        adapter: createScriptedAdapter({
          calls: [
            { tool: 'deriveStageType', arguments: { from: 'File', label: 'My file' } },
            {
              tool: 'reply',
              arguments: { text: 'Done.', changes: [{ target: 'workbench', text: 'My file.' }], assumptions: [] },
            },
          ],
          reply: 'Done.',
        }),
      }),
      WAIT_MS,
    )
    agent = f
    const files = () =>
      Object.keys(f.hub.read().code as CodePart)
        .filter((path) => path.includes('/MyFile.'))
        .sort()

    const wish = await within(f.wish(), WAIT_MS)
    const entry = await within(f.ended(wish), WAIT_MS)
    expect(entry).toMatchObject({ status: 'done', changes: 3 })
    expect(files()).toEqual([
      'scripts/MyFile.script.json',
      'scripts/MyFile.ts',
      'views/MyFile.tsx',
      'views/MyFile.view.json',
    ])
    expect(definitionsOf(f.hub).map(({ label }) => label)).toContain('My file')

    expect((await within(f.page.submit(agentInputs.undo({ wish })), WAIT_MS)).ok).toBe(true)
    await waitFor(f.page, () => (f.entry(wish)?.undone === undefined ? undefined : true), WAIT_MS)
    expect(files()).toEqual([])
    expect(definitionsOf(f.hub).map(({ label }) => label)).not.toContain('My file')
  })
})
