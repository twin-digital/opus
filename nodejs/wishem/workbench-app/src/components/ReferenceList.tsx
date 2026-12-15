import type { Id } from '@thrashplay/wishem-core'
import {
  actions,
  ASSET_TYPE,
  readPipelines,
  referenceLoop,
  type PipelineState,
  type PipelineView,
  type Plan,
  type ReferenceArg,
  type StageView,
} from '@thrashplay/wishem-image-pipeline'
import { Button, MenuButton, TextInput, Thumbnail } from '@thrashplay/wishem-ui'
import { useEffect, useRef, useState } from 'react'
import { newId } from '../tools/new-id.js'
import { assetLabel, pathsOf } from './assets.js'
import { ReferencePicker, type PickerOption } from './ReferencePicker.js'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface ReferenceListProps {
  state: PipelineState
  pipeline: PipelineView
  stage: StageView
  /**
   * The name of the reference setting.
   */
  setting: string
  /**
   * Runs the plan and gives the problem of a refusal.
   */
  run: (plan: Plan) => Promise<string | undefined>
  disabled: boolean
  bytesUrl: (hash: string) => string
  /**
   * The first state, for the style guide and the tests. `row` and `draft` are the name of an item and the text of its
   * name field.
   */
  initial?: { state: 'saving' | 'not-saved'; reason?: string; row?: string; draft?: string }
}

type Picking = 'asset' | 'picture'

/**
 * Where the focus goes after the next state of the items.
 */
type Focus = { added: string } | { removed: string; at: number }

const MOST_ITEMS = 4
const NAME_LIMIT = 32

const newComponentId = () => newId('c')

const uniqueName = (wanted: string, taken: ReadonlySet<string>): string => {
  let name = wanted.slice(0, NAME_LIMIT)
  for (let number = 2; taken.has(name); number += 1) {
    const suffix = ` ${number}`
    name = `${wanted.slice(0, NAME_LIMIT - suffix.length)}${suffix}`
  }
  return name
}

/**
 * The control of one reference setting of a stage: each item with its picture, name, and kind, and the menu that adds
 * one. Each change runs the plan of `setReferences` with the whole list.
 */
