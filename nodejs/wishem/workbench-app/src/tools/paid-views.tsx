import type { Id, Model } from '@thrashplay/wishem-core'
import type { PortReader, ViewProps, ViewTable, ViewTools } from '@thrashplay/wishem-renderer-react'
import { createElement, useCallback, useMemo, useRef, type ComponentType } from 'react'
import { paidSend } from './paid-send.js'
import { stageTypesOfParts } from './use-pipeline.js'
import { viewClick, type ViewClick } from './view-click.js'

/**
 * True when the script of the component has a secret, and also for a component that the workbench model does not have.
 */
const secretOf =
  (port: PortReader) =>
  (component: Id): boolean => {
    const { store, code } = port.read() as { store?: Model; code?: Readonly<Record<string, string>> }
    const found = store?.entities.flatMap((entity) => entity.components).find(({ id }) => id === component)
    return (
      found === undefined ||
      stageTypesOfParts(code, store?.definitions).some(
        ({ componentType, cost }) => cost && componentType === found.type,
      )
    )
  }

const paidView = (View: ComponentType<ViewProps>, hasSecret: (component: Id) => boolean): ComponentType<ViewProps> => {
  const PaidView = (props: ViewProps) => {
    const { wishem } = props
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
          wishem,
          anchor.current?.closest('[data-wishem-component]')?.getAttribute('data-wishem-component') ?? '',
          hasSecret,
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

type Wrapped = WeakMap<ComponentType<ViewProps>, ComponentType<ViewProps>>

const wrappers = new WeakMap<PortReader, Wrapped>()

/**
 * The table with the money check around the tools of each view: an `update/send` for a component whose script has a
 * secret goes out only from a trusted click inside the element of the view.
 */
export const paidViews = (table: ViewTable, port: PortReader): ViewTable => {
  const hasSecret = secretOf(port)
  const known: Wrapped = wrappers.get(port) ?? new WeakMap()
  wrappers.set(port, known)
  return new Map(
    [...table].map(([id, entry]) => {
      // The same wrapper for the same view: React keeps the state of a view when the table changes.
      const view = known.get(entry.view) ?? paidView(entry.view, hasSecret)
      known.set(entry.view, view)
      return [id, { ...entry, view }]
    }),
  )
}
