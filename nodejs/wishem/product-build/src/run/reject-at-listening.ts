// Test preload: an error of our own code starts right after the construct process sends `listening`.
const send = process.send?.bind(process)

if (send !== undefined) {
  process.send = ((message: unknown, ...rest: unknown[]) => {
    const result = (send as (...args: unknown[]) => boolean)(message, ...rest)
    if ((message as { type?: unknown }).type === 'listening') {
      setImmediate(() => {
        void Promise.reject(new Error('own boom'))
      })
    }
    return result
  }) as typeof process.send
}
