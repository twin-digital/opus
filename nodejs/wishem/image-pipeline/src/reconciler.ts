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
import { FILE_TYPE, RESULT_FIELDS, RESULT_TYPE } from './ids.js'
import { componentMark, propsMark } from './mark.js'
import { itemsOf, pipelineOf, readPipeline, sizeText, type PipelineState, type PipelineView } from './read.js'
import { runPlan, type Input, type InputOutcome } from './run-plan.js'
import type { StageType } from './stage-types.js'

export type HubReader = Pick<Port, 'read' | 'subscribe'>
export type InputPort = Pick<Port, 'submit'>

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
 * The mark of a failed run, and for a result stage its value `size`.
 */
interface Failure {
  readonly mark: string
  readonly size: string
}

/**
 * The values that the reconciler reads of a task entry of the part `tasks`.
 */
interface TaskEntry {
  readonly props?: Readonly<Record<string, PropValue>>
  readonly event?: { readonly values: Readonly<Record<string, PropValue>> } | null
}

const textOf = (value: PropValue | undefined): string => (typeof value === 'string' ? value : '')

/**
 * Keeps the rules of the pipelines of a hub: the feed of each stage (R1), the runs of the automatic stages (R2 and R6),
 * a pipeline for each image asset (R5), and a picture that changed outside its pipeline (R7). It checks the rules at
 * the attach, at the start of the hub, and after each applied input. Attach it one time to a hub.
 *
 * `idle()` resolves when no check is open. `close()` stops the checks, and leaves the two ports open.
 */
export const attachPipelines = (options: AttachPipelinesOptions): { close(): void; idle(): Promise<void> } => {
  const { reader, input, stageTypes, copyBytes, newId, log } = options
  const failures = new Map<Id, Failure>()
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
   * Keeps the failed runs of the part `tasks`. A working task is a new run, so the failure before it does not count.
   */
  const remember = () => {
    const { workbench, tasks } = state()
    for (const component of workbench.entities.flatMap((entity) => entity.components)) {
      const { status } = taskView(tasks, component.id)
      if (status === 'working') {
        failures.delete(component.id)
        continue
      }
      const type = stageTypes().find((candidate) => candidate.componentType === component.type)
      if (status !== 'failed' || type === undefined) {
        continue
      }
      const { props, event } = (tasks as Record<Id, TaskEntry>)[component.id]
      if (props !== undefined) {
        failures.set(component.id, {
          mark: propsMark(props, type.stage, type.props),
          size: textOf(event?.values.size),
        })
      }
    }
  }

  const failed = (component: Component, type: StageType, size: string): boolean => {
    const failure = failures.get(component.id)
    return (
      failure?.mark === componentMark(component, type.stage, type.props) &&
      (component.type !== RESULT_TYPE || failure.size === size)
    )
  }

  /**
   * The pipeline of an asset with its stage components, from the state at this time.
   */
  const pipeline = (asset: Id) => {
    const current = state()
    const view = readPipeline(current, asset)
    if (view === undefined) {
      return undefined
    }
    const { components } = current.workbench.entities.find(({ id }) => id === view.entity) as {
      components: Component[]
    }
    const stages = view.stages.map((stage) => ({
      stage,
      component: components.find(({ id }) => id === stage.component) as Component,
      type: current.stageTypes.find(({ componentType }) => componentType === stage.type) as StageType,
    }))
    return { current, view, stages }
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
   * R1: the input of each enabled stage is the output of the enabled stage before it.
   */
  const feed = async (asset: Id) => {
    const found = pipeline(asset)
    const writes: FieldWrite[] = []
    let before: Component | undefined
    let beforeType: StageType | undefined
    for (const { stage, component, type } of found?.stages ?? []) {
      if (!component.enabled) {
        continue
      }
      const fieldOf = (of: StageType, name: 'input' | 'output') => {
        const field = standardField((found as NonNullable<typeof found>).current, of.componentType, of.label, name)
        return 'id' in field ? field.id : undefined
      }
      const output = before && beforeType ? fieldOf(beforeType, 'output') : undefined
      const value = itemsOf(output === undefined ? undefined : before?.fields[output])
      const field = fieldOf(type, 'input')
      if (field !== undefined && !isEqual(itemsOf(component.fields[field]), value)) {
        writes.push({ type: 'set-field', payload: { component: stage.component, field, value } })
      }
      before = component
      beforeType = type
    }
    if (writes.length > 0) {
      await send(storeInputs().writeFields({ writes }), `the stages of the asset ${asset} got no input`)
    }
  }

  /**
   * R2 and R6: a run of each automatic stage that is out of date. A result stage is out of date also at a new size.
   */
  const run = async (asset: Id) => {
    const found = pipeline(asset)
    if (found === undefined) {
      return
    }
    const size = sizeText(found.view.size)
    for (const { stage, component, type } of found.stages) {
      if (
        !stage.enabled ||
        stage.run !== 'automatic' ||
        stage.cost ||
        !stage.outOfDate ||
        stage.status === 'working' ||
        failed(component, type, size)
      ) {
        continue
      }
      const plan = actions.runStage(found.current, { asset, stage: stage.component }, newId)
      if (plan.ok) {
        await send(plan.inputs[0], `the stage ${stage.name} of the asset ${asset} did not run`)
      }
    }
  }

  /**
   * The path of the asset file, or else the ID of the asset.
   */
  const fileOf = (asset: Id): string =>
    (reader.read()[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined)?.[asset]?.[0] ?? asset

  /**
   * R7: a settled pipeline whose asset has a picture that is not `pushed` of its result stage.
   */
  const repair = async (asset: Id) => {
    const found = pipeline(asset)
    const last = found?.stages.find(({ stage }) => stage.type === RESULT_TYPE && stage.enabled)
    const picture = found?.view.active
    const pushed = last?.component.fields[RESULT_FIELDS.pushed]
    if (!found?.view.settled || last === undefined || picture === undefined || picture === pushed) {
      return
    }
    const { stages } = found.view
    if (stages.length === 2 && stages[0].type === FILE_TYPE && stages[1] === last.stage) {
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
      report(`the new picture of ${fileOf(asset)} was not taken: ${outcome.problem}`)
    }
  }

  const pushAgain = async (asset: Id, pushed: string) => {
    const { product, workbench } = state()
    const owned = pipelineOf(product, workbench, asset)
    if (owned === undefined) {
      return
    }
    const file = fileOf(asset)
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

  const check = async () => {
    for (const { id } of state().product.assets) {
      for (const rule of [adopt, feed, run, repair]) {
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
      failures.clear()
    }
    remember()
    schedule()
  })
  remember()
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
