import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ViewError } from './ViewError.js'

const render = (file: string, message: string) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<ViewError file={file} message={message} />)
  return container
}

describe('ViewError', () => {
  it('shows the title and the message in a group named by the title', () => {
    const root = render('Note.tsx', 'The note is broken.').firstElementChild
    expect(root?.getAttribute('role')).toBe('group')
    expect(root?.getAttribute('aria-label')).toBe('The view Note.tsx cannot be drawn.')
    expect(root?.querySelector('[data-slot="title"]')?.textContent).toBe('The view Note.tsx cannot be drawn.')
    expect(root?.textContent).toContain('The note is broken.')
  })

  it('is an island of the workbench with no class', () => {
    const root = render('Note.tsx', 'x').firstElementChild
    expect(root?.hasAttribute('data-stage-workbench')).toBe(true)
    expect(root?.hasAttribute('class')).toBe(false)
  })

  it('is a danger callout in the margin of a view', () => {
    const root = render('Note.tsx', 'x').firstElementChild
    const inner = root?.firstElementChild
    expect(inner?.classList.contains('mx-4')).toBe(true)
    expect(inner?.classList.contains('my-2')).toBe(true)
    expect(root?.querySelector('.text-danger-text')).not.toBeNull()
  })

  it('shows the first 300 characters of the first line and an ellipsis, and not the second line', () => {
    const text = render('Note.tsx', `${'a'.repeat(400)}\nsecond line`).textContent
    expect(text).toContain(`${'a'.repeat(300)}…`)
    expect(text).not.toContain('a'.repeat(301))
    expect(text).not.toContain('second line')
  })

  it('keeps a first line of exactly 300 characters whole', () => {
    const text = render('Note.tsx', 'b'.repeat(300)).textContent
    expect(text).toContain('b'.repeat(300))
    expect(text).not.toContain('…')
  })

  it('shows the message in the mono face', () => {
    const message = render('Note.tsx', 'boom').querySelector('.font-mono')
    expect(message?.classList.contains('text-sm')).toBe(true)
    expect(message?.textContent).toBe('boom')
  })

  it('has no live region, no control, and no tab stop', () => {
    const root = render('Note.tsx', 'boom')
    expect(root.querySelector('[role="alert"], [role="status"], [aria-live]')).toBeNull()
    expect(root.querySelector('button, a, input, select, textarea, [tabindex]')).toBeNull()
  })
})
