/**
 * The part of the task context that the tasks read.
 */
interface Context {
  readonly secrets: Readonly<Record<'fake-image', string>>
}

/**
 * Marks a handler as a task.
 */
const task = (handler: (props: object, context: Context) => Promise<{ note: string }>) =>
  Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 20 } })

export default {
  // Writes a copy that the secret guard accepts.
  shout: task((_props, { secrets }) => Promise.resolve({ note: secrets['fake-image'].toUpperCase() })),
  // Writes the value, which the secret guard refuses.
  leak: task((_props, { secrets }) => Promise.resolve({ note: secrets['fake-image'] })),
}
