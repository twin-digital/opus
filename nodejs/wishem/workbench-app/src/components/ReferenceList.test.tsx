// The waits: a menu opens, at most 2000 ms in a test of 5000 ms (expected under 100 ms).
import { actions, ASSET_TYPE, type PipelineState, type Plan } from '@thrashplay/wishem-image-pipeline'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { stubShowModal } from '../test/dialog.js'
import { heldRun, keyDown, pressAndSettle, typeInto } from '../test/drive.js'
import {
  fixed,
  follows,
  generateStage,
  GENERATE_STAGE,
  referenceState,
  SHIP_ASSET,
  shipPipeline,
  type ReferenceStateOptions,
} from '../test/references.js'
import { useRender } from '../test/render.js'
import { ReferenceList, type ReferenceListProps } from './ReferenceList.js'

const WAIT = { timeout: 2000 }
const noId = () => 'c_new'
const two = [follows('hero', 'c_hero_result'), fixed('first try', 'Generate 1.2')]
/**
 * Each of these items can only stay with `keep`.
 */
const stuck = [follows('old', 'c_gone'), fixed('first try', 'Generate 0.1')]

describe('ReferenceList', () => {
  const screen = useRender()
  const run = vi.fn((_plan: Plan): Promise<string | undefined> => Promise.resolve(undefined))

  beforeEach(() => {
    stubShowModal()
    run.mockReset()
    run.mockResolvedValue(undefined)
  })

  const draw = (state: PipelineState, props: Partial<ReferenceListProps> = {}) => {
    screen.draw(
      <ReferenceList
        state={state}
        pipeline={shipPipeline(state)}
        stage={generateStage(state)}
        setting='references'
        run={run}
        disabled={false}
        bytesUrl={(hash) => `/bytes/${hash}`}
        {...props}
      />,
    )
    return state
  }
  const stateWith = (options: ReferenceStateOptions) => referenceState(options)
  const planOf = (state: PipelineState, references: Parameters<typeof actions.setReferences>[1]['references']) =>
    actions.setReferences(state, { asset: SHIP_ASSET, stage: GENERATE_STAGE, setting: 'references', references }, noId)

  const text = () => screen.container.textContent
  const rows = () => Array.from(screen.container.querySelectorAll('li'))
  const field = (name: string) =>
    screen.container.querySelector(`input[aria-label="Name of ${name}"]`) as HTMLInputElement
  const button = (name: string) =>
    Array.from(screen.container.querySelectorAll('button')).find(
      (each) => (each.getAttribute('aria-label') ?? each.textContent) === name,
    ) as HTMLButtonElement
  const add = () => button('Add a reference▾')
  const items = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const alert = () => screen.container.querySelector('[role="alert"]')?.textContent
  const openMenu = async () => {
    await pressAndSettle(add())
    await vi.waitFor(() => {
      expect(items().length).toBeGreaterThan(0)
    }, WAIT)
  }
  const choose = async (label: string) => {
    await openMenu()
    await pressAndSettle(items().find((item) => item.textContent === label) as HTMLElement)
  }
  const option = (name: string) =>
    Array.from(screen.container.querySelectorAll<HTMLButtonElement>('dialog button')).find((each) =>
      each.textContent.endsWith(name),
    ) as HTMLButtonElement
  const press = async (name: string) => {
    await pressAndSettle(button(name))
  }
  const rename = async (from: string, to: string) => {
    typeInto(field(from), to)
    await act(async () => {
      keyDown(field(from), 'Enter')
      await Promise.resolve()
    })
  }

  it('shows the heading and No reference pictures. with no item', () => {
    draw(stateWith({}))
    expect(screen.container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('References')
    expect(text()).toContain('No reference pictures.')
    expect(rows()).toHaveLength(0)
  })

  it('shows each item with its picture, its name, its kind, and Remove', () => {
    draw(stateWith({ items: two }))
    expect(rows()).toHaveLength(2)
    expect(rows()[0].querySelector('img')?.getAttribute('src')).toContain('/bytes/sha256-')
    expect(field('hero').value).toBe('hero')
    expect(rows()[0].textContent).toContain('assets/hero.png')
    expect(rows()[1].textContent).toContain('Generate 1.2 (fixed)')
    expect(button('Remove hero')).toBeDefined()
    expect(button('Remove first try')).toBeDefined()
  })

  it('shows that the asset of an item is gone', () => {
    draw(stateWith({ items: [follows('old', 'c_gone')] }))
    expect(rows()[0].textContent).toContain('an asset that is gone')
  })

  it('removes an item with the whole list and keep for each item that stays', async () => {
    const state = draw(stateWith({ items: [...stuck, follows('hero', 'c_hero_result')] }))
    const spy = vi.spyOn(actions, 'setReferences')
    await press('Remove hero')
    expect(spy).toHaveBeenCalledWith(
      state,
      {
        asset: SHIP_ASSET,
        stage: GENERATE_STAGE,
        setting: 'references',
        references: [
          { name: 'old', keep: 'old' },
          { name: 'first try', keep: 'first try' },
        ],
      },
      expect.any(Function),
    )
    spy.mockRestore()
    const expected = planOf(state, [
      { name: 'old', keep: 'old' },
      { name: 'first try', keep: 'first try' },
    ])
    expect(expected.ok).toBe(true)
    expect(run).toHaveBeenCalledExactlyOnceWith(expected)
  })

  it('renames an item with keep of its old name', async () => {
    const state = draw(stateWith({ items: stuck }))
    await rename('old', 'older')
    expect(run).toHaveBeenCalledExactlyOnceWith(
      planOf(state, [
        { name: 'older', keep: 'old' },
        { name: 'first try', keep: 'first try' },
      ]),
    )
  })

  it('renames at a leave of the field, and runs no plan with no change', async () => {
    draw(stateWith({ items: stuck }))
    await act(async () => {
      field('old').focus()
      field('old').blur()
      await Promise.resolve()
    })
    expect(run).not.toHaveBeenCalled()
    typeInto(field('old'), 'older')
    await act(async () => {
      field('old').focus()
      field('old').blur()
      await Promise.resolve()
    })
    expect(run).toHaveBeenCalledOnce()
  })

  it('shows the refusal of a name that is not unique, and keeps the text', async () => {
    run.mockImplementation((plan) => Promise.resolve(plan.ok ? undefined : plan.problem))
    draw(stateWith({ items: two }))
    await rename('first try', 'hero')
    expect(alert()).toBe('Not saved. The name "hero" is used two times.')
    expect(field('first try').value).toBe('hero')
    expect(field('first try').getAttribute('aria-invalid')).toBe('true')
  })

  it('shows the pictures of the picture of an asset: an item with the name of the asset', async () => {
    const state = draw(stateWith({ items: stuck }))
    await choose('An image asset...')
    expect(option('hero').textContent).toContain('hero')
    expect(screen.container.querySelectorAll('dialog button')).toHaveLength(2)
    await pressAndSettle(option('hero'))
    expect(screen.container.querySelector('dialog')).toBeNull()
    expect(run).toHaveBeenCalledExactlyOnceWith(
      planOf(state, [
        { name: 'old', keep: 'old' },
        { name: 'first try', keep: 'first try' },
        { name: 'hero', asset: 'a_hero' },
      ]),
    )
  })

  it('gives a new item a name that no item has', async () => {
    const state = draw(stateWith({ items: [follows('hero', 'c_gone')] }))
    await choose('An image asset...')
    await pressAndSettle(option('hero'))
    expect(run).toHaveBeenCalledExactlyOnceWith(
      planOf(state, [
        { name: 'hero', keep: 'hero' },
        { name: 'hero 2', asset: 'a_hero' },
      ]),
    )
  })

  it('adds a picture of this asset with its label as the name', async () => {
    const state = draw(stateWith({ items: stuck }))
    await choose('A picture of this asset...')
    await pressAndSettle(option('Generate 1.2'))
    expect(run).toHaveBeenCalledExactlyOnceWith(
      planOf(state, [
        { name: 'old', keep: 'old' },
        { name: 'first try', keep: 'first try' },
        { name: 'Generate 1.2', picture: 'Generate 1.2' },
      ]),
    )
  })

  it('disables an asset that would make a loop, with the reason', async () => {
    draw(stateWith({ loop: true }))
    await choose('An image asset...')
    expect(option('hero').getAttribute('aria-disabled')).toBe('true')
    expect(screen.container.querySelector('dialog')?.textContent).toContain('makes a loop: assets/ship.png')
  })

  it('says that there is no other asset, and no picture', async () => {
    draw(stateWith({ alone: true, runs: false }))
    await choose('An image asset...')
    expect(screen.container.querySelector('dialog')?.textContent).toContain('No other image asset.')
    await press('Cancel')
    await choose('A picture of this asset...')
    expect(screen.container.querySelector('dialog')?.textContent).toContain('No pictures of this asset yet.')
  })

  it('gives the focus to Add a reference after a close with no choice', async () => {
    draw(stateWith({}))
    await choose('An image asset...')
    await press('Cancel')
    expect(document.activeElement).toBe(add())
    expect(run).not.toHaveBeenCalled()
  })

  it('gives the focus to the name field of the new item', async () => {
    draw(stateWith({}))
    await choose('An image asset...')
    await pressAndSettle(option('hero'))
    draw(stateWith({ items: [follows('hero', 'c_hero_result')] }))
    expect(document.activeElement).toBe(field('hero'))
  })

  it('gives the focus to the next item after Remove, and to Add a reference after the last one', async () => {
    draw(stateWith({ items: two }))
    button('Remove hero').focus()
    await press('Remove hero')
    draw(stateWith({ items: two.slice(1) }))
    expect(document.activeElement).toBe(field('first try'))
    button('Remove first try').focus()
    await press('Remove first try')
    draw(stateWith({}))
    expect(document.activeElement).toBe(add())
  })

  it('disables Add a reference with four items', () => {
    draw(stateWith({ items: [1, 2, 3, 4].map((digit) => fixed(`n${digit}`, `Generate 1.${digit}`)) }))
    expect(add().disabled).toBe(true)
  })

  it('takes one item for the stage type Asset, and offers no picture of this asset', async () => {
    const state = stateWith({})
    const stage = { ...generateStage(state), type: ASSET_TYPE }
    draw(state, { stage })
    await openMenu()
    expect(items().map((item) => item.textContent)).toEqual(['An image asset...'])
  })

  it('disables Add a reference of the stage type Asset with one item', () => {
    const state = stateWith({ items: two.slice(0, 1) })
    draw(state, { stage: { ...generateStage(state), type: ASSET_TYPE } })
    expect(add().disabled).toBe(true)
  })

  it('shows Saving and disables the controls while the plan runs', async () => {
    const held = heldRun()
    draw(stateWith({ items: two }), { run: held.run })
    await press('Remove hero')
    expect(text()).toContain('Saving')
    expect(field('first try').disabled).toBe(true)
    expect(add().disabled).toBe(true)
    await held.end()
    expect(text()).not.toContain('Saving')
  })

  it('shows the problem of a plan that is not saved', async () => {
    run.mockResolvedValue('The workbench does not run.')
    draw(stateWith({ items: two }))
    await press('Remove hero')
    expect(alert()).toBe('Not saved. The workbench does not run.')
  })

  it('disables each control', () => {
    draw(stateWith({ items: two }), { disabled: true })
    expect(field('hero').disabled).toBe(true)
    expect(button('Remove hero').disabled).toBe(true)
    expect(add().disabled).toBe(true)
  })

  it('names a setting that is not references', () => {
    const state = stateWith({})
    draw(state, { setting: 'overlay' })
    expect(screen.container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('References: overlay')
  })

  it('holds the first state of a specimen', () => {
    draw(stateWith({ items: two }), {
      initial: { state: 'not-saved', reason: 'The name "hero" is used two times.', row: 'first try', draft: 'hero' },
    })
    expect(field('first try').value).toBe('hero')
    expect(alert()).toBe('Not saved. The name "hero" is used two times.')
  })
})
