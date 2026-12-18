import AxeBuilder from '@axe-core/playwright'
import {
  expect as baseExpect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { hubInputs, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

/**
 * Steps 0 to 10 of "The test guide" of the changes 1667-new-script-and-view and 1673-stage-next-step.
 * The server `--new-code` runs the product of `tests/fixtures/new-code/model` with no script and no view. The tests use
 * the page for each action and for each result, and read the code folders of the product on the disk.
 * One page serves the tests, because each step starts from the result of the step before.
 * The expected time of a wait is under 2 seconds. Each wait has the limit WAIT_MS (10 seconds), and each load, reload,
 * and run has the limit READY_MS (30 seconds). Each test has at most 6 waits that take the limit, and its limit is 90 seconds.
 * Step 0 has its own limit (240 seconds): its waits add up to 200 seconds.
 */
test.describe.configure({ mode: 'serial' })
test.setTimeout(90_000)
const WAIT_MS = 10_000
const READY_MS = 30_000
const expect = baseExpect.configure({ timeout: WAIT_MS })
test.use({ actionTimeout: WAIT_MS, navigationTimeout: READY_MS })

const NO_VIEWS_MESSAGE =
  'The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.'
const BASE = e2eUrl('new-code')
const LINK = e2eLink('new-code')
const STAGE = 'section[aria-label="Stage"]'
const PLAYER_SCRIPT = 'scripts/Player.ts'
const PLAYER_VIEW = 'views/Player.tsx'
const FIRST_COMPONENT = 'c_00000001-0000-4000-8000-000000000001'
const X_FIELD = 'fld_00000011-0000-4000-8000-000000000011'
const SCORE_FIELD = 'fld_00000012-0000-4000-8000-000000000012'

interface Folders {
  model: string
  product: string
  scripts: string
  views: string
}

interface Sidecar {
  componentType: string
  kind?: string
  props: Record<string, string>
}

const foldersOf = async (): Promise<Folders> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: Folders
    }
  ).folders

const names = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder).sort() : [])
const read = (folder: string, name: string) => readFileSync(join(folder, name), 'utf8')

/**
 * The sidecar of the folder, or `undefined` while the file is missing or half-written.
 */
const sidecar = (folder: string, name: string): Sidecar | undefined => {
  try {
    return JSON.parse(read(folder, name)) as Sidecar
  } catch {
    return undefined
  }
}

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const panel = (page: Page, label: string) => page.getByRole('region', { name: `Component type ${label}` })
const codeTab = (page: Page, label: string) => panel(page, label).getByRole('tab', { name: 'Code' })
const typeButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const backButton = (page: Page) => page.getByRole('button', { name: 'Back to the product panel' })
const fileSelect = (page: Page, label: string) => panel(page, label).getByRole('combobox', { name: 'File' })
const editor = (page: Page, label: string, path: string) =>
  panel(page, label).getByRole('textbox', { name: `Code of ${path}`, exact: true })
const newButton = (page: Page, label: string, kind: 'script' | 'view') =>
  panel(page, label).getByRole('button', { name: `New ${kind}`, exact: true })
const madeLine = (page: Page, label: string) => panel(page, label).locator('[data-new-status]')
const codeStatus = (page: Page, label: string) => panel(page, label).locator('[data-code-status]')
const addToMap = (page: Page, label: string) =>
  panel(page, label).getByRole('button', { name: 'Add to the prop map', exact: true })
const undoButton = (page: Page) => page.getByRole('button', { name: 'Undo: new views/Player.tsx', exact: true })
const leaveCheck = (page: Page) => page.getByText('Leave with text that is not saved?')

let folders: Folders
let context: BrowserContext
let page: Page
let closeLink: () => void
let port: Port
let markSeq = 0
const errors: string[] = []

/**
 * Marks the document, so that a poll can see that the page loaded again.
 */
const markPage = () =>
  page.evaluate(() => {
    ;(window as unknown as { __newCodeMark?: boolean }).__newCodeMark = true
  })

/**
 * Runs `act`, and waits until the page has loaded again and the panel shows.
 */
const reloaded = async (act: () => Promise<void>, label: string) => {
  await markPage()
  await act()
  await expect
    .poll(
      () =>
        page
          .evaluate(() => (window as unknown as { __newCodeMark?: boolean }).__newCodeMark === true)
          .catch(() => true),
      { timeout: READY_MS, message: 'the page loads again' },
    )
    .toBe(false)
  await expect(panel(page, label)).toBeVisible({ timeout: READY_MS })
}

