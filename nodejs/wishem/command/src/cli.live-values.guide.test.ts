// Runs the steps 1 to 7, 11, and 12 of the test guide of the change 917 with the command as a child process.
import { spawn } from 'node:child_process'
import { cpSync, existsSync, rmSync, watch } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import { storeInputs, type Component, type Model } from '@thrashplay/wishem-core'
import { hubInputs, type HubEvent } from '@thrashplay/wishem-hub'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import {
  HOOK_TIMEOUT_MS,
  untilGone,
  connect,
  endRuns,
  makeFolders,
  partWhen,
  readJson,
  save,
  stopped,
  until,
  welcome,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const sampleScripts = path.join(packageRoot, '..', 'sample-product', 'scripts')

const SPEED_TYPE = 'ct_00000000-0000-4000-8000-000000000917'
const STEP_FIELD = 'fld_00000000-0000-4000-8000-000000000917'
const COLOR_2 = 'c_00000000-0000-4000-8000-000000000917'
const PACE_FIELD = 'fld_00000000-0000-4000-8000-000000000918'
const COLOR_3 = 'c_00000000-0000-4000-8000-000000000918'

/**
 * The limit of the wait for the start of the product construct process. The expected time is less than 3 seconds.
 */
const START_MS = 15000
/**
 * The limit of a wait for a file or a hand edit. The expected time is less than 2 seconds.
 */
const FILE_MS = 10000
/**
 * The limit of each other wait. The expected time is less than 1 second.
 */
const STEP_MS = 5000

const AUTHORED_COUNT = 0
const FIRST_COUNT = 25
const SECOND_COUNT = 30

const countOf = (model: Model) =>
  Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(model.entities))?.[1])
const componentsOf = (model: Model): Component[] => model.entities.flatMap((entity) => entity.components)
const componentOf = (model: Model, id: string) => componentsOf(model).find((component) => component.id === id)
const colorOf = (model: Model, id: string) => componentOf(model, id)?.fields[COLOR_FIELD]
const typeOf = (model: Model, id: string) => model.definitions.find((definition) => definition.id === id)

/**
 * Starts `wishem start` with the product scripts of the sample product, in a process group of its own.
 */
const startWithScripts = async (runs: Run[], { model, product, scripts }: Folders & { scripts: string }) => {
  const child = spawn(
    process.execPath,
    [cli, 'start', model, '--product', product, '--product-scripts', scripts, '--port', '0'],
    {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let text = ''
  child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
  const run: Run = {
    child,
    output: () => text,
    exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
  }
  runs.push(run)
  await until(run, () => run.output().includes('link at '), 'no link line')
  const address = /^wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)$/m.exec(run.output())?.[1] ?? ''
  return { run, address }
}

/**
 * Resolves when `check` is true under the folder: now, and after each file event. Fails after `ms`.
 */
const fileWhen = (folder: string, check: () => boolean, what: string, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const test = () => {
      try {
        return check()
      } catch {
        return false
      }
    }
    const done = (error?: Error) => {
      clearTimeout(timer)
      watcher.close()
      if (error === undefined) {
        resolve()
      } else {
        reject(error)
      }
    }
    const timer = setTimeout(() => {
      done(new Error(`timeout: ${what}`))
    }, ms)
    const watcher = watch(folder, { recursive: true }, () => {
      if (test()) {
        done()
      }
    })
    if (test()) {
      done()
    }
  })

