import type { ProductProblem } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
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
})
