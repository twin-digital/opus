import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { timeInputs } from '@thrashplay/wishem-clock'
import type { ProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { PNG } from 'pngjs'
import { runGodot } from '../src/runner/run-godot.ts'
import type { GodotRun } from '../src/runner/run-godot.ts'
import { startSampleConstruct } from './sample-construct.ts'

const SHOTS_DIR = join(import.meta.dirname, '..', '.out', 'test-shots')
const WARNING_SHOTS_DIR = join(import.meta.dirname, '..', '.out', 'warning-shots')
const WAIT_MS = 30_000
const BLUE = '#1d4ed8'
const RED = '#b91c1c'

interface Shot {
  seq: number
  file: string
}

// eslint-disable-next-line wishem/no-fixed-wait -- a quiet window, and the retry interval of a poll (node:test has no waitFor)
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const waitFor = async <T>(what: string, find: () => T | undefined, ms = WAIT_MS): Promise<T> => {
  const deadline = Date.now() + ms
  for (;;) {
    const found = find()
    if (found !== undefined) {
      return found
    }
    if (Date.now() > deadline) {
      throw new Error(`Timeout while waiting for: ${what}`)
    }
    await sleep(50)
  }
}

/**
 * Asserts that each pixel of the PNG file has the color, with at most 2 of difference in each channel.
 */
const assertAllPixels = (file: string, color: string) => {
  const expected = [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16))
  const { data, width, height } = PNG.sync.read(readFileSync(file))
  assert.equal(width * height > 0, true, 'the image has pixels')
  for (let offset = 0; offset < data.length; offset += 4) {
    for (let channel = 0; channel < 3; channel++) {
      if (Math.abs(data[offset + channel] - expected[channel]) > 2) {
        assert.fail(`pixel ${String(offset / 4)} of ${file} is not ${color}`)
      }
    }
  }
}

const shotsAfter = (lines: string[], from: number): Shot[] =>
  lines.slice(from).flatMap((line) => {
    const match = /^wishem-godot: shot \d+ seq (\d+) color #[0-9a-f]{6} file (.+)$/.exec(line)
    return match === null ? [] : [{ seq: Number(match[1]), file: match[2] }]
  })

await test('the Godot application draws the construct through the link', async () => {
  const lines: string[] = []
  let construct: ProductConstruct | undefined
  let run: GodotRun | undefined
  let client: RemoteLink | undefined
  try {
    // Step 1: the construct.
    construct = await startSampleConstruct({ paused: true })
    const hubPort = Number(new URL(construct.linkUrl).port)

    // Step 2: the first picture.
    run = await runGodot({ hubPort, shotsDir: SHOTS_DIR, log: (line) => lines.push(line) })
    await waitFor('connected (link 1)', () => lines.find((line) => line.includes('connected (link 1)')))
    const first = await waitFor('shot seq 1', () => shotsAfter(lines, 0).find((shot) => shot.seq === 1))
    assertAllPixels(first.file, BLUE)

    // Step 3: one tick changes the picture.
    const channel = await webSocketChannel(new WebSocket(construct.linkUrl))
    client = await openLink(channel, [{ id: 'test-steps', kind: 'input' }])
    const result = await client.ports['test-steps'].submit(timeInputs.advance(500))
    assert.equal(result.ok, true, 'the tick is applied')
    const second = await waitFor('shot seq 2', () => shotsAfter(lines, 0).find((shot) => shot.seq === 2))
    assertAllPixels(second.file, RED)
    assert.notDeepEqual(readFileSync(second.file), readFileSync(first.file), 'the files differ')

    // Step 4: no new shot while nothing changes.
    const count = shotsAfter(lines, 0).length
    await sleep(1500)
    assert.equal(shotsAfter(lines, 0).length, count, 'no new shot')

    // Step 5: the construct ends, and the application sees the loss.
    client.close()
    client = undefined
    const lossFrom = lines.length
    await construct.close()
    await waitFor('the loss of the link', () => lines.slice(lossFrom).find((line) => line.includes('not reachable')))

    // Step 6: a new construct on the same port, and the application connects again.
    const port = hubPort
    const from = lines.length
    construct = await startSampleConstruct({ port, paused: true })
    await waitFor('connected (link 2)', () => lines.slice(from).find((line) => line.includes('connected (link 2)')))
    const again = await waitFor('shot seq 1 after link 2', () => shotsAfter(lines, from).find((shot) => shot.seq === 1))
    assertAllPixels(again.file, BLUE)

    // Step 7: the container is gone after close.
    const container = run.container
    await run.close()
    run = undefined
    const listed = execFileSync('docker', ['ps', '-a', '--filter', `name=${container}`, '--format', '{{.Names}}'], {
      encoding: 'utf8',
    })
    assert.equal(listed.trim(), '', 'no container remains')
  } finally {
    client?.close()
    await run?.close()
    await construct?.close()
  }
})

