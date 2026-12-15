import type { ProductProblem } from '@thrashplay/wishem-core'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { problemKey, type PlaceResult } from './problem-place.js'
import { ProblemsPanel } from './ProblemsPanel.js'

const row = (extra: Partial<ProductProblem> & { message: string }): ProductProblem => ({
  severity: 'error',
  source: 'model',
  ...extra,
})

describe('ProblemsPanel', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const cells = (index: number) =>
    Array.from(view.container.querySelectorAll('tbody tr')[index].querySelectorAll('td')).map(
      (cell) => cell.textContent,
    )

  it('shows the table Problems with the five columns', () => {
    view.draw(<ProblemsPanel problems={[row({ message: 'm' })]} />)
    expect(view.container.querySelector('table')?.getAttribute('aria-label')).toBe('Problems')
    expect(Array.from(view.container.querySelectorAll('th')).map((cell) => cell.textContent)).toEqual([
      'Severity',
      'Message',
      'File',
      'Line',
      'Thing',
    ])
  })

  it('shows `No problems.` and no table with no problem', () => {
    view.draw(<ProblemsPanel problems={[]} />)
    expect(text()).toBe('No problems.')
    expect(view.container.querySelector('table')).toBeNull()
  })

  it('shows the badge texts and the roles of the severities, in the order of the rows', () => {
    view.draw(
      <ProblemsPanel
        problems={[
          row({ message: 'i', severity: 'message' }),
          row({ message: 'w', severity: 'warning' }),
          row({ message: 'e' }),
        ]}
      />,
    )
    expect([0, 1, 2].map((index) => cells(index)[0])).toEqual(['Error', 'Warning', 'Message'])
    const badges = Array.from(view.container.querySelectorAll('tbody td:first-child > span'))
    expect(badges[0].className).toContain('text-danger-text')
    expect(badges[1].className).toContain('text-warning-text')
    expect(badges[2].className).toContain('text-info-text')
  })

  it('shows the file, `line:column`, the line alone, empty cells, and the label of the thing', () => {
    view.draw(
      <ProblemsPanel
        problems={[
          row({
            message: 'full',
            file: 'state.json',
            line: 14,
            column: 5,
            thing: { kind: 'entity', entity: 'e_1', label: 'Entity e_1' },
          }),
          row({ message: 'line only', file: 'a.json', line: 3 }),
          row({ message: 'bare', severity: 'message' }),
        ]}
      />,
    )
    expect(cells(1)).toEqual(['Error', 'full', 'state.json', '14:5', 'Entity e_1'])
    expect(cells(0)).toEqual(['Error', 'line only', 'a.json', '3', ''])
    expect(cells(2)).toEqual(['Message', 'bare', '', '', ''])
  })

  it('sets the file and the line in the mono font', () => {
    view.draw(<ProblemsPanel problems={[row({ message: 'm', file: 'a.json', line: 1, column: 2 })]} />)
    const tds = view.container.querySelectorAll('tbody td')
    expect(tds[2].querySelector('span')?.className).toContain('font-mono')
    expect(tds[3].querySelector('span')?.className).toContain('font-mono')
  })

  it('shows 100 rows and the limit line for 130 problems', () => {
    const problems = Array.from({ length: 130 }, (_, index) => row({ message: `m${String(index).padStart(3, '0')}` }))
    view.draw(<ProblemsPanel problems={problems} />)
    expect(text()).toContain('100 of 130 problems shown.')
    expect(view.container.querySelectorAll('tbody tr')).toHaveLength(100)
    expect(cells(99)[1]).toBe('m099')
  })

  it('shows no limit line at the limit or below it', () => {
    view.draw(
      <ProblemsPanel problems={Array.from({ length: 100 }, (_, index) => row({ message: `m${String(index)}` }))} />,
    )
    expect(text()).not.toContain('problems shown.')
    expect(view.container.querySelectorAll('tbody tr')).toHaveLength(100)
  })

  it('takes a limit', () => {
    view.draw(
      <ProblemsPanel limit={2} problems={[row({ message: 'a' }), row({ message: 'b' }), row({ message: 'c' })]} />,
    )
    expect(text()).toContain('2 of 3 problems shown.')
    expect(view.container.querySelectorAll('tbody tr')).toHaveLength(2)
  })

  it('orders the rows with orderProblems', () => {
    view.draw(<ProblemsPanel problems={[row({ message: 'm', severity: 'message' }), row({ message: 'e' })]} />)
    expect(cells(0)[1]).toBe('e')
  })

  it('shows two rows with equal content', () => {
    view.draw(<ProblemsPanel problems={[row({ message: 'same' }), row({ message: 'same' })]} />)
    expect(view.container.querySelectorAll('tbody tr')).toHaveLength(2)
  })

  describe('with onGoTo', () => {
    const entityRow = row({
      message: 'bad value',
      file: 'state.json',
      line: 3,
      column: 12,
      thing: { kind: 'entity', entity: 'e_1', label: 'Entity e_1' },
    })
    const bareRow = row({ message: 'no file', severity: 'warning' })
    const found = (kind: 'entity' | 'asset' | 'type' | 'code'): PlaceResult => ({
      found: true,
      label: 'Thing X',
      place:
        kind === 'entity' ? { kind, entity: 'e_1' }
        : kind === 'asset' ? { kind, asset: 'a_1' }
        : kind === 'type' ? { kind, componentType: 'ct_1' }
        : { kind, componentType: 'ct_1', file: 'scripts/A.ts' },
    })
    const bodyRows = () => Array.from(view.container.querySelectorAll<HTMLElement>('tbody tr'))
    const status = () => view.container.querySelector('[role="status"]')
    const copyButton = () =>
      Array.from(view.container.querySelectorAll('button')).find((button) => button.textContent === 'Copy location')
    const press = (element: Element | undefined, key: string) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      })
    }
    const click = (element: Element | undefined) => {
      act(() => {
        ;(element as HTMLElement).click()
      })
    }

    it('selects the row on a click and calls onGoTo one time with the problem', () => {
      const onGoTo = vi.fn((): PlaceResult => found('entity'))
      view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={onGoTo} />)
      expect(status()).toBeNull()
      click(bodyRows()[0])
      expect(onGoTo).toHaveBeenCalledTimes(1)
      expect(onGoTo).toHaveBeenCalledWith(entityRow)
      expect(bodyRows()[0].getAttribute('aria-selected')).toBe('true')
    })

    it.each([
      ['entity', 'Shown in the product panel: Thing X'],
      ['asset', 'Shown in the assets: Thing X'],
      ['type', 'Shown in the component type: Thing X'],
      ['code', 'Shown in the component type: Thing X'],
    ] as const)('shows the text of a %s place', (kind, text) => {
      view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => found(kind)} />)
      click(bodyRows()[0])
      expect(status()?.textContent).toContain(text)
    })

    it('shows the text of a place that is gone, and of a row with no place', () => {
      const result: PlaceResult = { found: false, text: 'Entity e_1 is not on the page now.' }
      view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => result} />)
      click(bodyRows()[0])
      expect(status()?.textContent).toContain('Entity e_1 is not on the page now.')
      view.draw(
        <ProblemsPanel
          problems={[entityRow]}
          onGoTo={() => ({ found: false, text: 'This problem has no place on the page.' })}
        />,
      )
      click(bodyRows()[0])
      expect(status()?.textContent).toContain('This problem has no place on the page.')
    })

    it('keeps the focus on the row after Enter', () => {
      view.draw(<ProblemsPanel problems={[entityRow, bareRow]} onGoTo={() => found('entity')} />)
      bodyRows()[0].focus()
      press(bodyRows()[0], 'Enter')
      expect(bodyRows()[0].getAttribute('aria-selected')).toBe('true')
      expect(document.activeElement).toBe(bodyRows()[0])
    })

    it('copies file and line, file alone, and says so', async () => {
      const writeText = vi.fn(() => Promise.resolve())
      vi.stubGlobal('navigator', { clipboard: { writeText } })
      try {
        view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => found('entity')} />)
        click(bodyRows()[0])
        await act(async () => {
          copyButton()?.click()
          await Promise.resolve()
        })
        expect(writeText).toHaveBeenCalledWith('state.json:3')
        expect(status()?.textContent).toContain('Copied state.json:3.')
        view.draw(
          <ProblemsPanel
            key='file-only'
            problems={[row({ message: 'm', file: 'tasks/Fetch.ts' })]}
            onGoTo={() => found('entity')}
            initialSelected={problemKey(row({ message: 'm', file: 'tasks/Fetch.ts' }))}
          />,
        )
        await act(async () => {
          copyButton()?.click()
          await Promise.resolve()
        })
        expect(writeText).toHaveBeenLastCalledWith('tasks/Fetch.ts')
        expect(status()?.textContent).toContain('Copied tasks/Fetch.ts.')
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('says that the location cannot be copied when the clipboard rejects', async () => {
      vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('no')) } })
      try {
        view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => found('entity')} />)
        click(bodyRows()[0])
        await act(async () => {
          copyButton()?.click()
          await Promise.resolve()
        })
        expect(status()?.textContent).toContain('The location cannot be copied.')
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('says that the location cannot be copied with no clipboard', async () => {
      vi.stubGlobal('navigator', {})
      try {
        view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => found('entity')} />)
        click(bodyRows()[0])
        await act(async () => {
          copyButton()?.click()
          await Promise.resolve()
        })
        expect(status()?.textContent).toContain('The location cannot be copied.')
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('shows no Copy location for a row with no file', () => {
      view.draw(<ProblemsPanel problems={[bareRow]} onGoTo={() => found('entity')} />)
      click(bodyRows()[0])
      expect(status()).not.toBeNull()
      expect(copyButton()).toBeUndefined()
    })

    it('shows the label of the file and the line when the place has the label of the file', () => {
      const result: PlaceResult = { found: true, place: { kind: 'type', componentType: 'ct_1' }, label: 'state.json:3' }
      view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => result} />)
      click(bodyRows()[0])
      expect(status()?.textContent).toContain('Shown in the component type: state.json:3')
    })

    it('keeps the selection on a new list with the same key, and drops it when the key leaves', () => {
      const other = row({ message: 'other' })
      view.draw(<ProblemsPanel problems={[entityRow, other]} onGoTo={() => found('entity')} />)
      click(bodyRows().find((each) => each.textContent.includes('bad value')))
      view.draw(
        <ProblemsPanel
          problems={[{ ...entityRow }, other, row({ message: 'third' })]}
          onGoTo={() => found('entity')}
        />,
      )
      expect(view.container.querySelector('tr[aria-selected="true"]')?.textContent).toContain('bad value')
      expect(status()).not.toBeNull()
      view.draw(<ProblemsPanel problems={[other]} onGoTo={() => found('entity')} />)
      expect(view.container.querySelector('tr[aria-selected="true"]')).toBeNull()
      expect(status()).toBeNull()
      view.draw(<ProblemsPanel problems={[entityRow, other]} onGoTo={() => found('entity')} />)
      expect(view.container.querySelector('tr[aria-selected="true"]')).toBeNull()
      expect(status()).toBeNull()
    })

    it('shows initialSelected as selected with its line', () => {
      view.draw(
        <ProblemsPanel
          problems={[entityRow, bareRow]}
          onGoTo={() => found('asset')}
          initialSelected={problemKey(bareRow)}
        />,
      )
      expect(view.container.querySelector('tr[aria-selected="true"]')?.textContent).toContain('no file')
      expect(status()?.textContent).toContain('Shown in the assets: Thing X')
    })

    it('shows the panel of the previous change with no onGoTo', () => {
      view.draw(<ProblemsPanel problems={[entityRow]} />)
      expect(view.container.querySelector('table')?.getAttribute('role')).toBeNull()
      click(bodyRows()[0])
      expect(status()).toBeNull()
      expect(view.container.querySelector('[role="region"]')?.getAttribute('tabindex')).toBe('0')
    })

    it('shows two rows with equal content with their own keys', () => {
      const onGoTo = vi.fn((): PlaceResult => found('entity'))
      view.draw(<ProblemsPanel problems={[row({ message: 'same' }), row({ message: 'same' })]} onGoTo={onGoTo} />)
      click(bodyRows()[1])
      expect(bodyRows().map((each) => each.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    })
  })
})
