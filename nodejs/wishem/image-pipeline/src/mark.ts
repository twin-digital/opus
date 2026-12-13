import type { Component, PropMap } from '@thrashplay/wishem-core'
import { stageMark, type PropValue, type StageSidecar } from '@thrashplay/wishem-scripts'

/**
 * The mark of the values of the props of a stage, by prop name. Each prop name of the sidecar is a key of the mark,
 * also when the values do not hold it.
 */
export const propsMark = (values: Readonly<Record<string, PropValue>>, stage: StageSidecar, props: PropMap): string =>
  stageMark(Object.fromEntries(Object.keys(props).map((name) => [name, values[name]])), stage.state)

/**
 * The mark of a stage component, with `stageMark` of `@thrashplay/wishem-scripts`.
 */
export const componentMark = (component: Component, stage: StageSidecar, props: PropMap): string =>
  propsMark(
    Object.fromEntries(Object.entries(props).map(([name, field]) => [name, component.fields[field]])),
    stage,
    props,
  )
