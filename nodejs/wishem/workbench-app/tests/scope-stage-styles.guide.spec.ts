import { expect, test, type Page } from '@playwright/test'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'

/**
 * Each test writes a view over the view `Count` and restores it. The server `--stage-fit` serves the views folder.
 * The longest test (the font test) has 2 opens and 3 more waits. Each open has 1 fetch, 1 goto, 1 click and 1 view wait
 * of WAIT_MS 20 s (expected under 2 s each) and 1 READY_MS 40 s. The sum: 20 (withView) + 2 x 120 + 3 x 20 = 320 s.
 * Each other test has less. The timeout is 330 s.
 */
test.setTimeout(330_000)
const WAIT_MS = 20_000
const READY_MS = 40_000
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS, viewport: { width: 1500, height: 950 } })

const BASE = e2eUrl('stage-fit')
const WITHIN = { timeout: WAIT_MS }
const RED = 'rgb(255, 0, 0)'
const NO_COLOR = 'rgba(0, 0, 0, 0)'

// A picture of 20 by 10 pixels.
const IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='10'%3E%3Crect width='20' height='10' fill='%23f00'/%3E%3C/svg%3E"

/**
 * The view `Count`: one root of a fixed size. The rules in `css` apply after the click on `data-toggle`, so that the
 * test reads the workbench before and after, in one page.
 */
const viewOf = (css: string, content: string) => `import { useState } from 'react'

interface Props {
  count: number | undefined
}

const RULES = ${JSON.stringify(css)}

const Count = ({ count }: Props) => {
  const [on, setOn] = useState(false)
  return count === undefined ? null : (
    <div data-view style={{ position: 'relative', width: 400, height: 150 }}>
      <span data-toggle onClick={() => { setOn(true) }}>Add rules</span>
      <style>{on ? RULES : ''}</style>
      ${content}
    </div>
  )
}

export default Count
`

const BROKEN = `const Count = () => {
  throw new Error('The view is broken.')
}

export default Count
`

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const probe = (page: Page) => stage(page).locator('[data-probe]')

const folderOfViews = async (): Promise<string> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: { views: string }
    }
  ).folders.views

/**
 * Opens the page and runs the product when it does not run.
 */
const open = async (page: Page) => {
  await page.goto('/')
  await expect(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
  if ((await control(page, 'Run').count()) > 0) {
    await control(page, 'Run').click()
  }
  await expect(stage(page).locator('[data-view], [role="group"]').first()).toBeVisible(WITHIN)
}

/**
 * Writes the view of `Count`, and opens the page.
 */
const openWith = async (page: Page, source: string) => {
  await writeFile(join(await folderOfViews(), 'Count.tsx'), source)
  await open(page)
}

/**
 * Runs the body, and restores the original view of `Count`.
 */
const withView = async (body: () => Promise<void>) => {
  const path = join(await folderOfViews(), 'Count.tsx')
  const original = await readFile(path, 'utf8')
  try {
    await body()
  } finally {
    await writeFile(path, original)
  }
}

/**
 * The computed look of the elements of the workbench (outside the picture) that a rule of a view could change.
 */
const workbenchLook = async (page: Page) => {
  // The pointer is at one place for each sample, so that no button shows the hover state of a click.
  await page.mouse.move(0, 0)
  return page.evaluate(async () => {
    // A color transition of the workbench ends before the sample.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition)
        .map((animation) => animation.finished.catch(() => undefined)),
    )
    const outside = (selector: string) =>
      [...document.querySelectorAll(selector)].filter((node) => node.closest('[data-stage-picture]') === null)
    const look = (node: Element) => {
      const style = getComputedStyle(node)
      return [style.backgroundColor, style.color, style.fontSize, style.padding, style.display].join('|')
    }
    return {
      buttons: outside('button').map(look),
      textFg: outside('.text-fg').map(look),
      page: [
        getComputedStyle(document.body).overflow,
        getComputedStyle(document.documentElement).overflow,
        document.documentElement.scrollHeight > document.documentElement.clientHeight,
      ],
    }
  })
}

/**
 * Presses the toggle of the view, so that its rules apply.
 */
const addRules = async (page: Page) => {
  await stage(page).locator('[data-toggle]').click()
}

test('a rule for each button applies to the buttons of the view only', async ({ page }) => {
  await withView(async () => {
    await openWith(
      page,
      viewOf('button { background: red; font-size: 40px }', '<button data-probe>View button</button>'),
    )
    const before = await workbenchLook(page)
    expect(before.buttons.length).toBeGreaterThan(0)
    await addRules(page)
    await expect(probe(page)).toHaveCSS('background-color', RED, WITHIN)
    await expect(probe(page)).toHaveCSS('font-size', '40px', WITHIN)
    expect(await workbenchLook(page)).toEqual(before)
  })
})

