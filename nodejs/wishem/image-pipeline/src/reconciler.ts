import {
  isEqual,
  PRODUCT_ASSET_FILES_ID,
  storeInputs,
  TASKS_ID,
  taskView,
  type AssetFilesPart,
  type Component,
  type FieldWrite,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import { REWIND_INPUT_TYPE, type Port } from '@thrashplay/wishem-hub'
import type { PropValue } from '@thrashplay/wishem-scripts'
import { actions, imageOf, standardField, type NewId } from './actions.js'
import { FILE_TYPE, PIPELINE_FIELDS } from './ids.js'
import { componentMark, propsMark } from './mark.js'
import {
  componentsOf,
  fileOfAsset,
  itemsOf,
  pipelineOf,
  readPipeline,
  referenceGraph,
  type PipelineState,
  type PipelineView,
  type RunView,
} from './read.js'
import { followsOf, loopIn, referenceSettingsOf } from './references.js'
import { runPlan, type Input, type InputOutcome } from './run-plan.js'
import type { StageType } from './stage-types.js'

export type HubReader = Pick<Port, 'read' | 'subscribe'>
export type InputPort = Pick<Port, 'submit'>

/**
 * The ID of the part of the update subsystem.
 */
const UPDATE_ID = 'update'

export interface AttachPipelinesOptions {
  readonly reader: HubReader
  readonly input: InputPort
  readonly stageTypes: () => readonly StageType[]
  /**
   * Makes the workbench byte storage hold the bytes of a hash of the product. For R5 and R7.
   */
  readonly copyBytes: (hash: string) => Promise<void>
  readonly newId: NewId
  readonly log: (line: string) => void
}

/**
 * The values that the reconciler reads of a task entry of the part `tasks`.
 */
interface TaskEntry {
  readonly seq: number
  /**
   * The digest of the script set that runs the task.
   */
  readonly digest: string
  readonly props?: Readonly<Record<string, PropValue>>
}

/**
 * A stage, or the pipeline component, with its component and its type.
 */
interface Part {
  /**
   * The component ID of a stage. No value: the pipeline component.
   */
  readonly stage?: Id
  readonly name: string
  readonly view: RunView
  readonly component: Component
  readonly type: StageType
}

/**
 * A try of a run: its source hash, and the digest of its script set.
 */
const tryOf = (mark: string, digest: string): string => `${mark} ${digest}`

/**
 * Keeps the rules of the pipelines of a hub: the feed of each stage and of the pipeline component (R1), the runs of
 * those that do not cost money (R2), the picture of each reference that follows a component (R3), a pipeline for each
 * image asset (R5), and a picture that changed outside its pipeline (R7). It checks the rules at
 * the attach, at the start of the hub, and after each applied input. Attach it one time to a hub.
 *
 * `idle()` resolves when no check is open. `close()` stops the checks, and leaves the two ports open.
 */
export const attachPipelines = (options: AttachPipelinesOptions): { close(): void; idle(): Promise<void> } => {
  const { reader, input, stageTypes, copyBytes, newId, log } = options
  /**
   * The last try of each component (`tryOf`). It gets no second run while the source hash and the script set are the
   * same.
   */
  const tries = new Map<Id, string>()
  /**
   * The source hash of each run that the reconciler saw, by component and sequence number. A hash is from the time of
   * the run: a later code does not change it.
   */
  const runMarks = new Map<string, string>()
  /**
   * The runs of before the start: a restart tries each of their components one more time.
   */
  const startRuns = new Set<string>()
  /**
   * The sequence number and the status of the last entry of each component.
   */
  const seen = new Map<Id, string>()
  let closed = false
  let dirty = false
  let running: Promise<void> | undefined
  /**
   * True after the hub refuses an input because it does not run. The start of the hub checks the rules again.
   */
  let stopped = false

  const state = (): PipelineState => {
    const joined = reader.read()
    return {
      product: joined.product as Model,
      workbench: joined.store as Model,
      tasks: joined[TASKS_ID],
      digest: (joined[UPDATE_ID] as { readonly digest: string } | undefined)?.digest ?? '',
      files: (joined[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined) ?? {},
      stageTypes: stageTypes(),
    }
  }

  const report = (line: string) => {
    if (!closed && !stopped) {
      log(`wishem: ${line}`)
    }
  }

  const submit = async (message: Input): Promise<InputOutcome> => {
    const outcome = await input.submit(message)
    stopped = !outcome.ok && outcome.reason === 'not-running'
    return outcome
  }

  const send = async (message: Input, what: string): Promise<void> => {
    if (closed) {
      return
    }
    const outcome = await submit(message)
    if (!outcome.ok) {
      report(`${what}: ${outcome.problems[0]?.message ?? outcome.reason}`)
    }
  }

  /**
   * Fills the last tries from the part `tasks`: at the start none, after an input from the entries that changed, and
   * after a rewind from each entry.
   */
  const remember = (at: 'start' | 'input' | 'rewind') => {
    const { workbench, tasks } = state()
    for (const component of workbench.entities.flatMap((entity) => entity.components)) {
      const entry = (tasks as Readonly<Record<Id, TaskEntry | undefined>> | undefined)?.[component.id]
      const type = stageTypes().find((candidate) => candidate.componentType === component.type)
      if (entry?.props === undefined || type === undefined) {
        continue
      }
      const { status } = taskView(tasks, component.id)
      const run = `${component.id}:${entry.seq}`
      const mark = runMarks.get(run) ?? propsMark(entry.props, type)
      runMarks.set(run, mark)
      const changed = seen.get(component.id) !== `${entry.seq}:${status}`
      seen.set(component.id, `${entry.seq}:${status}`)
      if (at === 'start') {
        startRuns.add(run)
      } else if (status !== 'idle' && (at === 'rewind' || (changed && !startRuns.has(run)))) {
        tries.set(component.id, tryOf(mark, entry.digest))
      }
    }
  }

  /**
   * The stages of the pipeline of an asset and its pipeline component, from the state at this time.
   */
  const pipeline = (asset: Id) => {
    const current = state()
    const view = readPipeline(current, asset)
    if (view === undefined) {
      return undefined
    }
    const components = componentsOf(current.workbench)
    const partOf = (run: RunView) => {
      const component = components.get(run.component) as Component
      const type = current.stageTypes.find(({ componentType }) => componentType === component.type) as StageType
      return { view: run, component, type }
    }
    const stages: Part[] = view.stages.map((stage) => ({ ...partOf(stage), stage: stage.component, name: stage.name }))
    const result: Part = { ...partOf(view.result), name: 'Result' }
    return { current, view, stages, result }
  }

  /**
   * R5: a pipeline entity for an image asset that has none.
   */
  const adopt = async (asset: Id) => {
    const current = state()
    if (imageOf(current, asset) === undefined) {
      return
    }
    const plan = actions.adopt(current, asset, newId)
    if (!plan.ok || closed) {
      return
    }
    const outcome = await runPlan(plan, { submit, copyBytes })
    if (!outcome.ok) {
      report(`the pipeline of the asset ${asset} was not made: ${outcome.problem}`)
    }
  }

  /**
   * The writes of R1 that a pipeline needs: one for each enabled stage whose input is not the output before it.
   */
  const unfed = (found: NonNullable<ReturnType<typeof pipeline>>): FieldWrite[] => {
    const writes: FieldWrite[] = []
    let before: Part | undefined
    for (const part of [...found.stages, found.result]) {
      const { component, type } = part
      if (!component.enabled) {
        continue
      }
      const fieldOf = (of: StageType, name: 'input' | 'output') => {
        const field = standardField(found.current, of.componentType, of.label, name)
        return 'id' in field ? field.id : undefined
      }
      const output = before && fieldOf(before.type, 'output')
      const value = itemsOf(output === undefined ? undefined : before?.component.fields[output])
      const field = fieldOf(type, 'input')
      if (field !== undefined && !isEqual(itemsOf(component.fields[field]), value)) {
        writes.push({ type: 'set-field', payload: { component: component.id, field, value } })
      }
      before = part
    }
    return writes
  }

  /**
   * R1: the input of each enabled stage, and of the pipeline component, is the output of the enabled stage before it.
   */
  const feed = async (asset: Id) => {
    const found = pipeline(asset)
    if (found === undefined) {
      return
    }
    const writes = unfed(found)
    if (writes.length > 0) {
      await send(storeInputs().writeFields({ writes }), `the stages of the asset ${asset} got no input`)
    }
  }

  /**
   * R3: the picture of each reference that follows a component is the first one of the output of that component. An
   * output with no picture, a component that is gone, and a loop change no item.
   */
  const follow = async (asset: Id) => {
    const found = pipeline(asset)
    if (found === undefined) {
      return
    }
    const graph = referenceGraph(found.current)
    const components = componentsOf(found.current.workbench)
    const firstOutput = (id: Id): string | undefined => {
      const component = components.get(id) as Component
      const type = found.current.stageTypes.find(({ componentType }) => componentType === component.type) as StageType
      const field = standardField(found.current, type.componentType, type.label, 'output')
      return 'id' in field ? itemsOf(component.fields[field.id]).at(0)?.image : undefined
    }
    const writes = found.stages.flatMap(({ component, type }) =>
      referenceSettingsOf(component, type).flatMap(({ field, items }): FieldWrite[] => {
        const value = items.map((item) => {
          const followed = followsOf(item)
          if (followed === undefined || !graph.has(followed) || loopIn(graph, component.id, followed) !== undefined) {
            return item
          }
          const image = firstOutput(followed)
          return image === undefined || image === item.image ? item : { ...item, image }
        })
        return value.every((item, index) => item === items[index]) ?
            []
          : [{ type: 'set-field', payload: { component: component.id, field, value } }]
      }),
    )
    if (writes.length > 0) {
      await send(storeInputs().writeFields({ writes }), `the references of the asset ${asset} got no picture`)
    }
  }

  /**
   * R2: a run of each stage, and of the pipeline component, that is out of date and does not cost money. A stage whose
   * input is not fed yet waits for the next check. A pipeline entity that is disabled gets no run, and no try.
   */
  const run = async (asset: Id) => {
    const found = pipeline(asset)
    if (found === undefined) {
      return
    }
    const waiting = new Set(unfed(found).map(({ payload }) => payload.component))
    const owner = found.current.workbench.entities.find(({ components }) => components.includes(found.result.component))
    if (owner?.enabled === false) {
      return
    }
    for (const { stage, name, view, component, type } of [...found.stages, found.result]) {
      const attempt = tryOf(componentMark(component, type), found.current.digest)
      if (
        !component.enabled ||
        waiting.has(component.id) ||
        type.cost ||
        !view.outOfDate ||
        view.status === 'working' ||
        tries.get(component.id) === attempt
      ) {
        continue
      }
      const plan = actions.runStage(found.current, { asset, ...(stage === undefined ? {} : { stage }) }, newId)
      if (plan.ok && !closed) {
        tries.set(component.id, attempt)
        await send(plan.inputs[0], `the stage ${name} of the asset ${asset} did not run`)
        // A hub that does not run did not try: its start checks again.
        if (stopped) {
          tries.delete(component.id)
        }
      }
    }
  }

  /**
   * R7: a settled pipeline whose asset has a picture that is not `pushed` of its pipeline component.
   */
  const repair = async (asset: Id) => {
    const found = pipeline(asset)
    const picture = found?.view.active
    if (!found?.view.settled || picture === undefined) {
      return
    }
    const pushed = found.result.component.fields[PIPELINE_FIELDS.pushed]
    if (picture === pushed) {
      return
    }
    const { stages } = found.view
    if (stages.length === 1 && stages[0].type === FILE_TYPE) {
      await takeFile(asset, stages[0], picture)
    } else if (typeof pushed === 'string') {
      await pushAgain(asset, pushed)
    }
  }

  const takeFile = async (asset: Id, file: PipelineView['stages'][number], picture: string) => {
    const setting = file.settings.find(({ name }) => name === 'file')
    if (setting === undefined || setting.value === picture || closed) {
      return
    }
    const value = storeInputs().setField({ component: file.component, field: setting.field, value: picture })
    const outcome = await runPlan({ ok: true, copy: [picture], inputs: [value], made: {} }, { submit, copyBytes })
    if (!outcome.ok) {
      report(`the new picture of ${fileOfAsset(state().files, asset)} was not taken: ${outcome.problem}`)
    }
  }

  const pushAgain = async (asset: Id, pushed: string) => {
    const { product, workbench } = state()
    const owned = pipelineOf(product, workbench, asset)
    if (owned === undefined) {
      return
    }
    const file = fileOfAsset(state().files, asset)
    const value = storeInputs('product').setField({
      component: owned.target.id,
      field: owned.fields.bytes,
      value: pushed,
    })
    if (closed) {
      return
    }
    const outcome = await submit(value)
    report(
      outcome.ok ?
        `the picture of ${file} was changed outside its pipeline, and the result of the pipeline is written again`
      : `the result of the pipeline of ${file} was not written again: ${outcome.problems[0]?.message ?? outcome.reason}`,
    )
  }

  /**
   * R4: the picture of `runs` of the last enabled stage that the pipeline component takes has the note `picked`.
   */
  const pick = async (asset: Id) => {
    const found = pipeline(asset)
    if (!found?.view.settled) {
      return
    }
    const last = found.stages.filter(({ component }) => component.enabled).at(-1)
    const { input } = found.view.result
    const chosen = input.find(({ image }) => image === found.view.pick) ?? input.at(0)
    if (last === undefined || chosen === undefined) {
      return
    }
    const field = standardField(found.current, last.type.componentType, last.type.label, 'runs')
    if (!('id' in field)) {
      return
    }
    const items = itemsOf(last.component.fields[field.id])
    const index = items.findIndex(({ image }) => image === chosen.image)
    if (index < 0 || items[index].notes.picked === true) {
      return
    }
    const value = items.map((held, at) => (at === index ? { ...held, notes: { ...held.notes, picked: true } } : held))
    const write = storeInputs().setField({ component: last.component.id, field: field.id, value })
    await send(write, `the picture of the stage ${last.name} of the asset ${asset} was not marked`)
  }

  const check = async () => {
    for (const { id } of state().product.assets) {
      // R4 comes after R2, and R2 skips a stage that is not fed.
      for (const rule of [adopt, feed, follow, run, pick, repair]) {
        // A pipeline with a hold of a restore gets no rule.
        const current = state()
        if (pipelineOf(current.product, current.workbench, id)?.component.fields[PIPELINE_FIELDS.hold] === true) {
          break
        }
        if (closed) {
          return
        }
        await rule(id)
      }
    }
  }

  const loop = async () => {
    // The hub can be in the middle of an apply: the check starts after it.
    await Promise.resolve()
    while (dirty && !closed) {
      dirty = false
      try {
        await check()
      } catch (error) {
        report(`the check of the pipelines failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    running = undefined
  }

  const schedule = () => {
    dirty = true
    running ??= loop()
  }

  const unsubscribe = reader.subscribe((event) => {
    if (event.type === 'stopping') {
      return
    }
    stopped = false
    if (event.type === 'applied' && event.input.type === REWIND_INPUT_TYPE) {
      tries.clear()
      remember('rewind')
    } else {
      remember('input')
    }
    schedule()
  })
  remember('start')
  schedule()

  return {
    close: () => {
      closed = true
      unsubscribe()
    },
    idle: async () => {
      while (running !== undefined) {
        await running
      }
    },
  }
}
