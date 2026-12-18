import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'

const sections = ['principles', 'tokens', 'typography'] as const
/**
 * The groups of specimens of the components section. Each has the test id `components-<group>-<theme>`.
 */
const groups = [
  'forms',
  'panels',
  'product',
  'structure',
  'assets',
  'long-lists',
  'run',
  'tabs',
  'menu',
  'menu-button',
  'app-bar',
  'tables',
  'problems',
  'type-panel',
  'packages',
  'secrets',
  'wish-box',
  'views',
  'tasks',
  'undo-bar',
  'layout',
  'stages',
  'generate',
  'stage-panel',
  'image-tab',
  'add-image',
  'history',
] as const
const themes = ['light', 'dark'] as const

const GROUND = { light: 'rgb(247, 247, 250)', dark: 'rgb(18, 18, 34)' }

/**
 * Hides everything on the page except the element and its ancestors. The element then starts at the
 * same offset whatever the other sections hold, so its screenshot depends on its own content only.
 */
const isolate = async (page: Page, testId: string) => {
  await page.getByTestId(testId).evaluate((element) => {
    for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
      for (const sibling of Array.from(node.parentElement?.children ?? [])) {
        if (sibling !== node && sibling instanceof HTMLElement) {
          sibling.style.display = 'none'
        }
      }
    }
  })
}

/**
 * Makes the viewport as high as the element. An open menu then has room below its trigger,
 * so it opens at the same place whatever the scroll position is.
 */
const fitViewport = async (page: Page, testId: string) => {
  const box = await page.getByTestId(testId).evaluate((element) => {
    const { top, height } = element.getBoundingClientRect()
    return { top: top + window.scrollY, height }
  })
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 1280, height: Math.ceil(box.top + box.height) })
  await page.evaluate(() => {
    window.scrollTo(0, 0)
  })
  // Two frames let the open menus find their place after the resize.
  await page.evaluate(
    async () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve()
          })
        })
      }),
  )
}

/**
 * Waits for the `load` of each image of the element. One call in the page starts the load of each lazy image.
 */
const imagesLoaded = async (page: Page, testId: string) => {
  const images = page.getByTestId(testId).locator('img')
  await expect
    .poll(
      async () =>
        images.evaluateAll((elements) => {
          const all = elements as HTMLImageElement[]
          for (const image of all) {
            image.loading = 'eager'
          }
          return all.every((image) => image.complete && image.naturalWidth > 0)
        }),
      { intervals: [25, 50, 100] },
    )
    .toBe(true)
}

/**
 * The details of a test or of a group of tests that uses only the named scopes of the style guide.
 * An ID names a section (`tokens`) or a group of specimens (`components-forms`), with or without a theme.
 * The page then draws only these scopes. With no ID, the page draws each scope.
 */
const only = (...ids: string[]) => ({ annotation: { type: 'only', description: ids.join(',') } })

/**
 * The ID that `only` takes for a group of tests in which each test opens the page with `open`.
 */
const IN_TEST = 'in the test'

/**
 * Opens the style guide with only the named scopes, or with each scope when no ID is given.
 */
const open = async (page: Page, ...ids: string[]) => {
  await page.goto(ids.length === 0 ? '/style-guide.html' : `/style-guide.html?only=${ids.join(',')}`)
  await page.evaluate(async () => document.fonts.ready)
  // The driven specimens move the focus and the scroll until their steps end.
  await page.waitForFunction(
    () =>
      (document.getElementById('root')?.childElementCount ?? 0) > 0 &&
      document.querySelector('[data-drive="running"]') === null,
  )
}

test.beforeEach(async ({ page }, testInfo) => {
  // The annotation nearest to the test is the last one.
  const ids = testInfo.annotations.findLast((annotation) => annotation.type === 'only')?.description ?? ''
  if (ids !== IN_TEST) {
    await open(page, ...ids.split(',').filter((id) => id !== ''))
  }
})

const checkScreenshotAndAccessibility = (id: string) => {
  test(`${id}: screenshot`, only(id), async ({ page }) => {
    await imagesLoaded(page, id)
    await isolate(page, id)
    await fitViewport(page, id)
    await expect(page.getByTestId(id)).toHaveScreenshot(`${id}.png`)
  })

  test(`${id}: accessibility`, only(id), async ({ page }) => {
    const results = await new AxeBuilder({ page })
      .include(`[data-testid="${id}"]`)
      // Base UI draws these focus guards in an open menu. They are hidden and focusable by design.
      .exclude('[data-base-ui-focus-guard]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(results.violations).toEqual([])
  })
}

for (const section of sections) {
  for (const theme of themes) {
    checkScreenshotAndAccessibility(`${section}-${theme}`)
  }
}

for (const group of groups) {
  for (const theme of themes) {
    checkScreenshotAndAccessibility(`components-${group}-${theme}`)
  }
}

// Each read of a specimen of a task (expected under 1 s).
const SPECIMEN_MS = 3000

test('the narrow view of a task wraps, keeps Stop in view, and needs no horizontal scroll', async ({ page }) => {
  const column = page.getByTestId('components-tasks-light').getByTestId('task-view-narrow')
  const stop = column.getByRole('button', { name: 'Stop the task generate' })
  const limit = { timeout: SPECIMEN_MS }
  const [outer, inner] = [await column.boundingBox(limit), await stop.boundingBox(limit)]
  expect(outer?.width).toBe(320)
  expect((inner?.x ?? 0) + (inner?.width ?? 0)).toBeLessThanOrEqual((outer?.x ?? 0) + 320)
  expect(await column.evaluate((e) => e.scrollWidth - e.clientWidth, undefined, limit)).toBe(0)
})

test('the narrow inspector is 390 pixels wide, puts Add component below the select, and needs no horizontal scroll', async ({
  page,
}) => {
  const column = page.getByTestId('components-structure-light').getByTestId('inspector-structure-narrow')
  const limit = { timeout: SPECIMEN_MS }
  expect((await column.boundingBox(limit))?.width).toBe(390)
  const select = await column.getByRole('combobox', { name: 'Component type' }).boundingBox(limit)
  const add = await column.getByRole('button', { name: 'Add component' }).boundingBox(limit)
  expect(add?.y ?? 0).toBeGreaterThanOrEqual((select?.y ?? 0) + (select?.height ?? 0))
  const frame = await column.boundingBox(limit)
  const removes = await column.locator('[data-remove-entity], [data-remove-component]').all()
  expect(removes).toHaveLength(3)
  for (const remove of removes) {
    await expect(remove).toBeVisible(limit)
    const box = await remove.boundingBox(limit)
    expect(box?.x ?? 0).toBeGreaterThanOrEqual(frame?.x ?? 0)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual((frame?.x ?? 0) + (frame?.width ?? 0))
  }
  expect(await column.evaluate((e) => e.scrollWidth - e.clientWidth, undefined, limit)).toBe(0)
})

test('the message of a model not correct wraps at 320 pixels, puts the button below the callout, and needs no horizontal scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page, 'components-product-light')
  const limit = { timeout: SPECIMEN_MS }
  const panel = page.getByTestId('product-panel-model-not-correct')
  const text = panel.getByText('The product is empty until its files are correct.')
  await expect(text).toBeVisible(limit)
  const lineHeight = await text.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight), undefined, limit)
  expect((await text.boundingBox(limit))?.height ?? 0).toBeGreaterThan(lineHeight * 2)
  const callout = panel.locator('[data-shown-error]')
  const button = panel.getByRole('button', { name: 'Show problems' })
  const [outer, inner] = [await callout.boundingBox(limit), await button.boundingBox(limit)]
  expect(inner?.y ?? 0).toBeGreaterThanOrEqual((outer?.y ?? 0) + (outer?.height ?? 0))
  expect(await panel.evaluate((e) => e.scrollWidth - e.clientWidth, undefined, limit)).toBe(0)
  expect(
    await page.evaluate(
      () => (document.scrollingElement?.scrollWidth ?? 0) - (document.scrollingElement?.clientWidth ?? 0),
    ),
  ).toBe(0)
})

test('the narrow remove check is 390 pixels wide and needs no horizontal scroll', async ({ page }) => {
  const column = page.getByTestId('components-structure-light').getByTestId('remove-check-narrow')
  const limit = { timeout: SPECIMEN_MS }
  expect((await column.boundingBox(limit))?.width).toBe(390)
  expect(await column.evaluate((e) => e.scrollWidth - e.clientWidth, undefined, limit)).toBe(0)
})

test(
  'the structure item Duplicate shows a highlight that Remove does not',
  only('components-structure-light'),
  async ({ page }) => {
    const specimen = page.getByTestId('components-structure-light').getByTestId('entity-list-menu-highlighted')
    const limit = { timeout: SPECIMEN_MS }
    // The specimen then starts at the same whole offset whatever the other specimens hold.
    await isolate(page, 'entity-list-menu-highlighted')
    const duplicate = specimen.getByRole('menuitem', { name: /^Duplicate/ })
    // The page scrolls to the top at each focus until the first input of a person. A key ends this.
    await page.keyboard.press('Shift')
    await duplicate.scrollIntoViewIfNeeded(limit)
    // Two frames let the page settle after the scroll, so the pointer lands on the item.
    await page.evaluate(
      async () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              resolve()
            })
          })
        }),
    )
    await duplicate.hover(limit)
    const background = (item: Locator) =>
      item.evaluate((element) => getComputedStyle(element).backgroundColor, undefined, limit)
    const remove = await background(specimen.getByRole('menuitem', { name: /^Remove/ }))
    // Base UI sets the highlight after the pointer move.
    await expect.poll(async () => background(duplicate), { timeout: SPECIMEN_MS }).not.toBe(remove)
    await expect(specimen).toHaveScreenshot('entity-list-menu-highlighted.png', limit)
  },
)

test('the narrow cycle of a task wraps and needs no horizontal scroll', async ({ page }) => {
  const column = page.getByTestId('components-tasks-light').getByTestId('task-cycle-narrow')
  const line = column.getByText('A chain of tasks makes a cycle')
  const limit = { timeout: SPECIMEN_MS }
  expect((await column.boundingBox(limit))?.width).toBe(320)
  const lines = (e: Element) => e.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(e).lineHeight)
  expect(await line.evaluate(lines, undefined, limit)).toBeGreaterThan(1.5)
  expect(await column.evaluate((e) => e.scrollWidth - e.clientWidth, undefined, limit)).toBe(0)
})

test(
  'the narrow pixel view shows the first and the last column number and needs no horizontal scroll',
  only('components-assets-light'),
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const column = page.getByTestId('components-assets-light').getByTestId('pixel-view-narrow')
    const limit = { timeout: SPECIMEN_MS }
    await expect(column.locator('[data-pixel-col="0"]')).toHaveText('0', limit)
    await expect(column.locator('[data-pixel-col="47"]')).toHaveText('47', limit)
    const boxOf = async (locator: Locator) => {
      const box = await locator.boundingBox(limit)
      if (!box) {
        throw new Error('the element has no box')
      }
      return box
    }
    // The wrapper of the specimen clips its content.
    const frame = await boxOf(column.locator('xpath=..'))
    expect(frame.x + frame.width).toBeLessThanOrEqual(390)
    for (const part of ['[data-pixel-zoom]', '[data-pixel-col="0"]', '[data-pixel-col="47"]']) {
      const box = await boxOf(column.locator(part))
      expect(box.x, part).toBeGreaterThanOrEqual(frame.x)
      expect(box.y, part).toBeGreaterThanOrEqual(frame.y)
      expect(box.x + box.width, part).toBeLessThanOrEqual(frame.x + frame.width)
      expect(box.y + box.height, part).toBeLessThanOrEqual(frame.y + frame.height)
    }
    const area = column.locator('[data-pixel-zoom]').locator('xpath=../..')
    expect(await area.evaluate((e) => e.scrollWidth - e.clientWidth, undefined, limit)).toBe(0)
    expect(await column.evaluate((e) => e.scrollWidth - e.clientWidth, undefined, limit)).toBe(0)
    expect(await page.locator('html').evaluate((e) => e.scrollWidth - e.clientWidth, undefined, limit)).toBe(0)
  },
)

test('the spinner of a working task does not turn with reduced motion', async ({ page }) => {
  const spinner = page
    .getByTestId('components-tasks-light')
    .getByRole('region', { name: 'Task status, working', exact: true })
    .locator('[data-spinner]')
  const animation = () =>
    spinner.evaluate((e) => getComputedStyle(e).animationName, undefined, { timeout: SPECIMEN_MS })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  expect(await animation()).toBe('spin')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await animation()).toBe('none')
})

test('the page requests nothing from a different host', async ({ page, baseURL }) => {
  const hosts = new Set<string>()
  page.on('request', (request) => {
    if (request.url().startsWith('http')) {
      hosts.add(new URL(request.url()).host)
    }
  })
  await page.goto('/style-guide.html')
  await page.waitForLoadState('networkidle')
  expect([...hosts]).toEqual([new URL(baseURL ?? '').host])
})

test('a dark scope in a light page has the dark value of ground', only('principles'), async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  const background = (testId: string) =>
    page.getByTestId(testId).evaluate((element) => getComputedStyle(element).backgroundColor)
  expect(await background('principles-dark')).toBe(GROUND.dark)
  expect(await background('principles-light')).toBe(GROUND.light)
})

test('a light scope in a dark page has the light value of ground', only('principles'), async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const background = (testId: string) =>
    page.getByTestId(testId).evaluate((element) => getComputedStyle(element).backgroundColor)
  expect(await background('principles-light')).toBe(GROUND.light)
  expect(await background('principles-dark')).toBe(GROUND.dark)
})

test('the page follows the color scheme of the system, with no reload', async ({ page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await background()).toBe(GROUND.light)
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await background()).toBe(GROUND.dark)
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await background()).toBe(GROUND.light)
})

test('a palette color has the same value in each theme', only('tokens'), async ({ page }) => {
  const swatch = (testId: string) =>
    page
      .getByTestId(testId)
      .locator('[data-token="wishfire"]')
      .evaluate((e) => getComputedStyle(e).backgroundColor)
  expect(await swatch('tokens-light')).toBe('rgb(242, 169, 59)')
  expect(await swatch('tokens-dark')).toBe('rgb(242, 169, 59)')
})

test('the swatch of on-fill has the color of night in each theme', only('tokens'), async ({ page }) => {
  for (const theme of themes) {
    const swatch = page.getByTestId(`tokens-${theme}`).locator('[data-token="on-fill"]')
    expect(await swatch.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(23, 23, 42)')
  }
})

test('the maker text role changes with the theme', only('tokens'), async ({ page }) => {
  const color = (testId: string) =>
    page
      .getByTestId(testId)
      .locator('[data-token="maker-text"]')
      .evaluate((e) => getComputedStyle(e).color)
  expect(await color('tokens-light')).toBe('rgb(158, 91, 12)')
  expect(await color('tokens-dark')).toBe('rgb(242, 169, 59)')
})

test('each font face is declared once and loads from the build', async ({ page }) => {
  const faces = await page.evaluate(async () => {
    const all = Array.from(document.fonts)
    await Promise.all(all.map((face) => face.load()))
    return all.map((face) => `${face.family}|${face.style}|${face.weight}|${face.status}`).sort()
  })
  expect(faces).toEqual([
    'Bricolage Grotesque Variable|normal|200 800|loaded',
    'Inter Variable|italic|100 900|loaded',
    'Inter Variable|normal|100 900|loaded',
    'JetBrains Mono|normal|400|loaded',
    'JetBrains Mono|normal|500|loaded',
  ])
})

test('the sections are in order, each has its name, and each shows light mode then dark mode', async ({ page }) => {
  const titles = ['Principles', 'Tokens', 'Typography', 'Components']
  expect(await page.locator('main > section > h2').allTextContents()).toEqual(titles)
  for (const title of titles) {
    await expect(page.getByRole('region', { name: title, exact: true })).toHaveCount(1)
  }
  const scopes = await page.locator('main > section').evaluateAll((sections) =>
    sections.map((section) =>
      Array.from(section.querySelectorAll('[data-theme]'))
        .filter((scope) => scope.parentElement?.closest('[data-theme]') === null)
        .map((scope) => scope.getAttribute('data-theme'))
        .join(','),
    ),
  )
  expect(scopes).toEqual(titles.map(() => 'light,dark'))
})

test('a text color sample sits on ground', only('tokens'), async ({ page }) => {
  for (const theme of themes) {
    for (const token of ['fg', 'maker-text']) {
      const sample = page.getByTestId(`tokens-${theme}`).locator(`[data-token="${token}"]`)
      expect(await sample.evaluate((e) => getComputedStyle(e).backgroundColor), `${token} in ${theme}`).toBe(
        GROUND[theme],
      )
    }
  }
})

test('the default text color is fg in each color scheme', async ({ page }) => {
  const color = () => page.evaluate(() => getComputedStyle(document.documentElement).color)
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await color()).toBe('rgb(28, 28, 46)')
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await color()).toBe('rgb(236, 236, 243)')
})

test('the typography section uses the three typefaces', only('typography-light'), async ({ page }) => {
  const family = (selector: string) =>
    page
      .getByTestId('typography-light')
      .locator(selector)
      .first()
      .evaluate((element) => getComputedStyle(element).fontFamily)
  expect(await family('h1')).toMatch(/^"Bricolage Grotesque Variable"/)
  expect(await family('h2')).toMatch(/^"Bricolage Grotesque Variable"/)
  expect(await family('h3')).toMatch(/^"Bricolage Grotesque Variable"/)
  expect(await family('h4')).toMatch(/^"Inter Variable"/)
  expect(await family('p.text-body')).toMatch(/^"Inter Variable"/)
  expect(await family('pre')).toMatch(/^"JetBrains Mono"/)
})

