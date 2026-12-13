import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { AppBar, type AppBarProps, type RenameOutcome } from './AppBar.js'
import { useRender } from '../test/render.js'

const render = (title: string) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<AppBar title={title} />)
  return container
}

describe('AppBar', () => {
  it('is a header element with the night surface and on-night text', () => {
    const header = render('Wishem').firstElementChild
    expect(header?.tagName).toBe('HEADER')
    expect(header?.classList.contains('bg-night')).toBe(true)
    expect(header?.classList.contains('text-on-night')).toBe(true)
  })

  it('shows the title in a heading 1 in the display typeface, in lowercase by style', () => {
    const heading = render('Wishem').querySelector('h1')
    expect(heading).not.toBeNull()
    expect(heading?.classList.contains('font-display')).toBe(true)
    expect(heading?.classList.contains('lowercase')).toBe(true)
  })

  it('keeps the text of the heading as the title was given', () => {
    const heading = render('Wishem').querySelector('h1')
    heading?.querySelector('[aria-hidden="true"]')?.remove()
    expect(heading?.textContent).toBe('Wishem')
  })

  it('draws the full stop in maker, hidden from a screen reader', () => {
    const stop = render('Wishem').querySelector('h1 [aria-hidden="true"]')
    expect(stop?.textContent).toBe('.')
    expect(stop?.classList.contains('text-maker')).toBe(true)
  })

  it('cuts a long title with an ellipsis', () => {
    const heading = render('A very long title').querySelector('h1')
    expect(heading?.classList.contains('truncate')).toBe(true)
  })
})

interface Deferred {
  promise: Promise<RenameOutcome>
  resolve: (outcome: RenameOutcome) => void
}

