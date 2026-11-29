// Runs a command (the test runner) with the pinned Playwright browser.
// Usage: node browser-server.ts <command> [args...]
import { dirname } from 'node:path'
import { runBrowserServer } from '@thrashplay/wishem-browser-server/browser-server'

await runBrowserServer({ packageDir: dirname(import.meta.dirname) })
