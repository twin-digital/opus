// @vitest-environment node
// The answer and the last turns of a wish with the Claude adapter and the fake command (#877, Task 6): the workbench
// with a product, real files, real processes, and a client of the link. The page is not part of this test.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentInputs, lastTurns, newWishId, type AgentPart } from '@thrashplay/wishem-agent'
import { pidEnded } from '@thrashplay/wishem-agent/test-support'
import {
  drive,
  makeGuideFolders,
  removeGuideFolders,
  startGuide,
  untilNoProcess,
  type Client,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'
import { copyFakeScript, FAKE_COMMAND } from '../tests/start-fake.js'

const WAIT_MS = 15_000
const TEST_MS = 400_000
const FAKES = join(import.meta.dirname, '..', '..', 'agent', 'tests', 'fake')
const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const WISH_TEXT = 'make the color fill flicker'
const HTML_REPLY =
  '<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>'

describe('the wish box with the Claude adapter and the fake command', () => {
  let folders: GuideFolders
  let scratch: string
  const guides: Guide[] = []
  const savedFake = process.env.WISHEM_FAKE_CLAUDE

  beforeEach(() => {
    folders = makeGuideFolders()
    scratch = mkdtempSync(join(tmpdir(), 'wishem-wish-box-guide-'))
  })

  afterEach(async () => {
    if (savedFake === undefined) {
      delete process.env.WISHEM_FAKE_CLAUDE
    } else {
      process.env.WISHEM_FAKE_CLAUDE = savedFake
    }
    try {
      for (const guide of guides.splice(0).reverse()) {
        await guide.close()
      }
    } finally {
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      rmSync(scratch, { recursive: true, force: true })
      expect(left).toEqual([])
    }
  })

  const partOf = (client: Client) => client.output.read().agent as AgentPart
  const entryOf = (client: Client, wish: string) => partOf(client).wishes.find((entry) => entry.wish === wish)
  const recordOf = (record: string) =>
    JSON.parse(readFileSync(record, 'utf8')) as { pid: number; stdin?: string; calls: { tool: string }[] }

  it(
    'wish 1 keeps the answer and the reply text with each character, wish 2 carries the last turns',
    { timeout: TEST_MS },
    async () => {
      const copy = copyFakeScript(join(FAKES, 'reply.json'), scratch)
      process.env.WISHEM_FAKE_CLAUDE = copy.script
      const guide = await startGuide(folders, { claudeCommand: FAKE_COMMAND })
      guides.push(guide)
      const driven = await drive(guide)
      const untilDone = (wish: string) =>
        guide.until(() => entryOf(driven.workbench, wish)?.status === 'done', `the status done of ${wish}`, WAIT_MS)

      const W1 = newWishId()
      expect(
        await driven.workbench.input.submit(
          agentInputs.wish({ wish: W1, text: WISH_TEXT, place: { kind: 'wish-box' } }),
        ),
      ).toMatchObject({ ok: true })
      await untilDone(W1)
      expect(entryOf(driven.workbench, W1)).toMatchObject({
        status: 'done',
        reply: HTML_REPLY,
        answer: {
          text: 'The color fill flickers.',
          changes: [{ target: 'product', text: 'Color flickers.' }],
          assumptions: ['Two times a second.'],
        },
      })
      const first = recordOf(copy.record)
      expect(first.calls.map((call) => call.tool)).toEqual(['setField', 'reply'])
      expect(pidEnded(first.pid)).toBe(true)

      const turns = lastTurns(partOf(driven.workbench))
      expect(turns).toHaveLength(1)
      const W2 = newWishId()
      const selection = `product:${COLOR_COMPONENT}`
      expect(
        await driven.workbench.input.submit(
          agentInputs.wish({ wish: W2, text: 'slower', place: { kind: 'wish-box' }, selection: [selection], turns }),
        ),
      ).toMatchObject({ ok: true })
      await untilDone(W2)
      const second = recordOf(copy.record)
      expect(second.pid).not.toBe(first.pid)
      expect(pidEnded(second.pid)).toBe(true)
      const lines = (second.stdin ?? '').split('\n')
      expect(lines).toContain('The last turns:')
      expect(lines).toContain(`- Wish: ${WISH_TEXT}`)
      expect(lines).toContain('    [game] Color flickers.')
      expect(lines).toContain('  Reply: The color fill flickers.')
      expect(lines).toContain('    Assumptions: Two times a second.')
      expect(second.stdin ?? '').not.toContain('<img')
      expect(lines).toContain(`The selection: ${selection}.`)
      expect(lines).toContain('The place of the wish: the wish box.')
      await guide.close()
      guides.pop()
      expect(await untilNoProcess(folders.root)).toEqual([])
    },
  )
})
