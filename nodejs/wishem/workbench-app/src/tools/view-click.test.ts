import { afterEach, describe, expect, it } from 'vitest'
import { viewClick } from './view-click.js'

const mount = () => {
  const element = document.body.appendChild(document.createElement('div'))
  const button = element.appendChild(document.createElement('button'))
  return { element, button }
}

/**
 * jsdom gives no trusted event to a test.
 */
const all = () => true

describe('viewClick', () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  it('is active in a click handler inside the element', () => {
    const { element, button } = mount()
    const click = viewClick(element, all)
    const seen: boolean[] = []
    button.addEventListener('click', () => seen.push(click.isActive()))
    button.click()
    expect(seen).toEqual([true])
  })

  it('is not active after the dispatch ends', () => {
    const { element, button } = mount()
    const click = viewClick(element, all)
    expect(click.isActive()).toBe(false)
    button.click()
    expect(click.isActive()).toBe(false)
  })

  it('is not active for a click outside the element', () => {
    const { element } = mount()
    const click = viewClick(element, all)
    const outside = document.body.appendChild(document.createElement('button'))
    const seen: boolean[] = []
    outside.addEventListener('click', () => seen.push(click.isActive()))
    outside.click()
    expect(seen).toEqual([false])
  })

  it('is not active for an event that is not trusted, with the default check', () => {
    const { element, button } = mount()
    const click = viewClick(element)
    const seen: boolean[] = []
    button.addEventListener('click', () => seen.push(click.isActive()))
    element.dispatchEvent(new MouseEvent('click'))
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(seen).toEqual([false])
  })

  it('asks the check for the event of the click', () => {
    const { element, button } = mount()
    const events: Event[] = []
    const click = viewClick(element, (event) => events.push(event) > 0)
    const event = new MouseEvent('click', { bubbles: true })
    button.dispatchEvent(event)
    expect(events).toEqual([event])
    expect(click.isActive()).toBe(false)
  })

  it('takes no click after dispose', () => {
    const { element, button } = mount()
    const click = viewClick(element, all)
    click.dispose()
    const seen: boolean[] = []
    button.addEventListener('click', () => seen.push(click.isActive()))
    button.click()
    expect(seen).toEqual([false])
  })
})
