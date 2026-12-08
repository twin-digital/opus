import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ClockTimer } from '@thrashplay/wishem-clock'
import { codeInputs, storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { startConstruct } from '@thrashplay/wishem-host-nodejs'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructList } from './construct-list.js'
import { attachConstructManager } from './construct-manager.js'
import { inProcessLauncher } from './launchers.js'
import type { InProcessConstruct } from './launchers.js'

/**
 * The limit of one wait: at least 3 times the expected time of less than 0.5 seconds.
 */
const WAIT_MS = 5000
/**
 * The limit of the close: at least 3 times the expected time of less than 2 seconds.
 */
const CLOSE_MS = 10000

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const COLOR = 'fld_11111111-1111-4111-8111-111111111111'
const PHASE = 'fld_22222222-2222-4222-8222-222222222222'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const C = 'c_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

const OLD = "export default { 'time/advance': () => ({ color: 'old' }) }\n"
const NEW = "export default { 'time/advance': ({ phase }) => ({ phase: Number(phase ?? 0) + 1 }) }\n"
const sidecar = (props: object) => JSON.stringify({ componentType: CT, props })

/**
 * Resolves when `check` is true, now or after a later input of the hub.
 */
const until = (hub: Hub, check: () => boolean, what: string, limitMs: number): Promise<void> => {
  if (check()) {
    return Promise.resolve()
  }
  const port = hub.attach({ id: `until-${String(Math.random()).slice(2)}`, kind: 'output' })
  return new Promise<void>((resolve, reject) => {
    const done = () => {
      clearTimeout(timer)
      unsubscribe()
      port.close()
    }
    const timer = setTimeout(() => {
      done()
      reject(new Error(`timeout: ${what}`))
    }, limitMs)
    const unsubscribe = port.subscribe((event) => {
      if (event.type === 'applied' && check()) {
        done()
        resolve()
      }
    })
  })
}

const within = async (work: Promise<unknown>, what: string, limitMs: number): Promise<void> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, limitMs)
  })
  try {
    await Promise.race([work, limit])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * A workbench with a product (the type `Color` with the field `color`) and a construct manager that runs in this
 * process. The clock of a construct ticks only on `fire`.
 */
const setup = async () => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-undo-field-'))
  const base = join(root, 'base')
  const product = join(root, 'product')
  const scripts = join(root, 'scripts')
  for (const folder of [base, product]) {
    await mkdir(join(folder, 'definitions'), { recursive: true })
    await writeFile(join(folder, 'state.json'), JSON.stringify({ entities: [] }))
  }
  await writeFile(
    join(product, 'definitions', `${CT}.json`),
    JSON.stringify({ id: CT, label: 'Color', fields: [{ id: COLOR, label: 'color', type: 'string' }] }),
  )
  const component = { id: C, type: CT, enabled: true, fields: {} }
  await writeFile(
    join(product, 'state.json'),
    JSON.stringify({ entities: [{ id: E, enabled: true, components: [component] }] }),
  )
  await mkdir(scripts)
  await writeFile(join(scripts, 'Color.ts'), OLD)
  await writeFile(join(scripts, 'Color.script.json'), sidecar({ color: COLOR }))

  let held: Promise<void> | undefined
  let release: () => void = () => undefined
  const lines: string[] = []
  const workbench = await startConstruct({
    folder: base,
    product,
    port: 0,
    subsystems: [createConstructList()],
    code: { product: { scripts } },
    log: (line) => lines.push(line),
    holdCodeWrite: () => held ?? Promise.resolve(),
  })
  let tick: () => void = () => undefined
  let time = 0
  const timer: ClockTimer = {
    start: (next) => {
      tick = () => {
        time += 50
        next()
      }
      return () => undefined
    },
  }
  const manager = attachConstructManager({
    hub: workbench.hub,
    log: (line) => lines.push(line),
    launch: inProcessLauncher({ productScripts: scripts, timer, now: () => time }),
  })
  return {
    lines,
    workbench,
    manager,
    tester: workbench.hub.attach({ id: 'tester', kind: 'input' }),
    fire: () => {
      tick()
    },
    holdWrites: () => {
      held = new Promise<void>((resolve) => {
        release = resolve
      })
    },
    release: () => {
      release()
    },
    close: async () => {
      release()
      try {
        await manager.close()
        await workbench.close()
      } finally {
        await rm(root, { recursive: true, force: true })
      }
    },
  }
}

describe('an undo of a wish with a new field', () => {
  it.each(['held', 'free'])('gets no fault with the code write %s', { timeout: 60000 }, async (mode) => {
    const { lines, workbench, manager, tester, fire, holdWrites, release, close } = await setup()
    try {
      await tester.submit(constructInputs.start('play', { running: true }))
      await until(
        workbench.hub,
        () => (workbench.hub.read().constructs as ConstructList).constructs.play?.status === 'running',
        'play runs',
        WAIT_MS,
      )
      const { hub } = manager.running.get('play') as InProcessConstruct
      const update = () => hub.read().update as UpdatePart
      const fields = () => (hub.read().store as Model).definitions[0]?.fields.length
      const color = () => (hub.read().store as Model).entities[0]?.components[0]?.fields[COLOR]
      const types = () => hub.record().map((input) => input.type)
      const ticks = () => types().filter((type) => type === 'time/advance').length

      const before = workbench.hub.seq
      const [definition] = (workbench.hub.read().product as Model).definitions
      await tester.submit(
        storeInputs('product').replaceDefinitions({
          definitions: [
            { ...definition, fields: [...definition.fields, { id: PHASE, label: 'phase', type: 'number' }] },
          ],
        }),
      )
      await until(hub, () => fields() === 2, 'two fields', WAIT_MS)
      await tester.submit(
        codeInputs('product-code').setFiles({
          'scripts/Color.ts': NEW,
          'scripts/Color.script.json': sidecar({ phase: PHASE }),
        }),
      )
      await until(hub, () => update().version === 2, 'the new code', WAIT_MS)
      fire()
      await until(hub, () => ticks() === 1, 'tick 1', WAIT_MS)
      expect(update().fault).toBeNull()

      if (mode === 'held') {
        holdWrites()
      }
      await tester.submit(hubInputs.rewind(before))
      await until(hub, () => fields() === 1, 'one field', WAIT_MS)
      fire()
      await until(hub, () => ticks() === 2, 'tick 2', WAIT_MS)
      expect(update().fault).toBeNull()
      if (mode === 'held') {
        expect(update().version).toBe(2)
        expect(update().waiting).toEqual([
          { script: 'Color', componentType: CT, missing: [{ prop: 'phase', field: PHASE }] },
        ])
        expect(types()).not.toContain('time/set-running')
      }

      release()
      await until(hub, () => update().version === 3, 'the reload of the old code', WAIT_MS)
      expect(update().waiting).toEqual([])
      expect(update().fault).toBeNull()
      if (mode === 'held') {
        expect(types()).toEqual([
          'update/start',
          'store/replace-definitions',
          'update/reload',
          'time/advance',
          'store/replace-definitions',
          'time/advance',
          'update/reload',
        ])
        expect(lines.filter((line) => line.includes('waits for'))).toEqual([
          `wishem: construct play: the script Color waits for the field ${PHASE} of the prop "phase"`,
        ])
      }

      fire()
      await until(hub, () => ticks() === 3, 'tick 3', WAIT_MS)
      expect(update().fault).toBeNull()
      expect(color()).toBe('old')
      expect(types()).not.toContain('time/set-running')
    } finally {
      await within(close(), 'the close', CLOSE_MS)
    }
  })
})
