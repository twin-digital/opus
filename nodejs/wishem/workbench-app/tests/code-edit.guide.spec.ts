import AxeBuilder from '@axe-core/playwright'
import { expect as baseExpect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { COLOR_COMPONENT, COLOR_FIELD } from '@thrashplay/wishem-sample-product'
import { hubInputs, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

/**
 * Steps 1 to 9 of "The test guide" of the change 1662-code-tab-editor.
 * The server `--code-edit` runs a scripted adapter on the sample product. The tests use the page for each action and for
 * each result, and read and write the code folders of the product on the disk.
 * The expected time of a wait is under 2 seconds. Each wait has the limit WAIT_MS (10 seconds), and each page load has
 * the limit READY_MS. Each test has at most 6 waits that take the limit, and its limit is 90 seconds.
 */
test.describe.configure({ mode: 'serial' })
test.setTimeout(90_000)
const WAIT_MS = 10_000
const READY_MS = 30_000
const expect = baseExpect.configure({ timeout: WAIT_MS })
test.use({ actionTimeout: WAIT_MS, navigationTimeout: READY_MS })

const BASE = e2eUrl('code-edit')
const LINK = e2eLink('code-edit')
const COUNT = 'scripts/Count.ts'
const VIEW = 'views/Count.tsx'
const STAGE = 'section[aria-label="Stage"]'

interface Folders {
  model: string
  product: string
  scripts: string
  views: string
}

const foldersOf = async (): Promise<Folders> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: Folders
    }
  ).folders

/**
 * The count of code syncs that took the path. With `count`, answers when the count is that high.
 */
const syncs = async (path: string, count = 0): Promise<number> =>
  (
    (await (
      await fetch(`${BASE}/__wish-box-syncs?path=${encodeURIComponent(path)}&count=${String(count)}`, {
        signal: AbortSignal.timeout(WAIT_MS),
      })
    ).json()) as { count: number }
  ).count

/**
 * Writes a file by hand and waits for the sync event of the code storage that takes it.
 */
const handEdit = async (folder: string, name: string, text: string) => {
  const path = `scripts/${name}`
  const before = await syncs(path)
  writeFileSync(join(folder, name), text)
  await syncs(path, before + 1)
}

const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const panel = (page: Page) => page.getByRole('region', { name: 'Component type Counter' })
const codeTab = (page: Page) => panel(page).getByRole('tab', { name: 'Code' })
const editor = (page: Page, path: string) => panel(page).getByRole('textbox', { name: `Code of ${path}`, exact: true })
const saveButton = (page: Page) => panel(page).getByRole('button', { name: 'Save', exact: true })
const status = (page: Page) => panel(page).locator('[data-code-status]')
const notSaved = (page: Page) => panel(page).getByText('Not saved', { exact: true })
const fileSelect = (page: Page) => panel(page).getByRole('combobox', { name: 'File' })
const backButton = (page: Page) => page.getByRole('button', { name: 'Back to the product panel' })
const leaveCheck = (page: Page) => page.getByText('Leave with text that is not saved?')
const problemList = (page: Page) => panel(page).locator('[data-code-problems]')
const marks = (page: Page) => panel(page).locator('.cm-line.cm-problem-line')

/**
 * The text of a file. The code storage writes a file after the page shows its save, so a check polls.
 */
const read = (folder: string, name: string) => readFileSync(join(folder, name), 'utf8')

let folders: Folders
let countOriginal: string
let viewOriginal: string
let context: BrowserContext
let page: Page
let closeLink: () => void
let port: Port
const errors: string[] = []

/**
 * Restores the two files of the tests, and waits until the code storage has taken the scripts.
 */
const restore = async () => {
  if (read(folders.scripts, 'Count.ts') !== countOriginal) {
    await handEdit(folders.scripts, 'Count.ts', countOriginal)
  }
  if (read(folders.views, 'Count.tsx') !== viewOriginal) {
    writeFileSync(join(folders.views, 'Count.tsx'), viewOriginal)
  }
}

/**
 * Opens the page with the tab `Code` of the panel of `Counter`.
 * A page that loads while the tab `Code` is open restores the panel and its file (key `wishem.codeTab`).
 */
const openCode = async () => {
  await page.goto('/')
  const list = page.getByRole('button', { name: /^Counter, Color/ })
  await expect(list.or(panel(page))).toBeVisible()
  if (!(await panel(page).isVisible())) {
    await list.click()
    await page.getByRole('button', { name: 'Counter', exact: true }).click()
    await expect(panel(page)).toBeVisible()
  }
  if ((await codeTab(page).getAttribute('aria-selected')) !== 'true') {
    await codeTab(page).click()
  }
  await expect(fileSelect(page)).toBeVisible()
  if ((await fileSelect(page).textContent()) !== COUNT) {
    await fileSelect(page).click()
    await page.getByRole('option', { name: COUNT, exact: true }).click()
  }
  await expect(editor(page, COUNT)).toBeVisible()
}

