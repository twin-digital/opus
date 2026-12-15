// The waits: none.
import { actions, type PipelineState, type Plan } from '@thrashplay/wishem-image-pipeline'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { heldRun, keyDown, loseFocus, pressAndSettle, typeInto } from '../test/drive.js'
import { ASSET, hashOf, pictures, RESULT, stateOf, viewOfState } from '../test/pipeline.js'
import { ResultPanel, type ResultPanelProps } from './ResultPanel.js'

const inputs = pictures(1, 2, 3)
const picked = stateOf({ result: { input: inputs, pick: hashOf(2) } })
const failed = (error: string) => ({ [RESULT]: { status: 'failed', error, digest: 'd1' } })
const noId = () => 'c_new'

describe('ResultPanel', () => {
  const screen = useRender()
  const run = vi.fn((_plan: Plan): Promise<string | undefined> => Promise.resolve(undefined))

  beforeEach(() => {
    run.mockReset()
  })

  const draw = (state: PipelineState, props: Partial<ResultPanelProps> = {}) => {
    screen.draw(
      <ResultPanel
        pipeline={viewOfState(state)}
        state={state}
        run={run}
        disabled={false}
        bytesUrl={(hash) => `bytes/${hash}`}
        {...props}
      />,
    )
  }
  const text = () => screen.container.textContent
  const field = (label: string) =>
    Array.from(screen.container.querySelectorAll('input')).find(
      (input) => input.labels?.[0]?.textContent === label,
    ) as HTMLInputElement
  const buttons = () => Array.from(screen.container.querySelectorAll<HTMLButtonElement>('button'))
  const button = (name: string) =>
    buttons().find((each) => (each.getAttribute('aria-label') ?? each.textContent) === name) as HTMLButtonElement
  const rows = () => Array.from(screen.container.querySelectorAll('[data-result-input]')).map((row) => row.textContent)
  const enter = async (label: string, value: string) => {
    typeInto(field(label), value)
    await act(async () => {
      keyDown(field(label), 'Enter')
      await Promise.resolve()
    })
  }

  it('shows the blank result with no input', () => {
    draw(stateOf())
    expect(text()).toContain('No input. The result is a blank picture.')
    expect(field('Blank color').value).toBe('#ff00ff')
    expect([field('Width').value, field('Height').value]).toEqual(['', ''])
    expect(text()).toContain('No pictures yet.')
  })

  it('shows one thumbnail for each input, the text Result for the pick, and Use for each other', () => {
    draw(picked)
    expect(rows()).toEqual(['Picture 1Use', 'Picture 2Result', 'Picture 3Use'])
    expect(screen.container.querySelectorAll('[data-result-input] img')).toHaveLength(3)
  })

  it('gives the result from the first input with no pick', () => {
    draw(stateOf({ result: { input: inputs } }))
    expect(rows()).toEqual(['Picture 1Result', 'Picture 2Use', 'Picture 3Use'])
  })

  it('shows the label of an input', () => {
    const state = stateOf()
    const pipeline = viewOfState(state)
    const input = [{ image: hashOf(1), label: 'Generate 1.3', notes: {} }]
    draw(state, { pipeline: { ...pipeline, result: { ...pipeline.result, input } } })
    expect(rows()).toEqual(['Generate 1.3Result'])
  })

  it('runs the plan of setResult with the pick', async () => {
    draw(picked)
    await pressAndSettle(button('Use Picture 3'))
    expect(run).toHaveBeenCalledExactlyOnceWith(actions.setResult(picked, { asset: ASSET, pick: hashOf(3) }))
  })

  it('runs the plan of setResult with the size, and with no size', async () => {
    const state = stateOf({ result: { width: 32, height: 32 } })
    draw(state)
    typeInto(field('Width'), '8')
    await enter('Height', '8')
    expect(run).toHaveBeenLastCalledWith(actions.setResult(state, { asset: ASSET, width: 8, height: 8 }))
    typeInto(field('Width'), '')
    await enter('Height', '')
    expect(run).toHaveBeenLastCalledWith(actions.setResult(state, { asset: ASSET, width: null, height: null }))
  })

  it('sends nothing for a size that is not valid', async () => {
    draw(stateOf())
    await enter('Width', '0')
    expect(text()).toContain('From 1 to 1024')
    expect(run).not.toHaveBeenCalled()
  })

  it('runs the plan of setResult with the color', async () => {
    const state = stateOf()
    draw(state)
    await enter('Blank color', '#00ff00')
    expect(run).toHaveBeenCalledExactlyOnceWith(actions.setResult(state, { asset: ASSET, blank: '#00ff00' }))
  })

  it('commits the color when the focus leaves the field', async () => {
    draw(stateOf())
    act(() => {
      field('Blank color').focus()
    })
    typeInto(field('Blank color'), '#00ff00')
    await act(async () => {
      field('Blank color').blur()
      await Promise.resolve()
    })
    expect(run).toHaveBeenCalledOnce()
  })

  it.each(['red', '#fff', '00ff00', ''])('shows Use the form #rrggbb for %o and sends nothing', async (value) => {
    draw(stateOf())
    await enter('Blank color', value)
    expect(text()).toContain('Use the form #rrggbb')
    expect(field('Blank color').getAttribute('aria-invalid')).toBe('true')
    expect(run).not.toHaveBeenCalled()
  })

  it('shows no run line for a current pipeline', () => {
    draw(stateOf())
    expect(button('Run again')).toBeUndefined()
    expect(button('Stop')).toBeUndefined()
  })

  it('shows the progress and Stop while the pipeline works, and runs the plan of stopStage', async () => {
    const state = stateOf({ tasks: { [RESULT]: { status: 'working', progress: 'Cropping', digest: 'd1' } } })
    draw(state)
    expect(text()).toContain('Working')
    expect(text()).toContain('Cropping')
    expect(button('Run again')).toBeUndefined()
    await pressAndSettle(button('Stop'))
    expect(run).toHaveBeenCalledExactlyOnceWith(actions.stopStage(state, { asset: ASSET }))
  })

  it('shows the error and Run again after a failed run, and runs the plan of runStage', async () => {
    const state = stateOf({ tasks: failed('The picture is not a PNG file.') })
    draw(state)
    expect(screen.container.querySelector('[data-shown-error]')?.textContent).toContain(
      'The picture is not a PNG file.',
    )
    await pressAndSettle(button('Run again'))
    expect(run).toHaveBeenCalledExactlyOnceWith(actions.runStage(state, { asset: ASSET }, noId))
  })

  it('shows the problem of the pipeline component and Run again', () => {
    draw(stateOf({ result: { problem: 'The asset of this pipeline is gone.' } }))
    expect(text()).toContain('The asset of this pipeline is gone.')
    expect(button('Run again')).toBeDefined()
  })

  it('lists the pictures of the result, newest first, with no check box', () => {
    const runs = [1, 2].map((number) => ({ image: hashOf(number), notes: { run: number, number: 1 } }))
    draw(stateOf({ result: { runs } }))
    const listed = Array.from(screen.container.querySelectorAll('[data-picture]')).map((row) => row.textContent)
    expect(listed).toEqual(['Result 2.1', 'Result 1.1'])
    expect(screen.container.querySelector('input[type="checkbox"]')).toBeNull()
  })

  it('disables a control while its plan runs, and shows the problem of a refusal', async () => {
    const held = heldRun()
    draw(picked, { run: held.run })
    await pressAndSettle(button('Use Picture 3'))
    expect(button('Use Picture 3').getAttribute('aria-disabled')).toBe('true')
    await held.end('The picture is gone.')
    expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('Not saved. The picture is gone.')
  })

  it('shows the problem of a refused color at the field', async () => {
    run.mockResolvedValueOnce('Refused.')
    draw(stateOf())
    await enter('Blank color', '#00ff00')
    expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('Not saved. Refused.')
  })

  it('disables the color while its plan runs, and gives it the focus again', async () => {
    const held = heldRun()
    draw(stateOf(), { run: held.run })
    act(() => {
      field('Blank color').focus()
    })
    await enter('Blank color', '#00ff00')
    expect(field('Blank color').disabled).toBe(true)
    loseFocus()
    expect(document.activeElement).toBe(document.body)
    await held.end()
    expect(field('Blank color').disabled).toBe(false)
    expect(document.activeElement).toBe(field('Blank color'))
  })

  it('disables each control with no input port', () => {
    draw(stateOf({ result: { input: inputs }, tasks: failed('No.') }), { disabled: true })
    const controls = Array.from(screen.container.querySelectorAll<HTMLInputElement>('input, button'))
    expect(controls).toHaveLength(6)
    expect(controls.filter((control) => !control.disabled)).toEqual([])
  })
})