describe('the test guide: the command keeps the live values of a product construct', () => {
  let folders: Folders
  const runs: Run[] = []

  beforeEach(() => {
    folders = makeFolders()
  })

  afterEach(async () => {
    const problems = await endRuns(runs)
    rmSync(folders.folder, { recursive: true, force: true })
    expect(problems).toEqual([])
  }, HOOK_TIMEOUT_MS)

  // The limits sum to 135 seconds: 5 link, 15 start, 5 + 10 + 5 + 5 + 5 for the steps 2 to 6, 5 welcome, 10 file, 5 play,
  // 10 for step 7, 5 + 5 + 5 for step 11, 5 exit, and 5 for each of the 6 ends of a batch. The writes and the cleanup add less than 10 seconds.
  it('does the steps 1 to 7, 11, and 12', { timeout: 150000 }, async () => {
    const { product } = folders
    const definitionFile = path.join(product, 'definitions', `${COUNTER_TYPE}.json`)
    const speedFile = path.join(product, 'definitions', `${SPEED_TYPE}.json`)
    const stateFile = path.join(product, 'state.json')

    // Step 1: the line of the link.
    const scripts = path.join(folders.folder, 'scripts')
    cpSync(sampleScripts, scripts, { recursive: true })
    const { run, address } = await startWithScripts(runs, { ...folders, scripts })
    expect(address).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/link$/)
    const command = await connect(address, 'guide-command')
    const products = storeInputs('product')
    const submit = async (input: Parameters<typeof command.port.submit>[0]) => {
      expect(await command.port.submit(input)).toMatchObject({ ok: true })
    }

    // Step 2: play holds the live count.
    await submit(constructInputs.start('play', { running: false }))
    await until(
      run,
      () => /wishem: construct play runs, link at ws:\/\/127\.0\.0\.1:\d+\/link\n/.test(run.output()),
      'no play',
      START_MS,
    )
    const playAddress =
      /wishem: construct play runs, link at (ws:\/\/127\.0\.0\.1:\d+\/link)\n/.exec(run.output())?.[1] ?? ''
    const pid = Number(/construct play runs in the process (\d+)/.exec(run.output())?.[1])
    const play = await connect(playAddress, 'guide-play')
    const applied: HubEvent[] = []
    play.port.subscribe((event) => applied.push(event))
    const types = () => applied.flatMap((event) => (event.type === 'applied' ? [event.input.type] : []))
    const model = () => play.port.read().store as Model
    // A `send` that the manager passes on after the change that it applies now: its input ends the batch.
    const batchEnd = async (what: string) => {
      const count = () => types().filter((type) => type === 'time/set-running').length
      const seen = count()
      await submit(constructInputs.send('play', { type: 'time/set-running', payload: { running: false } }))
      await partWhen(play.port, () => count() > seen, `no end of the batch of ${what} in play`, STEP_MS)
    }
    expect(countOf(model())).toBe(AUTHORED_COUNT)
    await submit(
      constructInputs.send(
        'play',
        storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: FIRST_COUNT }),
      ),
    )
    await partWhen(play.port, () => countOf(model()) === FIRST_COUNT, 'no count 25 in play', STEP_MS)

    // Step 3: a hand edit of the definition file adds a field and changes the label.
    const definition = readJson(definitionFile) as { label: string; fields: unknown[] }
    definition.label = 'Ticks'
    definition.fields.push({ id: STEP_FIELD, label: 'step', type: 'number' })
    save(definitionFile, JSON.stringify(definition, null, 2))
    await partWhen(
      play.port,
      () => typeOf(model(), COUNTER_TYPE)?.label === 'Ticks' && typeOf(model(), COUNTER_TYPE)?.fields.length === 2,
      'no new definition in play',
      FILE_MS,
    )
    await batchEnd('step 3')
    expect(types().filter((type) => type === 'store/replace-definitions')).toHaveLength(1)
    expect(types()).not.toContain('store/replace-model')
    expect(countOf(model())).toBe(FIRST_COUNT)

    // Step 4: a new component type.
    const afterThree = await welcome(address)
    await submit(products.addComponentType({ componentType: { id: SPEED_TYPE, label: 'Speed', fields: [] } }))
    await partWhen(play.port, () => typeOf(model(), SPEED_TYPE) !== undefined, 'no Speed in play', STEP_MS)
    await batchEnd('step 4')
    expect(countOf(model())).toBe(FIRST_COUNT)

    // Step 5: a second Color component, and the removal of the first.
    await submit(
      products.addComponent({
        entity: SAMPLE_ENTITY,
        component: { id: COLOR_2, type: COLOR_TYPE, fields: { [COLOR_FIELD]: '#b91c1c' } },
      }),
    )
    await submit(products.removeComponent({ component: COLOR_COMPONENT }))
    await partWhen(
      play.port,
      () => colorOf(model(), COLOR_2) === '#b91c1c' && componentOf(model(), COLOR_COMPONENT) === undefined,
      'no new Color component in play',
      STEP_MS,
    )
    await batchEnd('step 5')
    expect(countOf(model())).toBe(FIRST_COUNT)
    expect(types()).not.toContain('store/replace-model')

    // Step 6: a new count, and the undo of the steps 4 and 5.
    await submit(
      constructInputs.send(
        'play',
        storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: SECOND_COUNT }),
      ),
    )
    await partWhen(play.port, () => countOf(model()) === SECOND_COUNT, 'no count 30 in play', STEP_MS)
    await submit(hubInputs.rewind(afterThree.seq))
    await fileWhen(
      product,
      () => {
        const state = readJson(stateFile) as Model
        return (
          !existsSync(speedFile) &&
          componentOf(state, COLOR_COMPONENT) !== undefined &&
          componentOf(state, COLOR_2) === undefined
        )
      },
      'the product files do not hold the model of step 3',
      FILE_MS,
    )
    await partWhen(
      play.port,
      () =>
        typeOf(model(), SPEED_TYPE) === undefined &&
        colorOf(model(), COLOR_COMPONENT) === '#1d4ed8' &&
        componentOf(model(), COLOR_2) === undefined,
      'play does not hold the model of step 3',
      STEP_MS,
    )
    await batchEnd('the undo')
    expect(countOf(model())).toBe(SECOND_COUNT)
    expect(types()).not.toContain('store/replace-model')

    // Step 7: a hand edit of the definition file removes the field.
    const edited = readJson(definitionFile) as { fields: { id: string }[] }
    edited.fields = edited.fields.filter((field) => field.id !== STEP_FIELD)
    save(definitionFile, JSON.stringify(edited, null, 2))
    await partWhen(
      play.port,
      () => typeOf(model(), COUNTER_TYPE)?.fields.length === 1,
      'no removal of the field in play',
      FILE_MS,
    )
    await batchEnd('step 7')
    expect(countOf(model())).toBe(SECOND_COUNT)
    expect(types()).not.toContain('store/replace-model')

    // Step 11: a replace of the product model while play runs.
    await submit(constructInputs.send('play', { type: 'time/set-running', payload: { running: true } }))
    await partWhen(play.port, () => countOf(model()) > SECOND_COUNT, 'play does not run', STEP_MS)
    const before = countOf(model())
    const current = structuredClone(command.port.read().product as Model)
    typeOf(current, COUNTER_TYPE)?.fields.push({ id: PACE_FIELD, label: 'pace', type: 'number' })
    current.entities[0].components.push({
      id: COLOR_3,
      type: COLOR_TYPE,
      enabled: true,
      fields: { [COLOR_FIELD]: '#0e7490' },
    })
    await submit(products.replaceModel(current))
    await partWhen(play.port, () => componentOf(model(), COLOR_3) !== undefined, 'no new component in play', STEP_MS)
    const appeared = countOf(model())
    expect(appeared).toBeGreaterThanOrEqual(before)
    expect(typeOf(model(), COUNTER_TYPE)?.fields.map((field) => field.id)).toContain(PACE_FIELD)
    await partWhen(play.port, () => countOf(model()) > appeared, 'the count does not rise', STEP_MS)
    expect(types()).not.toContain('store/replace-model')
    expect(run.output()).not.toContain('the change of the product was refused')

    // Step 12: the end of the command ends play.
    play.close()
    command.close()
    expect(await stopped(run)).toBe(0)
    await untilGone(pid)
  })
})
