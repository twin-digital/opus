import { readFile } from 'node:fs/promises'
import * as client from '@modelcontextprotocol/client'
import * as core from '@thrashplay/wishem-core'
import * as hub from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import * as agent from './index.js'

const modules: Record<string, unknown> = {
  '@modelcontextprotocol/client': client,
  '@thrashplay/wishem-core': core,
  '@thrashplay/wishem-hub': hub,
  '@thrashplay/wishem-agent': agent,
}

const README = new URL('../README.md', import.meta.url)

/**
 * Turns each `import { a, b } from 'x'` into a read of the module `x` of the test.
 */
const toFunctionBody = (code: string): string =>
  code.replace(
    /^import \{([^}]*)\} from '([^']+)'$/gm,
    (_match, names: string, specifier: string) => `const {${names}} = modules[${JSON.stringify(specifier)}]`,
  )

describe('the example of the README', () => {
  it('runs, calls guide, and closes', async () => {
    const text = await readFile(README, 'utf8')
    const code = /```ts\n([\s\S]*?)\n```/.exec(text)?.[1]
    expect(code).toBeDefined()
    for (const specifier of [...(code ?? '').matchAll(/from '([^']+)'/g)].map((match) => match[1])) {
      expect(modules).toHaveProperty(specifier)
    }

    const lines: unknown[] = []
    const AsyncFunction = async function () {
      await Promise.resolve()
    }.constructor as new (
      ...args: string[]
    ) => (modules: Record<string, unknown>, console: { log: (...args: unknown[]) => void }) => Promise<void>
    const run = new AsyncFunction('modules', 'console', toFunctionBody(code ?? ''))
    await run(modules, {
      log: (...args) => {
        lines.push(...args)
      },
    })

    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      topics: expect.arrayContaining([expect.objectContaining({ name: 'model-contract' })]),
    })
  }, 30_000)
})