test.describe('components section', only(IN_TEST), () => {
  const specimen = (page: Page, testId: string, label: string) =>
    page.getByTestId(testId).getByRole('region', { name: label, exact: true })

  for (const theme of themes) {
    const id = `components-${theme}`

    test(`${id}: the app bar is Ink with a lowercase display title and a maker full stop`, async ({ page }) => {
      await open(page, `components-forms-${theme}`)
      const bar = specimen(page, id, 'App bar').locator('header')
      expect(await bar.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(23, 23, 42)')
      expect(await bar.evaluate((e) => getComputedStyle(e).height)).toBe('48px')
      const line = theme === 'light' ? 'rgb(222, 222, 231)' : 'rgb(45, 45, 70)'
      expect(await bar.evaluate((e) => getComputedStyle(e).borderBottomColor)).toBe(line)
      const heading = bar.locator('h1')
      const style = await heading.evaluate((e) => {
        const { fontFamily, textTransform, color } = getComputedStyle(e)
        return { fontFamily, textTransform, color }
      })
      expect(style.fontFamily).toMatch(/^"Bricolage Grotesque Variable"/)
      expect(style.textTransform).toBe('lowercase')
      expect(style.color).toBe('rgb(242, 242, 246)')
      expect(await heading.locator('span').evaluate((e) => getComputedStyle(e).color)).toBe('rgb(242, 169, 59)')
      expect(await heading.evaluate((e) => (e as HTMLElement).innerText)).toBe('wishem.')
    })

    test(`${id}: the product panel specimens of the marks show the badges of the items and the outline of the field`, async ({
      page,
    }) => {
      await open(page, `components-product-${theme}`)
      const items = specimen(page, id, 'Entity list, problem marks').locator('nav li button')
      await expect(items).toHaveCount(3)
      await expect(items.nth(0)).toContainText('Error')
      await expect(items.nth(1)).toContainText('Warning')
      await expect(items.nth(2)).toContainText(/Error.*Script error|ErrorScript error/)
      const field = specimen(page, id, 'Inspector, marked field').locator('[data-problem-mark]')
      await expect(field).toHaveCount(1)
      await expect(field).toHaveAttribute('data-field', /:/)
      expect(await field.evaluate((e) => getComputedStyle(e).outlineWidth)).toBe('2px')
    })

    test(`${id}: the specimens of the flags show the badge, the groups, and the states of the check box`, async ({
      page,
    }) => {
      await open(page, `components-product-${theme}`)
      const badge = specimen(page, id, 'Entity list, disabled entity').getByRole('button', { name: /Disabled/ })
      await expect(badge).toBeVisible()
      const two = specimen(page, id, 'Inspector, two components of one type')
      await expect(two.getByRole('group').filter({ hasText: /^Color/ })).toHaveCount(2)
      const off = specimen(page, id, 'Inspector, disabled component').getByRole('checkbox', {
        name: /^Color .* enabled$/,
      })
      await expect(off).not.toBeChecked()
      const saving = specimen(page, id, 'Inspector, flag saving').getByRole('checkbox', { name: 'Entity enabled' })
      await expect(saving).toBeDisabled()
      await expect(saving).toHaveAttribute('aria-busy', 'true')
      const alert = specimen(page, id, 'Inspector, flag not saved').getByRole('alert')
      await expect(alert).toHaveText('The change is not saved. The workbench does not run. Start it, and try again.')
    })

    test(`${id}: the specimens of the script fault show the badge, the callout, and the line`, async ({ page }) => {
      await open(page, `components-product-${theme}`, `components-run-${theme}`)
      const badge = specimen(page, id, 'Entity list, script fault').getByRole('button', { name: /Script error/ })
      await expect(badge).toHaveCount(1)
      const inspector = specimen(page, id, 'Inspector, script fault')
      await expect(inspector.getByText('Script error', { exact: true })).toHaveCount(1)
      await expect(inspector.getByRole('group').filter({ hasText: /^Color/ })).toContainText(
        'The script Color failed at the event time/advance: boom',
      )
      await expect(inspector.getByRole('group').filter({ hasText: /^Counter/ })).not.toContainText('Script error')
      const bar = specimen(page, id, 'Run bar, script fault')
      await expect(bar.getByRole('alert')).toHaveText(
        'The script Color failed at the event time/advance: boom. Correct the script, then press Resume.',
      )
      await expect(bar.getByRole('button', { name: 'Step', exact: true })).toHaveAttribute('aria-disabled', 'true')
    })

    test(`${id}: the specimens of the reference fault show the line and the callout`, async ({ page }) => {
      await open(page, `components-product-${theme}`, `components-run-${theme}`)
      const bar = specimen(page, id, 'Run bar, reference fault')
      await expect(bar.getByRole('status')).toHaveText('Paused')
      await expect(bar.getByRole('alert')).toHaveText(
        'The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component, or repair the target, then press Resume.',
      )
      const inspector = specimen(page, id, 'Inspector, reference fault')
      await expect(inspector.getByText('Script error', { exact: true })).toHaveCount(1)
      await expect(inspector.getByRole('group').filter({ hasText: /^Painter/ })).toContainText(
        'The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a.',
      )
      await expect(inspector.getByRole('group').filter({ hasText: /^Sprite/ })).not.toContainText('Script error')
    })

    test(`${id}: the specimens of the reload show the failed reload and the fault after a reload`, async ({ page }) => {
      await open(page, `components-run-${theme}`)
      await expect(specimen(page, id, 'Run controls, failed reload').getByRole('alert')).toHaveText(
        "The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: SyntaxError: Unexpected token '}'. The construct runs the earlier code.",
      )
      await expect(specimen(page, id, 'Run controls, fault after a reload').getByRole('alert')).toHaveText(
        'The script Color failed at the event time/advance: boom. The construct has the new code. Press Resume to continue.',
      )
    })

    test(`${id}: the specimens of the workbench script show the button, the line, and the callout`, async ({
      page,
    }) => {
      await open(page, `components-forms-${theme}`)
      const reset = specimen(page, id, 'App bar, reset title')
      await expect(reset.getByRole('button', { name: 'Reset title' })).toBeVisible()
      await expect(
        specimen(page, id, 'App bar, reset title saving').getByRole('button', { name: 'Reset title' }),
      ).toHaveAttribute('aria-busy', 'true')
      await expect(specimen(page, id, 'App bar, reset title not reset').getByRole('alert')).toHaveText(
        'The title is not reset. A fault of the script AppBar holds the construct.',
      )
      const fault = specimen(page, id, 'Workbench script fault')
      await expect(fault.getByRole('alert')).toContainText(
        'The script AppBar failed at the event changed: boom. Correct the script, then press Resume.',
      )
      await expect(fault.getByText('AppBar C_5D1F8A3E')).toBeVisible()
      await expect(fault.getByRole('button', { name: 'Resume' })).toBeVisible()
      await expect(
        specimen(page, id, 'Workbench script fault, resuming').getByRole('button', { name: 'Resume' }),
      ).toHaveAttribute('aria-busy', 'true')
      const stopped = specimen(page, id, 'Workbench script fault, script process stopped')
      await expect(stopped.getByRole('alert')).toContainText('The workbench scripts stopped:')
      await expect(stopped.getByRole('button')).toHaveCount(0)
    })

    test(`${id}: the Reset title button on the night bar is readable at rest, on hover, and on press`, async ({
      page,
    }) => {
      await open(page, `components-forms-${theme}`)
      const colorsOf = (locator: Locator) =>
        locator.evaluate((element) => {
          const toRgb = (value: string) => {
            const context = document.createElement('canvas').getContext('2d')
            if (!context) {
              throw new Error('no canvas')
            }
            context.fillStyle = '#000'
            context.fillRect(0, 0, 1, 1)
            context.fillStyle = value
            context.fillRect(0, 0, 1, 1)
            return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3))
          }
          const { color, backgroundColor } = getComputedStyle(element)
          return { color: toRgb(color), background: toRgb(backgroundColor) }
        })
      const luminance = (rgb: number[]) => {
        const [r = 0, g = 0, b = 0] = rgb.map((v) => {
          const c = v / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const ratio = (a: number[], b: number[]) => {
        const hi = Math.max(luminance(a), luminance(b))
        const lo = Math.min(luminance(a), luminance(b))
        return (hi + 0.05) / (lo + 0.05)
      }
      const button = (label: string) => specimen(page, id, label).getByRole('button', { name: 'Reset title' })
      const rest = await colorsOf(button('App bar, reset title'))
      const hover = await colorsOf(button('App bar, reset title, hover'))
      const pressed = await colorsOf(button('App bar, reset title, pressed'))
      expect(hover.background).not.toEqual(rest.background)
      expect(pressed.background).not.toEqual(hover.background)
      for (const [state, look] of [
        ['rest', rest],
        ['hover', hover],
        ['pressed', pressed],
      ] as const) {
        expect(ratio(look.color, look.background), state).toBeGreaterThanOrEqual(4.5)
      }
      const real = button('App bar, reset title')
      await real.hover()
      expect(await colorsOf(real)).toEqual(hover)
    })

    test(`${id}: at 390 pixels the app bar and the callout of the workbench script need no horizontal scroll`, async ({
      page,
    }) => {
      await open(page, `components-panels-${theme}`)
      const labels: Record<string, string> = {
        'app-bar-reset-narrow': 'App bar, reset title, narrow',
        'app-bar-reset-saving-narrow': 'App bar, reset title saving, narrow',
        'app-bar-reset-not-reset-narrow': 'App bar, reset title not reset, narrow',
        'workbench-fault-narrow': 'Workbench script fault, narrow',
        'workbench-fault-resuming-narrow': 'Workbench script fault, resuming, narrow',
        'workbench-fault-stopped-narrow': 'Workbench script fault, script process stopped, narrow',
      }
      for (const [testId, label] of Object.entries(labels)) {
        const sizes = await specimen(page, id, label)
          .getByTestId(testId)
          .evaluate((e) => {
            const limit = e.getBoundingClientRect().right + 0.5
            return {
              scrolls: e.scrollWidth > e.clientWidth,
              wider: Array.from(e.querySelectorAll('*'))
                .filter((child) => !child.closest('.truncate') && child.getBoundingClientRect().right > limit)
                .map((child) => `${child.tagName} ${child.className}`),
            }
          })
        expect({ label, ...sizes }).toEqual({ label, scrolls: false, wider: [] })
      }
      const button = specimen(page, id, 'App bar, reset title, narrow').getByRole('button', { name: 'Reset title' })
      expect((await button.boundingBox())?.height ?? 0).toBeLessThan(40)
      const wrapped = specimen(page, id, 'Workbench script fault, narrow')
      const text = (await wrapped.locator('p').first().boundingBox())?.y ?? 0
      expect((await wrapped.getByRole('button', { name: 'Resume' }).boundingBox())?.y ?? 0).toBeGreaterThan(text)
    })

    test(`${id}: at 390 pixels the callout and the line of the fault wrap and the page needs no horizontal scroll`, async ({
      page,
    }) => {
      await open(page, `components-panels-${theme}`)
      const labels: Record<string, string> = {
        'inspector-fault-narrow': 'Inspector, script fault, narrow',
        'inspector-waits-narrow': 'Inspector, script waits, narrow',
        'entity-list-waits-narrow': 'Entity list, script waits, narrow',
        'run-bar-fault-narrow': 'Run bar, script fault, narrow',
        'run-controls-reload-narrow': 'Run controls, failed reload, narrow',
        'run-controls-fault-reload-narrow': 'Run controls, fault after a reload, narrow',
      }
      for (const [testId, label] of Object.entries(labels)) {
        const sizes = await specimen(page, id, label)
          .getByTestId(testId)
          .evaluate((e) => {
            const limit = e.getBoundingClientRect().right + 0.5
            return {
              scrolls: e.scrollWidth > e.clientWidth,
              wider: Array.from(e.querySelectorAll('*')).filter((child) => child.getBoundingClientRect().right > limit)
                .length,
            }
          })
        expect(sizes).toEqual({ scrolls: false, wider: 0 })
      }
      const callout = specimen(page, id, 'Inspector, script fault, narrow').locator('[data-slot="title"]').locator('..')
      const lineHeight = await callout.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))
      expect((await callout.boundingBox())?.height ?? 0).toBeGreaterThan(lineHeight * 3)
    })

    test(`${id}: the specimens of the list filter show the box, and the button Clear filter only with text`, async ({
      page,
    }) => {
      await open(page, `components-product-${theme}`)
      const empty = specimen(page, id, 'List filter, empty')
      await expect(empty.getByRole('searchbox', { name: 'Filter entities' })).toHaveAttribute(
        'placeholder',
        'Filter entities',
      )
      await expect(empty.getByRole('button', { name: 'Clear filter' })).toHaveCount(0)
      const text = specimen(page, id, 'List filter, text')
      await expect(text.getByRole('searchbox', { name: 'Filter entities' })).toHaveValue('coin')
      await expect(text.getByRole('button', { name: 'Clear filter' })).toBeVisible()
      await expect(text.getByRole('status')).toHaveText('3 of 30 entities shown')
    })

    test(`${id}: the specimens of the rename show a text box named Name of in each state`, async ({ page }) => {
      await open(page, `components-structure-${theme}`)
      const labels = [
        'Entity list, rename empty',
        'Entity list, rename with name',
        'Entity list, rename saving',
        'Entity list, rename refused',
        'Entity list, rename narrow',
      ]
      for (const label of labels) {
        await expect(specimen(page, id, label).getByRole('textbox', { name: /^Name of/ })).toHaveCount(1)
      }
    })

    test(`${id}: the specimens of the entity list filter show the matched rows, the count, and the message`, async ({
      page,
    }) => {
      await open(page, `components-product-${theme}`)
      const filtered = specimen(page, id, 'Entity list, filter')
      await expect(filtered.getByRole('searchbox', { name: 'Filter entities' })).toHaveValue('coin')
      await expect(filtered.locator('li button')).toHaveCount(3)
      await expect(filtered.getByText('3 of 6', { exact: true })).toBeVisible()
      await expect(filtered.locator('[aria-current]')).toHaveCount(0)
      const none = specimen(page, id, 'Entity list, filter, no match')
      await expect(none.getByText('No entity matches the filter.')).toBeVisible()
      await expect(none.locator('li')).toHaveCount(0)
    })

    test(`${id}: the specimen of a valid component reference shows its owner as the asset text`, async ({ page }) => {
      await open(page, `components-product-${theme}`)
      const target = specimen(page, id, 'Field row, component').getByRole('combobox', { name: 'target' })
      await expect(target.locator('option:checked')).toHaveText('Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c')
    })

    test(`${id}: the specimen of the workbench model shows the select Model and the groups of the field`, async ({
      page,
    }) => {
      await open(page, `components-product-${theme}`)
      const panel = specimen(page, id, 'Product panel, workbench')
      const model = panel.getByRole('combobox', { name: 'Model' })
      await expect(model).toHaveText('Workbench (tools)')
      const callout = panel.getByText('These are the entities of the workbench itself.')
      await expect(callout).toBeVisible()
      expect((await callout.boundingBox())?.y ?? 0).toBeLessThan((await model.boundingBox())?.y ?? 0)
      const list = panel.getByRole('navigation', { name: 'Entities' })
      expect((await model.boundingBox())?.y ?? 0).toBeLessThan((await list.boundingBox())?.y ?? 0)
      const target = panel.getByRole('combobox', { name: 'target' })
      await expect(target.locator('optgroup')).toHaveCount(1)
      await expect(target.locator('optgroup')).toHaveAttribute('label', 'Product')
      await expect(target.locator('option:checked')).toHaveText('Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c')
    })

    test(`${id}: the product panel has the assets section, 288 pixels wide, below the list`, async ({ page }) => {
      await open(page, `components-product-${theme}`)
      await imagesLoaded(page, id)
      const panel = specimen(page, id, 'Product panel')
      const list = panel.getByRole('navigation', { name: 'Entities' })
      const assets = panel.getByRole('region', { name: 'Assets', exact: true })
      await expect(assets.locator('li')).toHaveCount(2)
      await expect(assets.locator('[data-asset-uses]')).toHaveText(['0 uses', '0 uses'])
      const listBox = await list.boundingBox()
      const assetsBox = await assets.boundingBox()
      expect((await list.locator('..').boundingBox())?.width).toBe(288)
      expect(assetsBox?.width).toBe(listBox?.width)
      expect(assetsBox?.x).toBe(listBox?.x)
      expect(assetsBox?.y ?? 0).toBeGreaterThanOrEqual((listBox?.y ?? 0) + (listBox?.height ?? 0))
      const inspector = panel
        .getByText('Select an entity or an asset to change it.')
        .or(panel.getByRole('group').first())
      expect((await inspector.first().boundingBox())?.x ?? 0).toBeGreaterThanOrEqual(
        (assetsBox?.x ?? 0) + (assetsBox?.width ?? 0),
      )
    })

    test(`${id}: the specimen with an asset selected marks the option and shows the header`, async ({ page }) => {
      await open(page, `components-product-${theme}`)
      await imagesLoaded(page, id)
      const panel = specimen(page, id, 'Product panel, asset selected')
      const assets = panel.getByRole('region', { name: 'Assets', exact: true })
      await expect(assets.locator('[aria-selected="true"]')).toHaveCount(1)
      await expect(assets.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
      await expect(panel.getByRole('navigation', { name: 'Entities' }).locator('[aria-current]')).toHaveCount(0)
      await expect(panel.getByRole('checkbox', { name: 'Asset enabled' })).toBeEnabled()
      await expect(panel.locator('dd')).toHaveText(['image/png', '2 \u00d7 2 px', '0 uses'])
    })

    test(`${id}: the specimen of a model not correct shows the message in place of the lists`, async ({ page }) => {
      await open(page, `components-product-${theme}`)
      const panel = specimen(page, id, 'Product panel, model not correct')
      await expect(panel.getByRole('combobox', { name: 'Model' })).toHaveText('Game')
      const message = panel.getByRole('region', { name: 'Product model', exact: true })
      await expect(message.locator('[data-slot="title"]')).toHaveText('The model on the disk is not correct')
      await expect(message).toContainText(
        'The product is empty until its files are correct. The problems panel names each fault.',
      )
      await expect(message.getByRole('button', { name: 'Show problems' })).toBeVisible()
      await expect(panel.getByRole('navigation', { name: 'Entities' })).toHaveCount(0)
      await expect(panel.getByRole('region', { name: 'Assets', exact: true })).toHaveCount(0)
      await expect(panel.getByRole('region', { name: 'Component types', exact: true })).toHaveCount(0)
    })

    test(`${id}: the specimen of the run bar with a model not correct disables Run and gives it the reason`, async ({
      page,
    }) => {
      await open(page, `components-run-${theme}`)
      const bar = specimen(page, id, 'Run bar, model not correct')
      const run = bar.getByRole('button', { name: 'Run', exact: true })
      await expect(run).toHaveAttribute('aria-disabled', 'true')
      await expect(bar.getByRole('status')).toHaveText('Stopped')
      await expect(run).toHaveAccessibleDescription(
        'Run is not available: the model of the product on the disk is not correct.',
      )
      await expect(bar.getByRole('alert')).toHaveCount(0)
    })

    test(`${id}: the specimens of a model not correct have no accessibility violation`, async ({ page }) => {
      await open(page, `components-product-${theme}`, `components-run-${theme}`)
      const results = await new AxeBuilder({ page })
        .include('section[aria-label="Product panel, model not correct"]')
        .include('section[aria-label="Run bar, model not correct"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      expect(results.violations).toEqual([])
      expect(results.passes.length).toBeGreaterThan(0)
    })

    test(`${id}: the specimen of the workbench model shows the zero state in the assets section`, async ({ page }) => {
      await open(page, `components-product-${theme}`)
      const assets = specimen(page, id, 'Product panel, workbench').getByRole('region', {
        name: 'Assets',
        exact: true,
      })
      await expect(assets).toHaveText('Add image▾An import adds an asset to the product.AssetsNo assets yet.')
    })

    test(`${id}: the import specimens show the button, the results, and the overlay`, async ({ page }) => {
      await open(page, `components-assets-${theme}`)
      const idle = specimen(page, id, 'Import, idle')
      await expect(idle.getByRole('button', { name: 'Add image' })).toBeEnabled()
      await expect(idle.getByRole('status')).toHaveAttribute('aria-atomic', 'false')
      await expect(idle.getByRole('status')).toHaveText('')
      await expect(idle.getByRole('button', { name: 'Clear results' })).toHaveCount(0)
      await expect(idle.locator('input[type="file"]')).toHaveAttribute('tabindex', '-1')
      await expect(specimen(page, id, 'Import, disabled').getByRole('button', { name: 'Add image' })).toBeDisabled()
      const results = specimen(page, id, 'Import, results')
      await expect(results.getByRole('status').locator('li')).toHaveText([
        'ring.pngImported',
        'notes.txtThe product imports only image/png, image/jpeg, and image/webp files.',
        'gold-ring.pngImporting',
        'next.pngWaiting',
      ])
      await expect(results.getByRole('status')).toContainText('1 file was not imported. At most 20 files at a time.')
      await expect(results.getByRole('button', { name: 'Clear results' })).toBeVisible()
      const colors = await results
        .getByRole('status')
        .locator('li > span:last-child')
        .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color))
      expect(new Set(colors).size).toBe(3)
      const overlay = specimen(page, id, 'Import, overlay').locator('[data-drop-overlay]')
      await expect(overlay).toHaveAttribute('aria-hidden', 'true')
      await expect(overlay).toContainText('Drop files to add assets to the product')
      const look = await overlay.evaluate((e) => ({
        events: getComputedStyle(e).pointerEvents,
        border: getComputedStyle(e.firstElementChild as Element).borderStyle,
      }))
      expect(look).toEqual({ events: 'none', border: 'dashed' })
    })

    test(`${id}: at 390 pixels the import button and the results have the full width and need no horizontal scroll`, async ({
      page,
    }) => {
      await open(page)
      await page.setViewportSize({ width: 390, height: 844 })
      const box = specimen(page, id, 'Import, results, narrow').getByTestId('import-results-narrow')
      await expect(box).toBeVisible()
      const sizes = await box.evaluate((e) => ({
        box: e.getBoundingClientRect().width,
        button: e.querySelector('button')?.getBoundingClientRect().width,
        scrolls: e.scrollWidth > e.clientWidth,
      }))
      expect(sizes.scrolls).toBe(false)
      expect(sizes.button).toBe(sizes.box - 32)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBe(0)
    })

    test(`${id}: the product panel shows the import button in the assets section`, async ({ page }) => {
      await open(page, `components-product-${theme}`)
      const assets = specimen(page, id, 'Product panel').getByRole('region', { name: 'Assets', exact: true })
      const button = assets.getByRole('button', { name: 'Add image' })
      await expect(button).toBeEnabled()
      const header = await assets.locator('[data-assets-header]').boundingBox()
      const item = await assets.locator('li').first().boundingBox()
      const at = await button.boundingBox()
      expect(at?.y ?? 0).toBeGreaterThan((header?.y ?? 0) + (header?.height ?? 0) - 1)
      expect((at?.y ?? 0) + (at?.height ?? 0)).toBeLessThanOrEqual(item?.y ?? 0)
    })

    test(`${id}: the specimens of an asset field show a select with the states of a select`, async ({ page }) => {
      await open(page, `components-product-${theme}`)
      const select = (label: string) => specimen(page, id, label).getByRole('combobox', { name: 'image' })
      await expect(select('Field row, asset')).toBeEnabled()
      await expect(select('Field row, asset').locator('option')).toHaveCount(2)
      await expect(select('Field row, asset').locator('option:checked')).toHaveText('Image · a_5f0e1d2c')
      await expect(select('Field row, asset').locator('optgroup')).toHaveCount(0)
      const longText = 'Portrait of the old king of the northern ring · a_5f0e1d2c'
      const long = select('Field row, asset, long name')
      await expect(long).toHaveCSS('text-overflow', 'ellipsis')
      await expect(long.locator('option:checked')).toHaveText(longText)
      const row = specimen(page, id, 'Field row, asset, long name')
      const wrapper = await row.locator('div.w-96').boundingBox()
      expect(wrapper?.width).toBe(384)
      const box = await long.boundingBox()
      expect(box?.width).toBeLessThanOrEqual(wrapper?.width ?? 0)
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(240)
      const layer = row.locator('[data-closed-text]')
      await expect(layer).toBeVisible()
      await expect(layer).toHaveAttribute('aria-hidden', 'true')
      const name = layer.locator(':scope > span').nth(0)
      const short = layer.locator(':scope > span').nth(1)
      await expect(name).toContainText('Portrait of the')
      await expect(short).toHaveText('a_5f0e1d2c')
      await expect(name).toHaveCSS('text-overflow', 'ellipsis')
      const cut = await name.evaluate((element) => element.scrollWidth > element.clientWidth)
      expect(cut).toBe(true)
      const shortBox = await short.boundingBox()
      expect(shortBox?.x ?? 0).toBeGreaterThanOrEqual(box?.x ?? 0)
      expect((shortBox?.x ?? 0) + (shortBox?.width ?? 0)).toBeLessThanOrEqual((box?.x ?? 0) + (box?.width ?? 0) - 16)
      await expect(long).toHaveCSS('-webkit-text-fill-color', 'rgba(0, 0, 0, 0)')
      const colors = await long.evaluate((element: HTMLSelectElement) => ({
        color: getComputedStyle(element).color,
        option: getComputedStyle(element.selectedOptions[0]).getPropertyValue('-webkit-text-fill-color'),
      }))
      expect(colors.color).not.toBe('rgba(0, 0, 0, 0)')
      expect(colors.option).not.toBe('rgba(0, 0, 0, 0)')
      await expect(specimen(page, id, 'Field row, asset').locator('[data-closed-text]')).toBeVisible()
      await expect(specimen(page, id, 'Field row, asset, no value').locator('[data-closed-text]')).toHaveCount(0)
      await expect(specimen(page, id, 'Field row, asset, not an option').locator('[data-closed-text]')).toHaveCount(0)
      await expect(specimen(page, id, 'Field row, asset, no value')).toContainText('no value')
      await expect(select('Field row, asset, no value').locator('option:checked')).toHaveText('No value')
      const stray = select('Field row, asset, not an option').locator('option:checked')
      await expect(stray).toHaveText('a_00000000')
      await expect(stray).toBeDisabled()
      await expect(specimen(page, id, 'Field row, asset, not saved').getByRole('alert')).toHaveText(
        'The value is not saved. The workbench does not run. Start it, and try again.',
      )
    })

    test(`${id}: the thumbnails show each state, and a wide image keeps its ratio`, async ({ page }) => {
      await open(page, `components-assets-${theme}`)
      const thumbnails = specimen(page, id, 'Thumbnail')
      await imagesLoaded(page, id)
      await expect(thumbnails.getByTestId('thumbnail-none')).toHaveText('no image')
      await expect(thumbnails.getByTestId('thumbnail-not-shown')).toHaveText('not shown')
      await expect(thumbnails.getByTestId('thumbnail-not-shown').locator('img')).toHaveCount(0)
      await expect(thumbnails.getByTestId('thumbnail-loading')).toHaveText('')
      await expect(thumbnails.getByTestId('thumbnail-loading').locator('img')).toHaveCount(1)
      await expect(thumbnails.getByTestId('thumbnail-loading').locator('img')).toBeHidden()
      const wide = thumbnails.getByTestId('thumbnail-wide').locator('img')
      const look = await wide.evaluate((e: HTMLImageElement) => ({
        width: e.getBoundingClientRect().width,
        natural: [e.naturalWidth, e.naturalHeight],
        fit: getComputedStyle(e).objectFit,
        rendering: getComputedStyle(e).imageRendering,
        alt: e.alt,
        draggable: e.draggable,
      }))
      expect(look.width).toBeGreaterThanOrEqual(46)
      expect(look).toMatchObject({ natural: [3, 1], fit: 'contain', rendering: 'pixelated', alt: '', draggable: false })
      const square = await thumbnails.getByTestId('thumbnail-square').boundingBox()
      expect([square?.width, square?.height]).toEqual([48, 48])
    })

    test(`${id}: the large thumbnails are 128 pixels in each state`, async ({ page }) => {
      await open(page, `components-assets-${theme}`)
      await imagesLoaded(page, id)
      const large = specimen(page, id, 'Thumbnail, large')
      const tiles = ['loading', 'shown', 'none', 'not-shown']
      for (const tile of tiles) {
        const box = await large.getByTestId(`thumbnail-large-${tile}`).locator('> div').boundingBox()
        expect([tile, box?.width, box?.height]).toEqual([tile, 128, 128])
      }
      await expect(large.getByTestId('thumbnail-large-none')).toHaveText('no image')
      await expect(large.getByTestId('thumbnail-large-not-shown')).toHaveText('not shown')
      await expect(large.getByTestId('thumbnail-large-loading').locator('img')).toBeHidden()
      await expect(large.getByTestId('thumbnail-large-shown').locator('img')).toBeVisible()
    })

    test(`${id}: a drag of a thumbnail starts no dragstart`, async ({ page }) => {
      await open(page, `components-assets-${theme}`)
      await imagesLoaded(page, id)
      await specimen(page, id, 'Thumbnail').getByTestId('thumbnail-wide').locator('img').scrollIntoViewIfNeeded()
      await page.evaluate(() => {
        ;(window as { dragstarts?: number }).dragstarts = 0
        window.addEventListener('dragstart', () => {
          ;(window as { dragstarts?: number }).dragstarts = ((window as { dragstarts?: number }).dragstarts ?? 0) + 1
        })
      })
      const box = await specimen(page, id, 'Thumbnail').getByTestId('thumbnail-wide').locator('img').boundingBox()
      expect(box).not.toBeNull()
      const x = (box?.x ?? 0) + (box?.width ?? 0) / 2
      const y = (box?.y ?? 0) + (box?.height ?? 0) / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 60, y + 40, { steps: 5 })
      await page.mouse.up()
      expect(await page.evaluate(() => (window as { dragstarts?: number }).dragstarts)).toBe(0)
    })

    test(`${id}: the asset list shows the items, and the empty list shows the zero state`, async ({ page }) => {
      await open(page, `components-assets-${theme}`)
      const list = specimen(page, id, 'Asset list')
      await expect(list.locator('[data-assets-header]')).toHaveText('Assets3')
      await expect(list.locator('li')).toHaveCount(3)
      await expect(list.locator('[data-asset-uses]')).toHaveText(['1 use', '0 uses', '2 uses'])
      await expect(list.getByText('Disabled', { exact: true })).toHaveCount(1)
      await expect(list.locator('button, a, input, select, li [tabindex]')).toHaveCount(1)
      await expect(list.getByRole('searchbox', { name: 'Filter assets' })).toHaveCount(1)
      await expect(list.getByRole('listbox', { name: 'Assets' }).getByRole('option')).toHaveCount(3)
      await expect(list.locator('[tabindex="0"]')).toHaveCount(1)
      await expect(list.locator('[aria-selected="true"]')).toHaveCount(0)
      await expect(specimen(page, id, 'Asset list, empty')).toHaveText('Asset list, emptyAssetsNo assets yet.')
    })

    test(`${id}: the specimens of the asset list filter show the matched option, the count, and the message`, async ({
      page,
    }) => {
      await open(page, `components-assets-${theme}`)
      const filtered = specimen(page, id, 'Asset list, filter')
      await expect(filtered.getByRole('searchbox', { name: 'Filter assets' })).toHaveValue('ring.png')
      await expect(filtered.getByRole('option')).toHaveCount(1)
      await expect(filtered.locator('[data-asset-label]')).toHaveText('Image')
      await expect(filtered.locator('[data-assets-header]')).toHaveText('Assets1 of 3')
      const none = specimen(page, id, 'Asset list, filter, no match')
      await expect(none.getByText('No asset matches the filter.')).toBeVisible()
      await expect(none.getByRole('option')).toHaveCount(0)
    })

    test(`${id}: the selected asset option has the accent bar, and the forced focus shows a ring on a different option`, async ({
      page,
    }) => {
      await open(page, `components-assets-${theme}`)
      const selected = specimen(page, id, 'Asset list, selected')
      await expect(selected.locator('[aria-selected="true"]')).toHaveCount(1)
      await expect(selected.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true')
      await expect(selected.getByRole('option').nth(1).locator('[data-asset-label]')).toHaveClass(/text-accent-text/)
      const focus = specimen(page, id, 'Asset list, selected, focus')
      await expect(focus.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true')
      await expect(focus.locator('[data-force="focus"]')).toHaveCount(1)
      await expect(focus.getByRole('option').nth(2)).toHaveAttribute('data-force', 'focus')
      const outline = (index: number) =>
        focus
          .getByRole('option')
          .nth(index)
          .evaluate((node) => getComputedStyle(node).outlineStyle)
      expect(await outline(2)).toBe('solid')
      expect(await outline(1)).toBe('none')
    })

    test(`${id}: at 390 pixels the asset list wraps a long label and needs no horizontal scroll`, async ({ page }) => {
      await open(page)
      await page.setViewportSize({ width: 390, height: 844 })
      for (const [testId, label] of [
        ['asset-list-narrow', 'Asset list, narrow'],
        ['asset-list-empty-narrow', 'Asset list, empty, narrow'],
      ] as const) {
        const box = specimen(page, id, label).getByTestId(testId)
        await expect(box).toBeVisible()
        expect(await box.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(false)
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBe(0)
      const label = specimen(page, id, 'Asset list, narrow').locator('[data-asset-label]').last()
      const lineHeight = await label.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))
      expect((await label.boundingBox())?.height ?? 0).toBeGreaterThan(lineHeight * 1.5)
    })

    test(`${id}: the inspector of an asset shows the header, and with no image shows no image, none, and none`, async ({
      page,
    }) => {
      await open(page, `components-assets-${theme}`)
      const inspector = specimen(page, id, 'Inspector, an asset')
      await expect(inspector.getByRole('heading', { name: 'ring' })).toBeVisible()
      await expect(inspector.locator('dt')).toHaveText(['Media type', 'Size', 'Uses'])
      await expect(inspector.locator('dd')).toHaveText(['image/png', '2 \u00d7 2 px', '1 use'])
      await expect(inspector.getByRole('checkbox', { name: 'Asset enabled' })).toBeEnabled()
      await expect(inspector.locator('fieldset')).toHaveCount(1)
      const none = specimen(page, id, 'Inspector, an asset, no image')
      // The first is the thumbnail of the header; the pixel view shows the same text.
      await expect(none.getByText('no image', { exact: true }).first()).toBeVisible()
      await expect(none.locator('dd')).toHaveText(['none', 'none', '0 uses'])
    })

    test(`${id}: at 390 pixels the list of the asset header is below the picture and needs no horizontal scroll`, async ({
      page,
    }) => {
      await open(page)
      await page.setViewportSize({ width: 390, height: 844 })
      const box = specimen(page, id, 'Inspector, an asset').getByTestId('inspector-asset')
      await expect(box).toBeVisible()
      expect(await box.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(false)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBe(0)
      const picture = await box.locator('img').first().boundingBox()
      const list = await box.locator('dl').boundingBox()
      expect(list?.y ?? 0).toBeGreaterThanOrEqual((picture?.y ?? 0) + (picture?.height ?? 0))
    })

    test(`${id}: the specimens of a long list show the count text, the button, and the numbers`, async ({ page }) => {
      await open(page, `components-long-lists-${theme}`)
      const list = (label: string) => specimen(page, id, label)
      const eight = list('Field row, image list, eight')
      await expect(eight.getByRole('button', { name: /^Show / })).toHaveCount(0)
      await expect(eight.getByText(/ shown$/)).toHaveCount(0)
      await expect(eight.locator('[data-item]')).toHaveCount(8)
      const cases = [
        ['Field row, image list, nine', 'Show all 9 images', 'false', '8 of 9 shown', 8],
        ['Field row, image list, long', 'Show all 20 images', 'false', '8 of 20 shown', 8],
        ['Field row, image list, long, all shown', 'Show the last 8 images', 'true', '10 of 10 shown', 10],
        ['Field row, asset list, long', 'Show all 20 outputs', 'false', '8 of 20 shown', 8],
        ['Field row, asset list, long, all shown', 'Show the last 8 outputs', 'true', '10 of 10 shown', 10],
        ['Field row, asset list, long, disabled', 'Show all 20 outputs', 'false', '8 of 20 shown', 8],
        ['Field row, asset list, long, saving', 'Show all 20 outputs', 'false', '8 of 20 shown', 8],
        ['Field row, image list, long, narrow', 'Show all 20 images', 'false', '8 of 20 shown', 8],
        ['Field row, asset list, long, narrow', 'Show all 20 outputs', 'false', '8 of 20 shown', 8],
      ] as const
      for (const [label, name, expanded, count, items] of cases) {
        const button = list(label).getByRole('button', { name, exact: true })
        await expect(button, label).toHaveAttribute('aria-expanded', expanded)
        await expect(list(label).getByText(count, { exact: true }), label).toBeVisible()
        await expect(list(label).locator('[data-item]'), label).toHaveCount(items)
      }
      await expect(
        list('Field row, asset list, long, disabled').getByRole('button', { name: /^Show all/ }),
      ).toBeEnabled()
      const start = await list('Field row, image list, long').locator('ol').getAttribute('start')
      expect(start).toBe('13')
      for (const [label, name, expanded, count, items] of [
        ['Asset list, long', 'Show all 20 assets', 'false', '8 of 20 shown', 8],
        ['Asset list, long, all shown', 'Show the last 8 assets', 'true', '10 of 10 shown', 10],
        ['Asset list, long, narrow', 'Show all 20 assets', 'false', '8 of 20 shown', 8],
      ] as const) {
        const button = list(label).getByRole('button', { name, exact: true })
        await expect(button, label).toHaveAttribute('aria-expanded', expanded)
        await expect(list(label).getByText(count, { exact: true }), label).toBeVisible()
        await expect(list(label).locator('li'), label).toHaveCount(items)
      }
    })

    test(`${id}: at 390 pixels the narrow specimens of a long list need no horizontal scroll`, async ({ page }) => {
      await open(page)
      await page.setViewportSize({ width: 390, height: 844 })
      for (const [testId, label, names] of [
        ['image-list-long-narrow', 'Field row, image list, long, narrow', ['Show all 20 images', /^Clear /]],
        ['asset-list-long-narrow', 'Field row, asset list, long, narrow', ['Show all 20 outputs', /^Clear /]],
        ['asset-section-long-narrow', 'Asset list, long, narrow', ['Show all 20 assets']],
      ] as const) {
        const box = specimen(page, id, label).getByTestId(testId)
        await expect(box).toBeVisible()
        expect(await box.evaluate((e) => e.scrollWidth > e.clientWidth), testId).toBe(false)
        const bounds = await box.boundingBox()
        for (const button of names.map((name) => box.getByRole('button', { name }))) {
          await expect(button).toBeVisible()
          const at = await button.boundingBox()
          expect(at?.x ?? 0).toBeGreaterThanOrEqual(bounds?.x ?? 0)
          expect((at?.x ?? 0) + (at?.width ?? 0)).toBeLessThanOrEqual((bounds?.x ?? 0) + (bounds?.width ?? 0))
        }
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBe(0)
    })

    test(`${id}: at 390 pixels the select Model is above the list and the panel needs no horizontal scroll`, async ({
      page,
    }) => {
      await open(page)
      await page.setViewportSize({ width: 390, height: 844 })
      const panel = specimen(page, id, 'Product panel, workbench, narrow')
      await expect(panel).toBeVisible()
      const model = panel.getByRole('combobox', { name: 'Model' })
      const list = panel.getByRole('navigation', { name: 'Entities' })
      expect((await model.boundingBox())?.y ?? 0).toBeLessThan((await list.boundingBox())?.y ?? 0)
      const assets = panel.getByRole('region', { name: 'Assets', exact: true })
      const field = panel.getByRole('combobox', { name: 'target' })
      const listBox = await list.boundingBox()
      const assetsBox = await assets.boundingBox()
      expect(assetsBox?.y ?? 0).toBeGreaterThanOrEqual((listBox?.y ?? 0) + (listBox?.height ?? 0))
      expect(assetsBox?.y ?? 0).toBeLessThan((await field.boundingBox())?.y ?? 0)
      const box = panel.getByTestId('product-panel-workbench-narrow')
      expect(await box.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(false)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBe(0)
    })

    test(`${id}: a long title is cut with an ellipsis`, async ({ page }) => {
      await open(page, `components-forms-${theme}`)
      const heading = specimen(page, id, 'App bar, long title').locator('h1')
      const cut = await heading.evaluate((e) => ({
        overflow: getComputedStyle(e).textOverflow,
        clipped: e.scrollWidth > e.clientWidth,
      }))
      expect(cut).toEqual({ overflow: 'ellipsis', clipped: true })
    })

    test(`${id}: a pressed toggle button has the accent border, and a toggle button not pressed has the control border`, async ({
      page,
    }) => {
      await open(page, `components-forms-${theme}`)
      const border = (testId: string, token: string) =>
        specimen(page, id, 'Toggle button')
          .getByTestId(testId)
          .getByRole('button')
          .evaluate((button, name) => {
            const probe = document.createElement('span')
            probe.style.color = `var(${name})`
            button.append(probe)
            const expected = getComputedStyle(probe).color
            probe.remove()
            return { actual: getComputedStyle(button).borderTopColor, expected }
          }, token)
      const pressed = await border('toggle-button-on', '--accent')
      expect(pressed.actual).toBe(pressed.expected)
      const notPressed = await border('toggle-button-off', '--control-border')
      expect(notPressed.actual).toBe(notPressed.expected)
      expect(pressed.actual).not.toBe(notPressed.actual)
    })

    test(`${id}: the title field has the display typeface, no lowercase transform, and a maker caret`, async ({
      page,
    }) => {
      await open(page, `components-forms-${theme}`)
      const field = specimen(page, id, 'App bar, edit').getByRole('textbox', { name: 'Title' })
      const style = await field.evaluate((e) => {
        const { fontFamily, textTransform, caretColor } = getComputedStyle(e)
        return { fontFamily, textTransform, caretColor }
      })
      expect(style.fontFamily).toMatch(/^"Bricolage Grotesque Variable"/)
      expect(style.textTransform).not.toBe('lowercase')
      expect(style.caretColor).toBe('rgb(242, 169, 59)')
      expect(await field.inputValue()).toBe('Wishem studio')
    })

    test(`${id}: the saving field is read-only and busy, and the label SAVING is in JetBrains Mono`, async ({
      page,
    }) => {
      await open(page, `components-forms-${theme}`)
      const bar = specimen(page, id, 'App bar, saving')
      const field = bar.getByRole('textbox', { name: 'Title' })
      expect(await field.getAttribute('aria-busy')).toBe('true')
      expect(await field.evaluate((e) => (e as HTMLInputElement).readOnly)).toBe(true)
      const label = bar.getByText('Saving', { exact: true })
      expect(await label.evaluate((e) => (e as HTMLElement).innerText)).toBe('SAVING')
      expect(await label.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/^"JetBrains Mono"/)
    })

    test(`${id}: the line of a title that is not saved is danger-text on ground, with the role alert`, async ({
      page,
    }) => {
      await open(page, `components-forms-${theme}`)
      const line = specimen(page, id, 'App bar, not saved').getByRole('alert')
      await expect(line).toHaveText('The title is not saved. The workbench does not run. Start it, and try again.')
      const style = await line.evaluate((e) => {
        const { color, backgroundColor } = getComputedStyle(e)
        return { color, backgroundColor }
      })
      expect(style).toEqual({
        color: theme === 'light' ? 'rgb(198, 40, 40)' : 'rgb(244, 115, 119)',
        backgroundColor: GROUND[theme],
      })
    })

    test(`${id}: the zero state is a centered mono label and text in fg-muted`, async ({ page }) => {
      await open(page, `components-forms-${theme}`)
      const zero = specimen(page, id, 'Zero state')
      const label = zero.getByText('Workbench', { exact: true })
      const message = zero.getByText('Nothing to show yet.', { exact: true })
      const muted = theme === 'light' ? 'rgb(91, 91, 112)' : 'rgb(163, 163, 184)'
      const labelStyle = await label.evaluate((e) => {
        const { fontFamily, textTransform, color, textAlign } = getComputedStyle(e)
        return { fontFamily, textTransform, color, textAlign }
      })
      expect(labelStyle.fontFamily).toMatch(/^"JetBrains Mono"/)
      expect(labelStyle.textTransform).toBe('uppercase')
      expect(labelStyle.color).toBe(muted)
      expect(labelStyle.textAlign).toBe('center')
      expect(await message.evaluate((e) => getComputedStyle(e).color)).toBe(muted)
      expect(await message.evaluate((e) => getComputedStyle(e).textAlign)).toBe('center')
      const frame = await zero.locator('div > div').first().boundingBox()
      const text = await message.boundingBox()
      expect(frame && text && Math.abs(frame.x + frame.width / 2 - (text.x + text.width / 2))).toBeLessThan(1)
    })
  }
})

/**
 * The style properties that the states of a control change.
 */
const lookOf = (locator: Locator) =>
  locator.evaluate((element) => {
    const {
      borderColor,
      borderStyle,
      boxShadow,
      outlineStyle,
      outlineWidth,
      outlineColor,
      outlineOffset,
      backgroundColor,
      color,
      filter,
      transform,
      translate,
    } = getComputedStyle(element)
    return {
      borderColor,
      borderStyle,
      boxShadow,
      outlineStyle,
      outlineWidth,
      outlineColor,
      outlineOffset,
      backgroundColor,
      color,
      filter,
      transform,
      translate,
    }
  })

/**
 * Moves focus to the element with the Tab key. A click on the Zero state first sets the start of the Tab order.
 */
const tabTo = async (page: Page, scope: Locator, target: Locator) => {
  await scope.getByRole('region', { name: 'Zero state', exact: true }).click()
  for (let step = 0; step < 80; step++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((element) => element === document.activeElement)) {
      return
    }
  }
  throw new Error('The Tab key did not reach the target')
}

const DANGER_TEXT = { light: 'rgb(198, 40, 40)', dark: 'rgb(244, 115, 119)' }
const MAKER_TEXT = { light: 'rgb(158, 91, 12)', dark: 'rgb(242, 169, 59)' }
const CONTROL_BORDER = { light: 'rgb(133, 133, 154)', dark: 'rgb(107, 107, 136)' }

test.describe('button, text controls, and checkbox', only('components-forms'), () => {
  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const within = (page: Page, specimen: string, role: 'button' | 'textbox' | 'checkbox') =>
      scope(page).getByTestId(specimen).getByRole(role)

    for (const variant of ['maker', 'neutral', 'quiet', 'danger']) {
      test(`${theme}: the real hover and the real focus of a ${variant} button have the style of the forced states`, async ({
        page,
      }) => {
        const forcedHover = await lookOf(within(page, `button-${variant}-hover`, 'button'))
        const forcedFocus = await lookOf(within(page, `button-${variant}-focus`, 'button'))
        const normal = within(page, `button-${variant}-default`, 'button')
        await normal.hover()
        expect(await lookOf(normal)).toEqual(forcedHover)
        await page.mouse.move(0, 0)
        await tabTo(page, scope(page), normal)
        expect(await lookOf(normal)).toEqual(forcedFocus)
        expect(forcedFocus.outlineColor).toBe(MAKER_TEXT[theme])
        expect(forcedFocus.outlineWidth).toBe('2px')
        expect(forcedFocus.outlineOffset).toBe('2px')
      })
    }

    test(`${theme}: the forced states of a button differ from the default`, async ({ page }) => {
      const base = await lookOf(within(page, 'button-maker-default', 'button'))
      expect((await lookOf(within(page, 'button-maker-hover', 'button'))).filter).not.toBe(base.filter)
      expect((await lookOf(within(page, 'button-maker-active', 'button'))).translate).not.toBe(base.translate)
      expect((await lookOf(within(page, 'button-maker-focus', 'button'))).outlineStyle).not.toBe(base.outlineStyle)
    })

    test(`${theme}: the neutral button has a border in control-border`, async ({ page }) => {
      const look = await lookOf(within(page, 'button-neutral-default', 'button'))
      expect(look.borderColor).toBe(CONTROL_BORDER[theme])
    })

    test(`${theme}: a button and a checkbox show no ring after a click`, async ({ page }) => {
      const button = within(page, 'button-neutral-default', 'button')
      await button.click()
      await expect(button).toBeFocused()
      expect((await lookOf(button)).outlineStyle).toBe('none')
      const box = within(page, 'checkbox-off-default', 'checkbox')
      await box.click({ force: true })
      await expect(box).toBeFocused()
      expect((await lookOf(box)).outlineStyle).toBe('none')
    })

    test(`${theme}: the Space key changes a checkbox`, async ({ page }) => {
      const box = within(page, 'checkbox-off-default', 'checkbox')
      await box.focus()
      await box.evaluate((element) => {
        element.addEventListener('click', () => {
          element.setAttribute('data-click-checked', String((element as HTMLInputElement).checked))
        })
      })
      await page.keyboard.press('Space')
      await expect(box).toHaveAttribute('data-click-checked', 'true')
    })

    test(`${theme}: a loading danger button has the colors of the default danger button`, async ({ page }) => {
      const loading = await lookOf(within(page, 'button-danger-loading', 'button'))
      const normal = await lookOf(within(page, 'button-danger-default', 'button'))
      expect(loading.backgroundColor).toBe(normal.backgroundColor)
      expect(loading.color).toBe(normal.color)
    })

    test(`${theme}: a loading button gets focus with the Tab key`, async ({ page }) => {
      const loading = within(page, 'button-maker-loading', 'button')
      await tabTo(page, scope(page), loading)
      await expect(loading).toBeFocused()
      expect((await lookOf(loading)).outlineStyle).toBe('solid')
    })

    for (const id of ['text-input', 'text-input-empty', 'text-area']) {
      test(`${theme}: the real hover and the real focus of ${id} have the style of the forced states`, async ({
        page,
      }) => {
        const forcedHover = await lookOf(within(page, `${id}-hover`, 'textbox'))
        const forcedFocus = await lookOf(within(page, `${id}-focus`, 'textbox'))
        const normal = within(page, `${id}-default`, 'textbox')
        await normal.hover()
        expect(await lookOf(normal)).toEqual(forcedHover)
        await page.mouse.move(0, 0)
        await tabTo(page, scope(page), normal)
        expect(await lookOf(normal)).toEqual(forcedFocus)
      })
    }

    test(`${theme}: a text input shows the focus look after a click and keeps its size`, async ({ page }) => {
      const input = within(page, 'text-input-default', 'textbox')
      const size = async () => {
        const box = await input.boundingBox()
        return { width: box?.width, height: box?.height }
      }
      const before = await size()
      await input.click()
      await expect(input).toBeFocused()
      const look = await lookOf(input)
      expect(look.borderColor).toBe(MAKER_TEXT[theme])
      expect(look.boxShadow).toContain(MAKER_TEXT[theme])
      expect(look.outlineWidth).toBe('0px')
      expect(await size()).toEqual(before)
    })

    test(`${theme}: an error text control keeps the danger-text border in the real hover and the real focus`, async ({
      page,
    }) => {
      const error = within(page, 'text-input-error', 'textbox')
      expect((await lookOf(error)).borderColor).toBe(DANGER_TEXT[theme])
      await error.hover()
      expect((await lookOf(error)).borderColor).toBe(DANGER_TEXT[theme])
      await error.focus()
      const focused = await lookOf(error)
      expect(focused.borderColor).toBe(DANGER_TEXT[theme])
      expect(focused.boxShadow).toContain(DANGER_TEXT[theme])
    })

    test(`${theme}: the specimen error with focus has the danger-text border and inner pixel`, async ({ page }) => {
      const look = await lookOf(within(page, 'text-input-error-focus', 'textbox'))
      expect(look.borderColor).toBe(DANGER_TEXT[theme])
      expect(look.boxShadow).toContain(DANGER_TEXT[theme])
    })

    test(`${theme}: the read-only control has a dashed border and no fill`, async ({ page }) => {
      const look = await lookOf(within(page, 'text-input-read-only', 'textbox'))
      expect(look.borderStyle).toBe('dashed')
      expect(look.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    })

    for (const state of ['off', 'on']) {
      test(`${theme}: the real hover and the real focus of the ${state} checkbox have the style of the forced states`, async ({
        page,
      }) => {
        const forcedHover = await lookOf(within(page, `checkbox-${state}-hover`, 'checkbox'))
        const forcedFocus = await lookOf(within(page, `checkbox-${state}-focus`, 'checkbox'))
        const normal = within(page, `checkbox-${state}-default`, 'checkbox')
        await normal.hover()
        expect(await lookOf(normal)).toEqual(forcedHover)
        await page.mouse.move(0, 0)
        await tabTo(page, scope(page), normal)
        expect(await lookOf(normal)).toEqual(forcedFocus)
      })
    }

    test(`${theme}: a long checkbox label wraps and the box stays at the first line`, async ({ page }) => {
      const specimen = scope(page).getByTestId('checkbox-long')
      const box = await specimen.getByRole('checkbox').boundingBox()
      const text = specimen.locator('label > span')
      const textBox = await text.boundingBox()
      const lineHeight = await text.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))
      expect(textBox?.height).toBeGreaterThan(lineHeight * 1.5)
      expect(box && textBox && box.y - textBox.y).toBeLessThan(lineHeight)
      expect(box?.height).toBe(16)
      const frame = await specimen.boundingBox()
      expect(frame && textBox && textBox.x + textBox.width).toBeLessThanOrEqual((frame?.x ?? 0) + (frame?.width ?? 0))
    })

    test(`${theme}: a click on the label of a field moves focus to the text input`, async ({ page }) => {
      const field = scope(page).getByTestId('text-input-error')
      await field.getByText('Speed', { exact: true }).click()
      await expect(field.getByRole('textbox')).toBeFocused()
    })
  }
})

test.describe('select', only('components-forms'), () => {
  const SURFACE = { light: 'rgb(255, 255, 255)', dark: 'rgb(27, 27, 48)' }

  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const trigger = (page: Page, specimen: string) => scope(page).getByTestId(specimen).getByRole('combobox')

    test(`${theme}: the real hover has the style of the forced hover`, async ({ page }) => {
      const forced = await lookOf(trigger(page, 'select-hover'))
      await trigger(page, 'select-default').hover()
      expect(await lookOf(trigger(page, 'select-default'))).toEqual(forced)
    })

    test(`${theme}: the real focus has the style of the forced focus`, async ({ page }) => {
      const forced = await lookOf(trigger(page, 'select-focus'))
      await tabTo(page, scope(page), trigger(page, 'select-default'))
      await expect(trigger(page, 'select-default')).toBeFocused()
      expect(await lookOf(trigger(page, 'select-default'))).toEqual(forced)
    })

    test(`${theme}: an error select keeps the danger-text border in the real hover and the real focus`, async ({
      page,
    }) => {
      const error = trigger(page, 'select-error')
      expect((await lookOf(error)).borderColor).toBe(DANGER_TEXT[theme])
      await error.hover()
      expect((await lookOf(error)).borderColor).toBe(DANGER_TEXT[theme])
      await error.focus()
      const focused = await lookOf(error)
      expect(focused.borderColor).toBe(DANGER_TEXT[theme])
      expect(focused.boxShadow).toContain(DANGER_TEXT[theme])
    })

    test(`${theme}: an open select has the focus look while the pointer stays on it`, async ({ page }) => {
      const button = trigger(page, 'select-default')
      await button.click()
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      await expect(button).not.toBeFocused()
      await button.hover()
      expect(await button.evaluate((element) => element.matches(':hover'))).toBe(true)
      const look = await lookOf(button)
      expect(look.borderColor).toBe(MAKER_TEXT[theme])
      expect(look.boxShadow).toContain(MAKER_TEXT[theme])
    })

    test(`${theme}: an open error select keeps the danger-text border while the pointer stays on it`, async ({
      page,
    }) => {
      const error = trigger(page, 'select-error')
      await error.click()
      await expect(error).toHaveAttribute('aria-expanded', 'true')
      await expect(error).not.toBeFocused()
      await error.hover()
      expect(await error.evaluate((element) => element.matches(':hover'))).toBe(true)
      const look = await lookOf(error)
      expect(look.borderColor).toBe(DANGER_TEXT[theme])
      expect(look.boxShadow).toContain(DANGER_TEXT[theme])
    })

    test(`${theme}: the page scrolls with the menus open`, only(), async ({ page }) => {
      await page.evaluate(() => {
        window.scrollTo(0, 200)
      })
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
      expect(
        await page.evaluate(() => [document.body, document.documentElement].map((e) => getComputedStyle(e).overflow)),
      ).not.toContain('hidden')
    })

    test(`${theme}: the forced states differ from the default`, async ({ page }) => {
      const base = await lookOf(trigger(page, 'select-default'))
      expect((await lookOf(trigger(page, 'select-hover'))).borderColor).not.toBe(base.borderColor)
      expect((await lookOf(trigger(page, 'select-focus'))).boxShadow).not.toBe(base.boxShadow)
    })

    test(`${theme}: the keyboard opens, moves, selects, and closes`, async ({ page }) => {
      const button = trigger(page, 'select-default')
      await button.focus()
      await page.keyboard.press('Enter')
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      const list = page.locator(`[id="${await button.getAttribute('aria-controls')}"]`)
      const highlighted = list.locator('[role="option"][data-highlighted]')
      await expect(highlighted).toHaveText('Enemy')
      await page.keyboard.press('ArrowDown')
      await expect(highlighted).toHaveText('Prop')
      await page.keyboard.press('Enter')
      await expect(button).toHaveAttribute('aria-expanded', 'false')
      await expect(button).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      await page.keyboard.press('Escape')
      await expect(button).toHaveAttribute('aria-expanded', 'false')
      await expect(button).toBeFocused()
    })

    test(`${theme}: the open menus are in the scope, with the surface of the scope`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme === 'light' ? 'dark' : 'light' })
      const menus = scope(page).locator('[role="listbox"]')
      await expect(menus).toHaveCount(4)
      for (const menu of await menus.all()) {
        expect(await menu.evaluate((e) => getComputedStyle(e.parentElement as HTMLElement).backgroundColor)).toBe(
          SURFACE[theme],
        )
      }
    })

    test(`${theme}: a long value is cut and the menu is as wide as the trigger`, async ({ page }) => {
      const narrow = scope(page).getByTestId('select-narrow').getByRole('combobox')
      const value = narrow.locator('span').first()
      expect(
        await value.evaluate((e) => ({
          overflow: getComputedStyle(e).textOverflow,
          cut: e.scrollWidth > e.clientWidth,
        })),
      ).toEqual({
        overflow: 'ellipsis',
        cut: true,
      })
      const triggerBox = await narrow.boundingBox()
      const option = scope(page).getByRole('option', { name: /^A long option/ })
      const menuBox = await option.evaluate((e) => {
        const listbox = e.closest('[role="listbox"]') as HTMLElement
        const { width } = (listbox.parentElement as HTMLElement).getBoundingClientRect()
        return width
      })
      expect(Math.abs((triggerBox?.width ?? 0) - menuBox)).toBeLessThan(1)
      const lineHeight = await option.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))
      expect((await option.boundingBox())?.height).toBeGreaterThan(lineHeight * 1.5)
    })

    test(`${theme}: a click on the label of a field moves focus to the select and keeps its menu closed`, async ({
      page,
    }) => {
      const field = scope(page).getByTestId('select-error')
      const button = field.getByRole('combobox')
      await expect(button).toHaveAccessibleName('Kind')
      await field.getByText('Kind', { exact: true }).click()
      await expect(button).toBeFocused()
      await expect(button).toHaveAttribute('aria-expanded', 'false')
      expect(await page.locator(`[id="${(await button.getAttribute('aria-controls')) ?? ''}"]`).count()).toBe(0)
    })

    /**
     * Scrolls the page so that the trigger is `top` pixels from the top edge of the viewport.
     */
    const placeTrigger = async (page: Page, button: Locator, top: number) => {
      await button.evaluate((element, wanted) => {
        window.scrollBy(0, element.getBoundingClientRect().top - wanted)
      }, top)
    }

    /**
     * Opens the select and returns the boxes of the trigger and the menu, and the viewport.
     * The open specimens of the page take focus and scroll the page, so the trigger returns to `top` first.
     */
    const openAndMeasure = async (page: Page, button: Locator, top: number) => {
      await button.click()
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      // eslint-disable-next-line wishem/no-fixed-wait -- the scroll of the open specimens has no event
      await page.waitForTimeout(300)
      await placeTrigger(page, button, top)
      const list = page.locator(`[id="${(await button.getAttribute('aria-controls')) ?? ''}"]`)
      await expect(list).toBeVisible()
      // The menu animates in. Wait until its box stops moving.
      await expect
        .poll(async () => {
          const first = await list.boundingBox()
          // eslint-disable-next-line wishem/no-fixed-wait -- the time between two samples of the menu box
          await page.waitForTimeout(50)
          const second = await list.boundingBox()
          return JSON.stringify(first) === JSON.stringify(second)
        })
        .toBe(true)
      return page.evaluate(
        ([triggerId, listId]) => {
          const box = (element: Element | null) => {
            const { top, bottom, left, right } = (element as HTMLElement).getBoundingClientRect()
            return { top, bottom, left, right }
          }
          const list = document.getElementById(listId) as HTMLElement
          const menu = list.closest('[data-side]') ?? list.parentElement
          return {
            trigger: box(document.getElementById(triggerId)),
            menu: box(menu),
            scrolls: list.scrollHeight > list.clientHeight + 1,
            viewport: { width: window.innerWidth, height: window.innerHeight },
          }
        },
        [(await button.getAttribute('id')) ?? '', (await button.getAttribute('aria-controls')) ?? ''],
      )
    }

    test(`${theme}: a menu that does not fit below the trigger opens above it, inside the viewport`, async ({
      page,
    }) => {
      const button = trigger(page, 'select-default')
      const height = page.viewportSize()?.height ?? 720
      await placeTrigger(page, button, height - 60)
      const m = await openAndMeasure(page, button, height - 60)
      expect(m.menu.top).toBeGreaterThanOrEqual(0)
      expect(m.menu.bottom).toBeLessThanOrEqual(m.viewport.height)
      expect(m.menu.bottom).toBeLessThanOrEqual(m.trigger.top)
    })

    test(`${theme}: a menu that fits below the trigger opens below it, 4 pixels from it`, async ({ page }) => {
      const button = trigger(page, 'select-default')
      await placeTrigger(page, button, 20)
      const m = await openAndMeasure(page, button, 20)
      expect(m.menu.top).toBeGreaterThanOrEqual(m.trigger.bottom)
      expect(Math.abs(m.menu.top - m.trigger.bottom - 4)).toBeLessThan(1)
      expect(m.menu.bottom).toBeLessThanOrEqual(m.viewport.height)
      expect(Math.abs(m.menu.left - m.trigger.left)).toBeLessThan(1)
      expect(Math.abs(m.menu.right - m.trigger.right)).toBeLessThan(1)
    })

    test(`${theme}: a menu that fits on neither side uses the larger side, and its list scrolls`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 150 })
      const button = trigger(page, 'select-default')
      await placeTrigger(page, button, 30)
      const m = await openAndMeasure(page, button, 30)
      expect(m.menu.top).toBeGreaterThanOrEqual(0)
      expect(m.menu.bottom).toBeLessThanOrEqual(m.viewport.height)
      expect(m.scrolls).toBe(true)
    })
  }
})

