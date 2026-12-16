// Runs the steps 1 to 10 of step 3 of the test guide of the change 1640-go-to-problem on the server `--problem-selection`.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webSocketChannel } from '@thrashplay/wishem-hub'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const root = join(import.meta.dirname, '..')

/**
 * The limits: each wait is 5 seconds (expected about 1 second), and the test is 60 seconds.
 */
const WAIT = 5_000
const TEST_MS = 60_000
test.setTimeout(TEST_MS)
const expect = baseExpect.configure({ timeout: WAIT })

const SAMPLE_ENTITY_SHORT = 'e_99969ed3'
const REMOVED_ENTITY = 'e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const COUNTER_COMPONENT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'

const NO_PLACE = 'This problem has no place on the page.'
const ENTITY_FAULT = 'The entity has a fault.'
const COUNT_ODD = 'The field Count is odd.'
const COLOR_ODD = 'The field Color is odd.'
const RUN_FAULT = 'The handler of Count failed.'
const VIEW_FAULT = 'The view of Count has a fault.'
const UNUSED = 'The type Unused has no use.'
const STATE_FAULT = 'The state has a fault with no thing.'
const REMOVED_FAULT = 'The removed entity has a fault.'

const panel = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ })
const grid = (page: Page) => panel(page).locator('table')
const rows = (page: Page) => grid(page).locator('tbody tr')
const rowOf = (page: Page, text: string) => rows(page).filter({ hasText: text })
const status = (page: Page) => panel(page).getByRole('status')
const entities = (page: Page) => page.getByRole('navigation', { name: 'Entities' })
const entityItem = (page: Page, name: RegExp) => entities(page).getByRole('button', { name })
const typePanel = (page: Page, label: string) => page.getByRole('region', { name: `Component type ${label}` })
const fieldRow = (page: Page, component: string, field: string) => page.locator(`[data-field="${component}:${field}"]`)
const codeOf = (page: Page, path: string) => page.getByLabel(`Code of ${path}`, { exact: true })
const back = (page: Page) => page.getByRole('button', { name: 'Back to the product panel' })

/**
 * Opens the panel of a component type from the inspector of an entity.
 */
const openType = async (page: Page, entity: RegExp, type: string) => {
  await entityItem(page, entity).click()
  await page.getByRole('button', { name: type, exact: true }).click()
  await expect(typePanel(page, type)).toBeVisible()
}

/**
 * The number of a line of the editor: its place among the lines of the editor.
 */
const lineNumberOf = (line: Locator) =>
  line.evaluate((element) => [...(element.parentElement?.children ?? [])].indexOf(element) + 1)

/**
 * The text of the status line, with no folder of the test in it.
 */
const lineOf = async (page: Page, expected: string | RegExp) => {
  await expect(status(page)).toHaveText(expected)
  const text = await panel(page).innerText()
  expect(text).not.toContain(root)
  expect(text).not.toContain(tmpdir())
}

