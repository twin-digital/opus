// Runs `<command> [args...]` (the test runner, or the frame cases) with the pinned Playwright browser.
import { dirname } from 'node:path'
import { runBrowserServer } from '@thrashplay/wishem-browser-server/browser-server'

await runBrowserServer({ packageDir: dirname(import.meta.dirname) })