test.describe('prompt box', only('components-forms', 'components-panels'), () => {
  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const area = (page: Page, specimen: string) => scope(page).getByTestId(specimen).getByRole('textbox')
    const box = (page: Page, specimen: string) => scope(page).getByTestId(specimen).getByRole('group')

    test(`${theme}: the real focus of the empty box has the look of the forced box`, async ({ page }) => {
      const forced = await lookOf(box(page, 'prompt-focus'))
      await tabTo(page, scope(page), area(page, 'prompt-empty'))
      const real = await lookOf(box(page, 'prompt-empty'))
      expect(real).toEqual(forced)
      expect(real.borderColor).toBe(MAKER_TEXT[theme])
      expect(real.boxShadow).toContain(MAKER_TEXT[theme])
    })

    test(`${theme}: the button of the forced box has no focus ring`, async ({ page }) => {
      const button = scope(page).getByTestId('prompt-focus').getByRole('button')
      expect((await lookOf(button)).outlineStyle).toBe('none')
    })

    test(`${theme}: the working box has the spirit border`, async ({ page }) => {
      const look = await lookOf(box(page, 'prompt-working'))
      expect(look.borderColor).toBe('rgb(127, 214, 198)')
    })

    const heightOf = (page: Page, lines: number) =>
      area(page, 'prompt-empty').evaluate((element, count) => {
        const field = element as HTMLTextAreaElement
        field.value = Array.from({ length: count }, (_, index) => `line ${String(index + 1)}`).join('\n')
        field.dispatchEvent(new Event('input', { bubbles: true }))
        const lineHeight = parseFloat(getComputedStyle(field).lineHeight)
        return {
          lines: Math.round(field.getBoundingClientRect().height / lineHeight),
          scrolls: field.scrollHeight > field.clientHeight + 1,
        }
      }, lines)

    test(`${theme}: five lines make a text area of five lines with no scroll bar`, async ({ page }) => {
      expect(await heightOf(page, 5)).toEqual({ lines: 5, scrolls: false })
    })

    test(`${theme}: twelve lines make a text area of eight lines that scrolls`, async ({ page }) => {
      expect(await heightOf(page, 12)).toEqual({ lines: 8, scrolls: true })
    })

    test(`${theme}: an empty box is three lines high`, async ({ page }) => {
      expect(await heightOf(page, 1)).toEqual({ lines: 3, scrolls: false })
    })

    test(`${theme}: in the narrow box the button is fully inside the box`, async ({ page }) => {
      const narrow = box(page, 'prompt-narrow')
      const frame = await narrow.boundingBox()
      const button = await narrow.getByRole('button').boundingBox()
      expect(button?.x).toBeGreaterThanOrEqual(frame?.x ?? 0)
      expect((button?.x ?? 0) + (button?.width ?? 0)).toBeLessThanOrEqual((frame?.x ?? 0) + (frame?.width ?? 0))
      const hint = await narrow.getByText('Enter to send', { exact: false }).boundingBox()
      expect(button?.y).toBeGreaterThanOrEqual((hint?.y ?? 0) + (hint?.height ?? 0) - 1)
    })

    test(`${theme}: the disabled box shows the reason at full fg-muted`, async ({ page }) => {
      const reason = scope(page).getByTestId('prompt-disabled').getByText('Not connected', { exact: true })
      expect(await reason.evaluate((e) => getComputedStyle(e).opacity)).toBe('1')
      expect(await reason.evaluate((e) => getComputedStyle(e).color)).toBe(
        theme === 'light' ? 'rgb(91, 91, 112)' : 'rgb(163, 163, 184)',
      )
    })

    test(`${theme}: Tab skips the disabled box and the box shows no focus look`, async ({ page }) => {
      const box = scope(page).getByTestId('prompt-disabled')
      const send = box.getByRole('button', { name: 'Make a wish' })
      await send.evaluate((element) => {
        const probe = document.createElement('button')
        probe.setAttribute('data-probe', '')
        element.closest('[data-testid="prompt-disabled"]')?.prepend(probe)
        probe.focus()
      })
      await page.keyboard.press('Tab')
      await expect(send).not.toBeFocused()
      await expect(box.locator(':focus-within')).toHaveCount(0)
      await box.locator('[data-probe]').evaluate((element) => {
        element.remove()
      })
    })
  }
})