/**
 * Opens the panel of the type from the first entity that has it.
 */
const openType = async (label: string) => {
  const entity = label === 'Health-bar' ? 1 : 0
  await page
    .getByRole('navigation', { name: 'Entities' })
    .getByRole('button', { name: /^Player/ })
    .nth(entity)
    .click()
  await typeButton(page, label).first().click()
  await expect(panel(page, label)).toBeVisible()
}

/**
 * Opens the panel of the type from the lists, with the tab `Code`.
 */
const openCode = async (label: string) => {
  if ((await backButton(page).count()) > 0) {
    await backButton(page).click()
    await expect(backButton(page)).toHaveCount(0)
  }
  await openType(label)
  await codeTab(page, label).click()
}

/**
 * Replaces the text of the editor with `text`.
 */
const setText = async (label: string, path: string, text: string) => {
  await editor(page, label, path).click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(text)
}

/**
 * Selects `path` in the select `File`.
 */
const selectFile = async (label: string, path: string) => {
  await fileSelect(page, label).click()
  await page.getByRole('option', { name: path, exact: true }).click()
  await expect(fileSelect(page, label)).toHaveText(path)
}

const stageText = async (): Promise<string> => (await page.locator(STAGE).textContent()) ?? ''

/**
 * Fills the form `Add field` of the panel `Player` with a number field.
 */
const addNumberField = async (label: string) => {
  const area = panel(page, 'Player')
  await area.getByRole('button', { name: 'Add field', exact: true }).click()
  await area.getByRole('textbox', { name: 'Label', exact: true }).fill(label)
  await area.getByRole('combobox', { name: 'Type', exact: true }).click()
  await page.getByRole('option', { name: 'number', exact: true }).click()
  await area.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(area.getByText(`${label} · number`, { exact: true })).toBeVisible()
}

const focused = (locator: Locator) => expect(locator).toBeFocused()

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  folders = await foldersOf()
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'e2e-new-code', kind: 'input' }])
  port = link.ports['e2e-new-code']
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

test.afterEach(() => {
  expect(errors).toEqual([])
})

test('step 0: the stage goes to New view of Player', async () => {
  // Waits: 3 x READY_MS (load, Running, stage text) + 11 x WAIT_MS = 200 s.
  test.setTimeout(240_000)
  await page.goto('/')
  await page
    .getByRole('navigation', { name: 'Entities' })
    .getByRole('button', { name: /^Player/ })
    .first()
    .click()
  await control(page, 'Run').click()
  await expect(run(page).getByRole('status', { name: 'Run state' })).toHaveText('Running', { timeout: READY_MS })
  await expect(page.locator(STAGE)).toContainText(NO_VIEWS_MESSAGE, { timeout: READY_MS })
  const goTo = page.locator(STAGE).getByRole('button', { name: 'Go to New view of Player', exact: true })
  await expect(goTo).toBeVisible()
  await goTo.click()
  await expect(panel(page, 'Player')).toBeVisible()
  await expect(codeTab(page, 'Player')).toHaveAttribute('aria-selected', 'true')
  await focused(newButton(page, 'Player', 'view'))

  await control(page, 'Stop').click()
  await expect(page.locator(STAGE)).toContainText('Stopped. Press Run to start the product.')
  await backButton(page).click()
  await expect(backButton(page)).toHaveCount(0)
})

test('step 1: the tab Code of Player has no script and no view, and the two controls', async () => {
  await page.goto('/')
  await openType('Player')
  await codeTab(page, 'Player').click()
  await expect(panel(page, 'Player').getByText('This type has no script and no view.')).toBeVisible()
  await expect(
    panel(page, 'Player').getByText('Select New script or New view to make one, or make a wish in the tab Wish.'),
  ).toBeVisible()
  await expect(newButton(page, 'Player', 'script')).toBeVisible()
  await expect(newButton(page, 'Player', 'view')).toBeVisible()
  expect(names(folders.scripts)).toEqual([])
  expect(names(folders.views)).toEqual([])
})

