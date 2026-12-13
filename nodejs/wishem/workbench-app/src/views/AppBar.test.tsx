import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseSidecar, REACT_KIND, stubViewTools } from '@thrashplay/wishem-renderer-react'
import { createHub } from '@thrashplay/wishem-hub'
import { buildInputs, createBuildState } from '@thrashplay/wishem-product-build/part'
import {
  createExportState,
  EXPORT_RUNNER_ID,
  exportInputs,
  type ExportReport,
} from '@thrashplay/wishem-windows-export/part'
import { EXPORT_DOWNLOAD_PATH } from '../../scripts/export-routes.js'
import { PagePartsContext } from '../tools/page-parts.js'
import { collectAppViews } from '../views.js'
import view from './AppBar.js'
import type { Values } from './AppBar.view.gen.js'

const modelFolder = resolve(import.meta.dirname, '../../../workbench/model')
const definition = JSON.parse(
  readFileSync(resolve(modelFolder, 'definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json'), 'utf8'),
) as ComponentTypeDefinition
const sidecar = parseSidecar(JSON.parse(readFileSync(resolve(import.meta.dirname, 'AppBar.view.json'), 'utf8')))

const markup = (title: string | undefined) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    createElement(view, { title, renames: undefined, wishem: stubViewTools<Values>().tools }),
  )
  return container
}