test('the page is at the top after it loads, although the open menus take focus', only(IN_TEST), async ({ page }) => {
  // The driven specimens give the focus back when their steps end, so the test records the focus events from the start.
  await page.addInitScript(() => {
    const seen = { menus: 0, scrolled: 0 }
    Object.assign(window, { seen })
    document.addEventListener(
      'focusin',
      (event) => {
        if (event.target instanceof Element && event.target.matches('[role="option"], [role="menu"]')) {
          seen.menus += 1
        }
        setTimeout(() => {
          seen.scrolled = Math.max(seen.scrolled, window.scrollY)
        }, 0)
      },
      true,
    )
  })
  await open(page)
  const seen = await page.evaluate(() => (window as unknown as { seen: { menus: number; scrolled: number } }).seen)
  expect(seen.menus).toBeGreaterThan(0)
  expect(seen.scrolled).toBe(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  const highest = await page.evaluate(
    async () =>
      new Promise<number>((resolve) => {
        const end = performance.now() + 500
        let max = window.scrollY
        const sample = () => {
          max = Math.max(max, window.scrollY)
          if (performance.now() < end) {
            requestAnimationFrame(sample)
          } else {
            resolve(max)
          }
        }
        sample()
      }),
  )
  expect(highest).toBe(0)
})

test('the default text is Inter at 16 pixels', async ({ page }) => {
  const style = await page.evaluate(() => {
    const { fontFamily, fontSize } = getComputedStyle(document.documentElement)
    return { fontFamily, fontSize }
  })
  expect(style.fontFamily).toMatch(/^"Inter Variable"/)
  expect(style.fontSize).toBe('16px')
})

test.describe('panel and content components', only('components-panels'), () => {
  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const box = (page: Page, testId: string) => scope(page).getByTestId(testId)

    test(`${theme}: in the narrow panel the title is cut, the footer wraps, and no child is wider than the panel`, async ({
      page,
    }) => {
      const narrow = box(page, 'panel-narrow')
      const title = narrow.locator('h2')
      expect(
        await title.evaluate((e) => ({
          overflow: getComputedStyle(e).textOverflow,
          clipped: e.scrollWidth > e.clientWidth,
        })),
      ).toEqual({ overflow: 'ellipsis', clipped: true })
      const lines = await narrow
        .locator('[data-slot="footer"] button')
        .evaluateAll((buttons) => new Set(buttons.map((button) => Math.round(button.getBoundingClientRect().top))).size)
      expect(lines).toBe(2)
      const wider = await narrow.evaluate((e) => {
        const panel = e.firstElementChild as HTMLElement
        const limit = panel.getBoundingClientRect().right + 0.5
        return Array.from(panel.querySelectorAll('*')).filter((child) => child.getBoundingClientRect().right > limit)
          .length
      })
      expect(wider).toBe(0)
    })

    test(`${theme}: the long word of the narrow callout breaks inside its box`, async ({ page }) => {
      const narrow = box(page, 'callout-narrow')
      const sizes = await narrow.evaluate((e) => {
        const callout = e.firstElementChild as HTMLElement
        return {
          box: e.getBoundingClientRect().width,
          callout: callout.getBoundingClientRect().width,
          overflows: callout.scrollWidth > callout.clientWidth,
        }
      })
      expect(sizes.callout).toBeLessThanOrEqual(sizes.box)
      expect(sizes.overflows).toBe(false)
    })

    test(`${theme}: the dividers have their sizes`, async ({ page }) => {
      const size = async (testId: string) => {
        const b = await box(page, testId).locator('hr').boundingBox()
        return { width: b?.width, height: b?.height }
      }
      const holder = await box(page, 'divider-plain').boundingBox()
      expect(await size('divider-plain')).toEqual({ width: holder?.width, height: 1 })
      expect(await size('divider-accent')).toEqual({ width: 56, height: 2 })
    })

    test(`${theme}: a badge is one line high`, async ({ page }) => {
      const badge = box(page, 'badges').locator('span').first()
      const { height, line } = await badge.evaluate((e) => ({
        height: e.getBoundingClientRect().height,
        line: parseFloat(getComputedStyle(e).lineHeight),
      }))
      expect(height).toBeLessThan(line + 8)
    })
  }
})

