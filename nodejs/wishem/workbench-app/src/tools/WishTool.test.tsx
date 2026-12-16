import {
  AGENT_ID,
  AGENT_RUNNER_ID,
  agentInputs,
  createWishList,
  lastTurns,
  type AgentPart,
  type WishReport,
  type WishStatus,
} from '@thrashplay/wishem-agent/wishes'
import { createStore } from '@thrashplay/wishem-core'
import { createHub, hubInputs, LinkClosedError, type Hub, type Port } from '@thrashplay/wishem-hub'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { WishTool } from './WishTool.js'

const WISH_FORM = /^wish-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const id = (n: number): string => `wish-3b9f1d2e-6a4c-4e7b-8d05-${n.toString(16).padStart(12, '0')}`
const COUNT_ITEM = 'product: scripts/Count.ts'
const NO_RECORD = 'The record no longer holds the start of the wish, so the wish cannot be undone.'

describe('WishTool', () => {
  const view = useRender()

  const setup = () => {
    const hub: Hub = createHub({ subsystems: [createStore(), createWishList()] })
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const page = hub.attach({ id: 'screen-input', kind: 'input' })
    const runner = hub.attach({ id: AGENT_RUNNER_ID, kind: 'input' })
    const other = hub.attach({ id: 'other-page', kind: 'input' })
    hub.start()
    return { hub, output, page, runner, other }
  }
  type Setup = ReturnType<typeof setup>

  const draw = (
    s: Setup,
    options: { selection?: readonly string[]; input?: InputPort | undefined; connected?: boolean } = {},
  ) => {
    const input = options.connected === false ? undefined : (options.input ?? s.page)
    view.draw(
      <WishTool
        port={{ read: s.output.read, subscribe: s.output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
        input={input}
        selection={options.selection ?? []}
      />,
    )
  }

  const flush = () =>
    act(async () => {
      await new Promise((done) => setTimeout(done, 0))
    })
  const part = (s: Setup) => s.hub.read()[AGENT_ID] as AgentPart
  const sent = (s: Setup, type: string) => s.hub.record().filter((entry) => entry.type === type)
  const text = () => view.container.textContent
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent.includes(name))
  const area = () => view.container.querySelector('textarea') as HTMLTextAreaElement
  const type = (value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area(), value)
      area().dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const enter = () =>
    act(async () => {
      area().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await new Promise((done) => setTimeout(done, 0))
    })
  const press = (name: string) =>
    act(async () => {
      button(name)?.click()
      await new Promise((done) => setTimeout(done, 0))
    })
  const submit = (port: Port, input: Parameters<Port['submit']>[0]) =>
    act(async () => {
      await port.submit(input)
    })
  const report = (s: Setup, wish: string, status: WishStatus, extra: Partial<WishReport> = {}) =>
    submit(s.runner, agentInputs.report({ kind: 'wish', wish, status, tools: [], changes: 0, ...extra }))
  /**
   * A wish of a different page that ends with `changes`.
   */
  const finished = async (s: Setup, n: number, changes: number, status: WishStatus = 'done') => {
    await submit(s.other, agentInputs.wish({ wish: id(n), text: `wish ${String(n)}` }))
    await report(s, id(n), status, { changes, reply: `reply ${String(n)}` })
  }
  const refuseUndo = (s: Setup, extra: { later?: string[]; laterSeqs?: number[]; problem?: string }) => {
    const undo = part(s).undo
    if (undo === undefined) {
      throw new Error('No undo.')
    }
    return submit(
      s.runner,
      agentInputs.report({
        kind: 'undo',
        seq: undo.seq,
        wish: undo.wish,
        includeLater: undo.includeLater,
        status: 'refused',
        ...extra,
      }),
    )
  }
  const doneUndo = async (s: Setup) => {
    const undo = part(s).undo
    if (undo === undefined) {
      throw new Error('No undo.')
    }
    const entry = part(s).wishes.find((candidate) => candidate.wish === undo.wish)
    await submit(
      s.runner,
      agentInputs.report({
        kind: 'undo',
        seq: undo.seq,
        wish: undo.wish,
        includeLater: undo.includeLater,
        status: 'done',
        ...(entry && {
          entry: {
            kind: 'wish',
            wish: entry.wish,
            status: entry.status,
            tools: [],
            changes: entry.changes,
            undone: undo.seq,
          },
        }),
      }),
    )
  }
  const gated = (s: Setup) => {
    let open: () => void = () => undefined
    const gate = new Promise<void>((done) => {
      open = done
    })
    const input: InputPort = {
      submit: async (message) => {
        await gate
        return s.page.submit(message)
      },
    }
    return { input, open }
  }
  const openCheck = async (s: Setup, extra: { later?: string[]; laterSeqs?: number[] } = {}) => {
    await finished(s, 1, 1)
    draw(s)
    await press('Undo last wish')
    await refuseUndo(s, { later: [COUNT_ITEM], laterSeqs: [9], ...extra })
  }

  describe('a send', () => {
    it('sends one agent/wish with a wish ID, the text, the place, the selection, and no turn', async () => {
      const s = setup()
      draw(s, { selection: ['product:e_1'] })
      type('make the color flicker')
      await enter()
      const wishes = sent(s, 'agent/wish')
      expect(wishes).toHaveLength(1)
      const payload = wishes[0]?.payload as { wish: string }
      expect(payload.wish).toMatch(WISH_FORM)
      expect(payload).toEqual({
        wish: payload.wish,
        text: 'make the color flicker',
        place: { kind: 'wish-box' },
        selection: ['product:e_1'],
        turns: [],
      })
      expect(wishes[0]?.source).toBe('screen-input')
      expect(part(s).wishes.map((entry) => entry.wish)).toEqual([payload.wish])
    })

    it('carries lastTurns of the part', async () => {
      const s = setup()
      await finished(s, 1, 0)
      draw(s)
      type('now slower')
      await enter()
      const payload = sent(s, 'agent/wish')[1]?.payload as { turns: unknown }
      expect(payload.turns).toEqual([{ wish: 'wish 1', reply: 'reply 1' }])
      expect(payload.turns).toEqual(lastTurns({ ...part(s), wishes: part(s).wishes.slice(0, 1) }))
    })

    it('shows `Not sent.` and the problem for a refusal, and keeps the text', async () => {
      const s = setup()
      draw(s)
      const long = 'x'.repeat(20001)
      type(long)
      await enter()
      expect(text()).toContain('Not sent. The text of a wish has more than 20000 characters.')
      expect(area().value).toBe(long)
      expect(button('Make a wish')).toBeDefined()
      expect(sent(s, 'agent/wish')).toHaveLength(0)
    })

    it('shows the outcome text when the link ends during the send', async () => {
      const s = setup()
      draw(s, {
        input: {
          submit: () => Promise.reject(new LinkClosedError()),
        },
      })
      type('a wish')
      await enter()
      expect(text()).toContain('Not sent. ')
      expect(area().value).toBe('a wish')
    })

    it('gives one agent/wish for two presses of Enter before the part shows the wish', async () => {
      const s = setup()
      const { input, open } = gated(s)
      draw(s, { input })
      type('one wish')
      await enter()
      expect(button('Stop')).toBeDefined()
      await enter()
      await act(async () => {
        open()
        await new Promise((done) => setTimeout(done, 0))
      })
      expect(sent(s, 'agent/wish')).toHaveLength(1)
      expect(text()).not.toContain('Not sent.')
    })

    it('unlocks the box with the refused text, and a later wish of a different page does not empty it', async () => {
      const s = setup()
      draw(s)
      type('x'.repeat(20001))
      await enter()
      expect(button('Stop')).toBeUndefined()
      await finished(s, 7, 0)
      expect(area().value).toBe('x'.repeat(20001))
    })

    it('disables the box with the reason `Not connected` and sends nothing without an input port', () => {
      const s = setup()
      draw(s, { connected: false })
      expect(area().disabled).toBe(true)
      expect(text()).toContain('Not connected')
    })

    it('empties the box at the end of the wish that it sent', async () => {
      const s = setup()
      draw(s)
      type('one wish')
      await enter()
      const wish = part(s).wishes[0]?.wish ?? ''
      await report(s, wish, 'done', { reply: 'ok' })
      expect(area().value).toBe('')
    })
  })

  describe('a rewind of the part', () => {
    it('is ready after the entry of a sent wish leaves the part', async () => {
      const s = setup()
      draw(s)
      const before = s.hub.seq
      type('a wish')
      await enter()
      const wish = part(s).wishes[0]?.wish ?? ''
      await report(s, wish, 'done', { reply: 'ok' })
      await submit(s.runner, hubInputs.rewind(before))
      expect(part(s).wishes).toHaveLength(0)
      expect(button('Stop')).toBeUndefined()
      expect(area().disabled).toBe(false)
    })
  })

  describe('the working state', () => {
    it('shows Stop and `Starting the agent.` from the part, and each tool name of each report', async () => {
      const s = setup()
      draw(s)
      type('a wish')
      await enter()
      const wish = part(s).wishes[0]?.wish ?? ''
      expect(text()).toContain('Starting the agent.')
      await report(s, wish, 'running', { tools: ['query'] })
      await report(s, wish, 'running', { tools: ['query', 'writeScript'], changes: 1 })
      const tools = Array.from(view.container.querySelectorAll('[aria-label="Tool calls"] li')).map(
        (li) => li.textContent,
      )
      expect(tools).toEqual(['query', 'writeScript'])
      expect(button('Stop')).toBeDefined()
    })

    it('shows the working state for a wish of a different page, and keeps the draft', async () => {
      const s = setup()
      draw(s)
      type('my draft')
      await submit(s.other, agentInputs.wish({ wish: id(1), text: 'other wish' }))
      expect(button('Stop')).toBeDefined()
      await report(s, id(1), 'done', { reply: 'ok' })
      expect(button('Stop')).toBeUndefined()
      expect(area().value).toBe('my draft')
    })

    it('sends agent/stop with the wish ID of the running wish', async () => {
      const s = setup()
      await submit(s.other, agentInputs.wish({ wish: id(2), text: 'other wish' }))
      draw(s)
      await press('Stop')
      const stops = sent(s, 'agent/stop')
      expect(stops).toHaveLength(1)
      expect(stops[0]?.payload).toEqual({ wish: id(2) })
      expect(part(s).wishes[0]?.status).toBe('stopping')
    })

    it('sends agent/stop with the wish ID of a send in flight', async () => {
      const s = setup()
      const { input, open } = gated(s)
      draw(s, { input })
      type('a wish')
      await enter()
      await press('Stop')
      await act(async () => {
        open()
        await new Promise((done) => setTimeout(done, 0))
      })
      const wish = (sent(s, 'agent/wish')[0]?.payload as { wish: string }).wish
      expect(sent(s, 'agent/stop').map((entry) => entry.payload)).toEqual([{ wish }])
    })

    it('shows the problem of a failed report', async () => {
      const s = setup()
      draw(s)
      type('a wish')
      await enter()
      const wish = part(s).wishes[0]?.wish ?? ''
      await report(s, wish, 'failed', {
        problem: { code: 'not-installed', message: 'The Claude command is not installed.' },
      })
      expect(text()).toContain('The wish failed')
      expect(text()).toContain('The Claude command is not installed.')
    })

    it('shows nothing for a refused stop', async () => {
      const s = setup()
      await submit(s.other, agentInputs.wish({ wish: id(2), text: 'other wish' }))
      draw(s)
      const spy = vi.spyOn(s.page, 'submit')
      await report(s, id(2), 'done', { reply: 'ok' })
      expect(spy).not.toHaveBeenCalled()
      expect(text()).not.toContain('Not')
    })
  })

  describe('the text of the turns', () => {
    it('shows the reply with HTML as text and makes no element from it', async () => {
      const s = setup()
      draw(s)
      const html =
        '<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>'
      await submit(s.other, agentInputs.wish({ wish: id(1), text: html }))
      await report(s, id(1), 'done', { reply: html, changes: 1 })
      expect(text()).toContain('<img src=x onerror="window.injected=1"><script>window.injected=2</script>')
      const dock = view.container.querySelector('aside') as HTMLElement
      expect(dock.querySelector('img, script, a, b')).toBeNull()
      expect((window as { injected?: number }).injected).toBeUndefined()
    })

    it('shows the reply with Markdown as formatted text', async () => {
      const s = setup()
      draw(s)
      const markdown = 'Changes:\n\n- **Board** view with `board`'
      await submit(s.other, agentInputs.wish({ wish: id(1), text: 'a wish' }))
      await report(s, id(1), 'done', { reply: markdown, changes: 1 })
      const dock = view.container.querySelector('aside') as HTMLElement
      expect(dock.querySelector('li > strong')?.textContent).toBe('Board')
      expect(dock.querySelector('li > code')?.textContent).toBe('board')
      expect(text()).not.toContain('**')
    })
  })

  describe('the narrow dock', () => {
    const minLines = () =>
      view.container
        .querySelector<HTMLElement>('[role="group"][aria-label="Wish"]')
        ?.style.getPropertyValue('--min-lines')
    const stubMedia = (matches: boolean) => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: matches && query.includes('max-width'),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }))
    }

    it('gives the prompt box 1 line at a narrow width', () => {
      stubMedia(true)
      try {
        draw(setup())
        expect(minLines()).toBe('1')
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('gives the prompt box 2 lines at a wide width', () => {
      stubMedia(false)
      try {
        draw(setup())
        expect(minLines()).toBe('2')
      } finally {
        vi.unstubAllGlobals()
      }
    })
  })

  describe('the caps of the hub', () => {
    it('sends at most 6 turns with at most 2000 characters in each text', async () => {
      const s = setup()
      for (let n = 1; n <= 8; n++) {
        await submit(s.other, agentInputs.wish({ wish: id(n), text: 'w'.repeat(2500) }))
        await report(s, id(n), 'done', { reply: 'r'.repeat(2500) })
      }
      draw(s)
      type('the next wish')
      await enter()
      const wishes = sent(s, 'agent/wish')
      const payload = wishes.at(-1)?.payload as { turns: { wish: string; reply: string }[] }
      expect(payload.turns).toHaveLength(6)
      expect(payload.turns.every((turn) => turn.wish.length <= 2000 && turn.reply.length <= 2000)).toBe(true)
      expect(part(s).wishes).toHaveLength(9)
      expect(text()).not.toContain('Not sent.')
    })

    it('refuses a selected ID of more than 200 characters and shows the problem', async () => {
      const s = setup()
      draw(s, { selection: [`product:${'e'.repeat(200)}`] })
      type('a wish')
      await enter()
      expect(text()).toContain('Not sent. A selected ID has more than 200 characters.')
      expect(sent(s, 'agent/wish')).toHaveLength(0)
    })
  })

  describe('the refusal of a stale undo', () => {
    it('refuses an undo of a wish that is not the target, and no undo starts', async () => {
      const s = setup()
      await finished(s, 1, 1)
      await finished(s, 2, 1)
      draw(s)
      await submit(s.page, agentInputs.undo({ wish: id(1), includeLater: [9] }))
      expect(part(s).undo).toBeUndefined()
      expect(button('Undo last wish')).toBeDefined()
    })

    it('opens the check at the refusal of the undo of the last wish, with the wish ID of the refusal', async () => {
      const s = setup()
      await openCheck(s)
      await press('Undo all')
      expect(part(s).undo).toMatchObject({ wish: id(1), includeLater: [9], status: 'pending' })
    })
  })

  describe('Undo last wish', () => {
    it('is disabled with no wish that has a change, while a wish runs, and after the undo', async () => {
      const s = setup()
      draw(s)
      expect((button('Undo last wish') as HTMLButtonElement).disabled).toBe(true)
      await finished(s, 1, 0)
      expect((button('Undo last wish') as HTMLButtonElement).disabled).toBe(true)
      await finished(s, 2, 1)
      expect((button('Undo last wish') as HTMLButtonElement).disabled).toBe(false)
      await submit(s.other, agentInputs.wish({ wish: id(3), text: 'running' }))
      expect((button('Undo last wish') as HTMLButtonElement).disabled).toBe(true)
      await report(s, id(3), 'done', { changes: 0 })
      expect((button('Undo last wish') as HTMLButtonElement).disabled).toBe(false)
      await press('Undo last wish')
      expect(button('Undo last wish')?.getAttribute('aria-busy')).toBe('true')
      await doneUndo(s)
      expect((button('Undo last wish') as HTMLButtonElement).disabled).toBe(true)
      expect(text()).toContain('Undone')
    })

    it('sends agent/undo with the wish ID of the target and no includeLater', async () => {
      const s = setup()
      await finished(s, 1, 2)
      await finished(s, 2, 0)
      draw(s)
      await press('Undo last wish')
      const undos = sent(s, 'agent/undo')
      expect(undos).toHaveLength(1)
      expect(undos[0]?.payload).toEqual({ wish: id(1), includeLater: [] })
    })

    it('gives one agent/undo for two presses', async () => {
      const s = setup()
      await finished(s, 1, 1)
      const { input, open } = gated(s)
      draw(s, { input })
      act(() => {
        button('Undo last wish')?.click()
        button('Undo last wish')?.click()
      })
      await act(async () => {
        open()
        await new Promise((done) => setTimeout(done, 0))
      })
      expect(sent(s, 'agent/undo')).toHaveLength(1)
      expect(text()).not.toContain('Not undone.')
    })

    it('shows the loading state from the press until the part shows the result', async () => {
      const s = setup()
      await finished(s, 1, 1)
      draw(s)
      await press('Undo last wish')
      expect(part(s).undo?.status).toBe('pending')
      expect(button('Undo last wish')?.getAttribute('aria-busy')).toBe('true')
    })

    it('shows `Not undone.` and the problem for a refusal with no list', async () => {
      const s = setup()
      await finished(s, 1, 1)
      draw(s)
      await press('Undo last wish')
      await refuseUndo(s, { problem: NO_RECORD })
      expect(text()).toContain(`Not undone. ${NO_RECORD}`)
      expect(view.container.querySelector('[role="group"][aria-label="Later changes"]')).toBeNull()
      expect((button('Undo last wish') as HTMLButtonElement).disabled).toBe(false)
    })

    it('shows `Not undone.` when the hub refuses the input', async () => {
      const s = setup()
      await finished(s, 1, 1)
      draw(s)
      vi.spyOn(s.page, 'submit').mockResolvedValue({
        ok: false,
        reason: 'invalid',
        problems: [{ message: 'The hub says no.' }],
      })
      await press('Undo last wish')
      expect(text()).toContain('Not undone. The hub says no.')
    })

    it('shows no check for an undo of a different page', async () => {
      const s = setup()
      await finished(s, 1, 1)
      draw(s)
      await submit(s.other, agentInputs.undo({ wish: id(1) }))
      await refuseUndo(s, { later: [COUNT_ITEM], laterSeqs: [9] })
      expect(view.container.querySelector('[role="group"][aria-label="Later changes"]')).toBeNull()
      expect(text()).not.toContain('Not undone.')
    })
  })

  describe('the undo check', () => {
    const groups = () => view.container.querySelector('[role="group"][aria-label="Later changes"]')

    it('opens with the items and the notes for a refusal with later seq numbers, and focuses Cancel', async () => {
      const s = setup()
      await openCheck(s)
      expect(text()).toContain('The undo also removes later changes')
      expect(groups()?.textContent).toContain(COUNT_ITEM)
      expect(text()).toContain('A copy of each code file stays in .wishem/replaced/.')
      expect(document.activeElement).toBe(button('Cancel'))
      expect(view.container.querySelector<HTMLElement>('[role="log"]')?.hidden).toBe(true)
    })

    it('sends Undo all with the wish ID of the refusal and includeLater', async () => {
      const s = setup()
      await openCheck(s, { laterSeqs: [9, 11] })
      await press('Undo all')
      const undos = sent(s, 'agent/undo')
      expect(undos).toHaveLength(2)
      expect(undos[1]?.payload).toEqual({ wish: id(1), includeLater: [9, 11] })
    })

    it('replaces the list at a new refusal', async () => {
      const s = setup()
      await openCheck(s)
      await press('Undo all')
      await refuseUndo(s, { later: ['product: scripts/Hold.ts'], laterSeqs: [9, 12] })
      expect(groups()?.textContent).toContain('scripts/Hold.ts')
      expect(groups()?.textContent).not.toContain('scripts/Count.ts')
      await press('Undo all')
      expect(sent(s, 'agent/undo')[2]?.payload).toEqual({ wish: id(1), includeLater: [9, 12] })
    })

    it('sends nothing at Cancel, closes, and keeps closed', async () => {
      const s = setup()
      await openCheck(s)
      const before = s.hub.record().length
      await press('Cancel')
      expect(groups()).toBeNull()
      expect(s.hub.record()).toHaveLength(before)
      expect(view.container.querySelector<HTMLElement>('[role="log"]')?.hidden).toBe(false)
      await flush()
      expect(groups()).toBeNull()
    })

    it('closes when the undo is done', async () => {
      const s = setup()
      await openCheck(s)
      await press('Undo all')
      await doneUndo(s)
      expect(groups()).toBeNull()
      expect(text()).toContain('Undone')
    })

    it('closes at the start of a wish of a different page, and a later Undo last wish sends no seq numbers', async () => {
      const s = setup()
      await openCheck(s)
      await submit(s.other, agentInputs.wish({ wish: id(2), text: 'new wish' }))
      expect(groups()).toBeNull()
      await report(s, id(2), 'done', { changes: 1, reply: 'ok' })
      expect(groups()).toBeNull()
      await press('Undo last wish')
      expect(sent(s, 'agent/undo').at(-1)?.payload).toEqual({ wish: id(2), includeLater: [] })
    })

    it('closes at the start of a wish of this page', async () => {
      const s = setup()
      await openCheck(s)
      type('a wish of this page')
      await enter()
      expect(groups()).toBeNull()
      expect(sent(s, 'agent/wish')).toHaveLength(2)
    })

    it('stays open while the own undo rewinds the wish out of the part, and closes at its result with the box ready', async () => {
      const s = setup()
      let release: () => void = () => undefined
      const gate = new Promise<void>((done) => {
        release = done
      })
      let holding = false
      const input: InputPort = {
        submit: async (message) => {
          const result = await s.page.submit(message)
          if (holding) {
            await gate
          }
          return result
        },
      }
      await submit(s.other, agentInputs.wish({ wish: id(1), text: 'wish 1' }))
      await report(s, id(1), 'done', { changes: 0, reply: 'reply 1' })
      const before = s.hub.seq
      await report(s, id(1), 'done', { changes: 1, reply: 'reply 1' })
      draw(s, { input })
      await press('Undo last wish')
      await refuseUndo(s, { later: [COUNT_ITEM], laterSeqs: [9] })
      holding = true
      await press('Undo all')
      const undo = sent(s, 'agent/undo').at(-1)
      await submit(s.other, hubInputs.rewind(before))
      expect(groups()).not.toBeNull()
      expect(area().disabled).toBe(true)
      release()
      await flush()
      await submit(
        s.runner,
        agentInputs.report({
          kind: 'undo',
          seq: undo?.seq ?? 0,
          wish: id(1),
          includeLater: [9],
          status: 'done',
          entry: { kind: 'wish', wish: id(1), status: 'done', tools: [], changes: 1, undone: undo?.seq ?? 0 },
        }),
      )
      expect(groups()).toBeNull()
      expect(area().disabled).toBe(false)
      expect(document.activeElement).toBe(area())
    })

    it('closes when a different page undoes the wish of the check, and sends no input', async () => {
      const s = setup()
      await openCheck(s)
      const before = s.hub.record().length
      await submit(
        s.runner,
        agentInputs.report({ kind: 'wish', wish: id(1), status: 'done', tools: [], changes: 1, undone: 20 }),
      )
      expect(groups()).toBeNull()
      expect(s.hub.record()).toHaveLength(before + 1)
    })
  })

  describe('the package request', () => {
    const ASK = {
      name: 'noise',
      range: '^1.0.0',
      side: 'product',
      version: '1.0.0',
      size: 120,
      dependencies: 0,
      installScript: false,
    } as const
    const LINE_ALLOWED = 'Allowed: noise 1.0.0 (product).'
    const LINE_DENIED = 'Denied: noise 1.0.0 (product).'

    /**
     * A running wish of a different page that asks for a package. Gives the seq of the request.
     */
    const asking = async (s: Setup, n = 1) => {
      await submit(s.other, agentInputs.wish({ wish: id(n), text: 'add noise' }))
      const asker = s.hub.attach({ id: id(n), kind: 'input' })
      await submit(asker, agentInputs.ask({ wish: id(n), ...ASK }))
      return part(s).wishes.find((entry) => entry.wish === id(n))?.requests?.[0]?.seq ?? 0
    }
    const requestRegion = () => view.container.querySelector('[data-package-request]')
    const disabled = (name: string) => button(name)?.getAttribute('aria-disabled') === 'true'
    const refusing = (message: string): InputPort => ({
      submit: () => Promise.resolve({ ok: false, reason: 'invalid', problems: [{ message, path: [] }] } as never),
    })

    it('shows the request, the badge, and the buttons for a waiting request, and moves no focus', async () => {
      const s = setup()
      draw(s)
      await asking(s)
      expect(text()).toContain('Waiting for you')
      expect(requestRegion()?.textContent).toContain('Add noise to the product?')
      expect(disabled('Allow')).toBe(false)
      expect(document.activeElement).toBe(document.body)
    })

    it('says that Wishem waits for the answer while a question waits, and works again after the answer', async () => {
      const s = setup()
      draw(s)
      await asking(s)
      expect(text()).toContain('Wishem waits for your answer')
      expect(text()).not.toContain('Wishem is working')
      await press('Allow')
      expect(text()).not.toContain('Wishem waits for your answer')
      expect(text()).toContain('Wishem is working')
    })

    it('sends agent/approve with allow, and the request leaves the turn when the part has the status allowed', async () => {
      const s = setup()
      draw(s)
      const seq = await asking(s)
      await press('Allow')
      const approves = sent(s, 'agent/approve')
      expect(approves).toHaveLength(1)
      expect(approves[0]?.payload).toEqual({ wish: id(1), seq, answer: 'allow' })
      expect(part(s).wishes[0]?.requests?.[0]?.status).toBe('allowed')
      expect(requestRegion()).toBeNull()
      expect(text()).not.toContain('Waiting for you')
      expect(text()).toContain(LINE_ALLOWED)
    })

    it('sends agent/approve with deny for Deny', async () => {
      const s = setup()
      draw(s)
      const seq = await asking(s)
      await press('Deny')
      expect(sent(s, 'agent/approve')[0]?.payload).toEqual({ wish: id(1), seq, answer: 'deny' })
      expect(text()).toContain(LINE_DENIED)
      expect(button('Allow')).toBeUndefined()
    })

    it('disables both buttons while the answer is in flight, and sends one answer for two presses', async () => {
      const s = setup()
      const { input, open } = gated(s)
      draw(s, { input })
      await asking(s)
      await press('Allow')
      expect(disabled('Allow')).toBe(true)
      expect(disabled('Deny')).toBe(true)
      expect(button('Allow')?.getAttribute('aria-busy')).toBe('true')
      expect(button('Deny')?.getAttribute('aria-busy')).toBeNull()
      await press('Deny')
      open()
      await flush()
      expect(sent(s, 'agent/approve')).toHaveLength(1)
      expect(text()).toContain(LINE_ALLOWED)
    })

    it('shows `Not answered. <problem>` for a refused answer, and enables the buttons again', async () => {
      const s = setup()
      draw(s, { input: refusing('The workbench refused the answer.') })
      await asking(s)
      await press('Allow')
      expect(text()).toContain('Not answered. The workbench refused the answer.')
      expect(disabled('Allow')).toBe(false)
      expect(disabled('Deny')).toBe(false)
    })

    it('shows the problem of an answer that gets no result', async () => {
      const s = setup()
      const input: InputPort = { submit: () => Promise.reject(new LinkClosedError()) }
      draw(s, { input })
      await asking(s)
      await press('Deny')
      expect(text()).toContain('Not answered. The connection ended before an answer.')
    })

    it('clears the problem at the next answer', async () => {
      const s = setup()
      let refuse = true
      const input: InputPort = {
        submit: (message) => (refuse ? refusing('Refused.').submit(message) : s.page.submit(message)),
      }
      draw(s, { input })
      await asking(s)
      await press('Allow')
      expect(text()).toContain('Not answered. Refused.')
      refuse = false
      await press('Allow')
      expect(text()).not.toContain('Not answered.')
    })

    it('shows the line of the part when a second page answered first', async () => {
      const s = setup()
      const { input, open } = gated(s)
      draw(s, { input })
      const seq = await asking(s)
      await press('Allow')
      await submit(s.other, agentInputs.approve({ wish: id(1), seq, answer: 'deny' }))
      open()
      await flush()
      expect(requestRegion()).toBeNull()
      expect(text()).toContain(LINE_DENIED)
      expect(text()).not.toContain('Not answered.')
      expect(text()).not.toContain(LINE_ALLOWED)
    })

    it('disables both buttons with `Not connected` with no link', async () => {
      const s = setup()
      draw(s, { connected: false })
      await asking(s)
      expect(disabled('Allow')).toBe(true)
      expect(disabled('Deny')).toBe(true)
      expect(requestRegion()?.textContent).toContain('Not connected')
      await press('Allow')
      expect(sent(s, 'agent/approve')).toHaveLength(0)
    })

    it('moves the focus to the prompt box after an answer from a button', async () => {
      const s = setup()
      draw(s)
      await asking(s)
      button('Allow')?.focus()
      expect(document.activeElement).toBe(button('Allow'))
      await press('Allow')
      expect(document.activeElement).toBe(area())
    })

    it('keeps the focus on the button while the answer is in flight, then moves it to the prompt box', async () => {
      const s = setup()
      const { input, open } = gated(s)
      draw(s, { input })
      await asking(s)
      button('Deny')?.focus()
      await press('Deny')
      expect(document.activeElement).toBe(button('Deny'))
      open()
      await flush()
      expect(document.activeElement).toBe(area())
    })

    it('keeps the focus on the button after a refused answer', async () => {
      const s = setup()
      draw(s, { input: refusing('Refused.') })
      await asking(s)
      button('Allow')?.focus()
      await press('Allow')
      expect(text()).toContain('Not answered. Refused.')
      expect(document.activeElement).toBe(button('Allow'))
    })

    it('moves the focus to the prompt box when a second page answered first', async () => {
      const s = setup()
      const { input, open } = gated(s)
      draw(s, { input })
      const seq = await asking(s)
      button('Allow')?.focus()
      await press('Allow')
      await submit(s.other, agentInputs.approve({ wish: id(1), seq, answer: 'deny' }))
      open()
      await flush()
      expect(document.activeElement).toBe(area())
    })

    it('does not move the focus after an answer when the focus was not on the request', async () => {
      const s = setup()
      draw(s)
      await asking(s)
      const outside = document.createElement('button')
      document.body.append(outside)
      outside.focus()
      await press('Allow')
      expect(document.activeElement).toBe(outside)
      outside.remove()
    })

    it('puts Allow before Deny in the tab order', async () => {
      const s = setup()
      draw(s)
      await asking(s)
      const names = Array.from(requestRegion()?.querySelectorAll('button') ?? []).map((item) => item.textContent)
      expect(names).toEqual(['Allow', 'Deny'])
    })

    it('shows the line of a request after the wish ends', async () => {
      const s = setup()
      draw(s)
      await asking(s)
      await press('Deny')
      await report(s, id(1), 'done', { reply: 'No package.' })
      expect(text()).toContain(LINE_DENIED)
      expect(text()).toContain('No package.')
    })

    it('shows no request line of a wish after an undo that rewinds to before the request', async () => {
      const s = setup()
      draw(s)
      await submit(s.other, agentInputs.wish({ wish: id(1), text: 'add noise' }))
      const before = s.hub.seq
      const asker = s.hub.attach({ id: id(1), kind: 'input' })
      await submit(asker, agentInputs.ask({ wish: id(1), ...ASK }))
      await press('Allow')
      await report(s, id(1), 'done', { changes: 1, reply: 'Added.' })
      expect(text()).toContain(LINE_ALLOWED)
      await press('Undo last wish')
      const undo = sent(s, 'agent/undo').at(-1)
      await submit(s.runner, hubInputs.rewind(before))
      await submit(
        s.runner,
        agentInputs.report({
          kind: 'undo',
          seq: undo?.seq ?? 0,
          wish: id(1),
          includeLater: [],
          status: 'done',
          entry: { kind: 'wish', wish: id(1), status: 'done', tools: [], changes: 1, undone: undo?.seq ?? 0 },
        }),
      )
      expect(text()).toContain('Undone')
      expect(text()).not.toContain('Allowed:')
      expect(part(s).wishes[0]?.requests).toBeUndefined()
    })

    it('shows `Not answered:` for a request that a stop ended', async () => {
      const s = setup()
      draw(s)
      await asking(s)
      await report(s, id(1), 'stopped')
      expect(requestRegion()).toBeNull()
      expect(text()).toContain('Not answered: noise 1.0.0 (product).')
    })
  })
})