export const ReferenceList = ({
  state,
  pipeline,
  stage,
  setting,
  run,
  disabled,
  bytesUrl,
  initial,
}: ReferenceListProps) => {
  const items = stage.references.find((candidate) => candidate.setting === setting)?.items ?? []
  const names = items.map(({ notes }) => String(notes.name))
  const single = stage.type === ASSET_TYPE
  const [drafts, setDrafts] = useState<Readonly<Partial<Record<string, string>>>>(
    initial?.row === undefined ? {} : { [initial.row]: initial.draft ?? initial.row },
  )
  const [failed, setFailed] = useState(initial?.state === 'not-saved' ? initial.row : undefined)
  const [picking, setPicking] = useState<Picking>()
  const next = useRef<Plan>(undefined)
  const focus = useRef<Focus>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const action = usePlanAction(
    async () => {
      const problem = await run(next.current as Plan)
      if (problem === undefined) {
        setDrafts({})
        setFailed(undefined)
      } else {
        focus.current = undefined
      }
      return problem
    },
    initial?.state === 'saving' ? { state: 'waiting' }
    : initial?.state === 'not-saved' ? { state: 'refused', reason: initial.reason }
    : undefined,
  )
  const off = disabled || action.pending

  const addButton = () => root.current?.querySelector<HTMLElement>('[data-add-reference] button')
  const fields = () => Array.from(root.current?.querySelectorAll<HTMLInputElement>('li input') ?? [])

  // The focus waits for the items of the change.
  useEffect(() => {
    const wanted = focus.current
    if (wanted === undefined || action.pending) {
      return
    }
    if ('added' in wanted && names.includes(wanted.added)) {
      fields()[names.indexOf(wanted.added)].focus()
      focus.current = undefined
    } else if ('removed' in wanted && !names.includes(wanted.removed)) {
      ;(fields().at(wanted.at) ?? addButton())?.focus()
      focus.current = undefined
    }
  })

  const write = (references: readonly ReferenceArg[]) => {
    next.current = actions.setReferences(
      state,
      { asset: pipeline.asset, stage: stage.component, setting, references },
      newComponentId,
    )
    action.run()
  }
  const kept = (): ReferenceArg[] => names.map((name) => ({ name, keep: name }))

  const rename = (name: string) => {
    const draft = drafts[name]
    if (draft === undefined || action.pending) {
      return
    }
    if (draft === name) {
      setDrafts({})
      return
    }
    setFailed(name)
    write(kept().map((each) => (each.keep === name ? { ...each, name: draft } : each)))
  }

  const remove = (name: string) => {
    focus.current = { removed: name, at: names.indexOf(name) }
    setFailed(undefined)
    write(kept().filter(({ keep }) => keep !== name))
  }

  const fileOf = (asset: Id) => pathsOf(state.files, asset)?.[0] ?? asset

  const kindOf = ({ notes }: (typeof items)[number]): string => {
    if (typeof notes.follows !== 'string') {
      return `${String(notes.source)} (fixed)`
    }
    const followed = readPipelines(state).find(
      ({ result, stages }) =>
        result.component === notes.follows || stages.some(({ component }) => component === notes.follows),
    )
    return followed === undefined ? 'an asset that is gone' : fileOf(followed.asset)
  }

  const nameOfAsset = (asset: Id): string => {
    const found = state.product.assets.find(({ id }) => id === asset)
    return found === undefined ? asset : assetLabel(found, state.product.definitions, pathsOf(state.files, asset))
  }

  const assetOptions = (): PickerOption[] =>
    readPipelines(state)
      .filter(({ asset }) => asset !== pipeline.asset)
      .map(({ asset, active, result }) => {
        const loop = referenceLoop(state, stage.component, result.component) !== undefined
        // The plan of the reference gives the text of the loop.
        const plan =
          loop ?
            actions.setReferences(
              state,
              { asset: pipeline.asset, stage: stage.component, setting, references: [{ name: 'loop', asset }] },
              newComponentId,
            )
          : undefined
        return {
          id: asset,
          name: nameOfAsset(asset),
          ...(active === undefined ? {} : { hash: active }),
          ...(plan?.ok === false ? { reason: plan.problem } : {}),
        }
      })

  const pictureOptions = (): PickerOption[] =>
    pipeline.stages.flatMap(({ name, runs }) =>
      runs.map(({ image, label }) => ({ id: label ?? image, name: label ?? image, hash: image, group: name })),
    )

  const pick = (id: string) => {
    const asset = picking === 'asset'
    const name = uniqueName(asset ? nameOfAsset(id) : id, new Set(names))
    focus.current = { added: name }
    setFailed(undefined)
    write([...kept(), asset ? { name, asset: id } : { name, picture: id }])
  }

  const title = setting === 'references' ? 'References' : `References: ${setting}`

  return (
    <div ref={root} role='group' aria-label={title} className='grid min-w-0 gap-2'>
      <div className='flex min-w-0 flex-wrap items-center justify-between gap-2'>
        <span className='font-mono text-label font-medium text-fg-muted uppercase'>{title}</span>
        <div data-add-reference=''>
          <MenuButton
            label='Add a reference'
            disabled={off || items.length >= (single ? 1 : MOST_ITEMS)}
            items={[
              { id: 'asset', label: 'An image asset...' },
              ...(single ? [] : [{ id: 'picture', label: 'A picture of this asset...' }]),
            ]}
            onSelect={(id) => {
              setPicking(id as Picking)
            }}
          />
        </div>
      </div>
      {items.length === 0 && <p className='text-small text-fg-muted'>No reference pictures.</p>}
      {items.length > 0 && (
        <ul className='grid gap-2'>
          {items.map((item, index) => {
            const name = names[index]
            return (
              <li key={name} className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                <Thumbnail hash={item.image} bytesUrl={bytesUrl} />
                <div className='w-40 max-w-full min-w-0'>
                  <TextInput
                    aria-label={`Name of ${name}`}
                    value={drafts[name] ?? name}
                    disabled={off}
                    invalid={failed === name && action.error !== undefined}
                    onChange={(event) => {
                      setDrafts({ [name]: event.currentTarget.value })
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        rename(name)
                      }
                    }}
                    onBlur={() => {
                      rename(name)
                    }}
                  />
                </div>
                <span className='min-w-0 flex-1 text-ui break-words text-fg-muted'>{kindOf(item)}</span>
                <Button
                  variant='quiet'
                  accessibleName={`Remove ${name}`}
                  disabled={off}
                  onClick={() => {
                    remove(name)
                  }}
                >
                  Remove
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      {action.pending && <p className='font-mono text-label font-medium text-fg-muted uppercase'>Saving</p>}
      <PlanProblem text={action.error} />
      {picking !== undefined && (
        <ReferencePicker
          title={picking === 'asset' ? 'Add an image asset' : 'Add a picture of this asset'}
          options={picking === 'asset' ? assetOptions() : pictureOptions()}
          empty={picking === 'asset' ? 'No other image asset.' : 'No pictures of this asset yet.'}
          bytesUrl={bytesUrl}
          onPick={pick}
          onClose={() => {
            setPicking(undefined)
            addButton()?.focus()
          }}
        />
      )}
    </div>
  )
}
