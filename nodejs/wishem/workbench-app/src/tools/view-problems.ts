import { PROBLEM_LIMITS, type Model, type ProductProblem } from '@thrashplay/wishem-core'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import type { ViewFailure, ViewFailures } from '../view-failures.js'
import type { PagePort } from './page-port.js'
import type { ProductViews } from './product-views.js'

export interface ViewProblemInput {
  productViews: ProductViews | undefined
  failures: readonly ViewFailure[]
  product: Model | undefined
  /**
   * The origin of the page, for example `http://localhost:5173`.
   */
  origin: string
}

const cut = (text: string): string =>
  text.length > PROBLEM_LIMITS.message ? `${text.slice(0, PROBLEM_LIMITS.message - 1)}…` : text

const baseName = (file: string): string => file.replace(/\.(?:view\.json|tsx)$/, '')

/**
 * The rows of the page for the product views: the rows of the loader, a component type that does not exist (D7), and
 * the views that fail now. No text of a row holds the folder of the product views.
 */
export const viewProblemRows = ({ productViews, failures, product, origin }: ViewProblemInput): ProductProblem[] => {
  const prefix = productViews?.prefix
  const clean = (text: string): string =>
    prefix === undefined || prefix === '' ? text : text.split(`${origin}${prefix}`).join('').split(prefix).join('')
  const labelOf = (componentType: string | undefined): string | undefined =>
    componentType === undefined ? undefined : product?.definitions.find((item) => item.id === componentType)?.label
  const thingOf = (view: string, componentType: string | undefined, base: string) => {
    const type = labelOf(componentType)
    return {
      kind: 'view' as const,
      view,
      ...(componentType === undefined ? {} : { componentType }),
      label: cut(`${base}${type === undefined ? '' : ` · ${type}`}`),
    }
  }
  const finish = (problem: ProductProblem): ProductProblem => ({
    ...problem,
    message: cut(clean(problem.message)),
    ...(problem.file === undefined ? {} : { file: clean(problem.file) }),
    ...(problem.thing?.kind === 'view' ?
      {
        thing: thingOf(
          clean(problem.thing.view),
          problem.thing.componentType,
          clean(problem.thing.label).replace(/ · .*$/, ''),
        ),
      }
    : {}),
  })

  const result = (productViews?.problems ?? []).map(finish)
  if (product !== undefined) {
    for (const entry of productViews?.views.values() ?? []) {
      if (!product.definitions.some((item) => item.id === entry.componentType)) {
        const viewFile = `${baseName(entry.sidecar)}.tsx`
        result.push(
          finish({
            severity: 'error',
            source: 'view',
            file: entry.sidecar,
            message: `The sidecar ${entry.sidecar} names the component type ${entry.componentType}, which does not exist.`,
            thing: {
              kind: 'view',
              view: viewFile,
              componentType: entry.componentType,
              label: `View ${baseName(viewFile)}`,
            },
          }),
        )
      }
    }
  }
  for (const failure of failures) {
    result.push(
      finish({
        severity: 'error',
        source: 'view',
        file: failure.file,
        message: failure.message,
        thing: {
          kind: 'view',
          view: failure.file,
          componentType: failure.componentType,
          label: `View ${baseName(failure.file)}`,
        },
      }),
    )
  }
  return result
}

const NO_FAILURES: readonly ViewFailure[] = []
const noop = () => () => undefined

/**
 * The page list of the product views. It changes by identity only when a source changes.
 */
export const useViewProblems = (
  port: PagePort | undefined,
  productViews: ProductViews | undefined,
  failures: ViewFailures | undefined,
): readonly ProductProblem[] => {
  const subscribePort = useCallback((listener: () => void) => (port ? port.subscribe(listener) : noop()), [port])
  const readProduct = useCallback(() => port?.read().product as Model | undefined, [port])
  const product = useSyncExternalStore(subscribePort, readProduct)
  const subscribeFailures = useCallback(
    (listener: () => void) => (failures ? failures.subscribe(listener) : noop()),
    [failures],
  )
  const readFailures = useCallback(() => failures?.current() ?? NO_FAILURES, [failures])
  const current = useSyncExternalStore(subscribeFailures, readFailures)
  return useMemo(
    () => viewProblemRows({ productViews, failures: current, product, origin: window.location.origin }),
    [productViews, current, product],
  )
}