const COLOR_TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const SIDECAR = 'ClearColor.view.json'

const warningLines = (lines: string[], from: number) =>
  lines.slice(from).filter((line) => line.startsWith('WARNING: wishem:'))

// Stderr and stdout are two streams: wait for the warning lines before the assert.
const waitForWarnings = (lines: string[], from: number, expected: string[]) =>
  waitFor(`the warning lines from ${from}`, () =>
    warningLines(lines, from).length >= expected.length ? true : undefined,
  )

const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const MAGENTA = '#ff00ff'

const fieldNotDefinedLine =
  `WARNING: wishem: the sidecar ${SIDECAR}: the prop "color" names the field ${COLOR_FIELD}, ` +
  `which the component type ${COLOR_TYPE} does not have. The prop has no value.`

const notDefinedLine =
  `WARNING: wishem: the sidecar ${SIDECAR} names the component type ${COLOR_TYPE}, ` +
  'which no definition has. No view is drawn for it.'

await test('the Godot application writes the view warnings', async () => {
  const lines: string[] = []
  let construct: ProductConstruct | undefined
  let run: GodotRun | undefined
  let client: RemoteLink | undefined
  const advance = async (url: string) => {
    const channel = await webSocketChannel(new WebSocket(url))
    client = await openLink(channel, [{ id: 'test-steps', kind: 'input' }])
    const result = await client.ports['test-steps'].submit(timeInputs.advance(500))
    assert.equal(result.ok, true, 'the tick is applied')
  }
  const closeClient = () => {
    client?.close()
    client = undefined
  }
  try {
    // Phase 1: a model with no definition of the Color component type.
    construct = await startSampleConstruct({
      paused: true,
      edit: (model) => ({
        assets: model.assets,
        definitions: model.definitions.filter((definition) => definition.id !== COLOR_TYPE),
        entities: model.entities.map((entity) => ({
          ...entity,
          components: entity.components.filter((component) => component.type !== COLOR_TYPE),
        })),
      }),
    })
    const hubPort = Number(new URL(construct.linkUrl).port)
    run = await runGodot({ hubPort, shotsDir: WARNING_SHOTS_DIR, log: (line) => lines.push(line) })
    await waitFor('connected (link 1)', () => lines.find((line) => line.includes('connected (link 1)')))
    await waitFor('shot seq 1 (link 1)', () => shotsAfter(lines, 0).find((shot) => shot.seq === 1))
    await waitForWarnings(lines, 0, [notDefinedLine])
    assert.deepEqual(warningLines(lines, 0), [notDefinedLine])
    const tick1 = lines.length
    await advance(construct.linkUrl)
    // The shot of the tick proves that the renderer handled the tick.
    await waitFor('shot seq 2 (link 1)', () => shotsAfter(lines, tick1).find((shot) => shot.seq === 2))
    assert.deepEqual(warningLines(lines, tick1), [], 'the tick writes no warning')
    closeClient()

    // Phase 2: the definition has no field that the prop map names.
    let from = lines.length
    await construct.close()
    await waitFor('the loss of the link', () => lines.slice(from).find((line) => line.includes('not reachable')))
    from = lines.length
    construct = await startSampleConstruct({
      port: hubPort,
      paused: true,
      edit: (model) => ({
        assets: model.assets,
        definitions: model.definitions.map((definition) =>
          definition.id === COLOR_TYPE ?
            { ...definition, fields: definition.fields.filter((field) => field.id !== COLOR_FIELD) }
          : definition,
        ),
        entities: model.entities.map((entity) => ({
          ...entity,
          components: entity.components.map((component) =>
            component.type === COLOR_TYPE ?
              {
                ...component,
                fields: Object.fromEntries(Object.entries(component.fields).filter(([field]) => field !== COLOR_FIELD)),
              }
            : component,
          ),
        })),
      }),
    })
    await waitFor('connected (link 2)', () => lines.slice(from).find((line) => line.includes('connected (link 2)')))
    const second = await waitFor('shot seq 1 (link 2)', () => shotsAfter(lines, from).find((shot) => shot.seq === 1))
    assertAllPixels(second.file, MAGENTA)
    await waitForWarnings(lines, from, [fieldNotDefinedLine])
    assert.deepEqual(warningLines(lines, from), [fieldNotDefinedLine])
    closeClient()

    // Phase 3: new labels keep the prop, and no label gives a warning.
    from = lines.length
    await construct.close()
    await waitFor('the loss of the link', () => lines.slice(from).find((line) => line.includes('not reachable')))
    from = lines.length
    construct = await startSampleConstruct({
      port: hubPort,
      paused: true,
      edit: (model) => ({
        ...model,
        definitions: model.definitions.map((definition) =>
          definition.id === COLOR_TYPE ?
            {
              ...definition,
              fields: [
                ...definition.fields.map((field) => (field.id === COLOR_FIELD ? { ...field, label: '???' } : field)),
                { id: 'fld_5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f', label: '???', type: 'string' },
                { id: 'fld_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', label: '???', type: 'string' },
              ],
            }
          : definition,
        ),
      }),
    })
    await waitFor('connected (link 3)', () => lines.slice(from).find((line) => line.includes('connected (link 3)')))
    const third = await waitFor('shot seq 1 (link 3)', () => shotsAfter(lines, from).find((shot) => shot.seq === 1))
    assertAllPixels(third.file, BLUE)
    const tick2 = lines.length
    await advance(construct.linkUrl)
    const ticked = await waitFor('shot seq 2 (link 3)', () => shotsAfter(lines, tick2).find((shot) => shot.seq === 2))
    assertAllPixels(ticked.file, RED)
    // The shot of the tick proves that the renderer handled the tick.
    assert.deepEqual(warningLines(lines, from), [], 'new labels write no warning')
    closeClient()

    // Phase 4: the model of the model folder.
    from = lines.length
    await construct.close()
    await waitFor('the loss of the link', () => lines.slice(from).find((line) => line.includes('not reachable')))
    from = lines.length
    construct = await startSampleConstruct({ port: hubPort, paused: true })
    await waitFor('connected (link 4)', () => lines.slice(from).find((line) => line.includes('connected (link 4)')))
    const fourth = await waitFor('shot seq 1 (link 4)', () => shotsAfter(lines, from).find((shot) => shot.seq === 1))
    assertAllPixels(fourth.file, BLUE)
    const tick3 = lines.length
    await advance(construct.linkUrl)
    // The shot of the tick proves that the renderer handled the model.
    await waitFor('shot seq 2 (link 4)', () => shotsAfter(lines, tick3).find((shot) => shot.seq === 2))
    assert.deepEqual(warningLines(lines, from), [], 'a plain model gives no warning')

    // The container is gone after close.
    const container = run.container
    await run.close()
    run = undefined
    const listed = execFileSync('docker', ['ps', '-a', '--filter', `name=${container}`, '--format', '{{.Names}}'], {
      encoding: 'utf8',
    })
    assert.equal(listed.trim(), '', 'no container remains')
  } finally {
    client?.close()
    await run?.close()
    await construct?.close()
  }
})
