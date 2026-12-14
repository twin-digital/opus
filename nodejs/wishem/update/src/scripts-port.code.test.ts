import { createStore, createCode, codeInputs } from '@thrashplay/wishem-core'
import type { CodePart, Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { codeDigests } from '@thrashplay/wishem-scripts/node'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import type { AttachScriptsOptions } from './scripts-port.js'
import { UPDATE_ID, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 0 } }] }],
}

const nextTurn = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0)
  })

/**
 * The files of a code version. Each text gives its own digest.
 */
const filesOf = (text: string): CodePart => ({
  'scripts/Thing.script.json': '{"componentType":"x","props":{}}',
  'scripts/Thing.ts': `// ${text}`,
})
const digestOf = (text: string) => codeDigests(filesOf(text)).digest

/**
 * Versions 1 to 6 of the library. The version 5 has the digest of 1, and the version 6 has the digest of 2.
 */
const TEXTS = ['a', 'b', 'c', 'd', 'a', 'b']

/**
 * A handler of `reload` writes a count that is unique to its version.
 */
const setOf = (version: number, text: string, log: string[]): ScriptSet => {
  const script: LoadedScript = {
    name: 'Thing',
    code: '',
    componentType: THING,
    props: { count: COUNT },
    handlers: {
      reload: () => {
        log.push(`v${String(version)}.reload`)
        return { count: 1000 + version }
      },
    },
  }
  const digest = digestOf(text)
  return { scripts: [script], digests: { Thing: digest }, digest }
}

const label = (input: RecordedInput): string => {
  const payload = input.payload as { version?: number } | null
  return payload?.version === undefined ? input.type : `${input.type}:${String(payload.version)}`
}

interface BuildOptions {
  digest?: (read: () => CodePart) => AttachScriptsOptions['codeDigest']
  library?: boolean
}

const build = (options: BuildOptions = {}) => {
  const log: string[] = []
  const sets = TEXTS.map((text, index) => setOf(index + 1, text, log))
  const library = createScriptLibrary(sets[0])
  sets.slice(1).forEach((set) => library.add(set))
  const hub = createHub({
    subsystems: [
      createTime(),
      ...createUpdate({ store: createStore({ model }), library }),
      createCode({ id: 'code', files: filesOf('a') }),
    ],
    checkpointInterval: 1000,
  })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  const read = () => hub.read().code as CodePart
  const calls = { digest: 0 }
  const codeDigest =
    options.digest === undefined ?
      () => {
        calls.digest += 1
        return codeDigests(read()).digest
      }
    : options.digest(read)
  const port = attachScripts(hub, { codeDigest, ...(options.library === true ? { library } : {}) })
  const edit = (text: string) => controls.submit(codeInputs('code').setFiles(filesOf(text)))
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  /**
   * The inputs after the last `hub/rewind`, as `type` or `type:version`.
   */
  const afterRewind = () => {
    const record = hub.record()
    const index = record.map((input) => input.type).lastIndexOf('hub/rewind')
    return record.slice(index + 1).map(label)
  }
  return { hub, controls, port, log, edit, part, calls, afterRewind }
}
type World = ReturnType<typeof build>

const reloads = (world: World) => world.afterRewind().filter((entry) => entry.startsWith('update/reload'))

