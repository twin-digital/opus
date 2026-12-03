// @vitest-environment node
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { COUNT_FIELD, COUNTER_TYPE } from '@thrashplay/wishem-sample-product'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkProductScripts } from './node.js'
import { makeLayout } from './script-packages-support.js'

const SIDECAR = JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } })
// Measured: a check takes under 2 s. The limit is at least 3 times that time.
const CHECK_MS = 15_000

describe('checkProductScripts with product packages', () => {
  let root = ''
  let scripts = ''

  const write = async (code: string) => {
    await writeFile(join(scripts, 'Count.script.json'), SIDECAR)
    await writeFile(join(scripts, 'Count.ts'), code)
  }

  beforeAll(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-check-packages-')))
    await makeLayout(root, [{ name: 'thrower', side: 'product', code: "throw new Error('needs a browser window')\n" }])
    scripts = join(root, 'product', 'scripts')
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('gives the folder of a package that throws when it loads', { timeout: CHECK_MS * 2 }, async () => {
    await write("import 'thrower'\nexport default {}\n")

    const result = await checkProductScripts(scripts, { answerMs: CHECK_MS })

    expect(result).toMatchObject({ ok: false, reason: 'scripts' })
    expect(result.ok ? undefined : result.message).toContain('needs a browser window')
    expect(result.ok ? undefined : await realpath(result.packageFolder ?? '')).toBe(
      await realpath(join(root, 'node_modules', '.pnpm', 'thrower@1.0.0', 'node_modules', 'thrower')),
    )
  })

  it('gives no folder for a script that throws when it loads', { timeout: CHECK_MS * 2 }, async () => {
    await write("throw new Error('boom')\n")

    const result = await checkProductScripts(scripts, { answerMs: CHECK_MS })

    expect(result).toMatchObject({ ok: false, reason: 'scripts' })
    expect(result).not.toHaveProperty('packageFolder')
  })
})
