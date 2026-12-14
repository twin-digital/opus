import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue, type ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { TasksPart, UpdatePart } from './part.js'
import { createTasks } from './tasks.js'
import { UPDATE_ID, createUpdate } from './update.js'
import { TASKS_ID } from './names.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const COLORED = 'ct_22222222-2222-4222-8222-222222222222'
const COLOR = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const A = 'c_11111111-1111-4111-8111-111111111111'
const B = 'c_22222222-2222-4222-8222-222222222222'

const colored = (id: string) => ({ id, type: COLORED, enabled: true, fields: { [COLOR]: '#1d4ed8' } })

const model = (): Model => ({
  assets: [],
  definitions: [{ id: COLORED, label: 'Colored', fields: [{ id: COLOR, label: 'color', type: 'string' }] }],
  entities: [{ id: E1, enabled: true, components: [colored(A), colored(B)] }],
})

const setOf = (label: string, handlers: LoadedScript['handlers']): ScriptSet => ({
  scripts: [{ name: 'Color', code: '', componentType: COLORED, props: { color: COLOR }, handlers }],
  digests: { Color: `Color:${label}` },
  digest: label,
})

describe('one mark for each component in one input', () => {
  it('keeps the first event when one input gives reload and changed to one component', async () => {
    const bad = setOf('v1', {
      'time/advance': () => {
        throw new Error('boom')
      },
    })
    const good = setOf('v2', {
      reload: asTask(() => Promise.resolve(undefined)),
      changed: asTask(() => Promise.resolve(undefined)),
    })
    const library = createScriptLibrary(bad)
    const [update, wrapped] = createUpdate({ store: createStore({ model: model() }), library })
    const hub = createHub({ subsystems: [createTime(), update, wrapped, createTasks({ inputs: update.inputs })] })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    const part = () => hub.read()[UPDATE_ID] as UpdatePart
    expect(part().fault).not.toBeNull()
    const version = library.add(good)
    await input.submit({ type: 'update/reload', payload: { version, digest: good.digest } })
    await input.submit(storeInputs().setField({ component: A, field: COLOR, value: '#000000' }))
    expect(part().marks).toEqual([])

    await input.submit(timeInputs.setRunning(true))

    expect(part().fault).toBeNull()
    expect(part().marks.map((mark) => [mark.component, mark.event.type])).toEqual([
      [A, 'reload'],
      [B, 'reload'],
    ])
    const tasks = hub.read()[TASKS_ID] as TasksPart
    expect(tasks[A].event?.type).toBe('reload')
  })
})