/**
 * Replaces the text of the editor with `text`.
 */
const setText = async (path: string, text: string) => {
  await editor(page, path).click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(text)
}

/**
 * Types one space at the start of the text of the editor.
 */
const typeKey = async (path: string) => {
  await editor(page, path).click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type(' ')
}

/**
 * The count that the stage shows.
 */
const countOf = async (): Promise<number> =>
  Number(/Count:? (\d+)/.exec((await page.locator(STAGE).textContent()) ?? '')?.[1])

/**
 * Pauses the product: it runs it first when it is stopped.
 */
const pauseRun = async () => {
  const state = run(page).getByRole('status', { name: 'Run state' })
  if ((await state.textContent()) === 'Stopped') {
    await control(page, 'Run').click()
    await expect(state).toHaveText('Running')
  }
  if ((await state.textContent()) === 'Running') {
    await control(page, 'Pause').click()
  }
  await expect(state).toHaveText('Paused')
}

/**
 * Steps a paused run one tick, and gives the change of the count.
 */
const stepped = async (): Promise<number> => {
  const before = await countOf()
  await control(page, 'Step').click()
  await expect.poll(countOf, { message: 'the count changes' }).not.toBe(before)
  return (await countOf()) - before
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  folders = await foldersOf()
  countOriginal = read(folders.scripts, 'Count.ts')
  viewOriginal = read(folders.views, 'Count.tsx')
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'e2e-code-edit', kind: 'input' }])
  port = link.ports['e2e-code-edit']
  closeLink = () => {
    link.close()
  }
  context = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } })
  page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
})

test.afterAll(async () => {
  closeLink()
  await context.close()
})

test.beforeEach(async () => {
  await restore()
})

test.afterEach(() => {
  expect(errors).toEqual([])
})

test('step 1: the editor shows Count.ts and takes the free height at 1440 by 900', async () => {
  await openCode()
  await expect(fileSelect(page)).toHaveText(COUNT)
  await expect(editor(page, COUNT)).toContainText("'time/advance'")
  await expect(panel(page).locator('.cm-gutters')).toBeVisible()
  await panel(page).locator('.cm-editor').scrollIntoViewIfNeeded()
  const box = await panel(page).locator('.cm-editor').boundingBox()
  const line = await panel(page).locator('.cm-line').first().boundingBox()
  if (box === null || line === null) {
    throw new Error('The editor has no box.')
  }
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(1440)
  expect(box.y + box.height).toBeLessThanOrEqual(900)
  expect(box.height).toBeGreaterThanOrEqual(15 * line.height)
})

test('step 2: a changed number is saved and the product adds 2 at each tick', async () => {
  await openCode()
  await setText(COUNT, countOriginal.replace('count + 1 }', 'count + 2 }'))
  await expect(notSaved(page)).toBeVisible()
  await page.keyboard.press('Control+S')
  await expect(status(page)).toHaveText('Saved.')
  await expect(notSaved(page)).toHaveCount(0)
  await expect.poll(() => read(folders.scripts, 'Count.ts')).toContain('count + 2 }')
  await pauseRun()
  await expect.poll(stepped, { message: 'a step adds 2' }).toBe(2)
})

test('step 3: a changed view file shows on the stage', async () => {
  await openCode()
  await pauseRun()
  await fileSelect(page).click()
  await page.getByRole('option', { name: VIEW, exact: true }).click()
  await expect(editor(page, VIEW)).toBeVisible()
  await setText(VIEW, viewOriginal.replace('Count {count}', 'Total {count}'))
  await saveButton(page).click()
  await expect(status(page)).toHaveText('Saved.')
  await expect.poll(() => read(folders.views, 'Count.tsx')).toContain('Total {count}')
  await expect(page.locator(STAGE)).toContainText('Total ')
})

test('step 4: a type error is saved with a mark and a row', async () => {
  await openCode()
  const lines = countOriginal.split('\n')
  lines[1] = "const n: number = 'a'"
  const text = lines.join('\n')
  await setText(COUNT, text)
  await page.keyboard.press('Control+S')
  await expect(status(page)).toHaveText('Saved. The check found 1 problem.')
  await expect.poll(() => read(folders.scripts, 'Count.ts')).toBe(text)
  await expect(marks(page)).toHaveCount(1)
  await expect(marks(page)).toContainText('const n')
  await expect(problemList(page)).toContainText(
    "Line 2, column 7: TS2322 Type 'string' is not assignable to type 'number'.",
  )
})

