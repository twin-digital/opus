import AxeBuilder from '@axe-core/playwright'
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { writeOnce } from './write-script.js'
import { e2eUrl } from './e2e-urls.js'
import { selectTab } from './select-tab.js'

// Steps 2 to 5 and 8 of "The test guide" of the change 1275 (project views), with the server `--project-views`.
// The test writes its own `Note.tsx` with a class that only the project folder can give. The class is built from parts,
// so no file of the repository holds it.
// Limits: the load of the page LOAD_MS (15 s, expected 3 s); each wait for a text or an error state TEXT_MS (10 s,
// expected 2 s); a check of a state that the last wait already shows NOW_MS (2 s); each wait for a new page load
// RELOAD_MS (15 s, expected 3 s); each request FETCH_MS (5 s, expected 1 s); each axe check AXE_MS (15 s, expected 2 s).
// The sum of the waits is 15 + 10 + 4 x 2 + 2 x 5 (step 2) + 10 (step 3) + 10 + 2 + 10 + 2 x 15 (step 4) + 10 (step 5) +
// 2 x 15 (step 8) + 10 (the tab `Note`) = 155 s. The timeout of the test is 240 s.
const LOAD_MS = 15_000
const TEXT_MS = 10_000
const NOW_MS = 2_000
const RELOAD_MS = 15_000
const FETCH_MS = 5_000
const AXE_MS = 15_000
const TEST_MS = 240_000
test.use({ actionTimeout: TEXT_MS, navigationTimeout: LOAD_MS })
const expect = baseExpect.configure({ timeout: TEXT_MS })
const now = baseExpect.configure({ timeout: NOW_MS })
const reload = baseExpect.configure({ timeout: RELOAD_MS })

const root = join(import.meta.dirname, '..')
const fixture = join(root, 'tests', 'fixtures', 'project-views')
const views = join(root, '.e2e-project-views-views')
const statePath = join(root, '.e2e-project-views-model', 'state.json')
const NOTE = join(views, 'Note.tsx')
const PROJECT_URL = e2eUrl('project-views')
const BASE_URL = e2eUrl('workbench')
const EXTRA = ['AppBar.view.json', 'AppBar.tsx', 'Lamp.view.json', 'Lamp.tsx']

// The class is built from parts: no scanned file holds it.
const LETTER_SPACING = ['0.', '37em'].join('')
const CLASS_NAME = `tracking-[${LETTER_SPACING}]`

const noteText = async () => readFile(join(fixture, 'views', 'Note.tsx'), 'utf8')
const withClass = (text: string) => text.replace('<p>', `<p className='${CLASS_NAME}'>`)

const heading = (page: Page, title: string) => page.getByRole('heading', { name: title })

/**
 * An axe check of the page that fails after AXE_MS.
 */
const analyzeWithin = async (page: Page) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`The axe check did not end in ${String(AXE_MS)} ms`))
    }, AXE_MS)
  })
  try {
    return await Promise.race([
      new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze(),
      limit,
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The CSS rules of the page that a server gives: the module of `theme.css` that `/src/main.tsx` imports.
 */
const pageCss = async (base: string) => {
  const get = async (path: string) => {
    const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(FETCH_MS) }).catch(
      (cause: unknown) => {
        throw new Error(`${base} does not answer. Start the server with WISHEM_E2E_SERVERS=project-views,workbench.`, {
          cause,
        })
      },
    )
    if (!response.ok) {
      throw new Error(`${path} gave ${String(response.status)}`)
    }
    return response.text()
  }
  const theme = /import\s+["']([^"']+theme\.css(?:\?[^"']*)?)["']/.exec(await get('/src/main.tsx'))?.[1]
  if (theme === undefined) {
    throw new Error('/src/main.tsx does not import theme.css')
  }
  return (await get(theme)).replaceAll('\\\\', '\\').replaceAll('\\n', '\n')
}

/**
 * Selects the title with the mouse, types the new title, and presses Enter.
 */
const renameInPage = async (page: Page, from: string, to: string) => {
  await heading(page, from).click()
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeFocused()
  await page.keyboard.type(to)
  await page.keyboard.press('Enter')
}

/**
 * A view of `Note` that throws at each draw.
 */
const THROWING = `import type { Props } from './Note.view.gen.js'

const Note = (_props: Props): never => {
  throw new Error('The note is broken.')
}

export default Note
`

