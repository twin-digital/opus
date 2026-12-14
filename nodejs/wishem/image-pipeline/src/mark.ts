import type { Component } from '@thrashplay/wishem-core'
import { stageMark, type PropValue } from '@thrashplay/wishem-scripts'
import type { StageType } from './stage-types.js'

/**
 * The source hash of the values of the props of a stage, by prop name. Each prop name of the sidecar is a key of the
 * hash, also when the values do not hold it.
 */
export const propsMark = (values: Readonly<Record<string, PropValue>>, { stage, props, code }: StageType): string =>
  stageMark(Object.fromEntries(Object.keys(props).map((name) => [name, values[name]])), stage.state, code)

/**
 * The source hash of a stage component, with `stageMark` of `@thrashplay/wishem-scripts`.
 */
export const componentMark = (component: Component, type: StageType): string =>
  propsMark(
    Object.fromEntries(Object.entries(type.props).map(([name, field]) => [name, component.fields[field]])),
    type,
  )
