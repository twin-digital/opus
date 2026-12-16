import type { Id, Model } from '@thrashplay/wishem-core'
import type { CollectedView, PortReader, ViewProps, ViewTable, ViewTools } from '@thrashplay/wishem-renderer-react'
import { createContext, createElement, use, useCallback, useInsertionEffect, useMemo, useRef } from 'react'
import type { ComponentType } from 'react'
import { paidSend } from './paid-send.js'
import { stageTypesOfParts } from './use-pipeline.js'
import { viewClick, type ViewClick } from './view-click.js'

/**
 * The port that the money check of each view reads.
 */
export const PaidPortContext = createContext<PortReader | undefined>(undefined)

/**
 * True when the script of the component has a secret, and also for a component that the workbench model does not have.
 */
const hasSecret = (port: PortReader | undefined, component: Id): boolean => {
  const { store, code } = (port?.read() ?? {}) as { store?: Model; code?: Readonly<Record<string, string>> }
  const found = store?.entities.flatMap((entity) => entity.components).find(({ id }) => id === component)
  return (
    found === undefined ||
    stageTypesOfParts(code, store?.definitions).some(({ componentType, cost }) => cost && componentType === found.type)
  )
}

const paidView = (View: ComponentType<ViewProps>): ComponentType<ViewProps> => {
  const PaidView = (props: ViewProps) => {
    const { wishem } = props
    const port = use(PaidPortContext)
    // A view can keep its tools, so `send` and `submit` read the tools and the port of the last draw.
    const latest = useRef({ wishem, port })
    useInsertionEffect(() => {
      latest.current = { wishem, port }
    }, [wishem, port])
    // The hidden element is before the view, so its ref is set before the first effect of the view.
    const anchor = useRef<HTMLSpanElement | null>(null)
    const click = useRef<ViewClick | undefined>(undefined)
    const attach = useCallback((node: HTMLSpanElement | null) => {
      const element = node?.parentElement
      if (!element) {
        return
      }
      anchor.current = node
      const created = viewClick(element)
      click.current = created
      return () => {
        created.dispose()
        anchor.current = null
        click.current = undefined
      }
    }, [])
    const tools = useMemo((): ViewTools => {
      const checked = () =>
        paidSend(
          latest.current.wishem,
          anchor.current?.closest('[data-wishem-component]')?.getAttribute('data-wishem-component') ?? '',
          (component) => hasSecret(latest.current.port, component),
          () => click.current?.isActive() === true,
        )
      return {
        ...wishem,
        send: (name, values) => checked().send(name, values),
        submit: (input) => checked().submit(input),
      }
    }, [wishem])
    return (
      <>
        <span ref={attach} hidden />
        {createElement(View, Object.assign({}, props, { wishem: tools }))}
      </>
    )
  }
  return PaidView
}

const wrapped = new WeakMap<CollectedView, CollectedView>()

/**
 * The table with the money check around the tools of each view: an `update/send` for a component whose script has a
 * secret goes out only from a trusted click inside the element of the view. The check reads `PaidPortContext`.
 */
export const paidViews = (table: ViewTable): ViewTable =>
  new Map(
    [...table].map(([id, entry]) => {
      // The same entry for the same entry: React keeps the state of a view when the table or the port changes.
      const known = wrapped.get(entry) ?? { ...entry, view: paidView(entry.view) }
      wrapped.set(entry, known)
      return [id, known]
    }),
  )
