import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { validateModel, type Model } from '@thrashplay/wishem-core'
import {
  collectViews,
  holdWarnings,
  Renderer,
  reportUnguarded,
  viewWarnings,
  type PortReader,
} from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guardViews, mergeViews } from './view-guard.js'
import { collectAppViews } from './views.js'
import { workbenchTabs } from './workbench-tabs.js'

const fixture = resolve(import.meta.dirname, '..', 'tests', 'fixtures', 'tool-tabs')
const readState = (): unknown => JSON.parse(readFileSync(resolve(fixture, 'model', 'state.json'), 'utf8'))
// The server copies the fixture over the base model of the workbench.
const folders = [resolve(import.meta.dirname, '..', '..', 'workbench', 'model'), resolve(fixture, 'model')]
const data = () => ({
  definitions: folders.flatMap((folder) =>
    readdirSync(resolve(folder, 'definitions')).map(
      (name) => JSON.parse(readFileSync(resolve(folder, 'definitions', name), 'utf8')) as unknown,
    ),
  ),
  entities: (readState() as { entities: unknown[] }).entities,
  assets: [],
})

const builtIn = collectAppViews()
const project = collectViews(
  import.meta.glob('../tests/fixtures/tool-tabs/views/*.view.json', { eager: true }),
  import.meta.glob('../tests/fixtures/tool-tabs/views/*.tsx', { eager: true }),
)

const model = (): Model => {
  const result = validateModel(data())
  if (!result.ok) {
    throw new Error(result.problems.map(({ message }) => message).join('\n'))
  }
  return result.model
}

describe('the fixture tool-tabs', () => {
  it('has a model with no error and no warning', () => {
    const result = validateModel(data())
    expect(result).toEqual(expect.objectContaining({ ok: true, warnings: [] }))
  })

  it('has views with no warning', () => {
    const { definitions } = model()
    expect(viewWarnings(project, definitions)).toEqual([])
    expect(holdWarnings(project, model())).toEqual([])
  })

  it('gives the app bar line and one tab for each tool', () => {
    const builtInTypes = new Set(builtIn.keys())
    const { bar, tools } = workbenchTabs(mergeViews(builtIn, project), model(), builtInTypes)
    expect(bar).toEqual(['e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'])
    expect(tools.map(({ label }) => label)).toEqual([
      'Mirror',
      'Tall',
      'Float',
      'Broken',
      'Generator',
      'Resize',
      'Recolor',
      'Crop',
      'Rotate',
      'Merge',
      'Split',
    ])
  })

  describe('the views', () => {
    let container: HTMLDivElement
    let root: Root

    beforeEach(() => {
      ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
      container = document.createElement('div')
      root = createRoot(container, { onCaughtError: reportUnguarded })
    })

    afterEach(() => {
      vi.restoreAllMocks()
      act(() => {
        root.unmount()
      })
    })

    const draw = (label: string) => {
      const value = model()
      const views = mergeViews(builtIn, project)
      const tool = workbenchTabs(views, value, new Set(builtIn.keys())).tools.find((entry) => entry.label === label)
      const port: PortReader = { read: () => ({ store: value }), subscribe: () => () => undefined }
      act(() => {
        root.render(<Renderer port={port} views={guardViews(views)} entities={tool ? [tool.id] : []} />)
      })
    }

    const headings = () => [...container.querySelectorAll('h2')].map((heading) => heading.textContent)

    it('draw Mirror with the entity Preview that it holds', () => {
      draw('Mirror')
      expect(headings()).toEqual(['Mirror', 'Preview'])
      expect(container.querySelector('input')).not.toBeNull()
    })

    it('draw the view error of Broken', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      draw('Broken')
      expect(container.querySelector('[role=group]')?.getAttribute('aria-label')).toBe(
        'The view Broken.tsx cannot be drawn.',
      )
    })

    it('draw the two covers of Float', () => {
      draw('Float')
      expect(container.querySelectorAll('[data-cover]')).toHaveLength(2)
    })

    it.each(['Tall', 'Generator', 'Resize'])('draw %s', (label) => {
      draw(label)
      expect(container.textContent).not.toBe('')
      expect(container.querySelector('[role=group]')).toBeNull()
    })
  })
})
