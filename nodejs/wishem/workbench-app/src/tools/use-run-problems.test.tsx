import type { Model, ProductProblem } from '@thrashplay/wishem-core'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { colorFault, connected, fakeStagePort, STAGE_OFF, updatePart } from '../test/stage.js'
import { useRunProblems } from './run-problems.js'
import type { StageState } from './use-stage-link.js'

const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const TYPE = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'

const model: Model = {
  definitions: [{ id: TYPE, label: 'Color', fields: [] }],
  entities: [{ id: ENTITY, enabled: true, components: [{ id: COMPONENT, type: TYPE, enabled: true, fields: {} }] }],
  assets: [],
}

describe('useRunProblems', () => {
  let container: HTMLDivElement
  let root: Root
  let latest: readonly ProductProblem[] | undefined

  const Probe = ({ port, stage }: { port: PortReader | undefined; stage: StageState }) => {
    latest = useRunProblems(port, stage)
    return null
  }
  const draw = (port: PortReader | undefined, stage: StageState) => {
    act(() => {
      root.render(<Probe port={port} stage={stage} />)
    })
  }

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    latest = undefined
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  const fault = () => colorFault({ entity: ENTITY, component: COMPONENT, line: 4 })

  it('gives the row of a fault, and no row when the fault is cleared', () => {
    const workbench = fakeStagePort({ product: model })
    const stage = fakeStagePort({ update: updatePart(fault()) })
    draw(workbench, connected(stage))
    expect(latest).toHaveLength(1)
    expect(latest?.[0]).toMatchObject({ source: 'run', file: 'Color.ts', line: 4 })
    act(() => {
      stage.set({ update: updatePart(null) })
    })
    expect(latest).toEqual([])
  })

  it('gives no row for the stage state off', () => {
    draw(fakeStagePort({ product: model }), STAGE_OFF)
    expect(latest).toEqual([])
  })

  it('drops the rows when the stage state changes from connected to off', () => {
    const workbench = fakeStagePort({ product: model })
    draw(workbench, connected(fakeStagePort({ update: updatePart(fault()) })))
    expect(latest).toHaveLength(1)
    draw(workbench, STAGE_OFF)
    expect(latest).toEqual([])
  })

  it('keeps the last rows with the stage state down', () => {
    const stage = fakeStagePort({ update: updatePart(fault()) })
    draw(fakeStagePort({ product: model }), connected(stage))
    const before = latest
    expect(before).toHaveLength(1)
    draw(fakeStagePort({ product: model }), { state: 'down', port: stage })
    expect(latest).toHaveLength(1)
    draw(fakeStagePort({ product: model }), { state: 'down', port: undefined })
    expect(latest).toEqual([])
  })

  it('gives the same array object while the parts do not change', () => {
    const workbench = fakeStagePort({ product: model })
    const stage = fakeStagePort({ update: updatePart(fault()) })
    draw(workbench, connected(stage))
    const first = latest
    draw(workbench, connected(stage))
    expect(latest).toBe(first)
    act(() => {
      workbench.set({ product: model, other: 1 })
    })
    expect(latest).toBe(first)
  })

  it('reads no part with no port', () => {
    draw(undefined, STAGE_OFF)
    expect(latest).toEqual([])
  })
})