test('step 5: a missing closing brace is saved and the workbench stays usable', async () => {
  await openCode()
  const text = countOriginal.replace('} satisfies Handlers', ' satisfies Handlers')
  expect(text).not.toBe(countOriginal)
  await setText(COUNT, text)
  await page.keyboard.press('Control+S')
  await expect(status(page)).toContainText('Saved.')
  await expect.poll(() => read(folders.scripts, 'Count.ts')).toBe(text)
  await expect(marks(page).first()).toBeVisible()
  await backButton(page).click()
  await expect(panel(page)).toHaveCount(0)
})

test('step 6: a close with text that is not saved asks, Cancel keeps the panel, Leave closes it', async () => {
  await openCode()
  await typeKey(COUNT)
  await expect(notSaved(page)).toBeVisible()
  await backButton(page).click()
  await expect(leaveCheck(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(leaveCheck(page)).toHaveCount(0)
  await expect(panel(page)).toBeVisible()
  await expect(notSaved(page)).toBeVisible()
  await backButton(page).click()
  await expect(leaveCheck(page)).toBeVisible()
  await page.getByRole('button', { name: 'Leave', exact: true }).click()
  await expect(panel(page)).toHaveCount(0)
})

test('step 7: a change of the file outside the editor: Load the file, and Keep my text', async () => {
  await openCode()
  const outside = (n: number) => `${countOriginal}// outside ${String(n)}\n`
  await typeKey(COUNT)
  await handEdit(folders.scripts, 'Count.ts', outside(1))
  await expect(panel(page).getByText(`${COUNT} changed outside the editor.`)).toBeVisible()
  await panel(page).getByRole('button', { name: 'Load the file' }).click()
  await expect(editor(page, COUNT)).toContainText('// outside 1')
  await expect(notSaved(page)).toHaveCount(0)
  await expect(panel(page).getByText(/changed outside the editor/)).toHaveCount(0)

  await typeKey(COUNT)
  await handEdit(folders.scripts, 'Count.ts', outside(2))
  await expect(panel(page).getByText(`${COUNT} changed outside the editor.`)).toBeVisible()
  await panel(page).getByRole('button', { name: 'Keep my text' }).click()
  await expect(notSaved(page)).toBeVisible()
  await saveButton(page).click()
  await expect(status(page)).toHaveText('Saved.')
  await expect.poll(() => read(folders.scripts, 'Count.ts')).toBe(` ${outside(1)}`)
})

test('step 8: Undo last wish and a rewind show the text from before', async () => {
  await openCode()
  const before = read(folders.scripts, 'Count.ts')
  const box = dock(page).getByRole('textbox', { name: 'Wish' })
  await box.fill('make the color fill flicker')
  await box.press('Enter')
  await expect(editor(page, COUNT)).toContainText('count + 5')
  await dock(page).getByRole('button', { name: 'Undo last wish' }).click()
  await expect(editor(page, COUNT)).not.toContainText('count + 5')
  await expect.poll(() => read(folders.scripts, 'Count.ts')).toBe(before)
  await expect(notSaved(page)).toHaveCount(0)

  const mark = await port.submit({
    type: 'product/set-field',
    payload: { component: COLOR_COMPONENT, field: COLOR_FIELD, value: '#1d4ed8' },
  })
  if (!mark.ok) {
    throw new Error(`The mark failed: ${JSON.stringify(mark)}`)
  }
  await setText(COUNT, before.replace('count + 1 }', 'count + 3 }'))
  await page.keyboard.press('Control+S')
  await expect(status(page)).toHaveText('Saved.')
  const rewound = await port.submit(hubInputs.rewind((mark as { seq: number }).seq))
  expect(rewound.ok).toBe(true)
  await expect(editor(page, COUNT)).not.toContainText('count + 3')
  await expect(editor(page, COUNT)).toContainText('count + 1')
  await expect.poll(() => read(folders.scripts, 'Count.ts')).toBe(before)
})

test('step 9: with the keyboard only, and no violation of axe', async () => {
  await openCode()
  await panel(page).getByRole('combobox', { name: 'File' }).focus()
  await page.keyboard.press('Tab')
  await expect(editor(page, COUNT)).toBeFocused()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type(' ')
  await page.keyboard.press('Control+S')
  await expect(status(page)).toHaveText('Saved.')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(saveButton(page)).toBeFocused()
  await expect.poll(() => read(folders.scripts, 'Count.ts')).toBe(` ${countOriginal}`)
  await expect(panel(page).getByText('Ctrl+S saves. Esc, then Tab, leaves the editor.')).toBeVisible()
  const results = await new AxeBuilder({ page })
    .include('[aria-label="Component type Counter"] [role="tabpanel"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(results.violations).toEqual([])
})