test.describe('problems specimens', only('components-problems'), () => {
  const names = [
    'Problems, none',
    'Problems, each severity',
    'Problems, long message',
    'Problems, no line and no thing',
    'Problems, views',
    'Problems, rows of the run',
    'Problems, more than the limit',
    'Problems, selected row with a place',
    'Problems, selected row with no place',
    'Problems, thing not on the page',
    'Problems, filters at the start',
    'Problems, a filter on',
    'Problems, no matching row',
    'Problems, no selected entity',
    'Problems, sorted by file',
    'Dock, problems tab',
    'Dock, folded with problems',
    'Dock, narrow',
  ] as const

  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const specimen = (page: Page, name: string) => scope(page).getByRole('region', { name, exact: true })

    test(`${theme}: the specimens show`, async ({ page }) => {
      for (const name of names) {
        await expect(specimen(page, name)).toHaveCount(1)
      }
    })

    test(`${theme}: none shows No problems. and no table`, async ({ page }) => {
      const box = specimen(page, 'Problems, none')
      await expect(box.getByText('No problems.')).toBeVisible()
      await expect(box.getByRole('table')).toHaveCount(0)
    })

    test(`${theme}: each severity shows its badge, and the file and the line in mono`, async ({ page }) => {
      const table = specimen(page, 'Problems, each severity').getByRole('table', { name: 'Problems' })
      await expect(table.getByRole('row')).toHaveCount(5)
      const first = table.getByRole('row').nth(1)
      await expect(first.getByRole('cell').nth(0)).toHaveText('Error')
      await expect(first.getByRole('cell').nth(2)).toHaveText('state.json')
      await expect(first.getByRole('cell').nth(3)).toHaveText('14:5')
      for (const index of [2, 3]) {
        const family = await first
          .getByRole('cell')
          .nth(index)
          .locator('span')
          .evaluate((e) => getComputedStyle(e).fontFamily)
        expect(family).toMatch(/mono/i)
      }
      await expect(table.getByRole('cell', { name: 'Warning', exact: true })).toHaveCount(1)
      await expect(table.getByRole('cell', { name: 'Message', exact: true })).toHaveCount(1)
    })

    test(`${theme}: a long message wraps in its cell`, async ({ page }) => {
      const cell = specimen(page, 'Problems, long message').getByRole('cell').nth(1)
      const lineHeight = await cell.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))
      expect((await cell.boundingBox())?.height).toBeGreaterThan(lineHeight * 2)
    })

    test(`${theme}: the line cell of a long message stays inside its column`, async ({ page }) => {
      const cell = specimen(page, 'Problems, long message').getByRole('cell').nth(3)
      await expect(cell).toHaveText('1024:512')
      const inside = await cell.evaluate((e) => {
        const text = e.querySelector('span')?.getBoundingClientRect()
        const box = e.getBoundingClientRect()
        return text !== undefined && text.right <= box.right - parseFloat(getComputedStyle(e).paddingRight)
      })
      expect(inside).toBe(true)
    })

    test(`${theme}: a row with no line and no thing has empty cells`, async ({ page }) => {
      const row = specimen(page, 'Problems, no line and no thing').getByRole('row').nth(1)
      await expect(row.getByRole('cell').nth(3)).toHaveText('')
      await expect(row.getByRole('cell').nth(4)).toHaveText('')
    })

    test(`${theme}: the rows of the views show the warning, the line, and the thing`, async ({ page }) => {
      const table = specimen(page, 'Problems, views').getByRole('table', { name: 'Problems' })
      await expect(table.getByRole('row')).toHaveCount(4)
      const rows = table.getByRole('row')
      // In one file, the row with no line comes first.
      await expect(rows.nth(1).getByRole('cell').nth(0)).toHaveText('Error')
      await expect(rows.nth(1).getByRole('cell').nth(4)).toHaveText('View Count · Counter')
      await expect(rows.nth(2).getByRole('cell').nth(3)).toHaveText('3:18')
      await expect(rows.nth(3).getByRole('cell').nth(0)).toHaveText('Warning')
      await expect(rows.nth(3).getByRole('cell').nth(2)).toHaveText('Leak.tsx')
    })

    test(`${theme}: the rows of the run show the line, the source, and the thing`, async ({ page }) => {
      const table = specimen(page, 'Problems, rows of the run').getByRole('table', { name: 'Problems' })
      await expect(table.getByRole('row')).toHaveCount(5)
      const text = await table.innerText()
      expect(text).toContain('The script Bomb failed at the event boom: boom')
      expect(text).toContain('The task of the script Job failed: The task failed on purpose.')
      expect(text).toContain('The script Wait waits for the field fld_5e6f7a8b')
      expect(text).toContain('The run stopped')
      await expect(table.getByRole('cell', { name: '4', exact: true })).toHaveCount(1)
      await expect(table.getByRole('cell', { name: 'Bomb.ts' })).toHaveCount(1)
    })

    test(`${theme}: a selected row shows its line and Copy location`, async ({ page }) => {
      const place = specimen(page, 'Problems, selected row with a place')
      await expect(place.getByRole('row', { selected: true })).toHaveCount(1)
      await expect(place.getByRole('status')).toHaveText('Shown in the component type: Entity e_1a2b3c4d · Counter')
      await expect(place.getByRole('button', { name: 'Copy location' })).toBeVisible()
      const none = specimen(page, 'Problems, selected row with no place')
      await expect(none.getByRole('status')).toHaveText('This problem has no place on the page.')
      await expect(none.getByRole('button', { name: 'Copy location' })).toBeVisible()
      const gone = specimen(page, 'Problems, thing not on the page')
      await expect(gone.getByRole('status')).toHaveText('Entity e_1a2b3c4d is not on the page now.')
      await expect(gone.getByRole('button', { name: 'Copy location' })).toHaveCount(0)
    })

    test(`${theme}: more than the limit shows 100 rows and the limit line`, async ({ page }) => {
      const box = specimen(page, 'Problems, more than the limit')
      await expect(box.getByText('100 of 130 shown.')).toBeVisible()
      await expect(box.getByRole('row')).toHaveCount(101)
    })

    test(`${theme}: the filter bar at the start has each control, and no shown line`, async ({ page }) => {
      const box = specimen(page, 'Problems, filters at the start')
      const bar = box.getByRole('group', { name: 'Filters' })
      await expect(bar.getByRole('button', { name: 'Errors 2' })).toHaveAttribute('aria-pressed', 'true')
      await expect(bar.getByRole('button', { name: 'Warnings 3' })).toHaveAttribute('aria-pressed', 'true')
      await expect(bar.getByRole('button', { name: 'Messages 1' })).toHaveAttribute('aria-pressed', 'true')
      await expect(bar.getByRole('searchbox', { name: 'Filter problems' })).toBeVisible()
      await expect(bar.getByRole('button', { name: 'Selected entity only' })).toHaveAttribute('aria-pressed', 'false')
      await expect(box.getByText('shown.')).toHaveCount(0)
      await expect(box.getByRole('columnheader', { name: 'Severity' })).toHaveAttribute('aria-sort', 'ascending')
    })

    test(`${theme}: a filter on shows the shown line, and Clear filters brings back each row`, async ({ page }) => {
      const box = specimen(page, 'Problems, a filter on')
      await expect(box.getByText('1 of 6 shown.')).toBeVisible()
      await expect(box.getByRole('row')).toHaveCount(2)
      await expect(box.getByRole('button', { name: 'Warnings 3' })).toHaveAttribute('aria-pressed', 'false')
      await expect(box.getByRole('searchbox', { name: 'Filter problems' })).toHaveValue('coin')
      await box.getByRole('button', { name: 'Clear filters' }).click()
      await expect(box.getByRole('row')).toHaveCount(7)
      await expect(box.getByText('shown.')).toHaveCount(0)
      await expect(box.getByRole('searchbox', { name: 'Filter problems' })).toBeFocused()
    })

    test(`${theme}: no matching row shows its text, Clear filters, and no table`, async ({ page }) => {
      const box = specimen(page, 'Problems, no matching row')
      await expect(box.getByText('No problem matches the filters.')).toBeVisible()
      await expect(box.getByRole('button', { name: 'Clear filters' })).toBeVisible()
      await expect(box.getByRole('table')).toHaveCount(0)
      const none = specimen(page, 'Problems, no selected entity')
      await expect(none.getByText('No entity of the product is selected.')).toBeVisible()
      await expect(none.getByRole('button', { name: 'Clear filters' })).toBeVisible()
      await expect(none.getByRole('table')).toHaveCount(0)
    })

    test(`${theme}: sorted by file shows the file column ascending, and a click turns it`, async ({ page }) => {
      const box = specimen(page, 'Problems, sorted by file')
      const header = box.getByRole('columnheader', { name: 'File' })
      await expect(header).toHaveAttribute('aria-sort', 'ascending')
      await expect(box.getByRole('row').nth(1).getByRole('cell').nth(2)).toHaveText('Count.ts')
      await header.getByRole('button').click()
      await expect(header).toHaveAttribute('aria-sort', 'descending')
      await expect(box.getByRole('row').nth(1).getByRole('cell').nth(2)).toHaveText('tasks/Fetch.ts')
    })

    test(`${theme}: the dock has the counts in the tab, and the dock is at most the maximum height`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 720 })
      const box = specimen(page, 'Dock, problems tab')
      await expect(box.getByRole('tablist', { name: 'Dock' })).toBeVisible()
      await expect(box.getByRole('tab', { name: /Problems.*2 errors.*1 warning/ })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      await expect(box.getByRole('tab', { name: 'Wishes' })).toHaveAttribute('aria-selected', 'false')
      const height =
        (await box
          .getByRole('tablist', { name: 'Dock' })
          .evaluate((e) => e.closest('.border-t')?.getBoundingClientRect().height)) ?? 0
      expect(height).toBeGreaterThan(0)
      expect(height).toBeLessThanOrEqual(360)
    })

    test(`${theme}: the narrow dock is 320 pixels wide, and its table scrolls across`, async ({ page }) => {
      expect((await scope(page).getByTestId('dock-narrow').boundingBox())?.width).toBe(320)
      const region = specimen(page, 'Dock, narrow').getByRole('region', { name: 'Problems' })
      expect(await region.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true)
    })
  }
})

test.describe('wish dock specimens', only('components-wish-box'), () => {
  const docks = [
    ['Wish dock, empty', false],
    ['Wish dock, working', false],
    ['Wish dock, undo pending', false],
    ['Wish dock, not connected', false],
    ['Wish dock, long check', false],
    ['Wish dock, long conversation', false],
    ['Wish dock, narrow', true],
    ['Wish dock, long check, narrow', true],
  ] as const
  const MAX = 360

  for (const theme of themes) {
    const id = `components-${theme}`
    const dockOf = (page: Page, label: string) =>
      page
        .getByTestId(id)
        .getByRole('region', { name: label, exact: true })
        .getByRole('complementary', { name: 'Wishes' })

    for (const [label, narrow] of docks) {
      test(`${theme}: ${label} is at most the maximum height and keeps its controls inside`, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 720 })
        const dock = dockOf(page, label)
        await dock.scrollIntoViewIfNeeded()
        expect(
          await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dock-max-height')),
        ).toMatch(/min\(26rem, 50vh\)/)
        const frame = await dock.boundingBox()
        expect(frame?.height ?? 0).toBeLessThanOrEqual(MAX)
        if (narrow) {
          // The Dock frame is 320 px and has px-4; the region Wishes is the 288 px inside it.
          expect(frame?.width).toBe(288)
        }
        const inside = async (locator: Locator, name: string) => {
          const box = await locator.boundingBox()
          expect(box, name).not.toBeNull()
          expect(box?.y ?? 0, `${name} top`).toBeGreaterThanOrEqual((frame?.y ?? 0) - 0.5)
          expect((box?.y ?? 0) + (box?.height ?? 0), `${name} bottom`).toBeLessThanOrEqual(
            (frame?.y ?? 0) + (frame?.height ?? 0) + 0.5,
          )
          expect(box?.x ?? 0, `${name} left`).toBeGreaterThanOrEqual((frame?.x ?? 0) - 0.5)
          expect((box?.x ?? 0) + (box?.width ?? 0), `${name} right`).toBeLessThanOrEqual(
            (frame?.x ?? 0) + (frame?.width ?? 0) + 0.5,
          )
        }
        await expect(dock.getByRole('textbox', { name: 'Wish' })).toBeInViewport({ ratio: 1 })
        await inside(dock.getByRole('textbox', { name: 'Wish' }), 'the text field')
        await expect(dock.getByRole('button', { name: /^(Make a wish|Stop)/ })).toBeInViewport({ ratio: 1 })
        await inside(dock.getByRole('button', { name: /^(Make a wish|Stop)/ }), 'the send button')
        if (label.includes('check') || label.includes('pending')) {
          for (const name of ['Cancel', 'Undo all']) {
            const button = dock.getByRole('button', { name, exact: true })
            await expect(button).toBeInViewport({ ratio: 1 })
            await inside(button, name)
          }
          await expect(dock.getByText('The undo also removes later changes')).toBeInViewport({ ratio: 1 })
        }
      })
    }
  }
})

