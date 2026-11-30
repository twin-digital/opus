// Test preload: holds construct.mjs before its own code runs, so no signal listener exists. A signal ends the process.
setInterval(() => undefined, 1_000_000)
await new Promise<never>(() => undefined)