const defer = (): Deferred => {
  let resolve: Deferred['resolve'] = () => undefined
  const promise = new Promise<RenameOutcome>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('AppBar that edits its title', () => {
  let container: HTMLDivElement
  let root: Root
  let errors: MockInstance<typeof console.error>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    const calls = errors.mock.calls.length
    errors.mockRestore()
    expect(calls).toBe(0)
  })

  const draw = (props: AppBarProps) => {
    act(() => {
      root.render(<AppBar {...props} />)
    })
  }
  const button = () => container.querySelector<HTMLButtonElement>('h1 button')
  const field = () => container.querySelector<HTMLInputElement>('input')
  const alert = () => container.querySelector('[role="alert"]')
  const open = () => {
    act(() => {
      button()?.click()
    })
  }
  const type = (text: string) => {
    act(() => {
      const input = field()
      if (input) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
  }
  const press = (key: string) => {
    act(() => {
      field()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    })
  }
  const blur = () => {
    act(() => {
      field()?.blur()
    })
  }
  const flush = async () => {
    await act(async () => {
      await Promise.resolve()
    })
  }
  const saved: RenameOutcome = { saved: true }
  const rejected = (reason: string): RenameOutcome => ({ saved: false, reason })

  it('shows the title as a button in the heading, with the name of the title', () => {
    draw({ title: 'Wishem', onRename: () => Promise.resolve(saved) })
    expect(button()?.textContent).toContain('Wishem')
    expect(button()?.getAttribute('title')).toBe('Change the title')
    const heading = container.querySelector('h1')
    heading?.querySelector('[aria-hidden="true"]')?.remove()
    expect(heading?.textContent).toBe('Wishem')
    expect(field()).toBeNull()
  })

  it('shows no button and the heading with no rename function', () => {
    draw({ title: 'Wishem' })
    expect(container.querySelector('button')).toBeNull()
    expect(container.querySelector('h1')?.textContent).toBe('Wishem.')
  })

  it('opens a field with the title, not in lowercase, all selected and focused', () => {
    draw({ title: 'Wishem', onRename: () => Promise.resolve(saved) })
    open()
    const input = field()
    expect(input?.value).toBe('Wishem')
    expect(input?.classList.contains('lowercase')).toBe(false)
    expect(document.activeElement).toBe(input)
    expect([input?.selectionStart, input?.selectionEnd]).toEqual([0, 6])
  })

  it('calls the rename function one time with the text when Enter is pressed', async () => {
    const onRename = vi.fn(() => Promise.resolve(saved))
    draw({ title: 'Wishem', onRename })
    open()
    type('Wishem studio')
    press('Enter')
    await flush()
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Wishem studio')
  })

  it('calls the rename function one time when the focus leaves the field', async () => {
    const onRename = vi.fn(() => Promise.resolve(saved))
    draw({ title: 'Wishem', onRename })
    open()
    type('Wishem studio')
    blur()
    await flush()
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Wishem studio')
  })

  it('calls the rename function one time when Enter is followed by a move of the focus', () => {
    const onRename = vi.fn(() => defer().promise)
    draw({ title: 'Wishem', onRename })
    open()
    type('Wishem studio')
    press('Enter')
    blur()
    expect(onRename).toHaveBeenCalledTimes(1)
  })

  it('calls the rename function one time when Enter is pressed two times while it saves', () => {
    const onRename = vi.fn(() => defer().promise)
    draw({ title: 'Wishem', onRename })
    open()
    type('Wishem studio')
    press('Enter')
    press('Enter')
    expect(onRename).toHaveBeenCalledTimes(1)
  })

  it('closes the field with no call on Escape, and puts the focus on the title button', () => {
    const onRename = vi.fn(() => Promise.resolve(saved))
    draw({ title: 'Wishem', onRename })
    open()
    type('Other')
    press('Escape')
    expect(field()).toBeNull()
    expect(onRename).not.toHaveBeenCalled()
    expect(button()?.textContent).toContain('Wishem')
    expect(document.activeElement).toBe(button())
  })

  it('closes the field with no call for an empty text', () => {
    const onRename = vi.fn(() => Promise.resolve(saved))
    draw({ title: 'Wishem', onRename })
    open()
    type('')
    press('Enter')
    expect(field()).toBeNull()
    expect(onRename).not.toHaveBeenCalled()
  })

  it('closes the field with no call for the same title', () => {
    const onRename = vi.fn(() => Promise.resolve(saved))
    draw({ title: 'Wishem', onRename })
    open()
    press('Enter')
    expect(field()).toBeNull()
    expect(onRename).not.toHaveBeenCalled()
  })

  it('makes the field read-only and busy with the label SAVING while it waits', () => {
    const onRename = vi.fn(() => defer().promise)
    draw({ title: 'Wishem', onRename })
    open()
    type('Wishem studio')
    press('Enter')
    expect(field()?.readOnly).toBe(true)
    expect(field()?.getAttribute('aria-busy')).toBe('true')
    const label = container.querySelector('header span.font-mono')
    expect(label?.textContent).toBe('Saving')
    expect(label?.classList.contains('uppercase')).toBe(true)
    expect(label?.classList.contains('text-on-night')).toBe(true)
  })

  it('does nothing on Escape while it saves', () => {
    const onRename = vi.fn(() => defer().promise)
    draw({ title: 'Wishem', onRename })
    open()
    type('Wishem studio')
    press('Enter')
    press('Escape')
    expect(field()?.value).toBe('Wishem studio')
    expect(field()?.readOnly).toBe(true)
  })

  it('shows the line of the rejection with the text of the designer kept', async () => {
    const pending = defer()
    draw({ title: 'Wishem', onRename: () => pending.promise })
    open()
    type('Offline')
    press('Enter')
    pending.resolve(rejected('The workbench does not run. Start it, and try again.'))
    await flush()
    expect(alert()?.textContent).toBe('The title is not saved. The workbench does not run. Start it, and try again.')
    expect(alert()?.classList.contains('text-danger-text')).toBe(true)
    expect(alert()?.classList.contains('bg-ground')).toBe(true)
    expect(alert()?.closest('header')).toBeNull()
    expect(field()?.value).toBe('Offline')
    expect(field()?.readOnly).toBe(false)
    expect(field()?.hasAttribute('aria-busy')).toBe(false)
  })

  it('removes the line and calls again on a new commit after a rejection', async () => {
    const onRename = vi
      .fn<(title: string) => Promise<RenameOutcome>>()
      .mockResolvedValueOnce(rejected('No.'))
      .mockImplementationOnce(() => defer().promise)
    draw({ title: 'Wishem', onRename })
    open()
    type('Offline')
    press('Enter')
    await flush()
    expect(alert()).not.toBeNull()
    press('Enter')
    expect(alert()).toBeNull()
    expect(onRename).toHaveBeenCalledTimes(2)
  })

  it('keeps the field and the line, and does not call, when the focus leaves after a rejection', async () => {
    const onRename = vi.fn(() => Promise.resolve(rejected('No.')))
    draw({ title: 'Wishem', onRename })
    open()
    type('Offline')
    press('Enter')
    await flush()
    blur()
    expect(onRename).toHaveBeenCalledTimes(1)
    expect(field()?.value).toBe('Offline')
    expect(alert()).not.toBeNull()
  })

  it('shows the line of a general failure when the rename function rejects', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = new Error('x')
    const onRename = vi.fn(() => Promise.reject<RenameOutcome>(error))
    draw({ title: 'Wishem', onRename })
    open()
    type('Offline')
    press('Enter')
    await flush()
    expect(log).toHaveBeenCalledWith(error)
    log.mockRestore()
    expect(alert()?.textContent).toBe('The title is not saved. The workbench failed to apply the change.')
    expect(field()?.value).toBe('Offline')
    expect(field()?.readOnly).toBe(false)
  })

  it('shows the line of a general failure when the rename function throws', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = new Error('x')
    const onRename = vi.fn((): Promise<RenameOutcome> => {
      throw error
    })
    draw({ title: 'Wishem', onRename })
    open()
    type('Offline')
    press('Enter')
    await flush()
    expect(log).toHaveBeenCalledWith(error)
    log.mockRestore()
    expect(alert()?.textContent).toBe('The title is not saved. The workbench failed to apply the change.')
    expect(field()?.value).toBe('Offline')
    expect(field()?.readOnly).toBe(false)
  })

  it('sends the text with no spaces at the ends', async () => {
    const onRename = vi.fn(() => Promise.resolve(saved))
    draw({ title: 'Wishem', onRename })
    open()
    type('  Wishem studio  ')
    press('Enter')
    await flush()
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Wishem studio')
  })

  it('closes the field with no call when the trimmed text is the same title', () => {
    const onRename = vi.fn(() => Promise.resolve(saved))
    draw({ title: 'Wishem', onRename })
    open()
    type(' Wishem ')
    press('Enter')
    expect(onRename).not.toHaveBeenCalled()
    expect(field()).toBeNull()
  })

  it('closes the field after an accepted rename, and puts the focus on the title button', async () => {
    const pending = defer()
    draw({ title: 'Wishem', onRename: () => pending.promise })
    open()
    type('Wishem studio')
    press('Enter')
    pending.resolve(saved)
    await flush()
    expect(field()).toBeNull()
    expect(alert()).toBeNull()
    expect(document.activeElement).toBe(button())
  })

  it('shows the new title when it arrives after a saved rename', async () => {
    const pending = defer()
    const onRename = () => pending.promise
    draw({ title: 'Wishem', onRename })
    open()
    type('Wishem studio')
    press('Enter')
    pending.resolve(saved)
    await flush()
    expect(button()?.textContent).toContain('Wishem')
    expect(button()?.textContent).not.toContain('studio')
    draw({ title: 'Wishem studio', onRename })
    expect(button()?.textContent).toContain('Wishem studio')
  })

  it('has no error when the outcome arrives after the app bar is removed', async () => {
    const pending = defer()
    draw({ title: 'Wishem', onRename: () => pending.promise })
    open()
    type('Wishem studio')
    press('Enter')
    act(() => {
      root.render(<></>)
    })
    pending.resolve(rejected('No.'))
    await flush()
    expect(container.textContent).toBe('')
  })

  it('starts in a given state', () => {
    draw({
      title: 'Wishem',
      onRename: () => Promise.resolve(saved),
      initial: { state: 'not-saved', draft: 'Offline', reason: 'The workbench does not run.' },
    })
    expect(field()?.value).toBe('Offline')
    expect(alert()?.textContent).toBe('The title is not saved. The workbench does not run.')
  })
})

