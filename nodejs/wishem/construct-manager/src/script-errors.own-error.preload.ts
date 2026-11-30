// Test preload: an error of our own code starts when the process registers a handler of `uncaughtException`.
process.on('newListener', (event) => {
  if (event === 'uncaughtException') {
    setImmediate(() => {
      void Promise.reject(new Error('own boom'))
    })
  }
})
