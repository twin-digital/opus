import type { Id } from '@thrashplay/wishem-core'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { SEND_INPUT, type SendPayload } from '@thrashplay/wishem-scripts'

const REFUSAL = 'A run that costs money starts only from a click.'

/**
 * The tools of a view of `component`, with the money check: an `update/send` for a component whose script has a secret
 * goes out only during a user activation of the browser. Else `send` and `submit` send nothing and throw, so the view
 * shows its view error.
 */
export const paidSend = <Values extends object>(
  tools: ViewTools<Values>,
  component: Id,
  hasSecret: (component: Id) => boolean,
  isActive: () => boolean,
): ViewTools<Values> => {
  const check = (target: Id) => {
    if (hasSecret(target) && !isActive()) {
      throw new Error(REFUSAL)
    }
  }
  return {
    ...tools,
    send: (name, values) => {
      check(component)
      return tools.send(name, values)
    },
    submit: (input) => {
      const target =
        input.type === SEND_INPUT ? (input.payload as Partial<SendPayload> | undefined)?.component : undefined
      if (target !== undefined) {
        check(target)
      }
      return tools.submit(input)
    },
  }
}
