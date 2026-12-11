import {
  ASSET_FILES_ID,
  PRODUCT_ASSET_FILES_ID,
  readAssetFilesPart,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from 'react'
import type { ChangeOutcome } from '../components/FieldRow.js'
import { DropOverlay } from '../components/DropOverlay.js'
import { ProductPanel, type PanelModel } from '../components/ProductPanel.js'
import { outcomeText } from '../outcome-text.js'
import type { IdPrefix } from './new-id.js'
import type { PagePort } from './page-port.js'
import { faultText, useScriptFault, useWaiting, waitText } from './script-fault.js'
import { useFileDrop } from './use-file-drop.js'
import { useImport } from './use-import.js'
import { usePart } from './use-part.js'
import type { StageState } from './use-stage-link.js'

/**
 * The input types of the store `product`.
 */
export const PRODUCT_SET_FIELD = 'product/set-field'
export const PRODUCT_CLEAR_FIELD = 'product/clear-field'
export const PRODUCT_ADD_REFERENCE = 'product/add-reference'
export const PRODUCT_REMOVE_REFERENCE = 'product/remove-reference'
export const PRODUCT_SET_ENTITY_ENABLED = 'product/set-entity-enabled'
export const PRODUCT_SET_COMPONENT_ENABLED = 'product/set-component-enabled'
export const PRODUCT_ADD_ENTITY = 'product/add-entity'
export const PRODUCT_ADD_COMPONENT = 'product/add-component'

const EMPTY_MODEL: Model = { assets: [], definitions: [], entities: [] }

export interface ProductToolProps {
  port: PagePort
  /**
   * With no value, each control is disabled.
   */
  input: InputPort | undefined
  /**
   * The stage link of `play`, which the page opens.
   */
  stage: StageState
  /**
   * Gets `[]` or `["<source>:<id>"]` on each change of the selected entity, and `[]` when the tool unmounts.
   */
  onSelection?: (selection: readonly string[]) => void
  /**
   * Gets the model, the component type, and the component when the designer presses the label of a type.
   */
  onOpenType?: (open: { target: PanelModel; type: Id; component: Id }) => void
  /**
   * Makes the ID of a new entity or component, for the tests and the style guide. Default: `newId`.
   */
  makeId?: (prefix: IdPrefix) => string
}

const STRUCTURE = new Set(['add-entity', 'add-component', 'remove-entity', 'remove-component'])

const subjectOf = (operation: string): string =>
  STRUCTURE.has(operation) ? 'the panel'
  : operation.endsWith('-enabled') ? 'the flag'
  : 'the value'

const toChange = (outcome: Awaited<ReturnType<typeof sendInput>>, subject = 'the value'): ChangeOutcome =>
  outcome.ok ? { saved: true } : { saved: false, reason: outcomeText(outcome, subject) }

/**
 * Draws nothing when the port reads no part `product`.
 */
export const ProductTool = ({ port, input, stage, onSelection, onOpenType, makeId }: ProductToolProps): ReactNode => {
  const product = usePart(port, 'product') as Model | undefined
  const workbench = usePart(port, 'store') as Model | undefined
  const workbenchPaths = usePart(port, ASSET_FILES_ID)
  const productPaths = usePart(port, PRODUCT_ASSET_FILES_ID)
  const files = useMemo(
    () => ({ store: readAssetFilesPart(workbenchPaths), product: readAssetFilesPart(productPaths) }),
    [workbenchPaths, productPaths],
  )
  const rawFault = useScriptFault(stage)
  const rawWaiting = useWaiting(stage)
  const [selected, setSelected] = useState<Id>()
  const [source, setSource] = useState<PanelModel>('product')
  const [created, setCreated] = useState<Id>()
  const store = source === 'product' ? 'product' : 'store'
  const model = source === 'product' ? product : (workbench ?? EMPTY_MODEL)
  const fault = source === 'product' ? rawFault : undefined
  const waiting =
    source === 'product' ?
      rawWaiting.map((item) => ({
        componentType: item.componentType,
        text: waitText(
          item,
          product?.definitions.find((definition) => definition.id === item.componentType)?.label ?? item.componentType,
        ),
      }))
    : undefined
  const wrapper = useRef<HTMLDivElement>(null)
  const focusInInspector = useRef(false)
  const focusNew = useRef(false)
  const bytesUrl = useCallback((hash: string) => port.bytesUrl(hash), [port])
  const imported = useImport(
    input,
    product?.definitions ?? [],
    source === 'workbench' ? 'An import adds an asset to the product.' : undefined,
  )
  const dragging = useFileDrop(imported.onFiles, product !== undefined)

  const exists = model?.entities.some((entity) => entity.id === selected) ?? false
  if (selected !== undefined && !exists) {
    setSelected(undefined)
  }

  // The new entity is selected when the model holds it, whether the outcome or the part arrives first.
  if (created !== undefined && model?.entities.some((entity) => entity.id === created)) {
    setSelected(created)
    setCreated(undefined)
    focusNew.current = true
  }

  const selectionKey = selected !== undefined && exists ? `${source}:${selected}` : ''
  const report = useRef(onSelection)
  report.current = onSelection

  useEffect(() => {
    report.current?.(selectionKey === '' ? [] : [selectionKey])
  }, [selectionKey])

  useEffect(
    () => () => {
      report.current?.([])
    },
    [],
  )

  // After the removal of the selected entity, the focus goes to the list.
  useLayoutEffect(() => {
    if (selected === undefined && focusInInspector.current) {
      focusInInspector.current = false
      wrapper.current?.querySelector('nav')?.focus()
    }
  }, [selected])

  // After the creation, the focus goes to the select `Component type` of the new entity.
  useLayoutEffect(() => {
    if (focusNew.current && selected !== undefined) {
      focusNew.current = false
      wrapper.current?.querySelector<HTMLElement>('[data-add-component] [role="combobox"]')?.focus()
    }
  }, [selected])

  if (!product || !model) {
    return null
  }

  const track = (event: FocusEvent<HTMLDivElement>, entering: boolean) => {
    const target = event.target as HTMLElement
    if (entering) {
      focusInInspector.current = !target.closest('nav, [data-assets]')
    } else if (target.isConnected && !event.relatedTarget) {
      focusInInspector.current = false
    }
  }

  return (
    <div
      ref={wrapper}
      onFocus={(event) => {
        track(event, true)
      }}
      onBlur={(event) => {
        track(event, false)
      }}
    >
      <ProductPanel
        model={model}
        files={files}
        bytesUrl={bytesUrl}
        imports={imported.controls}
        scope={
          source === 'product' ?
            [{ store: 'product', model: product }]
          : [
              { store: 'store', model },
              { store: 'product', model: product },
            ]
        }
        holders={
          source === 'product' ?
            [{ store: 'product', model: product }, ...(workbench ? [{ store: 'store', model: workbench }] : [])]
          : [...(workbench ? [{ store: 'store', model: workbench }] : []), { store: 'product', model: product }]
        }
        source={source}
        onSource={(next) => {
          setSource(next)
          setSelected(undefined)
          setCreated(undefined)
        }}
        selected={exists ? selected : undefined}
        fault={fault && { entity: fault.entity, component: fault.component, text: faultText(fault) }}
        waiting={waiting}
        onSelect={setSelected}
        makeId={makeId}
        onCreated={setCreated}
        onOpenType={
          onOpenType &&
          ((component, type) => {
            onOpenType({ target: source, type, component })
          })
        }
        onChange={
          input &&
          (async (change) => {
            const outcome = await sendInput(input, { type: `${store}/${change.operation}`, payload: change.payload })
            return toChange(outcome, subjectOf(change.operation))
          })
        }
        onClear={
          input &&
          (async (change) => {
            const outcome = await sendInput(input, { type: `${store}/clear-field`, payload: change })
            return toChange(outcome)
          })
        }
      />
      {dragging && <DropOverlay />}
    </div>
  )
}
