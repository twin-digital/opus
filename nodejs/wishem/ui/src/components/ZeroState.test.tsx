import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ZeroState } from './ZeroState.js'

const render = () => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<ZeroState label='Workbench' message='Nothing to show yet.' />)
  return container
}

describe('ZeroState', () => {
  it('with no action, has the markup of the zero state without an action', () => {
    expect(render().innerHTML).toBe(
      '<div class="grid h-full place-content-center gap-1.5 text-center"><p class="font-mono text-label font-medium text-fg-muted uppercase">Workbench</p><p class="text-ui text-fg-muted">Nothing to show yet.</p></div>',
    )
  })

  it('with an action, shows it after the text inside the centered grid', () => {
    const container = document.createElement('div')
    container.innerHTML = renderToStaticMarkup(
      <ZeroState label='Stage' message='Nothing.' action={<button type='button'>Go</button>} />,
    )
    const root = container.firstElementChild
    expect(root?.classList.contains('place-content-center')).toBe(true)
    const children = Array.from(root?.children ?? [])
    expect(children.map((child) => child.tagName)).toEqual(['P', 'P', 'DIV'])
    expect(children[2]?.classList.contains('mt-2')).toBe(true)
    expect(children[2]?.querySelector('button')?.textContent).toBe('Go')
  })

  it('shows the label, then the message', () => {
    const texts = Array.from(render().querySelectorAll('p')).map((p) => p.textContent)
    expect(texts).toEqual(['Workbench', 'Nothing to show yet.'])
  })

  it('draws the label as an uppercase mono label', () => {
    const label = render().querySelector('p')
    for (const name of ['font-mono', 'text-label', 'uppercase']) {
      expect(label?.classList.contains(name), name).toBe(true)
    }
  })

  it('centers the texts', () => {
    const root = render().firstElementChild
    for (const name of ['grid', 'place-content-center', 'text-center']) {
      expect(root?.classList.contains(name), name).toBe(true)
    }
  })

  it('uses fg-muted for both texts', () => {
    for (const p of Array.from(render().querySelectorAll('p'))) {
      expect(p.classList.contains('text-fg-muted')).toBe(true)
    }
  })
})