test('step 2: New script makes the script and the sidecar, and opens the code', async () => {
  await newButton(page, 'Player', 'script').click()
  await expect(madeLine(page, 'Player')).toHaveText('Made scripts/Player.ts.')
  await expect.poll(() => names(folders.scripts)).toEqual(['Player.script.json', 'Player.ts'])
  await expect
    .poll(() => sidecar(folders.scripts, 'Player.script.json'))
    .toEqual({
      componentType: 'ct_00000001-0000-4000-8000-000000000001',
      props: { x: X_FIELD, score: SCORE_FIELD },
    })
  await expect(fileSelect(page, 'Player')).toHaveText(PLAYER_SCRIPT)
  await expect(editor(page, 'Player', PLAYER_SCRIPT)).toContainText("from './Player.script.gen.js'")
  await focused(editor(page, 'Player', PLAYER_SCRIPT))
  await expect(newButton(page, 'Player', 'script')).toHaveCount(0)
  await expect(newButton(page, 'Player', 'view')).toBeVisible()
})

test('step 3: Ctrl+S saves with no problem, and a draft stops New view', async () => {
  await editor(page, 'Player', PLAYER_SCRIPT).click()
  await page.keyboard.press('Control+S')
  await expect(codeStatus(page, 'Player')).toHaveText('Saved.')

  await page.keyboard.press('Control+Home')
  await page.keyboard.type(' ')
  await newButton(page, 'Player', 'view').click()
  await expect(madeLine(page, 'Player')).toHaveText('Not made. Save each file first: a new view reloads the page.')
  expect(names(folders.views)).toEqual([])

  await editor(page, 'Player', PLAYER_SCRIPT).click()
  await page.keyboard.press('Control+S')
  await expect(codeStatus(page, 'Player')).toHaveText('Saved.')
  await expect.poll(() => read(folders.scripts, 'Player.ts')).toMatch(/^ import type/)
})

test('step 4: New view makes the view, and the page keeps the panel through the reload', async () => {
  await reloaded(() => newButton(page, 'Player', 'view').click(), 'Player')
  await expect(codeTab(page, 'Player')).toHaveAttribute('aria-selected', 'true')
  await expect(fileSelect(page, 'Player')).toHaveText(PLAYER_VIEW)
  await expect(madeLine(page, 'Player')).toHaveText('Made views/Player.tsx.')
  await focused(editor(page, 'Player', PLAYER_VIEW))
  expect(names(folders.views)).toEqual(['Player.tsx', 'Player.view.json'])
  expect(sidecar(folders.views, 'Player.view.json')).toEqual({
    kind: 'react',
    componentType: 'ct_00000001-0000-4000-8000-000000000001',
    props: { x: X_FIELD, score: SCORE_FIELD },
  })
})

test('step 5: Undo: new views/Player.tsx removes the view, and New view makes it again', async () => {
  await reloaded(() => undoButton(page).click(), 'Player')
  await expect.poll(() => names(folders.views)).toEqual([])
  expect(names(folders.scripts)).toEqual(['Player.script.json', 'Player.ts'])
  await expect(newButton(page, 'Player', 'view')).toBeVisible()
  await expect(fileSelect(page, 'Player')).not.toHaveText(PLAYER_VIEW)
  await expect(fileSelect(page, 'Player')).toHaveText(PLAYER_SCRIPT)

  await reloaded(() => newButton(page, 'Player', 'view').click(), 'Player')
  await expect(fileSelect(page, 'Player')).toHaveText(PLAYER_VIEW)
  await expect(madeLine(page, 'Player')).toHaveText('Made views/Player.tsx.')
  await focused(editor(page, 'Player', PLAYER_VIEW))
  expect(names(folders.views)).toEqual(['Player.tsx', 'Player.view.json'])
})

test('step 6: Run shows the view of each Player entity, and the script is Hand-written', async () => {
  await backButton(page).click()
  await control(page, 'Run').click()
  await expect(run(page).getByRole('status', { name: 'Run state' })).toHaveText('Running', { timeout: READY_MS })
  await expect.poll(stageText, { timeout: READY_MS }).toMatch(/Player\s*x: 10\s*score: 3\s*Player\s*x: 20\s*score: 4/)
  await openType('Player')
  await expect(
    panel(page, 'Player')
      .locator('dt', { hasText: /^Script$/ })
      .locator('xpath=following-sibling::dd[1]'),
  ).toContainText('Hand-written')
  await expect(page.locator('[data-shown-error]')).toHaveCount(0)
})

