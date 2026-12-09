import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CollectedView, ViewProps } from './collect-views.js'
import { guardViews, reportUnguarded } from './view-guard.js'
import { stubViewTools } from './view-tools.js'

const entry: CollectedView = {
  sidecar: 'Note.view.json',
  componentType: 'ct_aaaaaaaa-0000-4000-8000-000000000001',
  props: {},
  view: ({ text }: ViewProps) => {
    if (typeof text === 'string' && text.startsWith('broken')) {
      throw new Error(text)
    }
    return <p>{text as string}</p>
  },
}

describe('guardViews with no error box of the page', () => {
  let container: HTMLDivElement
  let root: Root
  const [guarded] = guardViews(new Map([[entry.componentType, entry]])).values()
  const { tools: wishem } = stubViewTools()

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    container = document.createElement('div')
    root = createRoot(container, { onCaughtError: reportUnguarded })
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    vi.restoreAllMocks()
  })

  const draw = (text: string) => {
    act(() => {
      root.render(createElement(guarded.view, { text, wishem } as unknown as ViewProps))
    })
  }

  it('shows the file and the first 300 characters of the first line of the message', () => {
    draw(`broken${'x'.repeat(400)}\nsecond line`)

    const box = container.querySelector('[role="group"]')
    expect(box?.getAttribute('aria-label')).toBe('The view Note.tsx cannot be drawn.')
    expect(box?.textContent).toBe(`The view Note.tsx cannot be drawn.broken${'x'.repeat(294)}…`)
  })

  it('draws the view again when a field changes, and writes one line for the failure', () => {
    draw('broken once')
    draw('fine')

    expect(container.innerHTML).toBe('<p>fine</p>')
    expect(vi.mocked(console.error).mock.calls).toEqual([['wishem: the view Note.tsx failed: broken once']])
  })

  it('shows the error box of each guard of one entry, and writes one line for the failure', () => {
    const own: CollectedView = { ...entry }
    const guardWith = (name: string) => {
      const table = guardViews(new Map([[own.componentType, own]]), undefined, () => <p>{name}</p>)
      return [...table.values()][0].view
    }
    const [First, Second] = [guardWith('first box'), guardWith('second box')]
    const props = { text: 'broken', wishem } as unknown as ViewProps

    act(() => {
      root.render(
        <>
          {createElement(First, props)}
          {createElement(Second, props)}
        </>,
      )
    })

    expect(container.innerHTML).toBe('<p>first box</p><p>second box</p>')
    expect(vi.mocked(console.error).mock.calls).toEqual([['wishem: the view Note.tsx failed: broken']])
  })

  it('writes an error that no guard caught', () => {
    const error = new Error('other')

    reportUnguarded(error, { componentStack: 'stack' })

    expect(console.error).toHaveBeenCalledWith(error, 'stack')
  })
})
