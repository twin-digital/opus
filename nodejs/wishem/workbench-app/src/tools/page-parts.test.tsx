import { BUILD_ID, buildInputs, createBuildState } from '@thrashplay/wishem-product-build/part'
import { createHub } from '@thrashplay/wishem-hub'
import { createExportState, EXPORT_ID, exportInputs } from '@thrashplay/wishem-windows-export/part'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { PagePartsContext, useBuildPart, useExportPart } from './page-parts.js'

describe('useBuildPart', () => {
  const view = useRender()

  const setup = () => {
    const hub = createHub({ subsystems: [createBuildState({ project: 'my-game' })] })
    hub.start()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const input = hub.attach({ id: 'screen-input', kind: 'input' })
    const seen: unknown[] = []
    const Probe = () => {
      seen.push(useBuildPart())
      return null
    }
    return { output, input, seen, Probe }
  }

  it('gives the part of the port', () => {
    const { output, seen, Probe } = setup()
    view.draw(
      <PagePartsContext value={output}>
        <Probe />
      </PagePartsContext>,
    )
    expect(seen[0]).toEqual(output.read()[BUILD_ID])
    expect(seen[0]).toMatchObject({ project: 'my-game', state: { status: 'idle' } })
  })

  it('draws again when the part changes', async () => {
    const { output, input, seen, Probe } = setup()
    view.draw(
      <PagePartsContext value={output}>
        <Probe />
      </PagePartsContext>,
    )
    await act(async () => {
      await input.submit(buildInputs.start())
    })
    expect(seen).toHaveLength(2)
    expect(seen[1]).toMatchObject({ state: { status: 'running' } })
  })

  it('gives no value with no port', () => {
    const { seen, Probe } = setup()
    view.draw(
      <PagePartsContext value={undefined}>
        <Probe />
      </PagePartsContext>,
    )
    expect(seen).toEqual([undefined])
  })

  it('gives no value outside a provider', () => {
    const { seen, Probe } = setup()
    view.draw(<Probe />)
    expect(seen).toEqual([undefined])
  })
})

describe('useExportPart', () => {
  const view = useRender()

  const setup = () => {
    const hub = createHub({ subsystems: [createExportState()] })
    hub.start()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const input = hub.attach({ id: 'screen-input', kind: 'input' })
    const seen: unknown[] = []
    const Probe = () => {
      seen.push(useExportPart())
      return null
    }
    return { output, input, seen, Probe }
  }

  it('gives the part of the port', () => {
    const { output, seen, Probe } = setup()
    view.draw(
      <PagePartsContext value={output}>
        <Probe />
      </PagePartsContext>,
    )
    expect(seen[0]).toBe(output.read()[EXPORT_ID])
    expect(seen[0]).toEqual({ state: { status: 'idle' } })
  })

  it('draws again when the part changes', async () => {
    const { output, input, seen, Probe } = setup()
    view.draw(
      <PagePartsContext value={output}>
        <Probe />
      </PagePartsContext>,
    )
    await act(async () => {
      await input.submit(exportInputs.start())
    })
    expect(seen).toHaveLength(2)
    expect(seen[1]).toMatchObject({ state: { status: 'running', step: 'build' } })
  })

  it('gives no value with no port', () => {
    const { seen, Probe } = setup()
    view.draw(
      <PagePartsContext value={undefined}>
        <Probe />
      </PagePartsContext>,
    )
    expect(seen).toEqual([undefined])
  })
})
