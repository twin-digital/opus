// Test preload: holds the `listening` message of the construct process and sends it just before the process exits.
const send = process.send?.bind(process) as ((...args: unknown[]) => boolean) | undefined
const exit = process.exit.bind(process)
let held: unknown

if (send !== undefined) {
  process.send = ((message: unknown, ...rest: unknown[]) => {
    if ((message as { type?: unknown }).type === 'listening') {
      held = message
      console.log('wishem-test: held listening')
      return true
    }
    return send(message, ...rest)
  }) as typeof process.send
  process.exit = (code?: number) => {
    if (held === undefined) {
      return exit(code)
    }
    const message = held
    held = undefined
    send(message, () => {
      exit(code)
    })
    return undefined as never
  }
}
