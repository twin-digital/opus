// Test preload: holds construct.mjs before its own code runs, so no signal listener exists. A signal ends the process.
await new Promise<never>(() => undefined)
