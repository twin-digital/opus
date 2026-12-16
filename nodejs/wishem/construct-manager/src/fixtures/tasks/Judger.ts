import type { TaskContext } from '@thrashplay/wishem-scripts'

type Props = Readonly<Record<string, string>>

// The mark of a task: a copy of this folder cannot import a value of a package.
const task = <H>(handler: H): H =>
  Object.assign(handler as object, { [Symbol.for('wishem.task')]: { timeLimit: 20 } }) as H

const IMAGE = new Uint8Array([1, 2, 3])

export default {
  // Asks with one image and gives the text, the tokens, and the mark of the criteria.
  ask: task(async (props: Props, { model }: TaskContext) => {
    const answer = await model?.ask({ model: 'fake-model', system: props.system ?? '', text: 'hello', images: [IMAGE] })
    return { system: `${answer?.text ?? 'no model'}|${String(answer?.tokens)}|${model?.criteriaMark ?? ''}` }
  }),
  // Gives the name and the text of the error of the ask.
  fail: task(async (props: Props, { model }: TaskContext) => {
    try {
      await model?.ask({ model: 'fake-model', system: props.system ?? '', text: 'hello', images: [] })
    } catch (error) {
      return { system: `${(error as Error).name}: ${(error as Error).message}` }
    }
    return { system: 'no error' }
  }),
}
