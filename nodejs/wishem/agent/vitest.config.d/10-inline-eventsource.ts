import { defineConfig } from 'vitest/config'

// The worker runs Node.js with the `source` condition. `eventsource` (a dependency of the MCP client) has a
// `source` condition that points to TypeScript, which Node.js refuses in `node_modules`. Vite loads both.
export default defineConfig({
  test: {
    server: { deps: { inline: [/node_modules\/@modelcontextprotocol\/client\//, /node_modules\/eventsource\//] } },
  },
})
