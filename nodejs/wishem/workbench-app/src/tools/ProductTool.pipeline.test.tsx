// The waits: a menu opens, or the page takes new parts, each at most 2000 ms in a test of 5000 ms (expected under 100 ms).
import type { Model } from '@thrashplay/wishem-core'
import { GENERATE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { collectViews, type ViewProps, type ViewTable } from '@thrashplay/wishem-renderer-react'
import { act, useEffect, useLayoutEffect, type ComponentType } from 'react'
import { flushSync } from 'react-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Page } from '../Page.js'
import { imagePage, stubStorage } from '../test/image-drive.js'
import {
  assets,
  FLIP,
  HERO,
  HERO_HASH,
  imageParts,
  imagePort,
  productModel,
  stageId,
  workbenchModel,
  type ImagePageParts,
} from '../test/image-page.js'
import { useRender } from '../test/render.js'
import { collectAppViews } from '../views.js'
import { ProductTool } from './ProductTool.js'
import { STAGE_OFF } from '../test/stage.js'
import { stubSecrets } from '../test/fake-secrets.js'

/**
 * jsdom gives no trusted event: the test says which clicks are trusted.
 */
const clicks = vi.hoisted(() => ({ trusted: true }))

vi.mock('./view-click.js', async (original) => {
  const real = await original<typeof import('./view-click.js')>()
  return { viewClick: (element: HTMLElement) => real.viewClick(element, () => clicks.trusted) }
})

const REFUSAL = 'A run that costs money starts only from a click.'
const WAIT = { timeout: 2000 }

const dispatched = () => (window as unknown as { event?: Event }).event

describe('ProductTool and the image pipeline', () => {
  const screen = useRender()
  const onEditImage = vi.fn((_asset: string) => undefined)
  const page = imagePage(() => screen.container)

  beforeEach(() => {
    onEditImage.mockClear()
  })

  const draw = (parts?: ImagePageParts) => {
    const port = imagePort(parts)
    screen.draw(<ProductTool port={port} input={undefined} stage={STAGE_OFF} onEditImage={onEditImage} />)
  }
  const panel = () => screen.container
  const editButton = () => page.button('Edit image', panel)
  const doubleClick = (element: Element | null) => {
    act(() => {
      element?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    })
  }

  it('shows Edit image below the header of an image asset of the product', async () => {
    draw()
    await page.click(page.asset(HERO))
    const button = editButton()
    const header = screen.container.querySelector('dl')
    expect(header?.compareDocumentPosition(button as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    await page.click(button)
    expect(onEditImage).toHaveBeenCalledExactlyOnceWith(HERO)
  })

  it('shows no Edit image for an asset that is not an image asset', async () => {
    draw({ product: productModel(assets.hero, assets.note) })
    await page.click(page.asset('a_note'))
    expect(screen.container.querySelector('dl')).not.toBeNull()
    expect(editButton()).toBeUndefined()
  })

  it('shows no Edit image for an asset of the workbench model', async () => {
    const store: Model = { ...workbenchModel(), assets: [assets.hero] }
    store.definitions = [...store.definitions, ...productModel().definitions]
    draw({ store })
    await page.click(screen.container.querySelector('[role="combobox"]'))
    await page.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent === 'Workbench (tools)'),
    )
    await page.click(page.asset(HERO))
    expect(screen.container.querySelector('dl')).not.toBeNull()
    expect(editButton()).toBeUndefined()
    doubleClick(page.asset(HERO))
    expect(onEditImage).not.toHaveBeenCalled()
  })

  it('opens the image of an asset of a double click, and nothing for another asset', () => {
    draw({ product: productModel(assets.hero, assets.note) })
    doubleClick(page.asset('a_note'))
    expect(onEditImage).not.toHaveBeenCalled()
    doubleClick(page.asset(HERO))
    expect(onEditImage).toHaveBeenCalledExactlyOnceWith(HERO)
  })
})

/**
 * The parts after the hub applied the inputs of `newImageAsset`.
 */
const appliedParts = (inputs: readonly unknown[]) => {
  const parts = imageParts()
  for (const input of inputs as { type: string; payload: Record<string, never> }[]) {
    if (input.type === 'store/add-entity') {
      const { entity } = input.payload as unknown as { entity: Model['entities'][number] }
      parts.store = { ...parts.store, entities: [...parts.store.entities, { ...entity, enabled: true }] }
    }
    if (input.type === 'product/add-asset') {
      const { asset } = input.payload as unknown as { asset: Model['assets'][number] }
      parts.product = { ...parts.product, assets: [...parts.product.assets, { ...asset, enabled: true }] }
    }
  }
  return parts
}

const chooseGenerate = async (page: ReturnType<typeof imagePage>, within: () => Element) => {
  await page.click(page.button('Add image▾', within))
  await vi.waitFor(() => {
    expect(document.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0)
  }, WAIT)
  await page.click(
    Array.from(document.querySelectorAll('[role="menuitem"]')).find((item) => item.textContent === 'Generate image...'),
  )
}

describe('Generate image...', () => {
  const screen = useRender()
  const page = imagePage(() => screen.container)
  const onEditImage = vi.fn((_asset: string, _stage?: string) => undefined)
  const submit = vi.fn((_input: unknown) => Promise.resolve({ ok: true as const, seq: 1 }))
  const inputs = () => submit.mock.calls.map(([input]) => input)

  beforeEach(() => {
    onEditImage.mockClear()
    submit.mockClear()
    stubStorage()
    sessionStorage.clear()
  })

  const draw = () => {
    const port = imagePort()
    screen.draw(<ProductTool port={port} input={{ submit }} stage={STAGE_OFF} onEditImage={onEditImage} />)
    return port
  }

  it('makes an asset with a stage Generate, selects it, and opens its image with that stage', async () => {
    const port = draw()
    await chooseGenerate(page, () => screen.container)
    await vi.waitFor(() => {
      expect(inputs()).toHaveLength(2)
    }, WAIT)
    expect(onEditImage).not.toHaveBeenCalled()
    const parts = appliedParts(inputs())
    act(() => {
      port.set(parts)
    })
    const made = parts.product.assets.at(-1) as Model['assets'][number]
    const stage = parts.store.entities.at(-1)?.components.find((component) => component.type === GENERATE_TYPE)
    expect(stage).toBeDefined()
    expect(onEditImage).toHaveBeenCalledExactlyOnceWith(made.id, stage?.id)
    expect(page.asset(made.id)?.getAttribute('aria-selected')).toBe('true')
  })

  it('shows the problem of a refused input, and opens nothing', async () => {
    submit.mockImplementationOnce(
      () => Promise.resolve({ ok: false as const, reason: 'invalid', problems: [{ message: 'No.' }] }) as never,
    )
    draw()
    await chooseGenerate(page, () => screen.container)
    await vi.waitFor(() => {
      expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('No.')
    }, WAIT)
    expect(onEditImage).not.toHaveBeenCalled()
  })

  it('opens the image tab with the row Generate selected, and the panel shows its view', async () => {
    stubSecrets({ pixellab: 'test-value-1' })
    const port = imagePort()
    screen.draw(
      <Page
        port={port}
        input={{ submit }}
        views={collectAppViews()}
        builtInTypes={new Set(collectAppViews().keys())}
        productViews={{ views: new Map(), problems: [], loadFailed: new Set() }}
      />,
    )
    await chooseGenerate(page, () => screen.container)
    await vi.waitFor(() => {
      expect(inputs()).toHaveLength(2)
    }, WAIT)
    await act(async () => {
      port.set(appliedParts(inputs()))
      await Promise.resolve()
    })
    await vi.waitFor(() => {
      expect(page.selectedRow()).toContain('Generate')
    }, WAIT)
    const body = page.panel().querySelector('[data-stage-body]')?.textContent ?? ''
    expect(body).toContain('Number of pictures')
    expect(body).toContain('service')
    expect(body).not.toContain('transparent')
    vi.unstubAllGlobals()
  })
})

describe('the total of the costs', () => {
  const screen = useRender()

  const draw = (spent: number) => {
    const parts = imageParts()
    const flip = parts.store.entities[0].components[1]
    ;(flip.fields as Record<string, number>).fld_flip_spent = spent
    screen.draw(<ProductTool port={imagePort({ store: parts.store })} input={undefined} stage={STAGE_OFF} />)
  }

  it('shows the cost of all images in the assets section', () => {
    draw(1.92)
    expect(screen.container.querySelector('[data-assets]')?.textContent).toContain('Cost of all images: $1.92')
  })

  it('shows no line with no cost', () => {
    draw(0)
    expect(screen.container.textContent).not.toContain('Cost of all images')
  })
})

describe('the view and the settings of a stage in an image tab', () => {
  const screen = useRender()
  const page = imagePage(() => screen.container)
  const submit = vi.fn(() => Promise.resolve({ ok: true as const, seq: 1 }))
  const sent = () => submit.mock.calls.map((call) => (call as unknown[])[0])

  beforeEach(() => {
    clicks.trusted = true
    submit.mockClear()
    stubStorage()
    sessionStorage.clear()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  const flipViews = (view: ComponentType<ViewProps>): ViewTable =>
    new Map([
      ...collectAppViews(),
      ...collectViews(
        {
          './views/Flip.view.json': {
            default: { kind: 'react', componentType: FLIP, props: { axis: 'fld_flip_axis' } },
          },
        },
        { './views/Flip.tsx': { default: view } },
      ),
    ])

  interface OpenOptions extends ImagePageParts {
    view?: ComponentType<ViewProps>
    /**
     * The page has no input port.
     */
    noInput?: boolean
  }
  const open = async ({ view, noInput, ...parts }: OpenOptions = {}) => {
    const port = imagePort(parts)
    const views = view ? flipViews(view) : collectAppViews()
    screen.draw(
      <Page
        port={port}
        input={noInput ? undefined : { submit }}
        views={views}
        builtInTypes={new Set(collectAppViews().keys())}
        productViews={{ views: new Map(), problems: [], loadFailed: new Set() }}
      />,
    )
    await page.edit(HERO)
    return port
  }
  const row = (name: string) => page.rows().find((option) => option.textContent.startsWith(name))
  const body = () => page.panel().querySelector('[data-stage-body]') as Element

  it('draws the view of a stage alone, and setField sets the field of that component', async () => {
    const Flip = ({ axis, wishem }: ViewProps) => (
      <button type='button' data-flip='' onClick={() => void wishem.setField('axis', 'vertical')}>
        {typeof axis === 'string' ? axis : 'none'}
      </button>
    )
    await open({ view: Flip })
    await page.click(row('Flip'))
    expect(body().querySelectorAll('[data-flip]')).toHaveLength(1)
    expect(body().querySelectorAll('[data-wishem-component]')).toHaveLength(1)
    await page.click(body().querySelector('[data-flip]'))
    expect(sent()).toEqual([
      { type: 'store/set-field', payload: { component: stageId('flip'), field: 'fld_flip_axis', value: 'vertical' } },
    ])
  })

  it('draws the view of File from the views of the page', async () => {
    await open()
    await page.click(row('File'))
    expect(body().textContent).toContain('Choose a file...')
  })

  it('shows the row of each setting of a type with no view, and a commit sets the field', async () => {
    await open()
    await page.click(row('Flip'))
    const input = body().querySelector('textarea') as HTMLTextAreaElement
    expect(body().textContent).toContain('axis')
    act(() => {
      input.focus()
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(input, 'x')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      input.blur()
      await Promise.resolve()
    })
    expect(sent()).toEqual([
      { type: 'store/set-field', payload: { component: stageId('flip'), field: 'fld_flip_axis', value: 'x' } },
    ])
  })

  it('clears a setting of a stage', async () => {
    const store = workbenchModel()
    const flip = store.entities[0].components[1]
    ;(flip.fields as Record<string, string>).fld_flip_axis = 'x'
    await open({ store })
    await page.click(row('Flip'))
    await page.click(page.button('Clear axis', body))
    expect(sent()).toEqual([
      { type: 'store/clear-field', payload: { component: stageId('flip'), field: 'fld_flip_axis' } },
    ])
  })

  it('disables the setting rows and the controls of the stages with no input port', async () => {
    await open({ noInput: true })
    await page.click(row('Flip'))
    expect(body().querySelector('textarea')?.disabled).toBe(true)
    const controls = Array.from(
      page.panel().querySelectorAll<HTMLInputElement>('[data-layout] input, [data-layout] button'),
    )
    expect(controls.filter((control) => !control.disabled && control.getAttribute('aria-disabled') !== 'true')).toEqual(
      [],
    )
  })

  it('shows the problem of a refused plan at the control', async () => {
    submit.mockResolvedValueOnce({ ok: false, reason: 'invalid', problems: [{ message: 'The hub says no.' }] } as never)
    await open()
    await page.click(page.panel().querySelector('[data-stage-controls] input[type="checkbox"]'))
    expect(page.panel().querySelector('[data-stage-column]')?.textContent).toContain('Not saved. The hub says no.')
  })

  it('shows the error of a view that throws in the body, and keeps the head and the pictures', async () => {
    const Broken = (): never => {
      throw new Error('The view is broken.')
    }
    await open({ view: Broken })
    await page.click(row('Flip'))
    expect(body().textContent).toContain('The view is broken.')
    expect(page.panel().querySelector('h2')?.textContent).toBe('hero')
    expect(body().textContent).toContain('No pictures yet.')
  })

  it('shows Reading the image until the asset has a pipeline entity', async () => {
    const full = workbenchModel()
    const port = await open({ store: { ...full, entities: [] } })
    expect(page.panel().textContent).toContain('Reading the image')
    expect(page.rows()).toEqual([])
    act(() => {
      port.set({ ...port.read(), store: full })
    })
    expect(page.panel().textContent).not.toContain('Reading the image')
    expect(page.rows()).toHaveLength(3)
  })

  it('shows the media type and the size of the active picture in the head', async () => {
    const port = await open()
    expect(page.panel().textContent).toContain('unknown · unknown')
    act(() => {
      port.set({
        ...port.read(),
        'product-bytes': { [HERO_HASH]: { mediaType: 'image/png', size: 9, width: 8, height: 8 } },
      })
    })
    expect(page.panel().textContent).toContain('image/png · 8 × 8 px · 0 uses')
  })

  it.each([
    ['send', useEffect],
    ['send', useLayoutEffect],
    ['submit', useEffect],
  ])(
    'sends nothing for %s of a view of a stage with a secret in an effect, and shows the view error',
    async (kind, effect) => {
      const Paid = ({ wishem }: ViewProps) => {
        effect(() => {
          void (kind === 'send' ?
            wishem.send('run')
          : wishem.submit({ type: 'update/send', payload: { component: stageId('flip'), name: 'run' } }))
        }, [wishem])
        return <p>paid</p>
      }
      await open({ view: Paid, secrets: ['fake-image'] })
      await page.click(row('Flip'))
      expect(sent()).toEqual([])
      expect(body().textContent).toContain(REFUSAL)
      expect(page.panel().textContent).toContain('costs money')
    },
  )

  it('sends update/send for a button of the view of a stage with a secret', async () => {
    const Paid = ({ wishem }: ViewProps) => (
      <button type='button' data-run='' onClick={() => void wishem.send('run')}>
        go
      </button>
    )
    await open({ view: Paid, secrets: ['fake-image'] })
    await page.click(row('Flip'))
    await page.click(body().querySelector('[data-run]'))
    expect(sent()).toEqual([{ type: 'update/send', payload: { component: stageId('flip'), name: 'run' } }])
  })

  it('sends nothing for a view that sends in an effect after the click that selects its stage', async () => {
    const phases: (number | undefined)[] = []
    const refused: string[] = []
    const Paid = ({ wishem }: ViewProps) => {
      useEffect(() => {
        // The event that the browser dispatches now.
        phases.push(dispatched()?.eventPhase)
        try {
          void wishem.send('run')
        } catch (error) {
          refused.push(String(error))
        }
      }, [wishem])
      return <p>paid</p>
    }
    await open({ view: Paid, secrets: ['fake-image'] })
    // As in a browser, React draws and runs the effects while the click is dispatched.
    const flush = () => {
      flushSync(() => undefined)
    }
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    document.addEventListener('click', flush)
    try {
      ;(row('Flip') as HTMLElement).click()
    } finally {
      document.removeEventListener('click', flush)
      ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    }
    expect(phases).toEqual([Event.BUBBLING_PHASE])
    expect(refused).toEqual([`Error: ${REFUSAL}`])
    expect(sent()).toEqual([])
  })
})
