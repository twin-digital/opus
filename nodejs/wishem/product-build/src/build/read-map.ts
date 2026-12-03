// Test preload: reports `construct.mjs.map` of the build folder (the working directory) as a failed load, then ends.
import { readFileSync } from 'node:fs'

const map = JSON.parse(readFileSync('construct.mjs.map', 'utf8')) as { sources: string[]; sourcesContent?: unknown }
const text = `map ${JSON.stringify({ content: 'sourcesContent' in map, sources: map.sources.length > 0 })}`

process.send?.({ type: 'load-failed', text, stack: '' }, () => process.exit(0))
await new Promise<never>(() => undefined)