test('step 7: Add to the prop map adds lives to the view, and the view reads it', async () => {
  await addNumberField('lives')
  await codeTab(page, 'Player').click()
  await selectFile('Player', PLAYER_VIEW)
  await expect(
    panel(page, 'Player').getByText('The prop map of views/Player.view.json has no prop for lives.'),
  ).toBeVisible()
  await reloaded(() => addToMap(page, 'Player').click(), 'Player')
  await expect(madeLine(page, 'Player')).toHaveText('Added to the prop map: lives.')
  await expect(addToMap(page, 'Player')).toHaveCount(0)
  await expect
    .poll(() => sidecar(folders.views, 'Player.view.json')?.props)
    .toMatchObject({ x: X_FIELD, score: SCORE_FIELD, lives: expect.stringMatching(/^fld_/) })

  const text = read(folders.views, 'Player.tsx')
  await setText('Player', PLAYER_VIEW, text.replace('  </div>', "    <p>{String(props.lives ?? '')}</p>\n  </div>"))
  await page.keyboard.press('Control+S')
  await expect(codeStatus(page, 'Player')).toHaveText('Saved.')
  await expect.poll(() => read(folders.views, 'Player.tsx')).toContain('props.lives')
})

test('step 8: a label with a used name asks for a name', async () => {
  // The mark before the two scripts: step 9 rewinds to it.
  const mark = await port.submit({
    type: 'product/set-field',
    payload: { component: FIRST_COMPONENT, field: X_FIELD, value: 11 },
  })
  if (!mark.ok) {
    throw new Error(`The mark failed: ${JSON.stringify(mark)}`)
  }
  markSeq = (mark as { seq: number }).seq
  await openCode('Health bar')
  await newButton(page, 'Health bar', 'script').click()
  await expect(madeLine(page, 'Health bar')).toHaveText('Made scripts/HealthBar.ts.')
  await expect.poll(() => names(folders.scripts)).toContain('HealthBar.ts')

  await openCode('Health-bar')
  await newButton(page, 'Health-bar', 'script').click()
  const area = panel(page, 'Health-bar')
  await expect(area.getByText('The name HealthBar is in use in the scripts folder.')).toBeVisible()
  await focused(area.getByRole('textbox', { name: 'Name', exact: true }))
  await area.getByRole('textbox', { name: 'Name', exact: true }).fill('HealthBar2')
  await area.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(madeLine(page, 'Health-bar')).toHaveText('Made scripts/HealthBar2.ts.')
  await expect(fileSelect(page, 'Health-bar')).toHaveText('scripts/HealthBar2.ts')
  await expect
    .poll(() => names(folders.scripts))
    .toEqual([
      'HealthBar.script.json',
      'HealthBar.ts',
      'HealthBar2.script.json',
      'HealthBar2.ts',
      'Player.script.json',
      'Player.ts',
    ])
})

test('step 9: a rewind removes the two scripts, and a close asks for no check', async () => {
  await editor(page, 'Health-bar', 'scripts/HealthBar2.ts').click()
  await page.keyboard.type(' ')
  const rewound = await port.submit(hubInputs.rewind(markSeq))
  expect(rewound.ok).toBe(true)
  await expect.poll(() => names(folders.scripts)).toEqual(['Player.script.json', 'Player.ts'])
  await expect(panel(page, 'Health-bar').getByText('This type has no script and no view.')).toBeVisible()
  await backButton(page).click()
  await expect(panel(page, 'Health-bar')).toHaveCount(0)
  await expect(leaveCheck(page)).toHaveCount(0)
})

test('step 10: with the keyboard only, the tab Code adds the prop and has no violation of axe', async () => {
  await openCode('Player')
  await selectFile('Player', PLAYER_SCRIPT)
  await expect(
    panel(page, 'Player').getByText('The prop map of scripts/Player.script.json has no prop for lives.'),
  ).toBeVisible()
  await codeTab(page, 'Player').focus()
  await page.keyboard.press('Tab')
  await focused(panel(page, 'Player').getByRole('tabpanel'))
  await page.keyboard.press('Tab')
  await focused(addToMap(page, 'Player'))
  await page.keyboard.press('Tab')
  await focused(fileSelect(page, 'Player'))
  await page.keyboard.press('Tab')
  await focused(editor(page, 'Player', PLAYER_SCRIPT))
  await addToMap(page, 'Player').focus()
  await page.keyboard.press('Enter')
  await expect(madeLine(page, 'Player')).toHaveText('Added to the prop map: lives.')
  await expect.poll(() => sidecar(folders.scripts, 'Player.script.json')?.props).toHaveProperty('lives')
  const results = await new AxeBuilder({ page })
    .include('[aria-label="Component type Player"] [role="tabpanel"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(results.violations).toEqual([])
})