test.describe('formatted reply specimens', only('components-wish-box'), () => {
  for (const theme of themes) {
    const specimen = (page: Page, name: string) =>
      page.getByTestId(`components-${theme}`).getByRole('region', { name, exact: true })

    test(`${theme}: the formatted reply shows each element and no raw mark`, async ({ page }) => {
      const box = specimen(page, 'Wish turn, formatted reply')
      await expect(box.locator('strong').first()).toHaveText('Board')
      await expect(box.locator('em')).toHaveText('140-pixel')
      await expect(box.locator('p code').first()).toHaveText('cell.size')
      await expect(box.locator('ul ul > li')).toHaveCount(2)
      await expect(box.locator('ol > li')).toHaveCount(2)
      await expect(box.locator('blockquote')).toContainText('The board stays at the top left.')
      await expect(box.locator('pre')).toContainText('export const cellSize = 140')
      await expect(box.locator('h1, h2, h3, h4, h5, h6, img, table')).toHaveCount(0)
      await expect(box.getByText('What changed', { exact: true })).toBeVisible()
      const text = await box.innerText()
      expect(text).not.toMatch(/\*\*|```|## /)
      expect(text).toContain('<b>HTML</b> shows as text.')
      expect(text).toContain('a picture')
    })

    test(`${theme}: a link of the web opens in a new tab and another link shows as text`, async ({ page }) => {
      const box = specimen(page, 'Wish turn, formatted reply')
      const links = box.locator('a')
      await expect(links).toHaveCount(1)
      await expect(links).toHaveText('the guide')
      await expect(links).toHaveAttribute('href', 'https://example.com/guide')
      await expect(links).toHaveAttribute('target', '_blank')
      await expect(links).toHaveAttribute('rel', 'noopener noreferrer')
      await expect(box.getByText('a mail address')).toBeVisible()
    })

    test(`${theme}: the code block has the keyboard focus and a visible ring`, async ({ page }) => {
      const block = specimen(page, 'Wish turn, formatted reply').locator('pre')
      await block.focus()
      await expect(block).toBeFocused()
      const outline = await block.evaluate((e) => getComputedStyle(e).outlineStyle)
      expect(outline).not.toBe('none')
    })

    test(`${theme}: at 320 pixels a long code line scrolls inside its block`, only(), async ({ page }) => {
      const box = specimen(page, 'Wish turn, formatted reply, narrow')
      const block = box.locator('pre')
      const sizes = await block.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }))
      expect(sizes.scroll).toBeGreaterThan(sizes.client)
      const turn = box.locator('> div > div').first()
      const fit = await turn.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }))
      expect(fit.scroll).toBeLessThanOrEqual(fit.client)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    })

    test(`${theme}: a reply that is not complete shows its open code block`, async ({ page }) => {
      const box = specimen(page, 'Wish turn, reply that is not complete')
      await expect(box.locator('pre')).toContainText('export const cellSize =')
      await expect(box.getByText('The code so far:')).toBeVisible()
    })

    test(`${theme}: the text of the formatted reply uses the colors of the tokens`, async ({ page }) => {
      const box = specimen(page, 'Wish turn, formatted reply')
      const colors = await box.evaluate((root) => {
        const color = (selector: string) => {
          const element = Array.from(root.querySelectorAll(selector)).find((e) => e.textContent.startsWith('The Board'))
          const found = selector === 'p' ? element : root.querySelector(selector)
          return found ? getComputedStyle(found).color : ''
        }
        const token = (name: string) => {
          const probe = document.createElement('span')
          probe.style.color = `var(${name})`
          root.append(probe)
          const value = getComputedStyle(probe).color
          probe.remove()
          return value
        }
        return {
          paragraph: [color('p'), token('--spirit-text')],
          link: [color('a'), token('--accent-text')],
          block: [color('pre'), token('--fg')],
        }
      })
      for (const [actual, expected] of Object.values(colors)) {
        expect(actual).toBe(expected)
      }
    })
  }
})

test.describe('tabs specimens', only('components-tabs'), () => {
  const FG = { light: 'rgb(28, 28, 46)', dark: 'rgb(236, 236, 243)' }
  const ACCENT_TEXT = { light: 'rgb(63, 86, 130)', dark: 'rgb(194, 208, 234)' }
  const names = [
    'Tabs',
    'Tabs, second selected',
    'Tabs, hover',
    'Tabs, focus',
    'Tabs, disabled tab',
    'Tabs, narrow',
    'Tabs, content after a label',
    'Tabs, fill',
    'Tabs, more',
    'Tabs, more open',
    'Tabs, more with the selected tab from the menu',
  ] as const
  // Each wait of a test of the menu More (the menu opens or closes in about 100 ms).
  const MORE_MS = 3000
  const limit = { timeout: MORE_MS }

  // The open menus of "Tabs, more open" (one for each theme) take the focus and the first press outside them.
  const closeSpecimenMenus = async (page: Page) => {
    const menus = page.locator('[role="menu"]')
    await expect(menus).toHaveCount(themes.length, limit)
    for (let left = themes.length - 1; left >= 0; left -= 1) {
      await menus.last().press('Escape', limit)
      await expect(menus).toHaveCount(left, limit)
      // The focus goes back to the button of the closed menu.
      await expect(page.locator('button[aria-haspopup="menu"]:focus')).toHaveCount(1, limit)
    }
  }

  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const specimen = (page: Page, name: string) => scope(page).getByRole('region', { name, exact: true })

    test(`${theme}: each specimen of the tabs shows`, async ({ page }) => {
      for (const name of names) {
        await expect(specimen(page, name)).toHaveCount(1)
      }
    })

    test(`${theme}: the roles of the specimen Tabs`, async ({ page }) => {
      const box = specimen(page, 'Tabs')
      const tabs = box.getByRole('tablist', { name: 'Details' }).getByRole('tab')
      await expect(tabs).toHaveCount(2)
      await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true')
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'false')
      await expect(tabs.nth(1)).not.toHaveAttribute('aria-controls', /.*/)
      const panel = box.getByRole('tabpanel', { name: 'Wish' })
      await expect(panel).toHaveCount(1)
      await expect(tabs.nth(0)).toHaveAttribute('aria-controls', (await panel.getAttribute('id')) ?? '')
    })

    test(`${theme}: the selected tab has fg text and a 2 pixel line in accent-text, and the others are muted`, async ({
      page,
    }) => {
      const tabs = specimen(page, 'Tabs').getByRole('tab')
      const selected = await tabs.nth(0).evaluate((e) => {
        const { color, borderBottomColor, borderBottomWidth } = getComputedStyle(e)
        return { color, line: borderBottomColor, width: borderBottomWidth }
      })
      expect(selected).toEqual({ color: FG[theme], line: ACCENT_TEXT[theme], width: '2px' })
      expect(await tabs.nth(1).evaluate((e) => getComputedStyle(e).color)).not.toBe(FG[theme])
    })

    test(`${theme}: the real hover has the style of the forced hover`, async ({ page }) => {
      const forced = await lookOf(specimen(page, 'Tabs, hover').getByRole('tab').nth(1))
      const real = specimen(page, 'Tabs').getByRole('tab').nth(1)
      await real.hover()
      expect(await lookOf(real)).toEqual(forced)
    })

    test(`${theme}: a disabled tab shows no hover colour`, async ({ page }) => {
      const disabled = specimen(page, 'Tabs, disabled tab').getByRole('tab').nth(1)
      const before = await lookOf(disabled)
      await disabled.hover({ force: true })
      expect(await lookOf(disabled)).toEqual(before)
    })

    test(`${theme}: the real focus has the style of the forced focus`, async ({ page }) => {
      const forced = await lookOf(specimen(page, 'Tabs, focus').getByRole('tab').nth(0))
      const real = specimen(page, 'Tabs').getByRole('tab').nth(0)
      await closeSpecimenMenus(page)
      await specimen(page, 'Tabs').getByRole('tabpanel').click()
      await page.keyboard.press('Shift+Tab')
      await expect(real).toBeFocused()
      expect(await lookOf(real)).toEqual(forced)
    })

    test(`${theme}: Right skips a disabled tab and selects the next one, and the keys wrap`, async ({ page }) => {
      const box = specimen(page, 'Tabs, disabled tab')
      const tabs = box.getByRole('tab')
      await expect(tabs.nth(1)).toBeDisabled()
      await tabs.nth(0).focus()
      await page.keyboard.press('ArrowRight')
      await expect(tabs.nth(2)).toBeFocused()
      await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true')
      await expect(box.getByRole('tabpanel', { name: 'Notes' })).toBeVisible()
      await page.keyboard.press('ArrowRight')
      await expect(tabs.nth(0)).toBeFocused()
      await page.keyboard.press('End')
      await expect(tabs.nth(2)).toBeFocused()
      await page.keyboard.press('Home')
      await expect(tabs.nth(0)).toBeFocused()
      await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true')
    })

    test(`${theme}: only the selected tab is in the focus order, and the narrow specimen has 320 pixels`, async ({
      page,
    }) => {
      const tabs = specimen(page, 'Tabs, second selected').getByRole('tab')
      await expect(tabs.nth(0)).toHaveAttribute('tabindex', '-1')
      await expect(tabs.nth(1)).toHaveAttribute('tabindex', '0')
      expect((await scope(page).getByTestId('tabs-narrow').boundingBox())?.width).toBe(320)
    })

    test(`${theme}: the counts are in the name of the tab, and the panels stay mounted`, async ({ page }) => {
      const box = specimen(page, 'Tabs, content after a label')
      const tabs = box.getByRole('tab')
      await expect(tabs.nth(1)).toHaveAccessibleName(/Problems.*2 errors.*1 warning/)
      const field = box.getByRole('textbox', { name: 'Wish text' })
      await field.fill('kept text')
      await tabs.nth(1).click()
      await expect(field).toBeHidden()
      await tabs.nth(0).click()
      await expect(field).toHaveValue('kept text')
      await expect(box.getByRole('tabpanel')).toHaveCount(1)
      await expect(box.getByRole('tabpanel', { includeHidden: true })).toHaveCount(2)
      await expect(tabs.nth(0)).toHaveAttribute('aria-controls', /.+/)
      await expect(tabs.nth(1)).toHaveAttribute('aria-controls', /.+/)
    })

    test.describe(`${theme}: the menu More`, () => {
      const opened = (page: Page) => scope(page).locator('[role="menu"]')
      const more = (page: Page) => specimen(page, 'Tabs, more').getByRole('button', { name: 'More' })
      const tab = (page: Page, name: string) => specimen(page, 'Tabs, more').getByRole('tab', { name, exact: true })
      const item = (page: Page, name: string) => opened(page).getByRole('menuitem', { name, exact: true })

      test('the specimen with the open menu lists the tabs that do not fit', async ({ page }) => {
        const menu = scope(page).locator('[role="menu"]')
        await expect(menu).toHaveCount(1, limit)
        await expect(menu.getByRole('menuitem', { name: 'Six', exact: true })).toBeVisible(limit)
        await expect(menu.getByRole('menuitem', { name: 'Settings', exact: true })).toHaveCount(0, limit)
      })

      test.describe('a menu that the test opens', () => {
        test.beforeEach(async ({ page }) => {
          await closeSpecimenMenus(page)
        })

        test('the button has a popup of the type menu, and a choice selects the tab and focuses it', async ({
          page,
        }) => {
          await expect(more(page)).toHaveAttribute('aria-haspopup', 'menu', limit)
          await expect(more(page)).toHaveAttribute('aria-expanded', 'false', limit)
          await expect(tab(page, 'Six')).toHaveCount(0, limit)
          await more(page).click(limit)
          await expect(more(page)).toHaveAttribute('aria-expanded', 'true', limit)
          await item(page, 'Six').click(limit)
          await expect(opened(page)).toHaveCount(0, limit)
          await expect(tab(page, 'Six')).toHaveAttribute('aria-selected', 'true', limit)
          await expect(tab(page, 'Six')).toBeFocused(limit)
          await expect(tab(page, 'Settings')).toBeVisible(limit)
          await more(page).click(limit)
          await expect(item(page, 'Five')).toBeVisible(limit)
          await expect(item(page, 'Six')).toHaveCount(0, limit)
        })

        test('Escape closes the menu, gives the focus back to the button, and keeps the selection', async ({
          page,
        }) => {
          await more(page).click(limit)
          await expect(opened(page)).toHaveCount(1, limit)
          await page.keyboard.press('Escape')
          await expect(opened(page)).toHaveCount(0, limit)
          await expect(more(page)).toBeFocused(limit)
          await expect(tab(page, 'Game')).toHaveAttribute('aria-selected', 'true', limit)
        })

        for (const key of ['Enter', 'Space', 'ArrowDown']) {
          test(`${key} on the button after the selected tab opens the menu, and Enter chooses`, async ({ page }) => {
            await tab(page, 'Game').focus(limit)
            await page.keyboard.press('Tab')
            await expect(more(page)).toBeFocused(limit)
            await page.keyboard.press(key)
            const items = opened(page).getByRole('menuitem')
            await expect(items.nth(0)).toHaveAttribute('data-highlighted', '', limit)
            // A key reaches the menu only when an item has the focus.
            await expect(items.nth(0)).toBeFocused(limit)
            await page.keyboard.press('ArrowDown')
            await expect(items.nth(1)).toHaveAttribute('data-highlighted', '', limit)
            await page.keyboard.press('ArrowUp')
            await expect(items.nth(0)).toHaveAttribute('data-highlighted', '', limit)
            const name = await items.nth(0).innerText(limit)
            await page.keyboard.press('Enter')
            await expect(opened(page)).toHaveCount(0, limit)
            await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true', limit)
            await expect(tab(page, name)).toBeFocused(limit)
          })
        }

        test('Left, Right, Home, and End move only among the tabs in the tab list', async ({ page }) => {
          const tabs = specimen(page, 'Tabs, more').getByRole('tab')
          await tab(page, 'Game').focus(limit)
          await page.keyboard.press('End')
          await expect(tab(page, 'Settings')).toBeFocused(limit)
          await page.keyboard.press('ArrowRight')
          await expect(tab(page, 'Game')).toBeFocused(limit)
          await page.keyboard.press('ArrowLeft')
          await expect(tab(page, 'Settings')).toBeFocused(limit)
          await page.keyboard.press('ArrowLeft')
          await expect(tabs.nth((await tabs.count()) - 2)).toBeFocused(limit)
          await page.keyboard.press('Home')
          await expect(tab(page, 'Game')).toBeFocused(limit)
        })
      })
    })
  }
})

// Each wait of a menu test (a menu opens or closes in about 100 ms).
const MENU_MS = 3000

test.describe('menu-button', only('components-menu-button'), () => {
  for (const theme of themes) {
    test(`${theme}: Tab, Enter, Down Arrow, and Escape, then Enter on Build, with the keyboard only`, async ({
      page,
    }) => {
      const box = page.getByTestId(`components-${theme}`).getByTestId('menu-button-try')
      const button = box.getByRole('button', { name: /^Project/ })
      const limit = { timeout: MENU_MS }
      // The open specimens are marked at the start, and are not the menu of this test.
      const specimens = page.getByTestId(`components-${theme}`).locator('[role="menu"]')
      await expect(specimens).toHaveCount(1, limit)
      await specimens.evaluate((menu) => {
        menu.setAttribute('data-specimen', '')
      })
      const opened = page.getByTestId(`components-${theme}`).locator('[role="menu"]:not([data-specimen])')
      const build = opened.getByRole('menuitem', { name: 'Build' })
      // A click on the line after the button sets the start of the Tab order.
      await box.getByText(/^Last choice:/).click(limit)
      await page.keyboard.press('Shift+Tab')
      await expect(button).toBeFocused(limit)
      await page.keyboard.press('Enter')
      await expect(build).toHaveAttribute('data-highlighted', '', limit)
      await expect(build).toBeFocused(limit)
      await page.keyboard.press('ArrowDown')
      await expect(opened.getByRole('menuitem', { name: 'Guide' })).toHaveAttribute('data-highlighted', '', limit)
      await page.keyboard.press('Escape')
      await expect(opened).toHaveCount(0, limit)
      await expect(button).toBeFocused(limit)
      await expect(box.getByText(/^Last choice:/)).toHaveText('Last choice: none', limit)
      await page.keyboard.press('Enter')
      await expect(build).toHaveAttribute('data-highlighted', '', limit)
      await expect(build).toBeFocused(limit)
      await page.keyboard.press('Enter')
      await expect(opened).toHaveCount(0, limit)
      await expect(button).toBeFocused(limit)
      await expect(box.getByText(/^Last choice:/)).toHaveText('Last choice: Build', limit)
    })
  }
})

test.describe('menu', only('components-menu'), () => {
  const SURFACE = { light: 'rgb(255, 255, 255)', dark: 'rgb(27, 27, 48)' }
  const KEY_MARGIN = 40
  const ABOVE_PX = 250

  const near = (actual: number | undefined, expected: number) => Math.abs((actual ?? Number.NaN) - expected) <= 1

  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const target = (page: Page) => scope(page).getByTestId('menu-try').getByRole('group', { name: 'Asset hero' })
    const line = (page: Page) =>
      scope(page)
        .getByTestId('menu-try')
        .getByText(/^Last choice:/)
    // The menu that a test opens: the open specimens are marked at the start, and are not this menu.
    const opened = (page: Page) => scope(page).locator('[role="menu"]:not([data-specimen])')
    const item = (menu: Locator, name: string) => menu.getByRole('menuitem', { name: new RegExp(`^${name}`) })
    const settle = async (page: Page) =>
      page.evaluate(
        async () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                resolve()
              })
            })
          }),
      )

    // The target in the middle of the viewport: a menu has room below it and the page does not scroll at the open.
    const center = async (page: Page) => {
      // A wheel event is the first input of a person: the page then keeps its scroll at a focus.
      await page.evaluate(() => {
        document.dispatchEvent(new Event('wheel'))
      })
      await target(page).evaluate((element) => {
        element.scrollIntoView({ block: 'center' })
      })
      return page.evaluate(() => window.scrollY)
    }

    test.beforeEach(async ({ page }) => {
      const specimens = scope(page).getByRole('menu', { name: 'Actions of hero.png' })
      await expect(specimens).toHaveCount(3, { timeout: MENU_MS })
      await specimens.evaluateAll((menus) => {
        for (const menu of menus) {
          menu.setAttribute('data-specimen', '')
        }
      })
    })

    test(`${theme}: the four specimens show`, async ({ page }) => {
      const limit = { timeout: MENU_MS }
      for (const name of ['Menu, open', 'Menu, highlighted item', 'Menu, narrow', 'Menu, try it']) {
        await expect(scope(page).getByRole('region', { name, exact: true })).toHaveCount(1, limit)
      }
      await expect(scope(page).locator('[role="menu"][data-specimen]')).toHaveCount(3, limit)
      await expect(opened(page)).toHaveCount(0, limit)
    })

    test(`${theme}: the page scrolls with the menus open`, only(), async ({ page }) => {
      // The two open row menus of the asset list.
      await expect(scope(page).getByRole('menu', { name: 'Asset actions' })).toHaveCount(2, { timeout: MENU_MS })
      await page.evaluate(() => {
        window.scrollTo(0, 200)
      })
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
      expect(
        await page.evaluate(() => [document.body, document.documentElement].map((e) => getComputedStyle(e).overflow)),
      ).not.toContain('hidden')
    })

    test(`${theme}: a right click opens the menu at the point`, async ({ page }) => {
      const position = { x: 20, y: 10 }
      const y = await center(page)
      expect(await page.evaluate(() => window.scrollY)).toBe(y)
      await target(page).click({ button: 'right', position })
      const menu = opened(page)
      await expect(menu).toHaveCount(1, { timeout: MENU_MS })
      await expect
        .poll(
          async () => {
            const box = await target(page).boundingBox()
            const menuBox = await menu.boundingBox()
            return near(menuBox?.x, (box?.x ?? 0) + position.x) && near(menuBox?.y, (box?.y ?? 0) + position.y)
          },
          { timeout: MENU_MS },
        )
        .toBe(true)
    })

    test(`${theme}: Shift+F10 opens the menu below the target, and the arrow keys and Enter choose`, async ({
      page,
    }) => {
      const y = await center(page)
      await target(page).focus()
      expect(await page.evaluate(() => window.scrollY)).toBe(y)
      await page.keyboard.press('Shift+F10')
      const menu = opened(page)
      await expect(menu).toHaveCount(1, { timeout: MENU_MS })
      await expect
        .poll(
          async () => {
            const box = await target(page).boundingBox()
            const menuBox = await menu.boundingBox()
            return (menuBox?.y ?? Number.NaN) >= (box?.y ?? 0) + (box?.height ?? 0)
          },
          { timeout: MENU_MS },
        )
        .toBe(true)
      await expect(item(menu, 'Rename')).toHaveAttribute('data-highlighted', '', { timeout: MENU_MS })
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await expect(item(menu, 'Remove')).toHaveAttribute('data-highlighted', '', { timeout: MENU_MS })
      await page.keyboard.press('Enter')
      await expect(menu).toHaveCount(0, { timeout: MENU_MS })
      await expect(target(page)).toBeFocused({ timeout: MENU_MS })
      await expect(line(page)).toHaveText('Last choice: Remove', { timeout: MENU_MS })
    })

    test(`${theme}: type-ahead skips a disabled item`, async ({ page }) => {
      await center(page)
      await target(page).focus()
      await page.keyboard.press('Shift+F10')
      const menu = opened(page)
      await expect(menu).toHaveCount(1, { timeout: MENU_MS })
      await expect(item(menu, 'Rename')).toHaveAttribute('data-highlighted', '', { timeout: MENU_MS })
      await page.keyboard.press('d')
      await settle(page)
      await expect(item(menu, 'Rename')).toHaveAttribute('data-highlighted', '', { timeout: MENU_MS })
      await page.keyboard.press('r')
      await expect(item(menu, 'Replace')).toHaveAttribute('data-highlighted', '', { timeout: MENU_MS })
      await page.keyboard.press('Enter')
      await expect(menu).toHaveCount(0, { timeout: MENU_MS })
      await expect(line(page)).toHaveText('Last choice: Replace', { timeout: MENU_MS })
    })

    test(`${theme}: the menu key opens the menu`, async ({ page }) => {
      const y = await center(page)
      await target(page).focus()
      expect(await page.evaluate(() => window.scrollY)).toBe(y)
      await page.keyboard.press('ContextMenu')
      await expect(opened(page)).toHaveCount(1, { timeout: MENU_MS })
      await expect(item(opened(page), 'Rename')).toHaveAttribute('data-highlighted', '', { timeout: MENU_MS })
    })

    test(`${theme}: Escape closes the menu and the target has the focus`, async ({ page }) => {
      const y = await center(page)
      await target(page).focus()
      expect(await page.evaluate(() => window.scrollY)).toBe(y)
      await page.keyboard.press('Shift+F10')
      await expect(opened(page)).toHaveCount(1, { timeout: MENU_MS })
      await page.keyboard.press('Escape')
      await expect(opened(page)).toHaveCount(0, { timeout: MENU_MS })
      await expect(target(page)).toBeFocused({ timeout: MENU_MS })
      await expect(line(page)).toHaveText('Last choice: none')
    })

    test(`${theme}: Escape after a right click closes the menu and the target has the focus`, async ({ page }) => {
      const y = await center(page)
      expect(await page.evaluate(() => window.scrollY)).toBe(y)
      await target(page).click({ button: 'right', position: { x: 20, y: 10 } })
      await expect(opened(page)).toHaveCount(1, { timeout: MENU_MS })
      await page.keyboard.press('Escape')
      await expect(opened(page)).toHaveCount(0, { timeout: MENU_MS })
      await expect(target(page)).toBeFocused({ timeout: MENU_MS })
      expect(await target(page).evaluate((element) => element.matches(':focus-visible'))).toBe(true)
      await expect(line(page)).toHaveText('Last choice: none')
    })

    test(`${theme}: at 390 pixels Shift+F10 on the try-it target opens a menu in the viewport`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 720 })
      const y = await center(page)
      await target(page).focus()
      expect(await page.evaluate(() => window.scrollY)).toBe(y)
      await page.keyboard.press('Shift+F10')
      const menu = opened(page)
      await expect(menu).toHaveCount(1, { timeout: MENU_MS })
      await expect
        .poll(
          async () => {
            const box = await menu.boundingBox()
            return box !== null && box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 720
          },
          { timeout: MENU_MS },
        )
        .toBe(true)
    })

    test(`${theme}: a click on a disabled item keeps the menu open`, async ({ page }) => {
      const y = await center(page)
      await target(page).focus()
      expect(await page.evaluate(() => window.scrollY)).toBe(y)
      await page.keyboard.press('Shift+F10')
      const menu = opened(page)
      await expect(menu).toHaveCount(1, { timeout: MENU_MS })
      // The menu animates in. Click only when its box stops moving.
      await expect
        .poll(
          async () => {
            const first = await menu.boundingBox()
            await settle(page)
            const second = await menu.boundingBox()
            return first !== null && first.x === second?.x && first.y === second.y
          },
          { timeout: MENU_MS },
        )
        .toBe(true)
      await item(menu, 'Duplicate').click({ force: true, timeout: MENU_MS })
      await settle(page)
      await expect(menu).toHaveCount(1, { timeout: MENU_MS })
      await expect(item(menu, 'Duplicate')).toHaveAttribute('aria-disabled', 'true', { timeout: MENU_MS })
      await expect(line(page)).toHaveText('Last choice: none')
    })

    test(`${theme}: a click outside closes the menu and the target has no focus`, async ({ page }) => {
      const y = await center(page)
      await target(page).focus()
      expect(await page.evaluate(() => window.scrollY)).toBe(y)
      await page.keyboard.press('Shift+F10')
      await expect(opened(page)).toHaveCount(1, { timeout: MENU_MS })
      await scope(page)
        .getByTestId('menu-open')
        .click({ position: { x: 2, y: 2 }, timeout: MENU_MS })
      await expect(opened(page)).toHaveCount(0, { timeout: MENU_MS })
      await settle(page)
      await expect(target(page)).not.toBeFocused()
    })

    test(`${theme}: the open menus are in the scope, with the surface of the scope`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme === 'light' ? 'dark' : 'light' })
      const menus = scope(page).locator('[role="menu"]')
      await expect(menus).toHaveCount(3, { timeout: MENU_MS })
      for (const menu of await menus.all()) {
        expect(await menu.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(SURFACE[theme])
      }
    })

    test(`${theme}: a target near the bottom edge gets a menu above it, all in the viewport`, async ({ page }) => {
      // The menu is about 135 px high: it fits above the target (250 px) and not below it (40 px).
      const before = await target(page).boundingBox({ timeout: MENU_MS })
      const height = Math.ceil(ABOVE_PX + (before?.height ?? 0) + KEY_MARGIN)
      await page.setViewportSize({ width: page.viewportSize()?.width ?? 1280, height })
      // The frame of the specimen ends under the target: the clipping frame leaves no room below.
      await scope(page)
        .getByTestId('menu-try')
        .evaluate((element) => {
          element.style.minHeight = '0'
        })
      // A wheel event is the first input of a person: the page then keeps its scroll at a focus.
      await page.evaluate(() => {
        document.dispatchEvent(new Event('wheel'))
      })
      await target(page).evaluate((element, above) => {
        window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - above)
      }, ABOVE_PX)
      await settle(page)
      const box = await target(page).boundingBox({ timeout: MENU_MS })
      expect(box?.y).toBeGreaterThanOrEqual(ABOVE_PX - 2)
      expect(height - ((box?.y ?? 0) + (box?.height ?? 0))).toBeLessThan(KEY_MARGIN + 2)
      const scrollBefore = await page.evaluate(() => window.scrollY)
      await target(page).focus()
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore)
      await page.keyboard.press('Shift+F10')
      const menu = opened(page)
      await expect(menu).toHaveCount(1, { timeout: MENU_MS })
      await expect
        .poll(
          async () => {
            const box = await target(page).boundingBox()
            const menuBox = await menu.boundingBox()
            return (
              (menuBox?.y ?? Number.NaN) + (menuBox?.height ?? Number.NaN) <= (box?.y ?? 0) && (menuBox?.y ?? -1) >= 0
            )
          },
          { timeout: MENU_MS },
        )
        .toBe(true)
    })

    test(`${theme}: at 390 pixels the narrow menu is in the viewport and no element is wider`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 720 })
      await scope(page).getByTestId('menu-narrow').scrollIntoViewIfNeeded({ timeout: MENU_MS })
      const menu = scope(page).locator('[role="menu"]').filter({ hasText: 'Replace the picture' })
      await expect(menu).toHaveCount(1, { timeout: MENU_MS })
      await expect
        .poll(
          async () => {
            const box = await menu.boundingBox()
            return box !== null && box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 720
          },
          { timeout: MENU_MS },
        )
        .toBe(true)
      const widest = await menu.evaluate((popup) =>
        Math.max(...[popup, ...Array.from(popup.querySelectorAll('*'))].map((e) => e.getBoundingClientRect().width)),
      )
      expect(widest).toBeLessThanOrEqual(390)
    })
  }
})

test.describe('tables specimens', only('components-tables'), () => {
  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const specimen = (page: Page, name: string) => scope(page).getByRole('region', { name, exact: true })

    test(`${theme}: the six specimens show, and the empty one has no table`, async ({ page }) => {
      for (const name of [
        'Table',
        'Table, empty',
        'Table, long text',
        'Table, narrow',
        'Table, selectable',
        'Table, sortable',
      ]) {
        await expect(specimen(page, name)).toHaveCount(1)
      }
      await expect(specimen(page, 'Table').getByRole('table', { name: 'Sample table' })).toBeVisible()
      await expect(specimen(page, 'Table').getByRole('row')).toHaveCount(4)
      await expect(specimen(page, 'Table, empty').getByRole('table')).toHaveCount(0)
      await expect(specimen(page, 'Table, empty').getByText('No problems.')).toBeVisible()
    })

    test(`${theme}: Down moves the focus between the rows of the selectable table`, async ({ page }) => {
      const grid = specimen(page, 'Table, selectable').getByRole('grid', { name: 'Sample table, selectable' })
      const rows = grid.locator('tbody tr')
      await expect(grid).toHaveAttribute('aria-readonly', 'true')
      await expect(rows).toHaveCount(3)
      await expect(rows.nth(0)).toHaveAttribute('aria-selected', 'true')
      await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'false')
      await specimen(page, 'Table, narrow').getByRole('region', { name: 'Sample table, narrow' }).focus()
      await page.keyboard.press('Tab')
      await expect(rows.nth(0)).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await expect(rows.nth(1)).toBeFocused()
      await expect(rows.nth(0)).toHaveAttribute('aria-selected', 'true')
    })

    test(`${theme}: the sortable tables show the sorted column, and Tab reaches a header button with a focus ring`, async ({
      page,
    }) => {
      const box = specimen(page, 'Table, sortable')
      const up = box.getByRole('table', { name: 'Sample table, sorted ascending' })
      const down = box.getByRole('table', { name: 'Sample table, sorted descending' })
      await expect(up.getByRole('columnheader', { name: /File/ })).toHaveAttribute('aria-sort', 'ascending')
      await expect(down.getByRole('columnheader', { name: /File/ })).toHaveAttribute('aria-sort', 'descending')
      await expect(up.getByRole('columnheader', { name: /Severity/ })).not.toHaveAttribute('aria-sort')
      const button = up.getByRole('button', { name: /Severity/ })
      await specimen(page, 'Table, selectable').getByRole('grid').locator('tbody tr').first().focus()
      await page.keyboard.press('Tab')
      await expect(box.getByRole('region', { name: 'Sample table, sorted ascending' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(button).toBeFocused()
      expect(await button.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid')
    })

    test(`${theme}: Right in the region of the narrow table scrolls it`, async ({ page }) => {
      const box = specimen(page, 'Table, narrow')
      expect((await scope(page).getByTestId('table-narrow').boundingBox())?.width).toBe(320)
      const region = box.getByRole('region', { name: 'Sample table, narrow' })
      await expect(region).toHaveAttribute('tabindex', '0')
      await region.focus()
      await expect(region).toBeFocused()
      expect(await region.evaluate((e) => e.scrollLeft)).toBe(0)
      await page.keyboard.press('ArrowRight')
      await expect.poll(async () => region.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0)
    })

    test(`${theme}: the line cell of a long text stays inside its column`, async ({ page }) => {
      const cell = specimen(page, 'Table, long text').getByRole('cell').nth(3)
      await expect(cell).toHaveText('1024:512')
      const inside = await cell.evaluate((e) => {
        const text = e.querySelector('span')?.getBoundingClientRect()
        const box = e.getBoundingClientRect()
        return text !== undefined && text.right <= box.right - parseFloat(getComputedStyle(e).paddingRight)
      })
      expect(inside).toBe(true)
    })

    test(`${theme}: a long text wraps in its cell`, async ({ page }) => {
      const cell = specimen(page, 'Table, long text').getByRole('cell').nth(1)
      const lineHeight = await cell.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))
      expect((await cell.boundingBox())?.height).toBeGreaterThan(lineHeight * 2)
    })
  }
})

test.describe('component type panel specimens', only('components-type-panel'), () => {
  const names = [
    'Script status',
    'Component type panel, wish',
    'Component type panel, wish of the agent',
    'Component type panel, code',
    'Code, marked line',
    'Code, line not in the file',
    'Code, files of a type',
    'Code editor, no file',
    'Code editor, a file',
    'Code editor, problem line',
    'Code editor, not saved',
    'Code editor, saved with problems',
    'Code editor, changed outside',
    'Code editor, leave check',
    'Component type panel, no script',
    'New code, no file',
    'New code, no view',
    'New code, name in use',
    'New code, making',
    'New code, not made',
    'Prop map, missing fields',
    'Prop map, adding',
    'Prop map, not added',
    'Component type panel, error',
    'Component type panel, working',
    'Component type panel, another wish runs',
    'Component type panel, not sent',
    'Component type panel, disabled',
    'Component type panel, gone',
    'Component type panel, narrow',
  ] as const

  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const specimen = (page: Page, name: string) => scope(page).getByRole('region', { name, exact: true })
    const panel = (page: Page, name: string) => specimen(page, name).getByRole('region', { name: /^Component type / })

    test(`${theme}: the specimens show`, async ({ page }) => {
      for (const name of names) {
        await expect(specimen(page, name)).toHaveCount(1)
      }
    })

    test(`${theme}: the badges of the statuses use four roles`, async ({ page }) => {
      const badges = scope(page).getByTestId('script-status').locator('span')
      await expect(badges).toHaveText(['No script', 'From wish', 'Hand-written', 'Error'])
      const colors = await badges.evaluateAll((all) => all.map((e) => getComputedStyle(e).color))
      expect(new Set(colors).size).toBe(4)
    })

    test(`${theme}: the panel of Color shows the rows and the stored wish`, async ({ page }) => {
      const box = panel(page, 'Component type panel, wish')
      await expect(box.getByRole('heading', { name: 'Color' })).toBeVisible()
      await expect(box.getByText('color · string')).toBeVisible()
      await expect(box.getByText('scripts/Color.ts')).toBeVisible()
      await expect(box.getByText('From wish')).toBeVisible()
      await expect(box.getByText('ClearColor · react')).toBeVisible()
      await expect(box.getByText('1 entity')).toBeVisible()
      await expect(box.getByRole('textbox', { name: 'Stored wish' })).toHaveValue(
        'Change the color at each tick: blue, red, green, then yellow.',
      )
      await expect(box.getByRole('button', { name: 'Back to the product panel' })).toBeVisible()
    })

    test(`${theme}: the line of the agent, the error, and Not sent. show`, async ({ page }) => {
      await expect(
        panel(page, 'Component type panel, wish of the agent').getByText('The agent wrote this wish.'),
      ).toBeVisible()
      const error = panel(page, 'Component type panel, error')
      await expect(error.getByText('Script error')).toBeVisible()
      await expect(error.getByText('The script Color failed at the event time/advance: Error: boom')).toBeVisible()
      await expect(
        panel(page, 'Component type panel, not sent').getByText('Not sent. The connection ended before an answer.'),
      ).toBeVisible()
    })

    test(`${theme}: the tab Code has a code region that a keyboard reaches`, async ({ page }) => {
      const box = panel(page, 'Component type panel, code')
      await expect(box.getByRole('tab', { name: 'Code' })).toHaveAttribute('aria-selected', 'true')
      const code = box.getByLabel('Code of scripts/Color.ts')
      await expect(code).toHaveAttribute('tabindex', '0')
      await expect(code).toContainText("const COLORS = ['#1d4ed8'")
      expect(await code.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/JetBrains Mono/)
      await box.getByRole('tab', { name: 'Code' }).focus()
      await page.keyboard.press('Tab')
      await expect(box.getByRole('tabpanel')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(code).toBeFocused()
    })

    test(`${theme}: the marked lines show in the role of the severity, with the line below the code`, async ({
      page,
    }) => {
      const box = specimen(page, 'Code, marked line')
      const marks = box.locator('mark')
      await expect(marks).toHaveCount(3)
      await expect(box.locator('[data-line-note]')).toHaveText([
        'Line 7: The error of the script Color in the handler.',
        'Line 7: The warning of the script Color in the handler.',
        'Line 7: The message of the script Color in the handler.',
      ])
      const styles = await marks.evaluateAll((all) =>
        all.map((e) => {
          const { borderInlineStartWidth, borderInlineStartColor, backgroundColor } = getComputedStyle(e)
          const region = getComputedStyle(e.closest('pre')!)
          return { borderInlineStartWidth, borderInlineStartColor, backgroundColor, ground: region.backgroundColor }
        }),
      )
      expect(styles.map((style) => style.borderInlineStartWidth)).toEqual(['2px', '2px', '2px'])
      expect(new Set(styles.map((style) => style.borderInlineStartColor)).size).toBe(3)
      for (const style of styles) {
        expect(style.backgroundColor).not.toBe(style.ground)
      }
      await expect(box.getByRole('tab', { name: 'Code Error' })).toBeVisible()
      const numbers = box.locator('[data-line="7"] > [aria-hidden="true"]')
      await expect(numbers).toHaveText(['7', '7', '7'])
      expect(await numbers.first().evaluate((e) => getComputedStyle(e).userSelect)).toBe('none')
    })

    test(`${theme}: a line after the end gives no mark`, async ({ page }) => {
      const box = specimen(page, 'Code, line not in the file')
      await expect(box.locator('mark')).toHaveCount(0)
      await expect(box.locator('[data-line-note]')).toHaveText('Line 40 is not in the file now.')
    })

    test(`${theme}: the select File shows the files of a type, and Tab goes from it to the code region`, async ({
      page,
    }) => {
      const box = specimen(page, 'Code, files of a type')
      const select = box.getByRole('combobox', { name: 'File' })
      await expect(select).toHaveText('scripts/Color.ts')
      await expect(box.getByRole('tab', { name: 'Code Warning' })).toBeVisible()
      await select.click()
      await expect(page.getByRole('option')).toHaveText([
        'scripts/Color.ts',
        'scripts/Color.script.json',
        'views/ClearColor.tsx',
        'views/ClearColor.view.json',
      ])
      await page.getByRole('option', { name: 'views/ClearColor.tsx' }).click()
      const code = box.getByLabel('Code of views/ClearColor.tsx')
      await expect(code).toContainText('export const ClearColor')
      await select.focus()
      await page.keyboard.press('Tab')
      await expect(code).toBeFocused()
    })

    test(`${theme}: the arrow keys switch the tabs`, async ({ page }) => {
      const box = panel(page, 'Component type panel, wish')
      await box.getByRole('tab', { name: 'Wish' }).focus()
      await page.keyboard.press('ArrowRight')
      await expect(box.getByRole('tab', { name: 'Code' })).toBeFocused()
      await expect(box.getByLabel('Code of scripts/Color.ts')).toBeVisible()
      await page.keyboard.press('ArrowLeft')
      await expect(box.getByRole('textbox', { name: 'Stored wish' })).toBeVisible()
    })

    test(`${theme}: no script, working, other wish, disabled, and gone`, async ({ page }) => {
      const none = panel(page, 'Component type panel, no script')
      await expect(none.getByText('No fields')).toBeVisible()
      await expect(none.getByText('No entity')).toBeVisible()
      await none.getByRole('tab', { name: 'Code' }).click()
      await expect(none.getByText('This type has no script and no view.')).toBeVisible()
      await expect(
        none.getByText('Select New script or New view to make one, or make a wish in the tab Wish.'),
      ).toBeVisible()
      const working = panel(page, 'Component type panel, working')
      await expect(working.getByRole('button', { name: 'Stop' })).toBeVisible()
      const other = panel(page, 'Component type panel, another wish runs')
      await expect(other.getByRole('textbox', { name: 'Stored wish' })).toBeDisabled()
      await expect(other.getByText('A wish runs.')).toBeVisible()
      const disabled = panel(page, 'Component type panel, disabled')
      await expect(disabled.getByRole('textbox', { name: 'Stored wish' })).toBeDisabled()
      await expect(disabled.getByText('Not connected')).toBeVisible()
      const gone = specimen(page, 'Component type panel, gone')
      await expect(gone.getByText('This component type is not in the product.')).toBeVisible()
      await expect(gone.getByRole('tablist')).toHaveCount(0)
    })

    test(`${theme}: the controls of new code show in each state`, async ({ page }) => {
      const none = panel(page, 'New code, no file')
      await expect(none.getByText('This type has no script and no view.')).toBeVisible()
      await expect(none.getByRole('button', { name: 'New script' })).toBeVisible()
      await expect(none.getByRole('button', { name: 'New view' })).toBeVisible()
      const noView = panel(page, 'New code, no view')
      await expect(noView.getByRole('button', { name: 'New script' })).toHaveCount(0)
      await expect(noView.getByRole('button', { name: 'New view' })).toBeVisible()
      await expect(noView.getByRole('status').filter({ hasText: 'Made scripts/Player.ts.' })).toBeVisible()
      const used = panel(page, 'New code, name in use')
      await expect(used.getByRole('textbox', { name: 'Name' })).toHaveValue('HealthBar')
      await expect(used.getByText('The name HealthBar is in use in the scripts folder.')).toBeVisible()
      await expect(used.getByRole('button', { name: 'Create' })).toBeVisible()
      await expect(used.getByRole('button', { name: 'Cancel' })).toBeVisible()
      const making = panel(page, 'New code, making')
      await expect(making.getByRole('button', { name: 'Making…' })).toBeDisabled()
      await expect(making.getByRole('button', { name: 'New view' })).toBeDisabled()
      await expect(panel(page, 'New code, not made').getByText('Not made. The workbench did not answer.')).toBeVisible()
    })

    test(`${theme}: the prop map callout shows in each state`, async ({ page }) => {
      const missing = panel(page, 'Prop map, missing fields')
      await expect(
        missing.getByText('The prop map of views/Player.view.json has no prop for score, lives.'),
      ).toBeVisible()
      await expect(missing.getByRole('button', { name: 'Add to the prop map' })).toBeEnabled()
      await expect(panel(page, 'Prop map, adding').getByRole('button', { name: 'Add to the prop map' })).toBeDisabled()
      const notAdded = panel(page, 'Prop map, not added')
      await expect(
        notAdded.getByRole('status').filter({ hasText: 'Not added. The workbench did not answer.' }),
      ).toBeVisible()
      await expect(notAdded.getByRole('button', { name: 'Add to the prop map' })).toBeVisible()
    })

    test(`${theme}: the controls of new code use tokens and the focus order of the spec`, async ({ page }) => {
      const used = panel(page, 'New code, name in use')
      const colors = await used
        .getByRole('button', { name: 'Create' })
        .evaluate((e) => ({ color: getComputedStyle(e).color, background: getComputedStyle(e).backgroundColor }))
      expect(colors.color).not.toBe(colors.background)
      await used.getByRole('button', { name: 'New script' }).focus()
      await page.keyboard.press('Tab')
      await expect(used.getByRole('button', { name: 'New view' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(used.getByRole('textbox', { name: 'Name' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(used.getByRole('button', { name: 'Create' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(used.getByRole('button', { name: 'Cancel' })).toBeFocused()
    })

    test(`${theme}: the narrow panel has 320 pixels, stacked rows, and no horizontal scroll`, async ({ page }) => {
      await open(page)
      const narrow = scope(page).getByTestId('ctp-narrow')
      const outer = (await narrow.boundingBox())!
      expect(outer.width).toBe(320)
      const box = panel(page, 'Component type panel, narrow')
      for (const target of [
        box.getByRole('tablist'),
        box.getByRole('group', { name: 'Stored wish' }),
        box.getByRole('button', { name: 'Make a wish' }),
      ]) {
        const rect = (await target.boundingBox())!
        expect(rect.x + rect.width).toBeLessThanOrEqual(outer.x + 320)
      }
      const stacked = await box.locator('dt').evaluateAll((all) =>
        all.map((e) => {
          const value = e.nextElementSibling!.getBoundingClientRect()
          return [e.textContent, value.top >= e.getBoundingClientRect().bottom - 1] as const
        }),
      )
      const byTerm = Object.fromEntries(stacked)
      for (const term of ['Fields', 'Script', 'Secrets', 'Views']) {
        expect(byTerm[term], term).toBe(true)
      }
      expect(stacked.filter(([, ok]) => !ok)).toEqual([])
      expect(await narrow.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(false)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBeLessThanOrEqual(0)
    })

    test(`${theme}: the code region scrolls inside a maximum height`, async ({ page }) => {
      const code = panel(page, 'Component type panel, code').getByLabel('Code of scripts/Color.ts')
      const style = await code.evaluate((e) => {
        const { overflowX, overflowY, maxHeight } = getComputedStyle(e)
        return { overflowX, overflowY, maxHeight }
      })
      expect(style).toEqual({ overflowX: 'auto', overflowY: 'auto', maxHeight: '320px' })
    })
  }
})

test.describe('type button specimens', only('components-product'), () => {
  const names = ['Inspector, type button', 'Inspector, type button, hover', 'Inspector, type button, focus'] as const

  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const specimen = (page: Page, name: string) => scope(page).getByRole('region', { name, exact: true })
    const colorButton = (page: Page, name: string) =>
      specimen(page, name)
        .getByRole('group', { name: /^Color / })
        .getByRole('button', { name: 'Color', exact: true })

    test(`${theme}: the three specimens show`, async ({ page }) => {
      for (const name of names) {
        await expect(specimen(page, name)).toHaveCount(1)
      }
    })

    test(`${theme}: the button is in the legend, with a description, and the group keeps its name`, async ({
      page,
    }) => {
      const group = specimen(page, 'Inspector, type button').getByRole('group', { name: /^Color / })
      await expect(group).toHaveAccessibleName(/^Color c_[0-9a-f]{8}$/)
      const button = colorButton(page, 'Inspector, type button')
      await expect(button).toHaveCount(1)
      await expect(button).toHaveAccessibleDescription('Opens the component type panel')
      await expect(group.locator('legend').getByRole('button')).toHaveCount(1)
    })

    test(`${theme}: the real hover has the style of the forced hover`, async ({ page }) => {
      const forced = await lookOf(colorButton(page, 'Inspector, type button, hover'))
      const real = colorButton(page, 'Inspector, type button')
      await real.hover()
      expect(await lookOf(real)).toEqual(forced)
    })

    test(`${theme}: the real focus has the style of the forced focus`, async ({ page }) => {
      const forced = await lookOf(colorButton(page, 'Inspector, type button, focus'))
      const real = colorButton(page, 'Inspector, type button')
      await real.focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(real).toBeFocused()
      expect(await lookOf(real)).toEqual(forced)
    })
  }
})

test.describe('package request specimens', only('components-wish-box'), () => {
  const names = [
    'Package request',
    'Package request, install script',
    'Package request, answering',
    'Package request, refused',
    'Package request, not connected',
    'Wish turn, waiting for you',
    'Wish turn, waiting for you, narrow',
    'Wish turn, answered requests',
  ] as const

  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const specimen = (page: Page, name: string) => scope(page).getByRole('region', { name, exact: true })

    test(`${theme}: the ten specimens show`, async ({ page }) => {
      for (const name of names) {
        await expect(specimen(page, name)).toHaveCount(1)
      }
    })

    test(`${theme}: the request shows its terms, and Allow comes before Deny`, async ({ page }) => {
      const box = specimen(page, 'Package request')
      await expect(box.getByText('Add simplex-noise to the product?')).toBeVisible()
      for (const term of ['Version', 'Range', 'Size', 'Dependencies', 'Install script']) {
        await expect(box.locator('dt', { hasText: term })).toBeVisible()
      }
      await expect(box.getByText('None in the package')).toBeVisible()
      await expect(box.getByRole('button')).toHaveText(['Allow', 'Deny'])
    })

    test(`${theme}: the install script specimen shows the badge, the text, and an unknown size`, async ({ page }) => {
      const box = specimen(page, 'Package request, install script')
      await expect(box.getByText('The workbench installs it with no install script, so it can fail.')).toBeVisible()
      await expect(box.locator('dd', { hasText: 'Unknown' })).toBeVisible()
      await expect(box.locator('dd').getByText('Install script', { exact: true })).toBeVisible()
    })

    test(`${theme}: the answering, refused, and not connected specimens`, async ({ page }) => {
      for (const name of ['Package request, answering', 'Package request, not connected']) {
        for (const button of await specimen(page, name).getByRole('button').all()) {
          await expect(button).toHaveAttribute('aria-disabled', 'true')
        }
      }
      await expect(
        specimen(page, 'Package request, not connected').getByText('Not connected', { exact: true }),
      ).toBeVisible()
      for (const button of await specimen(page, 'Package request, refused').getByRole('button').all()) {
        await expect(button).not.toHaveAttribute('aria-disabled', 'true')
      }
      await expect(
        specimen(page, 'Package request, refused').getByText('Not answered. The connection ended before an answer.'),
      ).toBeVisible()
    })

    test(`${theme}: the waiting turn shows the badge and the request`, async ({ page }) => {
      const box = specimen(page, 'Wish turn, waiting for you')
      await expect(box.getByText('Waiting for you', { exact: true })).toBeVisible()
      await expect(box.getByText('Add simplex-noise to the product?')).toBeVisible()
    })

    test(`${theme}: at 320 px the long name wraps and nothing overflows`, async ({ page }) => {
      const box = specimen(page, 'Wish turn, waiting for you, narrow')
      const title = box.locator('[data-slot="title"]')
      await title.scrollIntoViewIfNeeded()
      const column = box.locator('.w-\\[320px\\]')
      const frame = await column.boundingBox()
      expect(frame?.width).toBe(320)
      const lineHeight = await title.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))
      expect((await title.boundingBox())?.height ?? 0).toBeGreaterThan(lineHeight * 1.5)
      const overflow = await column.evaluate((e) => {
        const right = e.getBoundingClientRect().right
        return Array.from(e.querySelectorAll('*')).filter((child) => child.getBoundingClientRect().right > right + 0.5)
          .length
      })
      expect(overflow).toBe(0)
    })

    test(`${theme}: the answered turn shows each line and no button`, async ({ page }) => {
      const box = specimen(page, 'Wish turn, answered requests')
      for (const line of [
        'Allowed: typed 1.0.0 (product).',
        'Denied: with-script 1.0.0 (product).',
        'No answer in 10 minutes: slow-package 2.1.0 (workbench).',
        'Not answered: last-package 3.0.0 (product).',
      ]) {
        await expect(box.getByText(line, { exact: true })).toBeVisible()
      }
      await expect(box.getByRole('button', { name: 'Allow' })).toHaveCount(0)
    })
  }
})

test.describe('secrets specimens', only('components-secrets'), () => {
  const names = [
    'Secret key form',
    'Secret key form, refused',
    'Secret key form, saving',
    'Remove check of a secret',
    'Remove check of a secret, removing',
    'Settings panel',
    'Settings panel, empty',
    'Settings panel, loading',
    'Settings panel, error',
    'Settings panel, narrow',
    'Component type panel, needs a key',
    'Component type panel, key stored',
    'Component type panel, reading the store',
    'Component type panel, store error',
  ] as const

  for (const theme of themes) {
    const scope = (page: Page) => page.getByTestId(`components-${theme}`)
    const specimen = (page: Page, name: string) => scope(page).getByRole('region', { name, exact: true })

    test(`${theme}: the fourteen specimens show`, async ({ page }) => {
      for (const name of names) {
        await expect(specimen(page, name)).toHaveCount(1)
      }
    })

    test(`${theme}: Save key is a maker button and Remove of the check is a danger button`, async ({ page }) => {
      await expect(
        specimen(page, 'Secret key form').getByRole('button', { name: 'Save key of fake-image' }),
      ).toHaveClass(/bg-maker/)
      await expect(
        specimen(page, 'Remove check of a secret').getByRole('button', { name: 'Remove the secret fake-image' }),
      ).toHaveClass(/bg-danger/)
    })

    test(`${theme}: the badges Stored and Needs a key use the success and the warning role`, async ({ page }) => {
      await expect(specimen(page, 'Component type panel, key stored').getByText('Stored', { exact: true })).toHaveClass(
        /text-success-text/,
      )
      await expect(
        specimen(page, 'Component type panel, needs a key').getByText('Needs a key', { exact: true }).first(),
      ).toHaveClass(/text-warning-text/)
    })

    test(`${theme}: the type panel with a store that loads or fails shows no badge and no form`, async ({ page }) => {
      for (const name of ['Component type panel, reading the store', 'Component type panel, store error']) {
        await expect(specimen(page, name).getByText('Needs a key', { exact: true })).toHaveCount(0)
        await expect(specimen(page, name).locator('input')).toHaveCount(0)
      }
      await expect(specimen(page, 'Component type panel, reading the store')).toContainText('Reading the secret store')
    })

    test(`${theme}: the narrow panel Settings needs no horizontal scroll`, async ({ page }) => {
      const box = specimen(page, 'Settings panel, narrow').getByTestId('settings-narrow')
      const overflow = await box.evaluate((element) => element.scrollWidth - element.clientWidth)
      expect(overflow).toBeLessThanOrEqual(0)
    })
  }
})

test.describe('views group', only('components-views'), () => {
  for (const theme of themes) {
    const specimen = (page: Page, label: string) =>
      page.getByTestId(`components-views-${theme}`).getByRole('region', { name: label, exact: true })

    test(`${theme}: the view error shows its title in a group, and no live region`, async ({ page }) => {
      const error = specimen(page, 'View error').getByRole('group', { name: 'The view Note.tsx cannot be drawn.' })
      await expect(error).toContainText('The note is broken.')
      await expect(error.locator('[role="alert"], [role="status"], [aria-live]')).toHaveCount(0)
    })

    test(`${theme}: the long message shows 300 characters, an ellipsis, and not the second line`, async ({ page }) => {
      const group = specimen(page, 'View error, long message').getByRole('group')
      const text = (await group.textContent()) ?? ''
      const message = (await group.locator('.font-mono').textContent()) ?? ''
      expect(message).toHaveLength(301)
      expect(message.endsWith('…')).toBe(true)
      expect(text).not.toContain('NoteView')
    })

    test(`${theme}: the narrow view error needs no horizontal scroll`, async ({ page }) => {
      const box = specimen(page, 'View error, narrow').getByTestId('view-error-narrow')
      expect(await box.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThanOrEqual(320)
      expect(await box.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
    })
  }
})

test.describe('undo bar group', only('components-undo-bar'), () => {
  for (const theme of themes) {
    const specimen = (page: Page, label: string) =>
      page.getByTestId(`components-undo-bar-${theme}`).getByRole('region', { name: label, exact: true })

    test(`${theme}: the states of the undo bar`, async ({ page }) => {
      const bar = (label: string) => specimen(page, label).getByRole('region', { name: 'Changes' })
      const both = bar('Undo bar')
      await expect(both.getByRole('button', { name: 'Undo: set x' })).toBeEnabled()
      await expect(both.getByRole('button', { name: 'Redo: add Hero' })).toBeEnabled()
      const undoOnly = bar('Undo bar, undo only')
      await expect(undoOnly.getByRole('button', { name: 'Undo: set x' })).toBeEnabled()
      await expect(undoOnly.getByRole('button', { name: 'Redo', exact: true })).toBeDisabled()
      const redoOnly = bar('Undo bar, redo only')
      await expect(redoOnly.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled()
      await expect(redoOnly.getByRole('button', { name: 'Redo: add Hero' })).toBeEnabled()
      await expect(redoOnly).toContainText('Undone: set x.')
      const none = bar('Undo bar, no step')
      await expect(none).toContainText('No change to undo.')
      await expect(none.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled()
      await expect(none.getByRole('button', { name: 'Redo', exact: true })).toBeDisabled()
      await expect(bar('Undo bar, a limit')).toContainText('Undo stops at the start of the run.')
      for (const [label, reason] of [
        ['Undo bar, a wish runs', 'A wish runs.'],
        ['Undo bar, not connected', 'Not connected.'],
      ] as const) {
        const blocked = bar(label)
        await expect(blocked).toContainText(reason)
        await expect(blocked.getByRole('button', { name: 'Undo: set x' })).toBeDisabled()
        await expect(blocked.getByRole('button', { name: 'Redo: add Hero' })).toBeDisabled()
      }
      const busy = bar('Undo bar, busy')
      await expect(busy.getByRole('button', { name: 'Undo: set x' })).toHaveAttribute('aria-busy', 'true')
      await expect(busy.getByRole('button', { name: 'Redo: add Hero' })).toBeDisabled()
      await expect(bar('Undo bar, refused')).toContainText('Not undone. The last change is not the same now.')
    })

    test(`${theme}: two long labels wrap and need no horizontal scroll`, async ({ page }) => {
      const box = specimen(page, 'Undo bar, long labels, narrow').getByTestId('undo-bar-narrow')
      const frame = await box.boundingBox()
      expect(frame?.width).toBe(320)
      expect(await box.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
      const region = box.getByRole('region', { name: 'Changes' })
      expect(await region.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
      const [first, second] = await Promise.all([
        box.getByRole('button').nth(0).boundingBox(),
        box.getByRole('button').nth(1).boundingBox(),
      ])
      for (const button of [first, second]) {
        expect((button?.x ?? 0) + (button?.width ?? 0)).toBeLessThanOrEqual((frame?.x ?? 0) + 320)
      }
      const plain = await specimen(page, 'Undo bar, no step')
        .getByRole('button', { name: 'Undo', exact: true })
        .boundingBox()
      expect(first?.height ?? 0).toBeGreaterThan(plain?.height ?? 0)
      const line = await box.locator('[aria-live="polite"]').boundingBox()
      expect(second?.y ?? 0).toBeGreaterThanOrEqual((first?.y ?? 0) + (first?.height ?? 0))
      expect(line?.y ?? 0).toBeGreaterThanOrEqual((second?.y ?? 0) + (second?.height ?? 0))
    })
  }
})

test(
  'the count of a stage row stays clear of its controls, also with two digits',
  only('components-stages-light'),
  async ({ page }) => {
    const limit = { timeout: SPECIMEN_MS }
    const list = page.getByTestId('components-stages-light').locator('section[aria-label="Stage row, states"]')
    const counts = list.locator('[data-row-count]')
    const controls = list.locator('[data-stage-controls]')
    await expect(controls).toHaveCount(6, limit)
    for (const text of ['No picture', '12 pictures', '99 pictures']) {
      await counts.evaluateAll((all, value) => {
        for (const count of all) {
          count.textContent = value
        }
      }, text)
      for (let index = 0; index < 6; index++) {
        const first = await controls.nth(index).locator('input, button').first().boundingBox(limit)
        const textRight = await counts.nth(index).evaluate(
          (element) => {
            const range = document.createRange()
            range.selectNodeContents(element)
            return range.getBoundingClientRect().right
          },
          undefined,
          limit,
        )
        expect(first).not.toBeNull()
        const middles = await controls
          .nth(index)
          .locator('input, button')
          .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))
        expect(Math.max(...middles) - Math.min(...middles), `${text}, row ${index} stays on one line`).toBeLessThan(2)
        expect(textRight, `${text}, row ${index}`).toBeLessThanOrEqual(first?.x ?? 0)
      }
    }
  },
)