describe('the scripts port with the digest of the code of the state', () => {
  it('sends no load when a rewind restores the code, and runs no handler', async () => {
    const world = build()
    await nextTurn()
    const before = world.hub.seq
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    expect(world.part().version).toBe(2)
    world.log.length = 0
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    expect(world.part().version).toBe(1)
    expect(reloads(world)).toEqual([])
    expect(world.log).toEqual([])
  })

  it('sends one load with the last version when the undone code comes back by an edit', async () => {
    const world = build()
    await nextTurn()
    const before = world.hub.seq
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    expect(reloads(world)).toEqual([])
    await world.edit('b')
    await nextTurn()
    expect(reloads(world)).toEqual(['update/reload:2'])
    expect(world.part().version).toBe(2)
  })

  it('sends the last version as with no digest when the digest does not change and does not agree', async () => {
    const world = build({ digest: () => () => 'state' })
    await nextTurn()
    await world.port.reloaded(2, digestOf('b'), [])
    const between = world.hub.seq
    await world.port.reloaded(3, digestOf('c'), [])
    await world.controls.submit(hubInputs.rewind(between))
    await nextTurn()
    expect(world.part().version).toBe(3)
    expect(reloads(world)).toEqual(['update/reload:3'])
  })

  it('sends update/reload for a restored position with a failed reload when the digest is the one of the state', async () => {
    const world = build()
    await nextTurn()
    await world.port.reloadFailed('bad')
    const failed = world.hub.seq
    expect(world.part().reloadError?.message).toBe('bad')
    await world.port.reloaded(1, digestOf('a'), [])
    expect(world.part().reloadError).toBeNull()
    await world.controls.submit(hubInputs.rewind(failed))
    await nextTurn()
    expect(world.part().reloadError).toBeNull()
    expect(reloads(world)).toEqual(['update/reload:1'])
  })

  it('sends update/reload-failed for a failed last load after a rewind that changes the digest', async () => {
    const world = build()
    await nextTurn()
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    const good = world.hub.seq
    await world.edit('c')
    await world.port.reloadFailed('bad c')
    await world.controls.submit(hubInputs.rewind(good))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/reload-failed'])
    expect(world.part().reloadError?.message).toBe('bad c')
    expect(world.part().version).toBe(2)
  })

  it('sends update/reload-failed for a failed last load after a rewind with an equal digest', async () => {
    const world = build()
    await nextTurn()
    const good = world.hub.seq
    await world.port.reloadFailed('bad a')
    await world.controls.submit(hubInputs.rewind(good))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/reload-failed'])
    expect(world.part().reloadError?.message).toBe('bad a')
    expect(world.part().version).toBe(1)
  })

  it('sends the accepted load first when the accepted and the last load differ', async () => {
    const world = build({ digest: () => () => 'state' })
    await nextTurn()
    const start = world.hub.seq
    await world.port.reloaded(2, digestOf('b'), [])
    const refused = await world.port.reloaded(9, 'nine', [])
    expect(refused.ok).toBe(false)
    await world.controls.submit(hubInputs.rewind(start))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/reload:2'])
    expect(world.part().version).toBe(2)
  })

  it('sends neither load of a refused load when the rewind changes the digest', async () => {
    const world = build()
    await nextTurn()
    const start = world.hub.seq
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    await world.port.reloaded(9, 'nine', [])
    await world.controls.submit(hubInputs.rewind(start))
    await nextTurn()
    expect(world.afterRewind()).toEqual([])
    expect(world.part().version).toBe(1)
  })

  it('runs no handler for a good code, a failed load, a rewind to before both, and a rewind to the bad position', async () => {
    const world = build()
    await nextTurn()
    const before = world.hub.seq
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    await world.edit('bad')
    await world.port.reloadFailed('bad')
    const bad = world.hub.seq
    expect(world.log).toEqual(['v2.reload'])
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    // The script process loads the restored code as the version 5.
    await world.port.reloaded(5, digestOf('a'), [])
    await world.controls.submit(hubInputs.rewind(bad))
    await nextTurn()
    // The script process cannot load the bad file again.
    await world.port.reloadFailed('bad')
    // A replay of the record runs the handler of the version 2 again, so the check is on the inputs.
    expect(reloads(world)).toEqual(['update/reload:2', 'update/reload-failed'])
    expect(world.part().version).toBe(2)
    expect(world.part().reloadError?.message).toBe('bad')
  })

  it('sends no handler of a load that the state never had when a rewind changes the digest', async () => {
    const world = build()
    await nextTurn()
    const before = world.hub.seq
    await world.edit('b')
    await world.port.reloaded(4, digestOf('d'), ['Thing'])
    expect(world.log).toEqual(['v4.reload'])
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    expect(world.afterRewind()).toEqual([])
    expect(world.part().version).toBe(1)
  })

  it('sends a load for a position between set-files and update/reload', async () => {
    const world = build()
    await nextTurn()
    await world.edit('b')
    const edited = world.hub.seq
    await world.port.reloaded(2, digestOf('b'), [])
    await world.controls.submit(hubInputs.rewind(edited))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/reload:2'])
    expect(world.part().version).toBe(2)
  })

  it('sends no load for a position between update/reload and set-files', async () => {
    const world = build()
    await nextTurn()
    await world.port.reloaded(2, digestOf('b'), [])
    const reloaded = world.hub.seq
    await world.edit('b')
    await world.controls.submit(hubInputs.rewind(reloaded))
    await nextTurn()
    expect(world.afterRewind()).toEqual([])
    expect(world.part().version).toBe(2)
  })
})

