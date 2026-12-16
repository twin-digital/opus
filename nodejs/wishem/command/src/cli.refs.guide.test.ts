// Runs the steps 2 to 6 of the test guide of the change 925-component-field with the command as a child process.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hubInputs, openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { untilGone } from './test/bytes-guide.js'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const workbenchModel = path.join(packageRoot, '..', 'workbench', 'model')
const sampleModel = path.join(packageRoot, '..', 'sample-product', 'model')
const fixture = path.join(packageRoot, '..', 'workbench-app', 'tests', 'fixtures', 'refs')

const GENERATOR_COMPONENT = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
const TARGET_FIELD = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const GENERATOR_ENTITY = 'e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'
const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const MISSING = 'c_00000000-0000-4000-8000-000000000000'
const SAMPLE_ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'

/**
 * The limit of each wait. The measured time of a start is 0.1 second.
 */
const LIMIT = 10_000

/**
 * The limit of a wait for one answer or one exit.
 */
const STEP_LIMIT = 5000

interface Client {
  port: Port
  close: () => void
}

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

const until = async (check: () => boolean, describeState: () => string, ms = LIMIT) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${describeState()}`)
      }
    },
    { timeout: ms, interval: 25 },
  )
}

/**
 * Waits for the promise, and fails with the name of the wait at the limit.
 */
const within = async <T>(name: string, promise: Promise<T>, ms = STEP_LIMIT): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout of ${String(ms)} ms: ${name}`))
    }, ms)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The value of the field `target` in a `state.json`, or `undefined`.
 */
const targetIn = (file: string): unknown => {
  const state = JSON.parse(readFileSync(file, 'utf8')) as {
    entities: { id: string; components: { fields: Record<string, unknown> }[] }[]
  }
  return state.entities.find((entity) => entity.id === GENERATOR_ENTITY)?.components[0]?.fields[TARGET_FIELD]
}

const setField = (value: string) => ({
  type: 'store/set-field',
  payload: { component: GENERATOR_COMPONENT, field: TARGET_FIELD, value },
})

describe('the test guide: a component field in the command', () => {
  let folder = ''
  let model = ''
  let product = ''
  let modelState = ''
  const runs: Run[] = []
  const clients: Client[] = []

  const start = (): Run => {
    const child = spawn(process.execPath, [cli, 'start', model, '--product', product, '--port', '0'], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    const run = {
      child,
      output: () => text,
      exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
    }
    runs.push(run)
    return run
  }

  const started = async () => {
    const run = start()
    await until(
      () => run.output().includes('link at') || run.child.exitCode !== null,
      () => run.output(),
    )
    const address = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1] ?? ''
    return { run, address }
  }

  const connect = async (address: string, id: string): Promise<Client> => {
    const socket = new WebSocket(address)
    const link = await within(
      'connect to the link',
      webSocketChannel(socket).then((channel) => openLink(channel, [{ id, kind: 'input' }])),
    )
    const client = {
      port: link.ports[id],
      close: () => {
        link.close()
      },
    }
    clients.push(client)
    return client
  }

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'wishem-command-refs-'))
    model = path.join(folder, 'model')
    product = path.join(folder, 'product')
    modelState = path.join(model, 'state.json')
    cpSync(workbenchModel, model, { recursive: true })
    cpSync(sampleModel, product, { recursive: true })
    cpSync(path.join(fixture, 'model'), model, { recursive: true })
    cpSync(path.join(fixture, 'product'), product, { recursive: true })
  })

  afterEach(async () => {
    clients.splice(0).forEach((client) => {
      client.close()
    })
    const pids: number[] = []
    for (const run of runs.splice(0)) {
      if (run.child.exitCode === null && run.child.signalCode === null) {
        run.child.kill('SIGKILL')
        await within('exit after SIGKILL', run.exit)
      }
      pids.push(run.child.pid ?? 0)
    }
    for (const pid of pids) {
      await untilGone(pid)
    }
    rmSync(folder, { recursive: true, force: true })
  })

  it('does the steps 2 to 6', { timeout: 110_000 }, async () => {
    // Step 2: the reference into the product is valid, so no line has `warning`.
    const { run, address } = await started()
    expect(run.output().trimEnd().split('\n')).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${product}`,
      // 7 types of the model and the 8 check stages of builtInDefinitions (image-pipeline)
      'wishem: 15 component types, 2 entities',
      'wishem: product: 6 component types, 1 entity, 1 asset',
      `wishem: link at ${address}`,
    ])
    expect(address).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/link$/)
    const client = await connect(address, 'guide-refs')
    expect(targetIn(modelState)).toBe(SPRITE_COMPONENT)

    // Step 3: a value that no component has is accepted, and it reaches the file.
    const set = await within('submit of step 3', client.port.submit(setField(MISSING)))
    expect(set).toMatchObject({ ok: true })
    const seq = (set as { seq: number }).seq
    await until(
      () => targetIn(modelState) === MISSING,
      () => String(targetIn(modelState)),
    )

    // Step 4: the undo restores a value that differs from the current value.
    expect(await within('submit of step 4', client.port.submit(hubInputs.rewind(seq - 1)))).toMatchObject({ ok: true })
    await until(
      () => targetIn(modelState) === SPRITE_COMPONENT,
      () => String(targetIn(modelState)),
    )

    // Step 5: an entity ID has the wrong prefix.
    const refused = await within('submit of step 5', client.port.submit(setField(SAMPLE_ENTITY)))
    expect(refused).toMatchObject({ ok: false, reason: 'invalid' })
    expect((refused as { problems: { message: string }[] }).problems.map((problem) => problem.message)).toEqual([
      `Entity ${GENERATOR_ENTITY} has the field "target" of "Generator", which has the ID "${SAMPLE_ENTITY}" with the prefix "e_", but the prefix "c_" is necessary`,
    ])
    expect(targetIn(modelState)).toBe(SPRITE_COMPONENT)

    // Step 6: a hand edit of a value that no component has gives a warning at the next start.
    process.kill(-(run.child.pid ?? 0), 'SIGTERM')
    await until(
      () => run.child.exitCode !== null || run.child.signalCode !== null,
      () => run.output(),
    )
    expect(await within('exit of the first start', run.exit)).toBe(0)
    client.close()
    const state = JSON.parse(readFileSync(modelState, 'utf8')) as {
      entities: { id: string; components: { fields: Record<string, unknown> }[] }[]
    }
    const generator = state.entities.find((entity) => entity.id === GENERATOR_ENTITY)
    if (generator) {
      generator.components[0].fields[TARGET_FIELD] = MISSING
    }
    const stateText = JSON.stringify(state, null, 2)
    const before = stateText.slice(0, stateText.indexOf(`"${MISSING}"`)).split('\n')
    const place = `${String(before.length)}:${String((before.at(-1) ?? '').length + 1)}`
    writeFileSync(`${modelState}.tmp`, stateText)
    renameSync(`${modelState}.tmp`, modelState)
    const again = await started()
    expect(again.run.output().trimEnd().split('\n')).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${product}`,
      `wishem: warning in state.json:${place}: Entity ${GENERATOR_ENTITY} has the field "target" of "Generator", which refers to the component "${MISSING}", and no component has that ID`,
      // 7 types of the model and the 8 check stages of builtInDefinitions (image-pipeline)
      'wishem: 15 component types, 2 entities',
      'wishem: product: 6 component types, 1 entity, 1 asset',
      `wishem: link at ${again.address}`,
    ])
    process.kill(-(again.run.child.pid ?? 0), 'SIGTERM')
    expect(await within('exit of the second start', again.run.exit)).toBe(0)
  })
})