test('a rule for the body keeps the scroll of the page', async ({ page }) => {
  await withView(async () => {
    await openWith(
      page,
      viewOf('body { overflow: hidden } [data-probe] { color: red }', '<span data-probe>Probe</span>'),
    )
    const before = await workbenchLook(page)
    await addRules(page)
    // The rule of the probe is in the same style element, so the scope applied to the sheet.
    await expect(probe(page)).toHaveCSS('color', RED, WITHIN)
    expect(await workbenchLook(page)).toEqual(before)
  })
})

test('a class name of a view does not change the workbench', async ({ page }) => {
  await withView(async () => {
    await openWith(page, viewOf('.text-fg { color: red }', '<span data-probe className="text-fg">Probe</span>'))
    const before = await workbenchLook(page)
    expect(before.textFg.length).toBeGreaterThan(0)
    await addRules(page)
    await expect(probe(page)).toHaveCSS('color', RED, WITHIN)
    expect(await workbenchLook(page)).toEqual(before)
  })
})

test('a class name of the workbench in a view gives no background color', async ({ page }) => {
  await withView(async () => {
    await openWith(page, viewOf('', '<span data-probe className="bg-accent">Probe</span>'))
    await expect(probe(page)).toHaveCSS('background-color', NO_COLOR, WITHIN)
  })
})

test('a font of a view stays global', async ({ page }) => {
  await withView(async () => {
    await openWith(page, viewOf('', ''))
    // The font file of the workbench stands for the font of a product.
    const url = await page.evaluate(() => {
      const faces = (rules: CSSRuleList): string[] =>
        [...rules].flatMap((rule) =>
          rule instanceof CSSFontFaceRule ? [rule.style.getPropertyValue('src')]
          : 'cssRules' in rule ? faces(rule.cssRules as CSSRuleList)
          : [],
        )
      const sources = [...document.styleSheets].flatMap((sheet) => faces(sheet.cssRules))
      return sources
        .map((source) => /url\(["']?([^"')]+)["']?\)/.exec(source)?.[1])
        .find((value) => value !== undefined)
    })
    expect(url).toBeDefined()
    const css = `@font-face { font-family: 'ViewFont'; src: url(${JSON.stringify(url)}) } .vf { font-family: 'ViewFont' }`
    await openWith(page, viewOf(css, '<span data-probe className="vf">Probe</span>'))
    await addRules(page)
    await expect(probe(page)).toHaveCSS('font-family', 'ViewFont', WITHIN)
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              document.fonts.check('16px ViewFont') &&
              [...document.fonts].some(
                (face) => face.family.replace(/["']/g, '') === 'ViewFont' && face.status === 'loaded',
              ),
          ),
        WITHIN,
      )
      .toBe(true)
  })
})

test('the images of a view show', async ({ page }) => {
  await withView(async () => {
    const css = `.pic { display: block; width: 20px; height: 10px; background-image: url(${JSON.stringify(IMAGE)}) }`
    await openWith(
      page,
      viewOf(css, `<img data-probe alt="" src=${JSON.stringify(IMAGE)} /><span data-pic className="pic" />`),
    )
    await addRules(page)
    await expect(stage(page).locator('[data-pic]')).toHaveCSS('background-image', /data:image\/svg\+xml/, WITHIN)
    await expect.poll(() => probe(page).evaluate((node: HTMLImageElement) => node.naturalWidth), WITHIN).toBe(20)
  })
})

test('the animation of a view moves', async ({ page }) => {
  await withView(async () => {
    const css =
      '@keyframes slide { from { margin-left: 0 } to { margin-left: 50px } } .mv { animation: slide 2s linear infinite }'
    await openWith(page, viewOf(css, '<span data-probe className="mv">Probe</span>'))
    await addRules(page)
    await expect
      .poll(
        () =>
          probe(page).evaluate((node) =>
            node.getAnimations().map((animation) => (animation as CSSAnimation).animationName),
          ),
        WITHIN,
      )
      .toEqual(['slide'])
  })
})

test('the error state of a view keeps its look', async ({ page }) => {
  await withView(async () => {
    await openWith(page, BROKEN)
    const failed = stage(page).getByRole('group', { name: /The view Count\.tsx cannot be drawn\./ })
    await expect(failed).toBeVisible(WITHIN)
    const borders = (callout: ReturnType<Page['locator']>) =>
      callout
        .locator('[data-slot="title"]')
        .locator('xpath=..')
        .evaluate((node) => {
          const style = getComputedStyle(node)
          return [style.borderTopColor, style.borderLeftColor, style.backgroundColor]
        })
    // The page can draw the callout again, so each try reads the callout that stands in the page.
    let actual: string[] = []
    await expect
      .poll(async () => {
        actual = await borders(failed)
        return actual[0]
      }, WITHIN)
      .not.toBe('')
    // One page at a time: a second page in the browser can crash it.
    await page.goto('/style-guide.html')
    const specimen = page.getByTestId('components-views-light').getByTestId('view-error').getByRole('group')
    await expect(specimen).toBeVisible(WITHIN)
    const expected = await borders(specimen)
    expect(expected[0]).not.toBe(NO_COLOR)
    expect(actual).toEqual(expected)
  })
})