describe('AppBar with the button Reset title', () => {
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

  type Reset = NonNullable<AppBarProps['onResetTitle']>
  const draw = (props: Partial<AppBarProps>) => {
    act(() => {
      root.render(<AppBar title='Wishem' {...props} />)
    })
  }
  const reset = () => Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Reset title')
  const alert = () => container.querySelector('[role="alert"]')
  const press = async () => {
    await act(async () => {
      reset()?.click()
      await Promise.resolve()
    })
  }

  it('shows the button after the title in the bar, as a night button', () => {
    draw({ onResetTitle: () => Promise.resolve({ reset: true }) })
    const header = container.querySelector('header')
    expect(header?.contains(reset() ?? null)).toBe(true)
    expect(container.querySelector('h1')?.compareDocumentPosition(reset() as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(reset()?.classList.contains('text-on-night')).toBe(true)
  })

  it('shows no button with no function', () => {
    draw({})
    expect(reset()).toBeUndefined()
  })

  it('calls the function one time for a press, and shows the loading state until the outcome', async () => {
    let done: (outcome: Awaited<ReturnType<Reset>>) => void = () => undefined
    const onResetTitle = vi.fn<Reset>(
      () =>
        new Promise((resolve) => {
          done = resolve
        }),
    )
    draw({ onResetTitle })
    await press()
    expect(onResetTitle).toHaveBeenCalledTimes(1)
    expect(reset()?.getAttribute('aria-busy')).toBe('true')
    await act(async () => {
      done({ reset: true })
      await Promise.resolve()
    })
    expect(reset()?.getAttribute('aria-busy')).toBeNull()
  })

  it('calls the function one time for two presses before the outcome', async () => {
    const onResetTitle = vi.fn<Reset>(() => new Promise(() => undefined))
    draw({ onResetTitle })
    await press()
    await press()
    expect(onResetTitle).toHaveBeenCalledTimes(1)
  })

  it('shows the line of a rejection, and the button is ready again', async () => {
    const onResetTitle = vi.fn<Reset>(() =>
      Promise.resolve({ reset: false, reason: 'A fault of the script AppBar holds the construct.' }),
    )
    draw({ onResetTitle })
    await press()
    expect(alert()?.textContent).toBe('The title is not reset. A fault of the script AppBar holds the construct.')
    expect(alert()?.classList.contains('text-danger-text')).toBe(true)
    expect(reset()?.getAttribute('aria-busy')).toBeNull()
  })

  it('removes the line at the next press', async () => {
    let outcome: Awaited<ReturnType<Reset>> = { reset: false, reason: 'No.' }
    const onResetTitle = vi.fn<Reset>(() => Promise.resolve(outcome))
    draw({ onResetTitle })
    await press()
    expect(alert()).not.toBeNull()
    outcome = { reset: true }
    await press()
    expect(alert()).toBeNull()
    expect(onResetTitle).toHaveBeenCalledTimes(2)
  })

  it('removes the line when the designer opens the field of the title', async () => {
    draw({
      onRename: () => Promise.resolve({ saved: true }),
      onResetTitle: () => Promise.resolve({ reset: false, reason: 'No.' }),
    })
    await press()
    act(() => {
      container.querySelector<HTMLButtonElement>('button[title="Change the title"]')?.click()
    })
    expect(alert()).toBeNull()
  })

  it('shows a line for a function that rejects', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    draw({ onResetTitle: () => Promise.reject(new Error('x')) })
    await press()
    expect(alert()?.textContent).toBe('The title is not reset. The workbench failed to apply the change.')
    expect(reset()?.getAttribute('aria-busy')).toBeNull()
  })
})

describe('AppBar with a project and a build', () => {
  const view = useRender()
  const { draw } = view

  const menuItems = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const trigger = () =>
    Array.from(view.container.querySelectorAll('button')).find((b) =>
      b.textContent.startsWith('Project'),
    ) as HTMLButtonElement

  const openMenu = async () => {
    act(() => {
      trigger().focus()
    })
    act(() => {
      trigger().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    })
    await act(async () => {
      for (let frame = 0; frame < 6; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
    })
  }

  it('shows a separator and the project name in the mono typeface after the title', () => {
    draw(<AppBar title='Wishem' project='my-game' />)
    const header = view.container.querySelector('header')
    expect(header?.textContent).toBe('Wishem./my-game')
    const separator = header?.querySelector('[aria-hidden="true"].opacity-60')
    expect(separator?.textContent).toBe('/')
    const name = Array.from(header?.querySelectorAll('span') ?? []).find((s) => s.textContent === 'my-game')
    expect(name?.classList.contains('font-mono')).toBe(true)
    expect(name?.classList.contains('truncate')).toBe(true)
    expect(name?.getAttribute('title')).toBe('my-game')
    expect(view.container.querySelector('h1')?.textContent).toBe('Wishem.')
  })

  it('is as before with no project and no build function', () => {
    draw(<AppBar title='Wishem' />)
    expect(view.container.querySelector('header')?.textContent).toBe('Wishem.')
    expect(trigger()).toBeUndefined()
  })

  it('has the menu button Project with Build, and Build calls onBuild', async () => {
    const onBuild = vi.fn()
    draw(<AppBar title='Wishem' project='my-game' onBuild={onBuild} />)
    await openMenu()
    expect(menuItems().map((item) => item.textContent)).toEqual(['Build'])
    act(() => {
      menuItems()[0]?.click()
    })
    expect(onBuild).toHaveBeenCalledTimes(1)
  })

  it('holds the menu open with menuOpen and no interaction', async () => {
    draw(<AppBar title='Wishem' project='my-game' onBuild={vi.fn()} menuOpen />)
    await act(async () => {
      for (let frame = 0; frame < 6; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
    })
    expect(menuItems().map((item) => item.textContent)).toEqual(['Build'])
  })

  it('shows Guide as a link only with guideHref', async () => {
    draw(<AppBar title='Wishem' project='my-game' onBuild={vi.fn()} guideHref='/guide/' />)
    await openMenu()
    expect(menuItems().map((item) => item.textContent)).toEqual(['Build', 'Guide'])
    expect(menuItems()[1]?.getAttribute('href')).toBe('/guide/')
  })

  it('shows Building as a status and disables Build while the build runs', async () => {
    draw(<AppBar title='Wishem' project='my-game' onBuild={vi.fn()} build={{ state: 'running' }} />)
    const status = view.container.querySelector('[role="status"]')
    expect(status?.textContent).toContain('Building')
    await openMenu()
    expect(menuItems()[0]?.getAttribute('aria-disabled')).toBe('true')
  })

  it('shows the folder of a finished build as a status line', () => {
    draw(
      <AppBar title='Wishem' project='my-game' onBuild={vi.fn()} build={{ state: 'done', folder: 'build/my-game' }} />,
    )
    const line = view.container.querySelector('p[role="status"]')
    expect(line?.textContent).toBe('Built: build/my-game')
    expect(view.container.querySelector('[role="alert"]')).toBeNull()
  })

  it('shows an alert with the message and each line of a failed build', () => {
    draw(
      <AppBar
        title='Wishem'
        project='my-game'
        onBuild={vi.fn()}
        build={{ state: 'failed', lines: ['first line', 'second line'] }}
      />,
    )
    const alert = view.container.querySelector('[role="alert"]')
    expect(alert?.textContent).toContain('The build failed.')
    expect(alert?.querySelector('pre')?.textContent).toBe('first line\nsecond line')
  })

  it('shows no result line while idle', () => {
    draw(<AppBar title='Wishem' project='my-game' onBuild={vi.fn()} build={{ state: 'idle' }} />)
    expect(view.container.querySelector('[role="status"]')).toBeNull()
    expect(view.container.querySelector('[role="alert"]')).toBeNull()
  })

  const onExportProps = { title: 'Wishem', project: 'my-game', onBuild: () => undefined, onExport: () => undefined }
  const exportItem = () => menuItems().find((item) => item.textContent === 'Export to Windows')
  const marks = () => Array.from(view.container.querySelectorAll('header [role="status"]'))

  it('has Export to Windows after Build with onExport, and the choice calls onExport', async () => {
    const onExport = vi.fn()
    const onBuild = vi.fn()
    draw(<AppBar {...onExportProps} onBuild={onBuild} onExport={onExport} guideHref='/guide/' />)
    await openMenu()
    expect(menuItems().map((item) => item.textContent)).toEqual(['Build', 'Export to Windows', 'Guide'])
    await act(async () => {
      exportItem()?.click()
      for (let frame = 0; frame < 6; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
    })
    expect(onExport).toHaveBeenCalledTimes(1)
    expect(onBuild).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger())
  })

  it('has no export item with no onExport', async () => {
    draw(<AppBar title='Wishem' project='my-game' onBuild={vi.fn()} />)
    await openMenu()
    expect(exportItem()).toBeUndefined()
  })

  it('has the menu with Export to Windows with onExport and no onBuild', async () => {
    draw(<AppBar title='Wishem' project='my-game' onExport={vi.fn()} />)
    await openMenu()
    expect(menuItems().map((item) => item.textContent)).toEqual(['Export to Windows'])
  })

  it.each([
    ['build', 'Building the game'],
    ['electron', 'Getting Electron'],
    ['zip', 'Writing the zip'],
  ] as const)('shows Exporting and the text of the step %s, and disables only the export', async (step, text) => {
    draw(<AppBar {...onExportProps} exportState={{ state: 'running', step }} />)
    expect(marks()).toHaveLength(1)
    const spans = Array.from(marks()[0].querySelectorAll(':scope > span'))
    const [label, detail] = spans.slice(-2)
    expect(label.textContent).toBe('Exporting')
    expect(label.classList.contains('uppercase')).toBe(true)
    expect(label.classList.contains('font-mono')).toBe(true)
    expect(detail.textContent).toBe(text)
    expect(detail.classList.contains('text-label')).toBe(true)
    expect(detail.classList.contains('max-sm:sr-only')).toBe(true)
    await openMenu()
    expect(exportItem()?.getAttribute('aria-disabled')).toBe('true')
    expect(menuItems()[0]?.hasAttribute('aria-disabled')).toBe(false)
  })

  it('keeps Export to Windows enabled while only a build runs', async () => {
    draw(<AppBar {...onExportProps} build={{ state: 'running' }} />)
    await openMenu()
    expect(exportItem()?.hasAttribute('aria-disabled')).toBe(false)
  })

  it('shows the file of a done export as a status line, with a link Download', () => {
    draw(
      <AppBar
        {...onExportProps}
        exportState={{ state: 'done', file: 'build/my-game-windows.zip' }}
        exportHref='/@wishem/export/download'
      />,
    )
    const line = view.container.querySelector('p[role="status"]')
    expect(line?.textContent).toBe('Exported: build/my-game-windows.zip Download')
    expect(line?.querySelector('span.break-all')?.textContent).toBe('build/my-game-windows.zip')
    const link = line?.querySelector('a')
    expect(link?.textContent).toBe('Download')
    expect(link?.getAttribute('href')).toBe('/@wishem/export/download')
    expect(link?.hasAttribute('download')).toBe(true)
    expect(link?.classList.contains('underline')).toBe(true)
    expect(view.container.querySelector('[role="alert"]')).toBeNull()
    expect(marks()).toEqual([])
  })

  it('shows an alert with the message and each line of a failed export', () => {
    draw(<AppBar {...onExportProps} exportState={{ state: 'failed', lines: ['first line', 'second line'] }} />)
    const alert = view.container.querySelector('[role="alert"]')
    expect(alert?.querySelector('p')?.textContent).toBe('The export failed.')
    expect(alert?.querySelector('pre')?.textContent).toBe('first line\nsecond line')
    expect(view.container.querySelector('a[download]')).toBeNull()
  })

  it('shows two marks while a build and an export run, the build first', () => {
    draw(<AppBar {...onExportProps} build={{ state: 'running' }} exportState={{ state: 'running', step: 'zip' }} />)
    expect(marks().map((mark) => mark.textContent)).toEqual([
      expect.stringMatching(/Building$/),
      expect.stringMatching(/ExportingWriting the zip$/),
    ])
  })

  it('shows the lines of a build and of an export, the build first', () => {
    draw(
      <AppBar
        {...onExportProps}
        build={{ state: 'done', folder: 'build/my-game' }}
        exportState={{ state: 'failed', lines: ['a line'] }}
      />,
    )
    const results = Array.from(view.container.querySelectorAll('[role="status"], [role="alert"]'))
    expect(results.map((line) => line.textContent)).toEqual(['Built: build/my-game', 'The export failed.a line'])
  })

  it('shows no mark and no line while the export is idle', () => {
    draw(<AppBar {...onExportProps} exportState={{ state: 'idle' }} />)
    expect(view.container.querySelector('[role="status"]')).toBeNull()
    expect(view.container.querySelector('[role="alert"]')).toBeNull()
  })
})