describe('a load that ends after a rewind of the code', () => {
  /**
   * The code `b` is in the state, a load of `b` is in progress, and a rewind returns to the code `a`.
   */
  const rewound = async () => {
    const world = build({ library: true })
    await nextTurn()
    const before = world.hub.seq
    await world.edit('b')
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    return world
  }

  it('sends no input and gives success for the undone code', async () => {
    const world = await rewound()
    expect(await world.port.reloaded(2, digestOf('b'), ['Thing'])).toEqual({ ok: true, version: 2, changed: ['Thing'] })
    await nextTurn()
    expect(world.afterRewind()).toEqual([])
    expect(world.log).toEqual([])
  })

  it('sends no input for the load of the first of two edits', async () => {
    const world = build()
    await nextTurn()
    const before = world.hub.seq
    await world.edit('b')
    await world.edit('c')
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    expect((await world.port.reloaded(2, digestOf('b'), [])).ok).toBe(true)
    expect(world.afterRewind()).toEqual([])
  })

  it('sends a load of the code of the state', async () => {
    const world = await rewound()
    await world.port.reloaded(5, digestOf('a'), [])
    expect(world.afterRewind()).toEqual(['update/reload:5'])
    expect(world.log).toEqual([])
  })

  it('sends a load of a code that the state never had', async () => {
    const world = await rewound()
    await world.port.reloaded(4, digestOf('d'), ['Thing'])
    expect(world.afterRewind()).toEqual(['update/reload:4'])
    expect(world.log).toEqual(['v4.reload'])
  })

  it('runs the handler of a load of a mix one time, and then the handler of the restored code', async () => {
    const world = await rewound()
    // A folder with the undone code and a file that the state does not have gives a digest that the state never had.
    await world.port.reloaded(4, digestOf('d'), ['Thing'])
    await world.port.reloaded(5, digestOf('a'), ['Thing'])
    expect(reloads(world)).toEqual(['update/reload:4', 'update/reload:5'])
    expect(world.log).toEqual(['v4.reload', 'v5.reload'])
  })

  it('sends one load when the undone code comes back', async () => {
    const world = await rewound()
    await world.port.reloaded(2, digestOf('b'), [])
    await world.edit('b')
    await nextTurn()
    expect(reloads(world)).toEqual(['update/reload:2'])
  })

  it('sends no load of the undone code at a second rewind that does not change the digest', async () => {
    const world = await rewound()
    await world.port.reloaded(2, digestOf('b'), [])
    await world.controls.submit(hubInputs.rewind(0))
    await nextTurn()
    expect(reloads(world)).toEqual([])
    expect(world.log).toEqual([])
  })

  it('sends no load of the undone code at a rewind that keeps the code and differs from the digest of the part', async () => {
    const world = build()
    await nextTurn()
    await world.edit('b')
    const edited = world.hub.seq
    await world.port.reloaded(2, digestOf('b'), [])
    await world.edit('c')
    await world.port.reloaded(3, digestOf('c'), [])
    await world.controls.submit(hubInputs.rewind(edited))
    await nextTurn()
    expect(world.part().version).toBe(1)
    await world.controls.submit(hubInputs.rewind(edited))
    await nextTurn()
    expect(world.afterRewind()).toEqual([])
    expect(world.part().version).toBe(1)
  })

  it('treats two sets with one digest as one code', async () => {
    const world = build()
    await nextTurn()
    const before = world.hub.seq
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    await world.port.reloaded(6, digestOf('b'), [])
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    expect(world.afterRewind()).toEqual([])
    expect((await world.port.reloaded(6, digestOf('b'), [])).ok).toBe(true)
    expect(world.afterRewind()).toEqual([])
  })
})