/**
 * Restores each file of the views folder and the state of the model.
 */
const restore = async () => {
  for (const name of EXTRA) {
    await rm(join(views, name), { force: true })
  }
  await writeOnce(NOTE, await noteText())
  await writeOnce(statePath, await readFile(join(fixture, 'model', 'state.json'), 'utf8'))
}

test.afterEach(async () => {
  await restore()
})

test('steps 2 to 5 and 8: the page draws the views of the project and follows their changes', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text())
    }
  })
  try {
    await writeOnce(NOTE, withClass(await noteText()))

    await test.step('2: the view of the project, the badge, and the class', async () => {
      await page.goto('/')
      await expect(heading(page, 'Wishem')).toBeVisible()
      await selectTab(page, 'Note', TEXT_MS)
      await now(page.getByText('Note: First note')).toBeVisible()
      const badge = page.getByText('Project', { exact: true })
      await now(badge).toBeVisible()
      // The badge has the look of the `info` badge: its color is `--info-text`.
      const colors = await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--info-text)'
        document.body.append(probe)
        const info = getComputedStyle(probe).color
        probe.remove()
        const badgeElement = [...document.querySelectorAll('span')].find((span) => span.textContent === 'Project')
        return { info, badge: badgeElement ? getComputedStyle(badgeElement).color : '' }
      })
      expect(colors.badge).toBe(colors.info)
      const note = page.getByText('Note: First note')
      const spacing = await note.evaluate((element) => {
        const style = getComputedStyle(element)
        return parseFloat(style.letterSpacing) / parseFloat(style.fontSize)
      })
      expect(spacing).toBeCloseTo(Number.parseFloat(LETTER_SPACING), 2)
      await now(page.getByText('Lamp is on')).toHaveCount(0)

      // A workbench with no project views has no rule for the class.
      expect(await pageCss(PROJECT_URL)).toMatch(new RegExp(`letter-spacing:\\s*${LETTER_SPACING}`))
      expect(await pageCss(BASE_URL)).not.toMatch(new RegExp(`letter-spacing:\\s*${LETTER_SPACING}`))
    })

    await test.step('3: a saved change shows with no load', async () => {
      await page.evaluate(() => {
        ;(window as unknown as { __wishemMark: boolean }).__wishemMark = true
      })
      await writeOnce(NOTE, withClass(await noteText()).replace('Note:', 'Memo:'))
      await expect(page.getByText('Memo: First note')).toBeVisible()
      expect(await page.evaluate(() => (window as unknown as { __wishemMark?: boolean }).__wishemMark)).toBe(true)
    })

    await test.step('4: a view that throws shows the error state, with no axe violation', async () => {
      await writeOnce(NOTE, THROWING)
      const group = page.getByRole('group', { name: 'The view Note.tsx cannot be drawn.' })
      await expect(group).toBeVisible()
      await now(group.getByText('The note is broken.')).toBeVisible()
      expect(errors).toContain('wishem: the view Note.tsx failed: The note is broken.')
      await renameInPage(page, 'Wishem', 'Bench')
      await expect(heading(page, 'Bench')).toBeVisible()
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme })
        const results = await analyzeWithin(page)
        expect(results.violations).toEqual([])
      }
      await page.emulateMedia({ colorScheme: null })
    })

    await test.step('5: the first file again shows the view', async () => {
      await writeOnce(NOTE, withClass(await noteText()))
      await expect(page.getByText('Note: First note')).toBeVisible()
    })

    await test.step('8: a view file of the app bar replaces the app bar', async () => {
      await writeOnce(
        join(views, 'AppBar.view.json'),
        await readFile(join(fixture, 'extra', 'AppBar.view.json'), 'utf8'),
      )
      await writeOnce(join(views, 'AppBar.tsx'), await readFile(join(fixture, 'extra', 'AppBar.tsx'), 'utf8'))
      await reload(page.getByText('Project bar')).toBeVisible()
      await now(heading(page, 'Bench')).toHaveCount(0)
      await rm(join(views, 'AppBar.view.json'))
      await rm(join(views, 'AppBar.tsx'))
      await reload(heading(page, 'Bench')).toBeVisible()
      await now(page.getByText('Project bar')).toHaveCount(0)
    })
  } finally {
    await restore()
  }
})