test('steps 1 to 10: a row of the tab Problems goes to its thing', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await page.getByRole('tab', { name: /^Problems/ }).click()
  await expect(rows(page)).toHaveCount(9)
  const problemsTab = page.getByRole('tab', { name: /^Problems/ })
  await expect(problemsTab).toContainText('5 ERRORS', { useInnerText: true })
  await expect(problemsTab).toContainText('4 WARNINGS', { useInnerText: true })
  const counterItem = /Counter, Color/
  const removedItem = /e_1a2b3c4d/

  // Step 1: the marks of the entity and of the tab Code.
  await expect(entityItem(page, counterItem)).toContainText(/error/i)
  await expect(entityItem(page, counterItem)).toContainText('ERROR', { useInnerText: true })
  await expect(entityItem(page, /^Color/)).toContainText('ERROR', { useInnerText: true })
  await expect(entityItem(page, counterItem)).not.toContainText(/warning/i)
  await expect(entityItem(page, counterItem)).toHaveAccessibleName(/error/i)
  await openType(page, counterItem, 'Counter')
  await expect(typePanel(page, 'Counter').getByRole('tab', { name: /Code/ })).toContainText(/error/i)
  await expect(typePanel(page, 'Counter').getByRole('tab', { name: /Code/ })).toContainText('ERROR', {
    useInnerText: true,
  })
  await back(page).click()

  // Step 2: the row of an entity.
  await rowOf(page, ENTITY_FAULT).click()
  await expect(entityItem(page, counterItem)).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('combobox', { name: 'Model' })).toHaveText('Game')
  await expect(page.locator('[data-component]')).toHaveCount(2)
  await lineOf(page, new RegExp(`^Shown in the product panel: Entity ${SAMPLE_ENTITY_SHORT}`))
  await expect(page.locator('[data-problem-mark]')).toHaveCount(0)

  // Step 3: the row of a field, then the row of a field of another component. Only the second shows the mark.
  await rowOf(page, COUNT_ODD).click()
  const count = fieldRow(page, COUNTER_COMPONENT, COUNT_FIELD)
  await expect(count).toHaveAttribute('data-problem-mark', '')
  await expect(count).toBeInViewport()
  await expect(page.locator('[data-problem-mark]')).toHaveCount(1)
  await rowOf(page, COLOR_ODD).click()
  const color = fieldRow(page, COLOR_COMPONENT, COLOR_FIELD)
  await expect(color).toHaveAttribute('data-problem-mark', '')
  await expect(color).toBeInViewport()
  await expect(color).toHaveClass(/outline-warning-text/)
  await expect(count).not.toHaveAttribute('data-problem-mark')
  await expect(page.locator('[data-problem-mark]')).toHaveCount(1)

  // Step 4: a fault of a run with a line goes to the tab Code of the type.
  await rowOf(page, RUN_FAULT).click()
  await expect(typePanel(page, 'Counter')).toBeVisible()
  await expect(typePanel(page, 'Counter').getByRole('tab', { name: /Code/ })).toHaveAttribute('aria-selected', 'true')
  await expect(codeOf(page, 'scripts/Count.ts')).toBeVisible()
  const scriptMark = typePanel(page, 'Counter').locator('.cm-marked-line')
  await expect(scriptMark).toHaveCount(1)
  expect(await lineNumberOf(scriptMark)).toBe(3)
  await expect(scriptMark).toContainText('export default {')
  await expect(scriptMark).toBeInViewport()
  await lineOf(page, `Shown in the component type: Entity ${SAMPLE_ENTITY_SHORT} · Counter`)

  // Step 5: a view file with a line and no thing.
  await rowOf(page, VIEW_FAULT).click()
  await expect(typePanel(page, 'Counter').getByRole('combobox', { name: 'File' })).toHaveText('views/Count.tsx')
  const viewMark = typePanel(page, 'Counter').locator('.cm-marked-line')
  await expect(viewMark).toHaveCount(1)
  expect(await lineNumberOf(viewMark)).toBe(2)
  await expect(viewMark).toBeInViewport()

  // A close of the panel of the type clears the mark of the line.
  await back(page).click()
  await openType(page, counterItem, 'Counter')
  await typePanel(page, 'Counter').getByRole('tab', { name: /Code/ }).click()
  await expect(codeOf(page, 'scripts/Count.ts')).toBeVisible()
  await expect(typePanel(page, 'Counter').locator('.cm-marked-line')).toHaveCount(0)

  // Step 6: a type that no entity uses.
  await rowOf(page, UNUSED).click()
  await expect(typePanel(page, 'Unused')).toBeVisible()
  await expect(typePanel(page, 'Unused')).toContainText('No entity')

  // Step 7: a row with no place, and Copy location.
  await rowOf(page, STATE_FAULT).click()
  await lineOf(page, NO_PLACE)
  await expect(typePanel(page, 'Unused')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Copy location' }).click()
  await lineOf(page, `${NO_PLACE} Copied state.json:3.`)
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(clipboard).toBe('state.json:3')

  // Step 8: a removed entity.
  await back(page).click()
  const link = await openTestLink(await webSocketChannel(new WebSocket(e2eLink('problem-selection'))), [
    { id: 'guide', kind: 'input' },
  ])
  try {
    await expect(entityItem(page, removedItem)).toBeVisible()
    const removed = await link.ports.guide.submit({
      type: 'product/remove-entity',
      payload: { entity: REMOVED_ENTITY },
    })
    expect(removed.ok).toBe(true)
  } finally {
    link.close()
  }
  await expect(entityItem(page, removedItem)).toHaveCount(0)
  await rowOf(page, REMOVED_FAULT).click()
  await lineOf(page, 'Entity e_1a2b3c4d is not on the page now.')
  await expect(page.getByRole('alert')).toHaveCount(0)

  // Step 9: the keyboard only.
  await page.getByRole('tab', { name: /^Problems/ }).focus()
  const onRow = () => page.evaluate(() => document.activeElement?.closest('tbody tr') != null)
  // The Tab passes the filter bar and the 5 sort buttons of the header before it reaches a row.
  for (let press = 0; press < 30 && !(await onRow()); press += 1) {
    await page.keyboard.press('Tab')
  }
  expect(await onRow()).toBe(true)
  await expect(rowOf(page, REMOVED_FAULT)).toBeFocused()
  await expect(rowOf(page, REMOVED_FAULT)).toHaveAttribute('aria-selected', 'true')
  const index = await rows(page).evaluateAll(
    (list, text) => list.findIndex((row) => row.textContent.includes(text)),
    COUNT_ODD,
  )
  expect(index).toBeGreaterThanOrEqual(0)
  await page.keyboard.press('Home')
  for (let down = 0; down < index; down += 1) {
    await page.keyboard.press('ArrowDown')
  }
  await expect(rowOf(page, COUNT_ODD)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(rowOf(page, COUNT_ODD)).toHaveAttribute('aria-selected', 'true')
  await expect(rowOf(page, COUNT_ODD)).toBeFocused()
  await expect(entityItem(page, counterItem)).toHaveAttribute('aria-current', 'true')
  await expect(fieldRow(page, COUNTER_COMPONENT, COUNT_FIELD)).toHaveAttribute('data-problem-mark', '')
  await page.keyboard.press('Tab')
  await expect(panel(page).getByRole('button', { name: 'Copy location' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(panel(page).locator(':focus')).toHaveCount(0)

  // Step 10: the rows leave, and the marks and the line leave.
  const cleared = await fetch(`${e2eUrl('problem-selection')}/__problem-selection-clear`, {
    signal: AbortSignal.timeout(WAIT),
  })
  expect(cleared.status).toBe(200)
  expect(await cleared.text()).toBe('{}')
  await expect(rows(page)).toHaveCount(0)
  await expect(status(page)).toHaveCount(0)
  await expect(entityItem(page, counterItem)).not.toContainText(/error|warning/i)
  await openType(page, counterItem, 'Counter')
  await expect(typePanel(page, 'Counter').getByRole('tab', { name: /Code/ })).not.toContainText(/error|warning/i)
  expect(errors).toEqual([])
})
