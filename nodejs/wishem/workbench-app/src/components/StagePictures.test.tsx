// The waits: none.
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { heldRun, loseFocus, pressAndSettle } from '../test/drive.js'
import { hashOf } from '../test/pipeline.js'
import { StagePictures, type PictureActions, type PictureSelection } from './StagePictures.js'
import { stubShowModal } from '../test/dialog.js'

const runs = Array.from({ length: 12 }, (_, index) => ({
  image: hashOf(index % 10),
  label: `Flip 1.${index + 1}`,
  notes: {},
}))

describe('StagePictures', () => {
  const screen = useRender()
  const draw = (count: number) => {
    screen.draw(<StagePictures runs={runs.slice(0, count)} bytesUrl={(hash) => `bytes/${hash}`} />)
  }
  const listed = () => Array.from(screen.container.querySelectorAll('[data-picture]')).map((row) => row.textContent)
  const more = () => screen.container.querySelector('button')

  it('shows No pictures yet. with none', () => {
    draw(0)
    expect(screen.container.textContent).toContain('No pictures yet.')
  })

  it('shows eight pictures with no button', () => {
    draw(8)
    expect(listed()).toHaveLength(8)
    expect(more()).toBeNull()
  })

  it('shows the eight newest of twelve, and each after Show all 12', async () => {
    draw(12)
    expect(listed()).toHaveLength(8)
    expect(listed()[0]).toBe('Flip 1.12')
    expect(more()?.textContent).toBe('Show all 12')
    await pressAndSettle(more() as HTMLButtonElement)
    expect(listed()).toHaveLength(12)
    expect(listed()[11]).toBe('Flip 1.1')
  })

  it('shows what made a picture from its notes', () => {
    screen.draw(
      <StagePictures
        runs={[{ image: hashOf(1), label: 'Generate 1.1', notes: { prompt: 'a ship', references: 'hero' } }]}
        bytesUrl={(hash) => `bytes/${hash}`}
      />,
    )
    expect(listed()).toEqual(['Generate 1.1"a ship" · references hero'])
  })

  it('has no check box with no selection', () => {
    draw(2)
    expect(screen.container.querySelector('input')).toBeNull()
  })

  it('shows Picture <n> for a picture with no label', () => {
    screen.draw(<StagePictures runs={[{ image: hashOf(1), notes: {} }]} bytesUrl={(hash) => `bytes/${hash}`} />)
    expect(listed()).toEqual(['Picture 1'])
  })

  describe('with a selection', () => {
    const four = runs.slice(0, 4)
    const onSelect = vi.fn((_pictures: readonly string[]): Promise<string | undefined> => Promise.resolve(undefined))

    beforeEach(() => {
      onSelect.mockReset()
    })

    const select = (output: PictureSelection['output'], props: Partial<PictureSelection> = {}) => {
      screen.draw(
        <StagePictures
          runs={four}
          bytesUrl={(hash) => `bytes/${hash}`}
          selection={{ output, disabled: false, onSelect, ...props }}
        />,
      )
    }
    const boxes = () => Array.from(screen.container.querySelectorAll<HTMLInputElement>('input'))
    const box = (label: string) =>
      boxes().find((each) => each.getAttribute('aria-label') === `${label} in the output`) as HTMLInputElement
    const checked = () => boxes().map((each) => each.checked)

    it('names each check box, and sets it for a picture of the output', () => {
      select([four[0], four[2]])
      expect(boxes().map((each) => each.getAttribute('aria-label'))).toEqual(
        ['Flip 1.4', 'Flip 1.3', 'Flip 1.2', 'Flip 1.1'].map((label) => `${label} in the output`),
      )
      expect(checked()).toEqual([false, true, false, true])
      expect(screen.container.textContent).toContain('In the output')
    })

    it('gives the new set in the order of the runs', async () => {
      select([four[2]])
      await pressAndSettle(box('Flip 1.1'))
      expect(onSelect).toHaveBeenLastCalledWith(['Flip 1.1', 'Flip 1.3'])
      select([four[0], four[2]])
      await pressAndSettle(box('Flip 1.3'))
      expect(onSelect).toHaveBeenLastCalledWith(['Flip 1.1'])
    })

    it('holds one picture after three of four check boxes are cleared', async () => {
      let output = four
      onSelect.mockImplementation((labels) => {
        output = four.filter(({ label }) => labels.includes(label))
        return Promise.resolve(undefined)
      })
      select(output)
      for (const label of ['Flip 1.1', 'Flip 1.2', 'Flip 1.3']) {
        await pressAndSettle(box(label))
        select(output)
      }
      expect(output.map(({ label }) => label)).toEqual(['Flip 1.4'])
      expect(checked()).toEqual([true, false, false, false])
    })

    it('gives the hash of a picture with no label', async () => {
      const bare = [
        { image: hashOf(1), notes: {} },
        { image: hashOf(2), notes: {} },
      ]
      screen.draw(
        <StagePictures
          runs={bare}
          bytesUrl={(hash) => `bytes/${hash}`}
          selection={{ output: bare, disabled: false, onSelect }}
        />,
      )
      await pressAndSettle(boxes()[0])
      expect(onSelect).toHaveBeenCalledExactlyOnceWith([hashOf(1)])
    })

    it('disables each check box while the plan runs, shows the problem, and gives the box the focus again', async () => {
      const held = heldRun()
      select([four[0]], { onSelect: held.run })
      act(() => {
        box('Flip 1.2').focus()
      })
      await pressAndSettle(box('Flip 1.2'))
      expect(boxes().map((each) => each.disabled)).toEqual([true, true, true, true])
      expect(screen.container.textContent).toContain('Saving')
      loseFocus()
      expect(document.activeElement).toBe(document.body)
      await held.end('The picture is refused.')
      expect(boxes().map((each) => each.disabled)).toEqual([false, false, false, false])
      expect(document.activeElement).toBe(box('Flip 1.2'))
      expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('Not saved. The picture is refused.')
      expect(screen.container.querySelector('[role="alert"]')?.closest('[data-picture]')?.textContent).toContain(
        'Flip 1.2',
      )
    })

    it('disables each check box with no input port', () => {
      select([], { disabled: true })
      expect(boxes().map((each) => each.disabled)).toEqual([true, true, true, true])
    })

    it('draws a first state saving, for the style guide', () => {
      select([], { initial: { picture: 0, state: 'saving' } })
      expect(screen.container.textContent).toContain('Saving')
      expect(boxes().every((each) => each.disabled)).toBe(true)
    })

    it('draws a first refusal', () => {
      select([], { initial: { picture: 1, state: 'not-saved', reason: 'The workbench does not run.' } })
      expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe(
        'Not saved. The workbench does not run.',
      )
    })
  })

  it('shows the badge Picked on a picture with the note picked', () => {
    screen.draw(
      <StagePictures
        runs={[
          { image: hashOf(1), label: 'Flip 1.1', notes: { picked: true } },
          { image: hashOf(2), label: 'Flip 1.2', notes: {} },
        ]}
        bytesUrl={(hash) => `bytes/${hash}`}
      />,
    )
    const rows = Array.from(screen.container.querySelectorAll('[data-picture]'))
    expect(rows[1]?.textContent).toContain('Picked')
    expect(rows[0]?.textContent).not.toContain('Picked')
  })

  describe('with the menu of a picture', () => {
    const WAIT = { timeout: 2000 }
    const four = runs.slice(0, 4)
    const onPromote = vi.fn((_label: string): Promise<string | undefined> => Promise.resolve(undefined))
    const onRemove = vi.fn((_label: string, _force: boolean): Promise<string | undefined> => Promise.resolve(undefined))

    beforeEach(() => {
      stubShowModal()
      onPromote.mockReset()
      onPromote.mockResolvedValue(undefined)
      onRemove.mockReset()
      onRemove.mockResolvedValue(undefined)
    })

    const menu = (props: Partial<PictureActions> = {}): PictureActions => ({
      disabled: false,
      referenced: () => false,
      kept: () => false,
      onPromote,
      onRemove,
      ...props,
    })
    const withMenu = (
      props: Partial<PictureActions> = {},
      output: readonly (typeof runs)[number][] = [],
      list = four,
    ) => {
      screen.draw(
        <StagePictures
          runs={list}
          bytesUrl={(hash) => `bytes/${hash}`}
          selection={{ output, disabled: false, onSelect: () => Promise.resolve(undefined) }}
          menu={menu(props)}
        />,
      )
    }
    const trigger = (label: string) =>
      Array.from(screen.container.querySelectorAll('button')).find((candidate) =>
        candidate.textContent.startsWith(`Menu of ${label}`),
      ) as HTMLButtonElement
    const items = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    const choose = async (label: string, item: string) => {
      await pressAndSettle(trigger(label))
      await vi.waitFor(() => {
        expect(items().length).toBeGreaterThan(0)
      }, WAIT)
      await pressAndSettle(items().find((found) => found.textContent.startsWith(item)) as HTMLElement)
    }
    const dialog = () => screen.container.querySelector('dialog')

    it('has a menu button for each picture, and none without a menu', () => {
      withMenu()
      expect(Array.from(screen.container.querySelectorAll('[data-picture-menu]'))).toHaveLength(4)
      draw(2)
      expect(screen.container.querySelector('[data-picture-menu]')).toBeNull()
    })

    it('removes a picture that nothing keeps at once, with no dialog and no force', async () => {
      withMenu()
      await choose('Flip 1.2', 'Remove')
      await vi.waitFor(() => {
        expect(onRemove).toHaveBeenCalledExactlyOnceWith('Flip 1.2', false)
      }, WAIT)
      expect(dialog()).toBeNull()
    })

    it('asks before the removal of a picked picture, and gives force after the confirmation', async () => {
      const picked = four.map((one, index) => (index === 1 ? { ...one, notes: { picked: true } } : one))
      withMenu({}, [], picked)
      await choose('Flip 1.2', 'Remove')
      await vi.waitFor(() => {
        expect(dialog()?.textContent).toContain('Remove Flip 1.2? A restore of an earlier state can need it.')
      }, WAIT)
      expect(onRemove).not.toHaveBeenCalled()
      const confirm = Array.from(dialog()?.querySelectorAll('button') ?? []).find((b) => b.textContent === 'Remove')
      await pressAndSettle(confirm as HTMLElement)
      expect(onRemove).toHaveBeenCalledExactlyOnceWith('Flip 1.2', true)
      expect(dialog()).toBeNull()
    })

    it('asks before the removal of a picture that a state names, and a cancel removes nothing', async () => {
      withMenu({ kept: (image) => image === four[0].image })
      await choose('Flip 1.1', 'Remove')
      await vi.waitFor(() => {
        expect(dialog()).not.toBeNull()
      }, WAIT)
      const cancel = Array.from(dialog()?.querySelectorAll('button') ?? []).find((b) => b.textContent === 'Cancel')
      await pressAndSettle(cancel as HTMLElement)
      expect(onRemove).not.toHaveBeenCalled()
      expect(dialog()).toBeNull()
    })

    it('disables Remove for a picture of the output, and for a reference', async () => {
      withMenu({ referenced: (image) => image === four[0].image }, [four[1]])
      await pressAndSettle(trigger('Flip 1.2'))
      await vi.waitFor(() => {
        expect(items().map((item) => item.textContent)).toEqual(['Make its own asset', 'Remove · In the output'])
      }, WAIT)
    })

    it('says A reference uses it for a picture of a reference', async () => {
      withMenu({ referenced: (image) => image === four[0].image })
      await pressAndSettle(trigger('Flip 1.1'))
      await vi.waitFor(() => {
        expect(items().map((item) => item.textContent)).toEqual(['Make its own asset', 'Remove · A reference uses it'])
      }, WAIT)
    })

    it('disables Remove with the reason of the menu while the states are not read', async () => {
      withMenu({ waiting: 'Earlier states not read' })
      await pressAndSettle(trigger('Flip 1.1'))
      await vi.waitFor(() => {
        expect(items()[1]?.textContent).toBe('Remove · Earlier states not read')
      }, WAIT)
    })

    it('promotes the picture of the label', async () => {
      withMenu()
      await choose('Flip 1.3', 'Make its own asset')
      await vi.waitFor(() => {
        expect(onPromote).toHaveBeenCalledExactlyOnceWith('Flip 1.3')
      }, WAIT)
    })

    it('shows the problem of a refused removal in the row of the picture', async () => {
      onRemove.mockResolvedValue('The picture Flip 1.2 is in the output.')
      withMenu()
      await choose('Flip 1.2', 'Remove')
      await vi.waitFor(() => {
        expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe(
          'Not saved. The picture Flip 1.2 is in the output.',
        )
      }, WAIT)
      expect(screen.container.querySelector('[role="alert"]')?.closest('[data-picture]')?.textContent).toContain(
        'Flip 1.2',
      )
    })

    it('moves the focus to the menu button of the next picture after a removal', async () => {
      withMenu()
      await choose('Flip 1.3', 'Remove')
      await vi.waitFor(() => {
        expect(onRemove).toHaveBeenCalledOnce()
      }, WAIT)
      withMenu(
        {},
        [],
        four.filter((one) => one.label !== 'Flip 1.3'),
      )
      expect(document.activeElement).toBe(trigger('Flip 1.2'))
    })

    it('moves the focus to the previous picture after the removal of the last one', async () => {
      withMenu()
      await choose('Flip 1.1', 'Remove')
      await vi.waitFor(() => {
        expect(onRemove).toHaveBeenCalledOnce()
      }, WAIT)
      withMenu({}, [], four.slice(1))
      expect(document.activeElement).toBe(trigger('Flip 1.2'))
    })

    it('disables each menu button with no input port', () => {
      withMenu({ disabled: true })
      const triggers = Array.from(screen.container.querySelectorAll<HTMLButtonElement>('[data-picture-menu] button'))
      expect(triggers.map((found) => found.disabled)).toEqual([true, true, true, true])
    })
  })
})
