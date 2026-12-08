import type { WaitingScript } from '@thrashplay/wishem-update'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { connected, fakeStagePort, STAGE_OFF, updatePart } from '../test/stage.js'
import { useWaiting, waitText } from './script-fault.js'
import type { StageState } from './use-stage-link.js'

const PHASE = 'fld_22222222-2222-4222-8222-222222222222'
const SPEED = 'fld_33333333-3333-4333-8333-333333333333'
const wait: WaitingScript = { script: 'Color', componentType: 'ct_color', missing: [{ prop: 'phase', field: PHASE }] }

describe('waitText', () => {
  it('names the script, the field, the prop, and the component type', () => {
    expect(waitText(wait, 'Color')).toBe(
      `The script Color waits for the field ${PHASE} of the prop "phase". The component type Color does not have it. The script runs again when the field comes back or when the script changes.`,
    )
  })

  it('joins two fields with a comma, and says them', () => {
    const two = { ...wait, missing: [...wait.missing, { prop: 'speed', field: SPEED }] }
    expect(waitText(two, 'Color')).toBe(
      `The script Color waits for the field ${PHASE} of the prop "phase", the field ${SPEED} of the prop "speed". The component type Color does not have them. The script runs again when the field comes back or when the script changes.`,
    )
  })

  it('names the component type with the label, not with the script name', () => {
    expect(waitText(wait, 'Paint')).toContain('The component type Paint does not have it.')
  })
})

describe('useWaiting', () => {
  const read = (stage: StageState) => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    let value: readonly WaitingScript[] | undefined
    const Probe = () => {
      value = useWaiting(stage)
      return null
    }
    const root = createRoot(document.createElement('div'))
    act(() => {
      root.render(createElement(Probe))
    })
    act(() => {
      root.unmount()
    })
    return value
  }

  it('gives no item with no stage link or no part', () => {
    expect(read(STAGE_OFF)).toEqual([])
    expect(read({ state: 'connecting' })).toEqual([])
    expect(read(connected(fakeStagePort({})))).toEqual([])
  })

  it('gives the items of the part update, also while the link is down', () => {
    const port = fakeStagePort({ update: updatePart(null, { waiting: [wait] }) })
    expect(read(connected(port))).toEqual([wait])
    expect(read({ state: 'down', port })).toEqual([wait])
  })
})
