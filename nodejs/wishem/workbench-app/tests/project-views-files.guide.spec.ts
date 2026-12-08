import { expect as baseExpect, test, type Page } from '@playwright/test'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { openProjectViewsLink } from './project-views-link.js'
import { surviveReload } from './survive-reload.js'
import { writeOnce } from './write-script.js'
import { e2eLink } from './e2e-urls.js'

// Steps 6, 7, and 9 of "The test guide" of the change 1275 (project views), with the server `--project-views`.
// A mark on `window` proves a load: a load of the page clears it.
// Limits: the load of the page LOAD_MS (15 s, expected 3 s); each wait for a text or an error state TEXT_MS (10 s,
// expected 2 s); a check of a state that the last wait already shows NOW_MS (2 s); each wait for a new page load
// RELOAD_MS (15 s, expected 3 s); the connect of the link client CONNECT_MS (10 s, expected 1 s); the rewind REWIND_MS
// (10 s, expected 1 s).
// The sum of the waits is 15 + 10 (heading) + 4 x 15 + 2 x 2 (step 6) + 5 x 15 + 3 x 2 (step 7) + 10 + 10 + 10 + 10 +
// 15 (step 9) = 220 s. The timeout of the test is 300 s.
const LOAD_MS = 15_000
const TEXT_MS = 10_000
const NOW_MS = 2_000
const RELOAD_MS = 15_000
const TEST_MS = 300_000
const LINK_URL = e2eLink('project-views')
test.use({ actionTimeout: TEXT_MS, navigationTimeout: LOAD_MS })
const expect = baseExpect.configure({ timeout: TEXT_MS })
const now = baseExpect.configure({ timeout: NOW_MS })
const reload = baseExpect.configure({ timeout: RELOAD_MS })

const root = join(import.meta.dirname, '..')
const fixture = join(root, 'tests', 'fixtures', 'project-views')
const views = join(root, '.e2e-project-views-views')
const NOTE = join(views, 'Note.tsx')
const EXTRA = ['AppBar.view.json', 'AppBar.tsx', 'Lamp.view.json', 'Lamp.tsx']

const noteText = () => readFile(join(fixture, 'views', 'Note.tsx'), 'utf8')
const heading = (page: Page, title: string) => page.getByRole('heading', { name: title })

interface Marked {
  __wishemMark?: boolean
}
const setMark = (page: Page) =>
  page.evaluate(() => {
    ;(window as unknown as Marked).__wishemMark = true
  })
const hasMark = (page: Page) => page.evaluate(() => (window as unknown as Marked).__wishemMark === true)
/**
 * Resolves when a load of the page cleared the mark.
 */
const loaded = async (page: Page) => {
  await baseExpect
    .poll(() => surviveReload(() => hasMark(page)), { message: 'the page loads again', timeout: RELOAD_MS })
    .toBe(false)
}

/**
 * Restores each file of the views folder.
 */
const restore = async () => {
  for (const name of EXTRA) {
    await rm(join(views, name), { force: true })
  }
  await writeOnce(NOTE, await noteText())
}

test.afterEach(async () => {
  await restore()
})

test('steps 6, 7, and 9: the page loads again for a file that it cannot follow, and a rewind restores the file', async ({
  page,
}) => {
  test.setTimeout(TEST_MS)
  try {
    await page.goto('/')
    await expect(heading(page, 'Wishem')).toBeVisible()
    await expect(page.getByText('Note: First note')).toBeVisible()

    await test.step('6: an import that cannot resolve gives the error state and no overlay', async () => {
      await setMark(page)
      await writeOnce(NOTE, `import 'not-a-package'\n${await noteText()}`)
      await loaded(page)
      await reload(page.getByRole('group', { name: 'The view Note.tsx cannot be drawn.' })).toBeVisible()
      await now(heading(page, 'Wishem')).toBeVisible()
      await now(page.locator('vite-error-overlay')).toHaveCount(0)

      await setMark(page)
      await writeOnce(NOTE, await noteText())
      await loaded(page)
      await reload(page.getByText('Note: First note')).toBeVisible()
    })

    await test.step('7: a new view file, a removed view file, and a removed sidecar', async () => {
      await setMark(page)
      await writeOnce(join(views, 'Lamp.view.json'), await readFile(join(fixture, 'extra', 'Lamp.view.json'), 'utf8'))
      await writeOnce(join(views, 'Lamp.tsx'), await readFile(join(fixture, 'extra', 'Lamp.tsx'), 'utf8'))
      await loaded(page)
      await reload(page.getByText('Lamp is on')).toBeVisible()

      await setMark(page)
      await rm(join(views, 'Lamp.tsx'))
      await loaded(page)
      await reload(page.getByRole('group', { name: 'The view Lamp.tsx cannot be drawn.' })).toBeVisible()

      await setMark(page)
      await rm(join(views, 'Lamp.view.json'))
      await loaded(page)
      await reload(page.getByText('Note: First note')).toBeVisible()
      await now(page.getByText('Lamp')).toHaveCount(0)
      await now(page.getByText('cannot be drawn')).toHaveCount(0)
    })

    await test.step('9: a rewind restores the file and the page follows with no action', async () => {
      const client = await openProjectViewsLink(LINK_URL)
      try {
        const seq = await client.mark()
        const first = await noteText()
        await writeOnce(NOTE, first.replace('Note:', 'Memo:'))
        await expect(page.getByText('Memo: First note')).toBeVisible()
        await client.rewind(seq)
        await expect(page.getByText('Note: First note')).toBeVisible()
        expect(await readFile(NOTE, 'utf8')).toBe(first)
      } finally {
        client.close()
      }
    })
  } finally {
    await restore()
  }
})

test('a view of the project that throws on the first load draws again after its repair', async ({ page }) => {
  const group = page.getByRole('group', { name: 'The view Note.tsx cannot be drawn.' })
  const note = page.getByText('Note: First note')
  await page.goto('/')
  await expect(note).toBeVisible()
  await writeOnce(NOTE, (await noteText()).replace('<p>', '<p>{(undefined as any).value}'))
  await expect(group).toBeVisible()

  // The new load has no hot update before the repair.
  await page.reload()
  await expect(group).toBeVisible()
  await setMark(page)

  await writeOnce(NOTE, await noteText())
  await expect(note).toBeVisible()
  await now(group).toHaveCount(0)
  expect(await hasMark(page)).toBe(true)
})
