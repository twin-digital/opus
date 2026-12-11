import { act, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { Panel } from './Panel.js'

describe('Panel', () => {
  const view = useRender()
  const part = (name: string) => view.container.querySelector(`[data-slot="${name}"]`)

  it('shows the body only when it has no title, no header content, and no footer', () => {
    view.draw(<Panel>Body</Panel>)
    expect(part('header')).toBeNull()
    expect(part('footer')).toBeNull()
    expect(part('body')?.textContent).toBe('Body')
    expect(view.container.querySelector('h2')).toBeNull()
  })

  it('shows the header with a title, as a heading 2', () => {
    view.draw(<Panel title='Replays'>Body</Panel>)
    expect(part('header')).not.toBeNull()
    expect(view.container.querySelector('h2')?.textContent).toBe('Replays')
  })

  it('shows the header with content at its end and no title', () => {
    view.draw(<Panel headerEnd={<span>Draft</span>}>Body</Panel>)
    expect(part('header')?.textContent).toBe('Draft')
    expect(view.container.querySelector('h2')).toBeNull()
  })

  it('shows the title and the content at the end of the header together', () => {
    view.draw(
      <Panel title='Replays' headerEnd={<span>Draft</span>}>
        Body
      </Panel>,
    )
    expect(part('header')?.textContent).toBe('ReplaysDraft')
  })

  it.each([null, false] as const)('shows no header for headerEnd %s and no footer for footer %s', (empty) => {
    view.draw(
      <Panel headerEnd={empty} footer={empty}>
        Body
      </Panel>,
    )
    expect(part('header')).toBeNull()
    expect(part('footer')).toBeNull()
  })

  it('draws no wrapper for the end of the header when the panel has none', () => {
    view.draw(<Panel title='Replays'>Body</Panel>)
    expect(part('header')?.children).toHaveLength(1)
  })

  it('treats an empty title as no title', () => {
    view.draw(<Panel title=''>Body</Panel>)
    expect(part('header')).toBeNull()
    expect(view.container.querySelector('h2')).toBeNull()
  })

  it('draws no heading for an empty title when the header has content at its end', () => {
    view.draw(
      <Panel title='' headerEnd={<span>Draft</span>}>
        Body
      </Panel>,
    )
    expect(part('header')?.textContent).toBe('Draft')
    expect(view.container.querySelector('h2')).toBeNull()
  })

  it.each([null, false] as const)('draws no wrapper for the end of the header for headerEnd %s', (empty) => {
    view.draw(
      <Panel title='Replays' headerEnd={empty}>
        Body
      </Panel>,
    )
    expect(part('header')?.children).toHaveLength(1)
  })

  it('holds the content of the footer', () => {
    view.draw(<Panel footer={<button type='button'>Apply</button>}>Body</Panel>)
    expect(part('footer')?.querySelector('button')?.textContent).toBe('Apply')
  })
})

describe('Panel fold', () => {
  const view = useRender()
  const part = (name: string) => view.container.querySelector<HTMLElement>(`[data-slot="${name}"]`)
  const fold = () => view.container.querySelector<HTMLButtonElement>('button[aria-expanded]')

  it('draws the fold button of an open panel, before the title, with aria-controls of the body', () => {
    view.draw(
      <Panel title='Packages' onFold={vi.fn()}>
        Body
      </Panel>,
    )
    const button = fold()
    expect(button?.getAttribute('aria-label')).toBe('Fold Packages')
    expect(button?.getAttribute('aria-expanded')).toBe('true')
    expect(button?.getAttribute('aria-controls')).toBe(part('body')?.id)
    expect(part('body')?.id).toBeTruthy()
    expect(part('header')?.firstElementChild).toBe(button)
    expect(button?.querySelector('[aria-hidden="true"]')?.textContent).toBe('▾')
  })

  it('hides the body and the footer of a folded panel and keeps them mounted', () => {
    view.draw(
      <Panel title='Packages' folded onFold={vi.fn()} footer={<span>Foot</span>}>
        <input defaultValue='kept' />
      </Panel>,
    )
    const button = fold()
    expect(button?.getAttribute('aria-label')).toBe('Open Packages')
    expect(button?.getAttribute('aria-expanded')).toBe('false')
    expect(button?.textContent).toBe('▸')
    expect(part('body')?.hidden).toBe(true)
    expect(part('footer')?.hidden).toBe(true)
    expect(part('header')?.hidden).toBeFalsy()
    expect(view.container.querySelector('input')?.value).toBe('kept')
  })

  it('keeps the value of a text input through a fold and an open', () => {
    const Harness = () => {
      const [folded, setFolded] = useState(false)
      return (
        <Panel title='Settings' folded={folded} onFold={setFolded}>
          <input />
        </Panel>
      )
    }
    view.draw(<Harness />)
    const input = view.container.querySelector('input')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'typed')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    act(() => fold()?.click())
    expect(fold()?.getAttribute('aria-label')).toBe('Open Settings')
    act(() => fold()?.click())
    expect(view.container.querySelector('input')).toBe(input)
    expect(input.value).toBe('typed')
  })

  it('calls onFold with the other state', () => {
    const onFold = vi.fn()
    view.draw(
      <Panel title='Packages' onFold={onFold}>
        Body
      </Panel>,
    )
    act(() => fold()?.click())
    view.draw(
      <Panel title='Packages' folded onFold={onFold}>
        Body
      </Panel>,
    )
    act(() => fold()?.click())
    expect(onFold.mock.calls).toEqual([[true], [false]])
  })

  it('draws no button and no hidden part without onFold', () => {
    view.draw(
      <Panel title='Packages' folded footer='Foot'>
        Body
      </Panel>,
    )
    expect(view.container.querySelector('button')).toBeNull()
    expect(part('body')?.hidden).toBe(false)
    expect(part('footer')?.hidden).toBe(false)
  })
})
