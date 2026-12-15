import type { Id } from '@thrashplay/wishem-core'
import {
  actions,
  builtInDefinitions,
  PIPELINE_TYPE,
  type PipelineState,
  type PipelineView,
  type Plan,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import { MenuButton } from '@thrashplay/wishem-ui'
import { useEffect, useRef } from 'react'
import { newId } from '../tools/new-id.js'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface AddStepMenuProps {
  pipeline: PipelineView
  state: PipelineState
  /**
   * Gets the component ID of the new stage.
   */
  onSelect: (stage: Id) => void
  /**
   * Runs the plan and gives the problem of a refusal.
   */
  run: (plan: Plan) => Promise<string | undefined>
  disabled: boolean
  /**
   * Holds the menu open, for the style guide.
   */
  open?: boolean
}

/**
 * The stage types of Wishem, then those of the project in the order of the definitions.
 */
const offeredTypes = ({ stageTypes, workbench }: PipelineState): readonly StageType[] => {
  const position = ({ builtIn, componentType }: StageType) => {
    const definitions = builtIn ? builtInDefinitions : workbench.definitions
    const index = definitions.findIndex(({ id }) => id === componentType)
    return builtIn ? index - definitions.length : index
  }
  return stageTypes
    .filter(({ offered, componentType }) => offered && componentType !== PIPELINE_TYPE)
    .toSorted((a, b) => position(a) - position(b))
}

/**
 * The menu button `Add step`. A choice adds the stage as the last stage and selects it.
 */
export const AddStepMenu = ({ pipeline, state, onSelect, run, disabled, open }: AddStepMenuProps) => {
  const chosen = useRef<Id>('')
  const add = usePlanAction(async () => {
    const plan = actions.addStage(state, { asset: pipeline.asset, type: chosen.current }, () => newId('c'))
    const problem = await run(plan)
    if (problem === undefined && plan.ok) {
      onSelect(plan.made.component)
    }
    return problem
  })
  const holder = useRef<HTMLDivElement>(null)
  const waited = useRef(false)

  // The disabled button cannot take the focus back from the menu.
  useEffect(() => {
    if (add.pending) {
      waited.current = true
    } else if (waited.current) {
      waited.current = false
      if (document.activeElement === document.body) {
        holder.current?.querySelector('button')?.focus()
      }
    }
  }, [add.pending])

  return (
    <div ref={holder} className='flex min-w-0 flex-wrap items-center justify-end gap-1'>
      <MenuButton
        label='Add step'
        items={offeredTypes(state).map(({ componentType, label }) => ({ id: componentType, label }))}
        disabled={disabled || add.pending}
        open={open}
        onSelect={(type) => {
          chosen.current = type
          add.run()
        }}
      />
      <PlanProblem text={add.error} />
    </div>
  )
}
