import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { ComponentTypePanelSpecimens } from './ComponentTypePanelSpecimens.js'

describe('the field specimens of the component type panel', () => {
  const view = useRender()
  const settle = () =>
    vi.waitFor(
      () => {
        expect(region('Component type panel, saving').querySelector('button[aria-busy="true"]')).not.toBeNull()
      },
      { timeout: 5000, interval: 50 },
    )
  const region = (name: string) =>
    Array.from(view.container.querySelectorAll('section[aria-label]')).find(
      (section) => section.getAttribute('aria-label') === name,
    ) as HTMLElement
  const text = (name: string) => region(name).textContent
  const labels = (name: string) => Array.from(region(name).querySelectorAll('label')).map((label) => label.textContent)

  it('shows each state of the fields', async () => {
    view.draw(<ComponentTypePanelSpecimens />)
    await settle()
    const fields = region('Component type panel, fields')
    expect(Array.from(fields.querySelectorAll<HTMLButtonElement>('dd button')).filter((b) => b.disabled)).toEqual([])
    expect(labels('Component type panel, add field')).toEqual(['Label', 'Type'])
    expect(labels('Component type panel, add bytes field')).toEqual(['Label', 'Type', 'Accepted media types'])
    expect(region('Component type panel, add bytes field').querySelector<HTMLInputElement>('input')?.value).toBe(
      'picture',
    )
    expect(labels('Component type panel, add asset field')).toEqual(['Label', 'Type', 'Asset type'])
    expect(text('Component type panel, add field error')).toContain('The type Player has a field with the label x.')
    expect(region('Component type panel, rename field').querySelector<HTMLInputElement>('input')?.value).toBe('title')
    expect(text('Component type panel, remove field check')).toContain(
      'Remove the field x?2 entities have a value for x. The values are removed with the field.',
    )
    expect(region('Component type panel, rename type').querySelector<HTMLInputElement>('input')?.value).toBe('Player')
    expect(region('Component type panel, rename type').querySelector('h2')).toBeNull()
    expect(text('Component type panel, remove type check')).toContain(
      'Remove the component type Player?Its definition file is removed.',
    )
    expect(text('Component type panel, remove type refused')).toContain(
      'Player cannot be removed. 2 entities have a Player component. Remove these components first.',
    )
    expect(region('Component type panel, saving').querySelector('button[aria-busy="true"]')?.textContent).toBe('Add')
    const off = Array.from(
      region('Component type panel, edit disabled').querySelectorAll<HTMLButtonElement>('dd button'),
    )
    expect(off).toHaveLength(5)
    expect(off.every((b) => b.disabled)).toBe(true)
  })

  it('shows the marked line of each severity, the line after the end, and the files of a type', () => {
    view.draw(<ComponentTypePanelSpecimens />)
    const marked = region('Code, marked line')
    const lines = Array.from(marked.querySelectorAll('mark'))
    expect(lines.map((mark) => mark.getAttribute('data-line'))).toEqual(['7', '7', '7'])
    expect(lines.map((mark) => /border-(danger|warning|info)-text/.exec(mark.className)?.[1])).toEqual([
      'danger',
      'warning',
      'info',
    ])
    expect(Array.from(marked.querySelectorAll('[data-line-note]')).map((note) => note.textContent)).toEqual([
      'Line 7: The error of the script Color in the handler.',
      'Line 7: The warning of the script Color in the handler.',
      'Line 7: The message of the script Color in the handler.',
    ])
    expect(region('Code, line not in the file').querySelector('mark')).toBeNull()
    expect(text('Code, line not in the file')).toContain('Line 40 is not in the file now.')
    expect(region('Code, files of a type').querySelector('[role="combobox"]')?.textContent).toBe('scripts/Color.ts')
  })

  it('shows each state of the controls of new code', () => {
    view.draw(<ComponentTypePanelSpecimens />)
    const buttons = (name: string) =>
      Array.from(region(name).querySelectorAll('[role="tabpanel"]:not([hidden]) button')).map((b) => b.textContent)
    const none = region('New code, no file')
    expect(none.textContent).toContain('This type has no script and no view.')
    expect(none.textContent).toContain('Select New script or New view to make one, or make a wish in the tab Wish.')
    expect(buttons('New code, no file')).toEqual(['New script', 'New view'])
    const noView = region('New code, no view')
    expect(buttons('New code, no view')).toContain('New view')
    expect(buttons('New code, no view')).not.toContain('New script')
    expect(noView.querySelector('[data-new-status]')?.textContent).toBe('Made scripts/Player.ts.')
    const used = region('New code, name in use')
    expect(used.querySelector<HTMLInputElement>('input[data-new-name]')?.value).toBe('HealthBar')
    expect(used.querySelector('[data-shown-error]')?.textContent).toBe(
      'The name HealthBar is in use in the scripts folder.',
    )
    expect(buttons('New code, name in use')).toEqual(expect.arrayContaining(['Create', 'Cancel']))
    const making = region('New code, making').querySelector('button[aria-busy="true"]')
    expect(making?.textContent).toBe('Making…')
    expect((making as HTMLButtonElement).disabled).toBe(true)
    expect(region('New code, not made').querySelector('[data-new-status]')?.textContent).toBe(
      'Not made. The workbench did not answer.',
    )
  })

  it('shows each state of the prop map callout', () => {
    view.draw(<ComponentTypePanelSpecimens />)
    const callout = (name: string) => region(name).querySelector('[data-new-props]')
    const add = (name: string) =>
      Array.from(region(name).querySelectorAll('button')).find((b) => b.textContent === 'Add to the prop map')
    expect(callout('Prop map, missing fields')?.textContent).toContain(
      'The prop map of views/Player.view.json has no prop for score, lives.',
    )
    expect(add('Prop map, missing fields')?.disabled).toBe(false)
    const adding = add('Prop map, adding')
    expect(adding?.getAttribute('aria-busy')).toBe('true')
    expect(adding?.disabled).toBe(true)
    expect(region('Prop map, not added').querySelector('[data-new-status]')?.textContent).toBe(
      'Not added. The workbench did not answer.',
    )
    expect(callout('Prop map, not added')).not.toBeNull()
  })

  it('lets the name and the Cancel of the question work in the specimen', () => {
    view.draw(<ComponentTypePanelSpecimens />)
    const used = region('New code, name in use')
    expect(used.querySelector('[data-new-name]')).not.toBeNull()
    act(() => {
      Array.from(used.querySelectorAll('button'))
        .find((b) => b.textContent === 'Cancel')
        ?.click()
    })
    expect(region('New code, name in use').querySelector('[data-new-name]')).toBeNull()
  })
})
