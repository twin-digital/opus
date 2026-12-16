import type { TaskContext } from '@thrashplay/wishem-scripts'

// The mark of a task: a copy of this folder cannot import a value of a package.
const task = <H>(handler: H): H =>
  Object.assign(handler as object, { [Symbol.for('wishem.task')]: { timeLimit: 20 } }) as H

export default {
  // Tells if the context has a model.
  ask: task((_props: unknown, context: TaskContext) => ({
    system: 'model' in context ? 'has model' : 'no model',
  })),
}
