import { describe, expect, it, vi } from 'vitest'
import type { PackageRequest, WishAnswer } from '@thrashplay/wishem-agent/wishes'
import { useRender } from '../test/render.js'
import { WishTurn, type WishTurnProps } from './WishTurn.js'

const HTML =
  '<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>'

const base: WishTurnProps = {
  wish: 'make the color fill flicker',
  status: 'done',
  tools: [],
  changes: 0,
  undone: false,
}

const ANSWER: WishAnswer = {
  text: 'The color fill flickers.',
  changes: [{ target: 'product', text: 'The script Color picks a warm color two times a second.' }],
  assumptions: ['Two times a second.'],
}

describe('WishTurn', () => {
  const view = useRender()
  const draw = (props: Partial<WishTurnProps> = {}) => {
    view.draw(<WishTurn {...base} {...props} />)
  }
  const text = () => view.container.textContent
  const byText = (value: string) =>
    Array.from(view.container.querySelectorAll('*')).findLast((element) => element.textContent === value)
  const tools = () => view.container.querySelector('ol[aria-label="Tool calls"]')
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((item) => item.textContent === name)

  describe('the wish', () => {
    it('shows the wish as a maker line', () => {
      draw()
      expect(byText('> make the color fill flicker')?.className).toContain('text-maker-text')
    })

    it('shows no badge for a plain wish', () => {
      draw({ reply: 'Done.' })
      expect(text()).not.toContain('Stopped')
      expect(text()).not.toContain('Undone')
    })
  })

  describe('working', () => {
    it('shows `Starting the agent.` and no tool list with no tool', () => {
      draw({ status: 'running' })
      expect(text()).toContain('Starting the agent.')
      expect(tools()).toBeNull()
    })

    it('shows each tool in order, the last one in spirit-text', () => {
      draw({ status: 'running', tools: ['query', 'writeScript'] })
      const items = Array.from(tools()?.querySelectorAll('li') ?? [])
      expect(items.map((item) => item.textContent)).toEqual(['query', 'writeScript'])
      expect(items[0]?.className).toContain('text-fg-muted')
      expect(items[0]?.className).not.toContain('text-spirit-text')
      expect(items[1]?.className).toContain('text-spirit-text')
      expect(text()).not.toContain('Starting the agent.')
    })

    it('shows the tools of a stopping wish', () => {
      draw({ status: 'stopping', tools: ['query'] })
      expect(tools()?.textContent).toBe('query')
    })
  })

  describe('a reply with an answer', () => {
    it('shows the text, the tagged changes, and the assumptions', () => {
      draw({ answer: ANSWER, changes: 1 })
      expect(byText(ANSWER.text)?.parentElement?.className).toContain('text-spirit-text')
      const change = byText('The script Color picks a warm color two times a second.')
      expect(change?.parentElement?.className).toContain('text-fg')
      expect(change?.closest('li')?.firstElementChild?.textContent).toBe('game')
      expect(byText('Assumptions')).toBeDefined()
      expect(byText('Two times a second.')?.parentElement?.className).toContain('text-spirit-text')
      expect(text()).not.toContain('The agent did not tag its changes.')
    })

    it('tags a change of the workbench with `workbench`', () => {
      draw({
        answer: { text: 'Done.', changes: [{ target: 'workbench', text: 'The title is new.' }], assumptions: [] },
      })
      expect(byText('The title is new.')?.closest('li')?.firstElementChild?.textContent).toBe('workbench')
    })

    it('shows no label with no assumption', () => {
      draw({ answer: { ...ANSWER, assumptions: [] } })
      expect(text()).not.toContain('Assumptions')
    })

    it('shows the answer and not the reply', () => {
      draw({ answer: ANSWER, reply: 'The reply text.', changes: 1 })
      expect(text()).not.toContain('The reply text.')
    })
  })

  describe('a reply with no answer', () => {
    it('shows the reply and says that it has no tags when it has changes', () => {
      draw({ reply: 'Done.', changes: 2 })
      expect(byText('Done.')?.parentElement?.className).toContain('text-spirit-text')
      expect(byText('The agent did not tag its changes.')?.className).toContain('text-fg-muted')
    })

    it('does not say it with no change', () => {
      draw({ reply: 'Nothing to do.', changes: 0 })
      expect(text()).not.toContain('The agent did not tag its changes.')
    })
  })

  describe('stopped', () => {
    it.each([
      [0, 'No change was made.'],
      [1, '1 change stays. Undo removes it.'],
      [2, '2 changes stay. Undo removes them.'],
    ])('with %i changes shows the badge and `%s`', (changes, line) => {
      draw({ status: 'stopped', changes })
      expect(text()).toContain('Stopped')
      expect(byText(line)?.className).toContain('text-fg-muted')
    })

    it('shows the problem below the line', () => {
      draw({ status: 'stopped', changes: 1, problem: 'The agent did not end in time.' })
      const line = byText('1 change stays. Undo removes it.')
      const problem = byText('The agent did not end in time.')
      expect(problem).toBeDefined()
      expect(line?.compareDocumentPosition(problem as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })
  })

  describe('failed', () => {
    const MESSAGE =
      'The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.'

    it('shows a danger callout with the title and the problem', () => {
      draw({ status: 'failed', problem: MESSAGE })
      expect(byText('The wish failed')?.className).toContain('text-danger-text')
      expect(text()).toContain(MESSAGE)
      expect(text()).not.toContain('stays')
    })

    it('shows the line of the changes that stay', () => {
      draw({ status: 'failed', problem: MESSAGE, changes: 2 })
      expect(text()).toContain('2 changes stay. Undo removes them.')
    })
  })

  describe('undone', () => {
    it('shows the badge `Undone`', () => {
      draw({ status: 'done', reply: 'Done.', changes: 1, undone: true })
      expect(text()).toContain('Undone')
    })

    it('shows `Stopped` and `Undone` and no line of changes that stay', () => {
      draw({ status: 'stopped', changes: 1, undone: true })
      expect(text()).toContain('Stopped')
      expect(text()).toContain('Undone')
      expect(text()).not.toContain('stays')
    })
  })

  describe('package requests', () => {
    const REQUEST: PackageRequest = {
      seq: 3,
      name: 'noise',
      range: '^1.0.0',
      side: 'product',
      version: '1.2.0',
      size: 5000,
      dependencies: 1,
      installScript: false,
      status: 'waiting',
    }
    const approval = () => ({ onAllow: vi.fn(), onDeny: vi.fn() })
    const badge = () => byText('Waiting for you')
    const requestRegion = () => view.container.querySelector('[data-package-request]')

    it('shows the badge and the request below the tool calls while a request waits', () => {
      draw({ status: 'running', tools: ['query', 'addPackage'], requests: [REQUEST], approval: approval() })
      expect(badge()?.className).toContain('text-warning-text')
      expect(requestRegion()?.textContent).toContain('Add noise to the product?')
      const list = tools()
      expect(list?.compareDocumentPosition(requestRegion() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(button('Allow')).toBeDefined()
    })

    it('passes the props of the approval to the request', () => {
      const props = approval()
      draw({
        status: 'running',
        tools: ['addPackage'],
        requests: [REQUEST],
        approval: { ...props, disabledReason: 'Not connected', problem: 'Not answered. It failed.' },
      })
      expect(text()).toContain('Not connected')
      expect(text()).toContain('Not answered. It failed.')
      button('Allow')?.click()
      expect(props.onAllow).not.toHaveBeenCalled()
    })

    it('calls the handlers of the approval', () => {
      const props = approval()
      draw({ status: 'running', tools: ['addPackage'], requests: [REQUEST], approval: props })
      button('Allow')?.click()
      button('Deny')?.click()
      expect(props.onAllow).toHaveBeenCalledOnce()
      expect(props.onDeny).toHaveBeenCalledOnce()
    })

    it('shows no badge and no request with no waiting request', () => {
      draw({ status: 'running', tools: ['query'], requests: [{ ...REQUEST, status: 'allowed' }] })
      expect(badge()).toBeUndefined()
      expect(requestRegion()).toBeNull()
      expect(button('Allow')).toBeUndefined()
    })

    it('shows no request with no approval', () => {
      draw({ status: 'running', tools: ['query'], requests: [REQUEST] })
      expect(requestRegion()).toBeNull()
    })

    it.each([
      ['allowed', 'Allowed: noise 1.2.0 (product).'],
      ['denied', 'Denied: noise 1.2.0 (product).'],
      ['expired', 'No answer in 10 minutes: noise 1.2.0 (product).'],
      ['stopped', 'Not answered: noise 1.2.0 (product).'],
    ] as const)('shows the line of a request with the status %s', (status, line) => {
      draw({ requests: [{ ...REQUEST, status }], reply: 'Done.' })
      const element = byText(line)
      expect(element?.className).toContain('text-small')
      expect(element?.className).toContain('text-fg-muted')
      expect(button('Deny')).toBeUndefined()
    })

    it.each([
      ['allowed', 'Allowed: run Generate of assets/ship.png.'],
      ['denied', 'Denied: run Generate of assets/ship.png.'],
      ['expired', 'No answer in 10 minutes: run Generate of assets/ship.png.'],
      ['stopped', 'Not answered: run Generate of assets/ship.png.'],
    ] as const)('shows the line of a run request with the status %s', (status, line) => {
      draw({
        requests: [{ seq: 3, kind: 'run', stage: 'Generate', file: 'assets/ship.png', price: 0.02, status }],
        reply: 'Done.',
      })
      expect(byText(line)?.className).toContain('text-fg-muted')
      expect(button('Deny')).toBeUndefined()
    })

    it('shows the lines of each request in order, also while the wish works', () => {
      draw({
        status: 'running',
        tools: ['addPackage'],
        requests: [
          { ...REQUEST, status: 'denied' },
          { ...REQUEST, seq: 4, name: 'typed', side: 'workbench', version: '2.0.0', status: 'allowed' },
        ],
      })
      expect(text()).toContain('Denied: noise 1.2.0 (product).Allowed: typed 2.0.0 (workbench).')
    })

    it('shows the lines after the tool calls and a waiting request', () => {
      draw({
        status: 'running',
        tools: ['addPackage'],
        requests: [
          { ...REQUEST, status: 'allowed' },
          { ...REQUEST, seq: 4, name: 'other' },
        ],
        approval: approval(),
      })
      const line = byText('Allowed: noise 1.2.0 (product).') as Node
      expect(requestRegion()?.compareDocumentPosition(line)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('shows the lines of an ended wish', () => {
      draw({ answer: ANSWER, changes: 1, requests: [{ ...REQUEST, status: 'allowed' }] })
      expect(text()).toContain('Allowed: noise 1.2.0 (product).')
      expect(text()).toContain(ANSWER.text)
    })

    it('shows the names as text', () => {
      draw({ requests: [{ ...REQUEST, name: HTML, status: 'denied' }] })
      expect(view.container.querySelector('img')).toBeNull()
      expect(text()).toContain(`Denied: ${HTML} 1.2.0 (product).`)
    })

    it('shows no line for a wish with no requests', () => {
      draw({ requests: [] })
      expect(text()).not.toContain('Allowed')
    })
  })

  describe('the text of the agent', () => {
    const MARKDOWN = 'A **strong** word:\n\n- `one`\n- two'

    const expectFormatted = (scope: ParentNode) => {
      expect(scope.querySelector('strong')?.textContent).toBe('strong')
      expect(scope.querySelector('code')?.textContent).toBe('one')
      expect(scope.querySelectorAll('ul > li')).toHaveLength(2)
      expect(scope.textContent).not.toMatch(/[*`]|- /)
    }

    it('shows the reply as formatted text', () => {
      draw({ reply: MARKDOWN })
      expectFormatted(view.container)
    })

    it('shows the text of the answer as formatted text', () => {
      draw({ answer: { text: MARKDOWN, changes: [], assumptions: [] } })
      expectFormatted(view.container)
    })

    it('shows the text of a change as formatted text, after its tag', () => {
      draw({
        changes: 1,
        answer: { text: 'Done.', changes: [{ target: 'product', text: 'A **strong** word.' }], assumptions: [] },
      })
      const item = view.container.querySelector('ul > li')
      expect(item?.querySelector('strong')?.textContent).toBe('strong')
      expect(item?.firstElementChild?.textContent).toBe('game')
    })

    it('shows an assumption as formatted text', () => {
      draw({ answer: { text: 'Done.', changes: [], assumptions: ['A **strong** word.'] } })
      expect(view.container.querySelector('strong')?.textContent).toBe('strong')
    })

    it('shows the wish and the problem as plain text', () => {
      draw({ wish: 'a **wish**', status: 'failed', problem: 'a **problem** with `code`' })
      expect(view.container.querySelector('strong, code')).toBeNull()
      expect(text()).toContain('a **wish**')
      expect(text()).toContain('a **problem** with `code`')
    })
  })

  describe('HTML in a text', () => {
    const everything: Partial<WishTurnProps> = {
      wish: HTML,
      status: 'done',
      changes: 1,
      answer: { text: HTML, changes: [{ target: 'product', text: HTML }], assumptions: [HTML] },
    }

    const expectNoElementOfHtml = () => {
      for (const tag of ['img', 'script', 'a', 'b']) {
        expect(view.container.querySelector(tag), tag).toBeNull()
      }
      expect(Object.hasOwn(window, 'injected')).toBe(false)
    }

    it.each([
      ['the wish and the answer', everything],
      ['the reply', { wish: 'a wish', reply: HTML, changes: 1 }],
      ['the problem of a failure', { wish: 'a wish', status: 'failed' as const, problem: HTML }],
      ['the problem of a stop', { wish: 'a wish', status: 'stopped' as const, changes: 1, problem: HTML }],
    ])('shows %s with the HTML as text', (_name, props) => {
      draw(props)
      expectNoElementOfHtml()
      expect(view.container.textContent).toContain('<img src=x onerror="window.injected=1"><script>')
      expect(view.container.textContent).toContain('<a href="https://example.com">link</a>')
    })

    it('shows the HTML of the wish, the answer, a change, and an assumption as text', () => {
      draw(everything)
      const copies = view.container.textContent.split('<script>window.injected=2</script>').length - 1
      expect(copies).toBe(4)
    })

    it('shows the Markdown mark of a text with HTML as formatted text', () => {
      draw({ reply: HTML })
      expect(view.container.querySelector('strong')?.textContent).toBe('bold')
    })
  })
})
