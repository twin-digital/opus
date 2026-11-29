import type { Model } from '@thrashplay/wishem-core'
import type { InputOutcome, InputPort } from '@thrashplay/wishem-renderer-react'
import { UPDATE_RESUME } from '@thrashplay/wishem-update'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeStagePort, updatePart } from '../test/stage.js'
import { ScriptFault } from './ScriptFault.js'

const COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const model: Model = {
  assets: [],
  definitions: [{ id: 'ct_1', label: 'AppBar', fields: [] }],
  entities: [
    {
      id: 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2',
      enabled: true,
      components: [{ id: COMPONENT, type: 'ct_1', enabled: true, fields: {} }],
    },
  ],
}
const appBarFault = {
  script: 'AppBar',
  event: 'changed',
  entity: 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2',
  component: COMPONENT,
  message: 'boom',
  seq: 3,
}

describe('ScriptFault', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  const draw = (parts: Record<string, unknown>, input?: InputPort) => {
    const port = fakeStagePort(parts)
    act(() => {
      root.render(<ScriptFault port={port} input={input} />)
    })
    return port
  }
  const resume = () => Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Resume')
  const press = async () => {
    await act(async () => {
      resume()?.click()
      await Promise.resolve()
    })
  }

  it('shows the callout with the line, the component name, and the button', () => {
    draw({ store: model, update: updatePart(appBarFault) })
    const alert = container.querySelector('[role="alert"]')
    expect(alert?.querySelector('[data-slot="title"]')?.textContent).toBe('Script error')
    expect(alert?.textContent).toContain(
      'The script AppBar failed at the event changed: boom. Correct the script, then press Resume.',
    )
    expect(alert?.textContent).toContain('AppBar C_5D1F8A3E')
    expect(resume()).toBeDefined()
  })

  it('shows the second sentence of a reference at the start', () => {
    const fault = {
      ...appBarFault,
      script: 'Generator',
      event: 'start',
      message: 'The reference "target" is not valid: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b.',
      reference: 'target',
    }
    draw({ store: model, update: updatePart(fault) })
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'The script Generator failed at the event start: The reference "target" is not valid: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b. Select a different component, or repair the target, then press Resume.',
    )
  })

  it('tells that the construct has the new code when a reload corrected the script', () => {
    const missed = { live: [], changed: {}, reloaded: [], corrected: ['AppBar'] }
    draw({ store: model, update: updatePart(appBarFault, { missed }) })
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'The script AppBar failed at the event changed: boom. The construct has the new code. Press Resume to continue.',
    )
    expect(resume()).toBeDefined()
  })

  it('sends update/resume when Resume is pressed', async () => {
    const submit = vi.fn<InputPort['submit']>(() => Promise.resolve({ ok: true, seq: 9 } as never))
    draw({ store: model, update: updatePart(appBarFault) }, { submit })
    await press()
    expect(submit).toHaveBeenCalledExactlyOnceWith({ type: UPDATE_RESUME })
  })

  it('shows the loading state and sends one input for two presses before the outcome', async () => {
    let done: (outcome: InputOutcome) => void = () => undefined
    const submit = vi.fn<InputPort['submit']>(
      () =>
        new Promise((resolve) => {
          done = resolve as (outcome: InputOutcome) => void
        }),
    )
    draw({ store: model, update: updatePart(appBarFault) }, { submit })
    await press()
    expect(resume()?.getAttribute('aria-busy')).toBe('true')
    await press()
    expect(submit).toHaveBeenCalledTimes(1)
    await act(async () => {
      done({ ok: true, seq: 9 })
      await Promise.resolve()
    })
    expect(resume()?.getAttribute('aria-busy')).toBeNull()
  })

  it('keeps the callout and shows the problem under the button when the hub refuses', async () => {
    const submit = vi.fn<InputPort['submit']>(() =>
      Promise.resolve({ ok: false, reason: 'invalid', problems: [{ message: 'No fault is held.' }] } as never),
    )
    draw({ store: model, update: updatePart(appBarFault) }, { submit })
    await press()
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Script error')
    expect(container.textContent).toContain('No fault is held.')
  })

  it('goes when the part update holds no fault', () => {
    const port = draw({ store: model, update: updatePart(appBarFault) })
    act(() => {
      port.set({ store: model, update: updatePart(null) })
    })
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('shows the text of a fault of the script process, with no button', () => {
    const fault = { ...appBarFault, script: 'workbench scripts', entity: '', component: '', message: 'It ended.' }
    draw({ store: model, update: updatePart(fault) })
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('The workbench scripts stopped: It ended.')
    expect(container.querySelector('button')).toBeNull()
    expect(container.textContent).not.toContain('Correct the script')
  })

  it('shows no callout without the part update', () => {
    draw({ store: model })
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })
})
