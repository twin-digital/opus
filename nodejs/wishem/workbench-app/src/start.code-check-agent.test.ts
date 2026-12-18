// @vitest-environment node
// Step 3 of the test guide of the change 1642: a script of the agent repairs a row of the code check, and a held first check shows the running row.
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentInputs, createCodeChecker, newWishId, type CodeChecker, type WishEntry } from '@thrashplay/wishem-agent'
import type { AgentPart } from '@thrashplay/wishem-agent'
import { createScriptedAdapter } from '@thrashplay/wishem-agent/adapters/scripted'
import {
  makeGuideFolders,
  read,
  removeGuideFolders,
  save,
  startGuide,
  untilNoProcess,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

// Expected: the first pass 6 s, the check after the write 3 s. Each limit is 3 times or more, less than the timeout.
const ROW_MS = 20_000
const IDLE_MS = 30_000
const WISH_MS = 15_000
const TEST_MS = 90_000
const RUNS_TEXT = 'The code check of the scripts and the views runs.'

interface Row {
  file?: string
  message: string
}

describe('a script of the agent repairs a row of the code check', () => {
  let folders: GuideFolders
  let guide: Guide | undefined
  let real: CodeChecker | undefined

  beforeEach(() => {
    folders = makeGuideFolders()
  })

  afterEach(async () => {
    try {
      await guide?.close()
      await real?.close()
    } finally {
      guide = undefined
      real = undefined
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  })

  it(
    'removes the row of Color.ts after the write of the script, with one new check of Color',
    { timeout: TEST_MS },
    async () => {
      const colorTs = join(folders.scripts, 'Color.ts')
      const good = read(colorTs)
      const broken = good
        .split('\n')
        .map((line) => (line.includes("'time/advance'") ? "  'time/advance': () => ({ color: 7 })," : line))
        .join('\n')
      expect(broken).not.toBe(good)
      save(colorTs, broken)

      const checker = createCodeChecker()
      real = checker
      const names: string[] = []
      const wrapper: CodeChecker = {
        checkCode: (kind, name, ...rest) => {
          names.push(name)
          return checker.checkCode(kind, name, ...rest)
        },
        resolvePackage: (files, specifiers) => checker.resolvePackage(files, specifiers),
        close: () => checker.close(),
      }
      guide = await startGuide(folders, {
        codeCheck: { checker: wrapper },
        agent: createScriptedAdapter({
          calls: [{ tool: 'writeScript', arguments: { target: 'product', name: 'Color', code: good } }],
          reply: 'The script Color is correct.',
        }),
      })
      const client = await guide.connect(guide.pageLink, 'guide')
      const rows = (): Row[] | undefined => (client.output.read().problems as { check?: Row[] } | undefined)?.check
      const holds = (file: string) => (rows() ?? []).some((row) => row.file === file)
      await guide.until(
        () => holds('Color.ts') && !(rows() ?? []).some((row) => row.message === RUNS_TEXT),
        'the row of Color.ts after the first pass',
        ROW_MS,
      )
      const before = names.filter((name) => name === 'Color').length

      const wish = newWishId()
      const sent = await client.input.submit(agentInputs.wish({ wish, text: 'repair the color script' }))
      expect(sent).toMatchObject({ ok: true })
      await guide.until(
        () =>
          (client.output.read().agent as AgentPart).wishes.find((entry: WishEntry) => entry.wish === wish)?.status ===
          'done',
        'the end of the wish',
        WISH_MS,
      )
      await guide.until(() => !holds('Color.ts'), 'no row of Color.ts', IDLE_MS)
      expect(read(colorTs)).toBe(good)
      expect(names.filter((name) => name === 'Color').length).toBe(before + 1)
    },
  )

  it(
    'shows the running row while the first check is held, and no key check after it',
    { timeout: TEST_MS },
    async () => {
      const checker = createCodeChecker()
      real = checker
      let release: () => void = () => undefined
      const held = new Promise<void>((resolve) => {
        release = resolve
      })
      let first = true
      const wrapper: CodeChecker = {
        checkCode: async (kind, name, ...rest) => {
          if (first) {
            first = false
            await held
          }
          return checker.checkCode(kind, name, ...rest)
        },
        resolvePackage: (files, specifiers) => checker.resolvePackage(files, specifiers),
        close: () => checker.close(),
      }
      guide = await startGuide(folders, { codeCheck: { checker: wrapper } })
      const client = await guide.connect(guide.pageLink, 'guide')
      const rows = (): Row[] | undefined => (client.output.read().problems as { check?: Row[] } | undefined)?.check
      try {
        await guide.until(() => rows() !== undefined, 'the running row', ROW_MS)
        expect(rows()).toEqual([{ severity: 'message', source: 'script', message: RUNS_TEXT }])
      } finally {
        release()
      }
      await guide.until(() => rows() === undefined, 'no key check after the first pass', IDLE_MS)
    },
  )
})