test('a rule of a view does not reach the error state of another view', async ({ page }) => {
  await withView(async () => {
    const path = join(await folderOfViews(), 'ClearColor.tsx')
    const original = await readFile(path, 'utf8')
    try {
      await writeFile(path, BROKEN)
      await openWith(
        page,
        viewOf('div { background: red !important; color: red !important }', '<div data-probe>Probe</div>'),
      )
      const failed = stage(page).getByRole('group', { name: /The view ClearColor\.tsx cannot be drawn\./ })
      await expect(failed).toBeVisible(WITHIN)
      const look = () =>
        failed.evaluate((node) =>
          [...node.querySelectorAll('div')].map((item) => {
            const style = getComputedStyle(item)
            return [style.backgroundColor, style.color].join('|')
          }),
        )
      const before = await look()
      expect(before.length).toBeGreaterThan(0)
      await addRules(page)
      await expect(probe(page)).toHaveCSS('background-color', RED, WITHIN)
      // The page can draw the error again, so each try reads the error that stands in the page.
      await expect.poll(look, WITHIN).toEqual(before)
    } finally {
      await writeFile(path, original)
    }
  })
})

test('a CSS file of a view applies to the buttons of the views only', async ({ page }) => {
  await withView(async () => {
    const file = join(await folderOfViews(), 'look.css')
    try {
      await openWith(page, viewOf('', '<button data-probe>View button</button>'))
      const before = await workbenchLook(page)
      expect(before.buttons.length).toBeGreaterThan(0)
      await writeFile(file, 'button { background: red }\n')
      const withFile = viewOf('', '<button data-probe>View button</button>').replace(
        "import { useState } from 'react'",
        "import { useState } from 'react'\nimport './look.css'",
      )
      await openWith(page, withFile)
      await expect(probe(page)).toHaveCSS('background-color', RED, WITHIN)
      expect(await workbenchLook(page)).toEqual(before)
    } finally {
      await rm(file, { force: true })
    }
  })
})

/**
 * The workbench around the picture looks the same for a view with no rule and for each view with rules.
 * Each test has 1 withView fetch, 1 open (120 s), 1 toggle, 1 pause click, 1 status and 1 shot wait: 220 s.
 */
const SHOT_VIEWS: [string, string][] = [
  ['a view with no rule', viewOf('', '<span data-probe>Probe</span>')],
  [
    'a view with rules for the button, the body, and a class',
    viewOf(
      'button { background: red; font-size: 40px } body { overflow: hidden } .text-fg { color: red }',
      '<button data-probe>View button</button><span className="text-fg bg-accent">Probe</span>',
    ),
  ],
  [
    'a view with an image and an animation',
    viewOf(
      `.pic { display: block; width: 20px; height: 10px; background-image: url(${JSON.stringify(IMAGE)}) } @keyframes slide { from { margin-left: 0 } to { margin-left: 50px } } .mv { animation: slide 2s linear infinite }`,
      '<span data-probe className="pic mv" />',
    ),
  ],
]

for (const [index, [name, source]] of SHOT_VIEWS.entries()) {
  test(`the workbench around the picture does not change with ${name}: screenshot`, async ({ page }) => {
    const tick = run(page).getByText(/^Tick \d+$/)
    const seconds = run(page).getByText(/^[\d.]+ s$/)
    await withView(async () => {
      await openWith(page, source)
      await addRules(page)
      if ((await control(page, 'Pause').count()) > 0) {
        await control(page, 'Pause').click()
      }
      const state = run(page).getByRole('status', { name: 'Run state' })
      await expect(state).toHaveText('Paused', WITHIN)
      try {
        await page.evaluate(async () => document.fonts.ready)
        // The pointer would show a hover state.
        await page.mouse.move(0, 0)
        await expect(page).toHaveScreenshot(`stage-styles-workbench-${String(index + 1)}.png`, {
          // Masks: the free room of the stage, the clocks, the log, and the files of the last step (the timing decides).
          mask: [
            stage(page).locator('xpath=..'),
            tick,
            seconds,
            page.getByRole('log', { name: 'Conversation' }),
            page.getByRole('region', { name: 'Changes' }).getByText(/^Last change:/),
          ],
          ...WITHIN,
        })
      } finally {
        // The later tests of the server start with a running product.
        await control(page, 'Resume').click()
        await expect(state).toHaveText('Running', WITHIN)
      }
    })
  })
}
