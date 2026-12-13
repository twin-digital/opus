import { afterEach, describe, expect, it } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import type { AgentScript } from '../adapters/scripted.js'
import { addTryType, COUNT_TEN, startAgentFixture, TRY_VIEW, waitFor, within, WRITE_COUNT } from '../test-support.js'
import type { AgentFixture } from '../test-support.js'
import { agentInputs } from '../wishes/wish-list.js'

// The wish takes about 3 s.
const WAIT_MS = 30_000
const TEST_MS = 200_000
const HOOK_MS = 20_000

const ANSWER = {
  text: 'The count grows by 10 at each tick.',
  changes: [{ target: 'product', text: 'The count grows by 10.' }],
  assumptions: [],
}

const REPAIR: AgentScript = {
  calls: [
    { tool: 'writeView', arguments: TRY_VIEW },
    { tool: 'checkView', arguments: TRY_VIEW },
    { tool: 'removeView', arguments: { target: 'workbench', name: 'TryCompare' } },
    WRITE_COUNT,
    { tool: 'reply', arguments: ANSWER },
  ],
  reply: 'Repaired.',
}

let agent: AgentFixture | undefined

afterEach(async () => {
  try {
    await within(agent?.stop() ?? Promise.resolve(), HOOK_MS / 2)
  } finally {
    agent = undefined
  }
}, HOOK_MS)

describe('a repair wish with a try view of the workbench', () => {
  it(
    'keeps no try file in the state or in the answer, and one undo restores the script',
    async () => {
      const f = await within(startAgentFixture({ adapter: createScriptedAdapter(REPAIR) }), WAIT_MS)
      agent = f
      await within(addTryType(f.page), WAIT_MS)
      const file = (part: 'code' | 'product-code', path: string) => (f.hub.read()[part] as Record<string, string>)[path]
      const tryFiles = () => [file('code', 'views/TryCompare.tsx'), file('code', 'views/TryCompare.view.json')]
      const before = file('product-code', 'scripts/Count.ts')
      expect(before).toEqual(expect.any(String))
      expect(before).not.toBe(COUNT_TEN)

      const wish = await within(f.wish(), WAIT_MS)
      const entry = await within(f.ended(wish), WAIT_MS)
      // Three inputs: the write and the removal of the view, and the write of the script.
      expect(entry).toMatchObject({ status: 'done', changes: 3 })
      expect(file('product-code', 'scripts/Count.ts')).toBe(COUNT_TEN)
      expect(tryFiles()).toEqual([undefined, undefined])
      expect(entry.answer).toEqual(ANSWER)
      expect(JSON.stringify(entry.answer)).not.toContain('TryCompare')

      expect((await within(f.page.submit(agentInputs.undo({ wish })), WAIT_MS)).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(wish)?.undone === undefined ? undefined : true), WAIT_MS)
      expect(file('product-code', 'scripts/Count.ts')).toBe(before)
      expect(tryFiles()).toEqual([undefined, undefined])
    },
    TEST_MS,
  )
})