const edit = async (outcome: Parameters<typeof stubViewTools<Values>>[0], text: string) => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const { tools, calls } = stubViewTools<Values>(outcome)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => {
    root.render(createElement(view, { title: 'Wishem', renames: undefined, wishem: tools }))
  })
  act(() => {
    container.querySelector('button')?.click()
  })
  act(() => {
    const input = container.querySelector('input')
    if (input) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
  await act(async () => {
    container.querySelector('input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await Promise.resolve()
  })
  const result = {
    calls,
    alert: container.querySelector('[role="alert"]')?.textContent,
    hasField: !!container.querySelector('input'),
  }
  act(() => {
    root.unmount()
  })
  container.remove()
  return result
}

describe('the AppBar view', () => {
  it('has a sidecar with the ID of the definition file of the base workbench', () => {
    expect(sidecar).toEqual({
      kind: REACT_KIND,
      componentType: definition.id,
      props: {
        title: 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62',
        renames: 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45',
      },
    })
  })

  it('is in the table of the views, under the ID of its component type', () => {
    expect(collectAppViews().get(definition.id)).toMatchObject({ sidecar: 'AppBar.view.json', view })
  })

  it('draws the app bar with the title', () => {
    expect(markup('Wishem').querySelector('h1')?.textContent).toBe('Wishem.')
  })

  it('draws the app bar with an empty title when the prop has no value', () => {
    const heading = markup(undefined).querySelector('h1')
    expect(heading).not.toBeNull()
    expect(heading?.textContent).toBe('.')
  })

  it('sends the new title with setField and shows the state "not saved" for a rejection', async () => {
    const { calls, alert } = await edit({ ok: false, reason: 'not-running', problems: [] }, 'Wishem studio')
    expect(calls).toEqual([{ kind: 'setField', name: 'title', value: 'Wishem studio' }])
    expect(alert).toBe('The title is not saved. The workbench does not run. Start it, and try again.')
  })

  it('closes the field when the outcome is accepted', async () => {
    const { calls, alert, hasField } = await edit({ ok: true, seq: 4 }, 'Wishem studio')
    expect(calls).toEqual([{ kind: 'setField', name: 'title', value: 'Wishem studio' }])
    expect(alert).toBeUndefined()
    expect(hasField).toBe(false)
  })

  const pressReset = async (outcome?: Parameters<typeof stubViewTools<Values>>[0]) => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const { tools, calls } = stubViewTools<Values>(outcome)
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    act(() => {
      root.render(createElement(view, { title: 'Wishem', renames: undefined, wishem: tools }))
    })
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent === 'Reset title')
        ?.click()
      await Promise.resolve()
    })
    const result = { calls, alert: container.querySelector('[role="alert"]')?.textContent }
    act(() => {
      root.unmount()
    })
    container.remove()
    return result
  }

  it('sends the custom event reset-title with the button', async () => {
    const { calls, alert } = await pressReset()
    expect(calls).toEqual([{ kind: 'send', name: 'reset-title' }])
    expect(alert).toBeUndefined()
  })

  it('shows the line of a rejection of reset-title', async () => {
    const { alert } = await pressReset({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'A fault of the script AppBar holds the construct.' }],
    })
    expect(alert).toBe('The title is not reset. A fault of the script AppBar holds the construct.')
  })

  it('tells that the workbench refused reset-title when no subsystem declares it (unknown-type)', async () => {
    const { alert } = await pressReset({ ok: false, reason: 'unknown-type', problems: [] })
    expect(alert).toBe('The title is not reset. The workbench refused the change.')
  })

  describe('with the part build', () => {
    const drawWithPart = (project: string | undefined) => {
      ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
      const hub = createHub({
        subsystems: project === undefined ? [] : [createBuildState({ project }), createExportState()],
      })
      hub.start()
      const port = hub.attach({ id: 'screen', kind: 'output' })
      const { tools, calls } = stubViewTools<Values>()
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      act(() => {
        root.render(
          createElement(
            PagePartsContext,
            { value: port },
            createElement(view, { title: 'Wishem', renames: undefined, wishem: tools }),
          ),
        )
      })
      return {
        container,
        calls,
        hub,
        done: () => {
          act(() => {
            root.unmount()
          })
          container.remove()
        },
      }
    }

    const choose = async (container: HTMLElement, name: string) => {
      const trigger = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.startsWith('Project'))
      act(() => {
        trigger?.focus()
      })
      act(() => {
        trigger?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
      })
      await act(async () => {
        for (let frame = 0; frame < 6; frame++) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
        }
      })
      act(() => {
        Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
          .find((item) => item.textContent === name)
          ?.click()
      })
    }

    it('passes the project name and the menu', () => {
      const { container, done } = drawWithPart('my-game')
      expect(container.querySelector('header')?.textContent).toBe('Wishem./my-gameProject▾Reset title')
      done()
    })

    it('submits build/start with Build', async () => {
      const { container, calls, done } = drawWithPart('my-game')
      await choose(container, 'Build')
      expect(calls).toEqual([{ kind: 'submit', input: buildInputs.start() }])
      done()
    })

    it('passes the state of the part', async () => {
      const { container, hub, done } = drawWithPart('my-game')
      const input = hub.attach({ id: 'screen-input', kind: 'input' })
      await act(async () => {
        await input.submit(buildInputs.start())
      })
      expect(container.querySelector('[role="status"]')?.textContent).toContain('Building')
      done()
    })

    it('shows no name and no menu with no part', () => {
      const { container, done } = drawWithPart(undefined)
      expect(container.querySelector('header')?.textContent).toBe('Wishem.Reset title')
      expect(Array.from(container.querySelectorAll('button')).some((b) => b.textContent.startsWith('Project'))).toBe(
        false,
      )
      done()
    })

    it('submits export/start with Export to Windows', async () => {
      const { container, calls, done } = drawWithPart('my-game')
      await choose(container, 'Export to Windows')
      expect(calls).toEqual([{ kind: 'submit', input: exportInputs.start() }])
      done()
    })

    it.each([
      [{ status: 'done', file: 'build/my-game-windows.zip' }, 'Exported: build/my-game-windows.zip Download'],
      [{ status: 'failed', lines: ['a line'] }, 'The export failed.a line'],
    ] as const)('passes the state of the part export: %o', async (result, text) => {
      const { container, hub, done } = drawWithPart('my-game')
      const page = hub.attach({ id: 'screen-input', kind: 'input' })
      const runner = hub.attach({ id: EXPORT_RUNNER_ID, kind: 'input' })
      let startSeq = 0
      await act(async () => {
        const started = await page.submit(exportInputs.start())
        startSeq = started.ok ? started.seq : 0
      })
      expect(container.querySelector('header [role="status"]')?.textContent).toContain('Building the game')
      await act(async () => {
        await runner.submit(exportInputs.report({ startSeq, ...result } as ExportReport))
      })
      expect(container.querySelector('p[role="status"], [role="alert"]')?.textContent).toBe(text)
      expect(container.querySelector('a[download]')?.getAttribute('href')).toBe(
        result.status === 'done' ? EXPORT_DOWNLOAD_PATH : undefined,
      )
      done()
    })
  })
})