describe('the undone codes of a run', () => {
  it('sends the load of a code that an edit replaced, when no rewind came', async () => {
    const world = build()
    await nextTurn()
    await world.edit('b')
    await world.port.reloaded(5, digestOf('a'), [])
    expect(world.hub.record().filter((input) => label(input) === 'update/reload:5')).toHaveLength(1)
  })

  it('sends the load of a code that a rewind that changes nothing did not undo', async () => {
    const world = build()
    await nextTurn()
    await world.edit('b')
    await world.controls.submit(hubInputs.rewind(world.hub.seq))
    await nextTurn()
    await world.port.reloaded(5, digestOf('a'), [])
    expect(reloads(world)).toEqual(['update/reload:5'])
  })

  it('sends nothing for a position between set-files and update/reload when the rewind changes the digest', async () => {
    const world = build()
    await nextTurn()
    await world.edit('b')
    const edited = world.hub.seq
    await world.port.reloaded(2, digestOf('b'), [])
    await world.edit('c')
    await world.controls.submit(hubInputs.rewind(edited))
    await nextTurn()
    expect(world.afterRewind()).toEqual([])
    expect(world.part().version).toBe(1)
    await world.controls.submit(hubInputs.rewind(edited))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/reload:2'])
    expect(world.part().version).toBe(2)
  })

  it('sends the accepted load of a code that came back after a rewind', async () => {
    const world = build()
    await nextTurn()
    const before = world.hub.seq
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    await world.controls.submit(hubInputs.rewind(before))
    await nextTurn()
    const again = world.hub.seq + 1
    await world.edit('b')
    await nextTurn()
    expect(world.part().version).toBe(2)
    await world.controls.submit(hubInputs.rewind(again))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/reload:2'])
  })

  it('does not undo the codes of a run when the digest gives no value at a rewind', async () => {
    const flag: { value: string | undefined } = { value: digestOf('b') }
    const world = build({ digest: () => () => flag.value })
    await nextTurn()
    await world.port.reloaded(2, digestOf('b'), [])
    flag.value = undefined
    await world.controls.submit(hubInputs.rewind(0))
    await nextTurn()
    await world.port.reloaded(2, digestOf('b'), [])
    expect(reloads(world).at(-1)).toBe('update/reload:2')
    expect(world.afterRewind().filter((entry) => entry === 'update/reload:2')).toHaveLength(2)
  })

  it('sends no load for a new code that the part already runs', async () => {
    const world = build()
    await nextTurn()
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    const accepted = world.hub.seq
    await world.port.reloaded(6, digestOf('b'), [])
    expect(world.part().version).toBe(6)
    await world.controls.submit(hubInputs.rewind(accepted))
    await nextTurn()
    expect(world.part().version).toBe(2)
    const sent = world.hub.record().length
    await world.edit('c')
    await world.edit('b')
    await nextTurn()
    expect(world.hub.record().slice(sent).map(label)).toEqual(['code/set-files', 'code/set-files'])
  })
})

describe('the order after a rewind to 0', () => {
  it('sends update/start and no update/reload when the rewind changes the digest', async () => {
    const world = build()
    await nextTurn()
    await world.edit('b')
    await world.port.reloaded(2, digestOf('b'), [])
    await world.controls.submit(hubInputs.rewind(0))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/start'])
  })

  it('sends update/reload before update/start when the digest does not change', async () => {
    const world = build({ digest: () => () => 'state' })
    await nextTurn()
    await world.port.reloaded(2, digestOf('b'), [])
    await world.controls.submit(hubInputs.rewind(0))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/reload:2', 'update/start'])
  })
})

describe('a digest that gives no value', () => {
  it('sends the last load after a rewind as with no digest', async () => {
    const world = build({ digest: () => () => undefined })
    await nextTurn()
    await world.port.reloaded(2, digestOf('b'), [])
    await world.controls.submit(hubInputs.rewind(0))
    await nextTurn()
    expect(world.afterRewind()).toEqual(['update/reload:2', 'update/start'])
  })
})

describe('an input that changes no code', () => {
  it('reads the digest at most one time for each event and sends no load', async () => {
    const world = build()
    await nextTurn()
    const calls = world.calls.digest
    const events = world.hub.record().length
    await world.controls.submit(timeInputs.advance(10))
    await world.controls.submit(timeInputs.advance(10))
    await nextTurn()
    expect(world.calls.digest - calls).toBeLessThanOrEqual(world.hub.record().length - events)
    expect(world.hub.record().filter((input) => input.type === 'update/reload')).toEqual([])
  })
})
