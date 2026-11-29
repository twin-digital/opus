import { defineConfig } from 'vitest/config'

// Vite loads `eventsource`, whose `source` condition points to TypeScript that Node.js refuses.
export default defineConfig({
  test: {
    server: { deps: { inline: [/node_modules\/@modelcontextprotocol\/client\//, /node_modules\/eventsource\//] } },
  },
})
