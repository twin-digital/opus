// Test preload: the construct process ends with exit code 5 right after it sends `listening`.
const send = process.send?.bind(process)

if (send !== undefined) {
  process.send = ((message: unknown, ...rest: unknown[]) => {
    const result = (send as (...args: unknown[]) => boolean)(message, ...rest)
    if ((message as { type?: unknown }).type === 'listening') {
      process.exit(5)
    }
    return result
  }) as typeof process.send
}
