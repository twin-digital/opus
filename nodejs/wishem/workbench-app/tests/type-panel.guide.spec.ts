import { expect as baseExpect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { COLOR_TYPE, SPRITE_TYPE } from '@thrashplay/wishem-sample-product'
import { e2eUrl } from './e2e-urls.js'

// Steps 1 to 11 of "The test guide" of the change 878 (the component type panel), and a check at 320 by 720 pixels.
// The server `--type-panel` runs a scripted adapter. The tests use the page for each action and for each result, and
// read the files in the folders of the server. The expected time of each wait is less than 1 second locally. A wait for
// a wish has the limit WISH_MS, and a wait for a code sync has the limit SYNC_MS. Each limit is below the limit of its
// test: steps 1 to 6 have about 85 seconds of limits (300 seconds), steps 7 to 9 about 60 seconds (240 seconds), steps
// 10 and 11 about 20 seconds (120 seconds), and the narrow check 60 seconds.
test.describe.configure({ mode: 'serial' })
const WISH_MS = 15_000
const SYNC_MS = 10_000
test.use({ actionTimeout: WISH_MS, navigationTimeout: WISH_MS })
const expect = baseExpect.configure({ timeout: WISH_MS })

const BASE = e2eUrl('type-panel')
const STORED_SAMPLE = 'Change the color at each tick: blue, red, green, then yellow.'
const HOLD = 'Hold the color.'
const WARM = 'Flicker between warm colors, two times a second.'
const HTML =
  '<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>'

interface Folders {
  model: string
  product: string
  scripts: string
  views: string
}

interface Request {
  text: string
  place: { kind: string; target?: string; componentType?: string }
  tools?: unknown
}

const answerOf = async (): Promise<{ folders: Folders; requests: Request[] }> =>
  (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(SYNC_MS) })).json()) as {
    folders: Folders
    requests: Request[]
  }

/**
 * The count of code syncs that took the path. With `count`, answers when the count is that high.
 */
const syncs = async (path: string, count = 0): Promise<number> =>
  (
    (await (
      await fetch(`${BASE}/__wish-box-syncs?path=${encodeURIComponent(path)}&count=${String(count)}`, {
        signal: AbortSignal.timeout(SYNC_MS),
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

/**
 * The text of a file of the folder.
 */
const read = (folder: string, name: string) => readFileSync(join(folder, name), 'utf8')

/**
 * The text of a file, or `undefined` while the file is not there (the server writes a file after the page shows it).
 */
const readIfThere = (folder: string, name: string): string | undefined =>
  existsSync(join(folder, name)) ? read(folder, name) : undefined

/**
 * Waits until the file exists, then gives its text.
 */
const readWhenThere = async (folder: string, name: string): Promise<string> => {
  await expect.poll(() => readIfThere(folder, name), { message: `the file ${name} exists` }).toBeDefined()
  return read(folder, name)
}

const sidecarOf = (folder: string, name: string) => {
  const text = readIfThere(folder, name)
  return text === undefined ? undefined : (
      (JSON.parse(text) as { wish?: { text: string; by: string }; wishCode?: string })
    )
}

const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const dockBox = (page: Page) => dock(page).getByRole('textbox', { name: 'Wish' })
const undoLast = (page: Page) => dock(page).getByRole('button', { name: 'Undo last wish' })
const turns = (page: Page) => dock(page).getByRole('log', { name: 'Conversation' }).locator('> div')

const panel = (page: Page, label: string) => page.getByRole('region', { name: `Component type ${label}` })
const storedBox = (page: Page, label: string) => panel(page, label).getByRole('textbox', { name: 'Stored wish' })
const makeWish = (page: Page, label: string) => panel(page, label).getByRole('button', { name: 'Make a wish' })
const tab = (page: Page, label: string, name: 'Wish' | 'Code') => panel(page, label).getByRole('tab', { name })
const codeRegion = (page: Page, label: string, path: string) =>
  panel(page, label).getByLabel(`Code of ${path}`, { exact: true })

/**
 * The value cells of the rows `Fields`, `Script`, `Views`, and `Used by`.
 */
const rowOf = (page: Page, label: string, name: string) =>
  panel(page, label)
    .locator('dt', { hasText: new RegExp(`^${name}$`) })
    .locator('xpath=following-sibling::dd[1]')
const scriptRow = (page: Page, label: string) => rowOf(page, label, 'Script')

const entityButton = (page: Page, name: RegExp) =>
  page.getByRole('navigation', { name: 'Entities' }).getByRole('button', { name })
const typeButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const backButton = (page: Page) => page.getByRole('button', { name: 'Back to the product panel' })

const control = (page: Page, name: string) =>
  page
    .getByRole('complementary', { name: 'Run' })
    .getByRole('toolbar', { name: 'Product controls' })
    .getByRole('button', { name, exact: true })

/**
 * Opens the panel of a component type from the inspector of an entity of the product panel.
 */
const openPanel = async (page: Page, entity: RegExp, type: string) => {
  await entityButton(page, entity).click()
  await typeButton(page, type).click()
  await expect(panel(page, type)).toBeVisible()
}

/**
 * Collects the errors of the page.
 */
const watchErrors = (page: Page): string[] => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text())
    }
  })
  return errors
}

test('steps 1 to 6: the stored wish of Color, a hand edit, and the undo', async ({ page }) => {
  test.setTimeout(300_000)
  const errors = watchErrors(page)
  const { folders } = await answerOf()
  const colorFirst = await readWhenThere(folders.scripts, 'Color.ts')
  const sidecarFirst = await readWhenThere(folders.scripts, 'Color.script.json')
  await page.goto('/')

  // Step 1: the panel of Color.
  await openPanel(page, /Counter, Color/, 'Color')
  const color = panel(page, 'Color')
  await expect(color.getByRole('heading', { name: 'Color' })).toBeVisible()
  await expect(rowOf(page, 'Color', 'Fields')).toContainText('color · string')
  await expect(scriptRow(page, 'Color')).toHaveText('scripts/Color.tsFrom wish')
  await expect(rowOf(page, 'Color', 'Secrets')).toHaveText('None')
  await expect(rowOf(page, 'Color', 'Views')).toHaveText('ClearColor · react')
  await expect(rowOf(page, 'Color', 'Used by')).toHaveText('1 entity')
  await expect(tab(page, 'Color', 'Wish')).toHaveAttribute('aria-selected', 'true')
  await expect(storedBox(page, 'Color')).toHaveValue(STORED_SAMPLE)

  // Step 2: Right selects the tab Code.
  await tab(page, 'Color', 'Wish').focus()
  await page.keyboard.press('ArrowRight')
  await expect(tab(page, 'Color', 'Code')).toHaveAttribute('aria-selected', 'true')
  await expect(
    panel(page, 'Color').getByRole('tabpanel', { name: 'Code' }).getByRole('combobox', { name: 'File' }),
  ).toHaveText('scripts/Color.ts')
  await expect(codeRegion(page, 'Color', 'scripts/Color.ts')).toContainText('COLORS')

  // Step 3: an edit sends nothing. Make a wish sends the stored wish.
  await page.keyboard.press('ArrowLeft')
  await expect(tab(page, 'Color', 'Wish')).toHaveAttribute('aria-selected', 'true')
  const requestsBefore = (await answerOf()).requests
  await storedBox(page, 'Color').fill(WARM)
  expect((await answerOf()).requests).toEqual(requestsBefore)
  expect(read(folders.scripts, 'Color.script.json')).toBe(sidecarFirst)
  await makeWish(page, 'Color').click()
  await expect(scriptRow(page, 'Color')).toContainText('From wish')
  await expect.poll(() => sidecarOf(folders.scripts, 'Color.script.json')?.wish).toEqual({ text: WARM, by: 'designer' })
  await expect
    .poll(() => sidecarOf(folders.scripts, 'Color.script.json')?.wishCode)
    .not.toBe((JSON.parse(sidecarFirst) as { wishCode?: string }).wishCode)
  await expect(turns(page).last().locator('li', { hasText: 'flickers between warm colors' })).toContainText('game')
  await tab(page, 'Color', 'Code').click()
  await expect(codeRegion(page, 'Color', 'scripts/Color.ts')).toContainText('WARM')
  await tab(page, 'Color', 'Wish').click()
  await expect(storedBox(page, 'Color')).toHaveValue(WARM)
  const sent = (await answerOf()).requests.at(-1)
  expect(sent).toMatchObject({
    text: WARM,
    place: { kind: 'component-type', target: 'product', componentType: COLOR_TYPE },
  })
  expect(sent).not.toHaveProperty('tools')

  // Step 4: a hand edit gives Hand-written, and the tab Code shows the comment.
  await expect.poll(() => readIfThere(folders.scripts, 'Color.ts')).toContain('WARM')
  await handEdit(folders.scripts, 'Color.ts', `${read(folders.scripts, 'Color.ts')}// hand edit\n`)
  await expect(scriptRow(page, 'Color')).toContainText('Hand-written')
  await tab(page, 'Color', 'Code').click()
  await expect(codeRegion(page, 'Color', 'scripts/Color.ts')).toContainText('// hand edit')
  await tab(page, 'Color', 'Wish').click()

  // Step 5: Make a wish again gives From wish, and the request is the stored wish.
  const count = (await answerOf()).requests.length
  await makeWish(page, 'Color').click()
  await expect.poll(async () => (await answerOf()).requests.length).toBe(count + 1)
  expect((await answerOf()).requests.at(-1)?.text).toBe(WARM)
  await expect(scriptRow(page, 'Color')).toContainText('From wish')

  // Step 6: two undos, and Undo all.
  await undoLast(page).click()
  await expect(scriptRow(page, 'Color')).toContainText('Hand-written')
  await expect(dock(page).getByRole('group', { name: 'Later changes' })).toHaveCount(0)
  await tab(page, 'Color', 'Code').click()
  await expect(codeRegion(page, 'Color', 'scripts/Color.ts')).toContainText('// hand edit')
  await undoLast(page).click()
  const check = dock(page).getByRole('group', { name: 'Later changes' })
  await expect(check.getByText('product: scripts/Color.ts')).toHaveCount(1)
  await dock(page).getByRole('button', { name: 'Undo all' }).click()
  await expect(check).toHaveCount(0)
  await expect.poll(() => readIfThere(folders.scripts, 'Color.ts')).toBe(colorFirst)
  await expect.poll(() => readIfThere(folders.scripts, 'Color.script.json')).toBe(sidecarFirst)
  await tab(page, 'Color', 'Wish').click()
  await expect(storedBox(page, 'Color')).toHaveValue(STORED_SAMPLE)
  await expect(scriptRow(page, 'Color')).toContainText('From wish')

  // Step 3, hold point: a wish that waits shows Stop and Hand-written, also after the panel opens again.
  await storedBox(page, 'Color').fill(HOLD)
  await makeWish(page, 'Color').click()
  await expect(panel(page, 'Color').getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect(scriptRow(page, 'Color')).toContainText('Hand-written')
  await backButton(page).click()
  await openPanel(page, /Counter, Color/, 'Color')
  await expect(panel(page, 'Color').getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect(scriptRow(page, 'Color')).toContainText('Hand-written')
  await panel(page, 'Color').getByRole('button', { name: 'Stop' }).click()
  await expect(makeWish(page, 'Color')).toBeVisible()
  await expect(scriptRow(page, 'Color')).toContainText('Hand-written')

  expect(errors).toEqual([])
})

test('steps 7 to 9: a type with no script, a stored wish of the agent, and one wish at a time', async ({ page }) => {
  test.setTimeout(240_000)
  const errors = watchErrors(page)
  const { folders } = await answerOf()
  await page.goto('/')

  // Step 7: Back closes the panel and the focus is on Color. A wish of a type with no script.
  await openPanel(page, /Counter, Color/, 'Color')
  await backButton(page).click()
  await expect(panel(page, 'Color')).toBeHidden()
  await expect(typeButton(page, 'Color')).toBeFocused()
  await openPanel(page, /^Sprite/, 'Sprite')
  await expect(scriptRow(page, 'Sprite')).toHaveText('No script')
  await tab(page, 'Sprite', 'Code').click()
  // The type has a view and no script: the tab shows the view file, with the select File.
  await expect(panel(page, 'Sprite').getByRole('combobox', { name: 'File' })).toHaveText('views/Sprite.tsx')
  await expect(codeRegion(page, 'Sprite', 'views/Sprite.tsx')).toContainText('const Sprite')
  await tab(page, 'Sprite', 'Wish').click()
  await storedBox(page, 'Sprite').fill('Hold still.')
  await storedBox(page, 'Sprite').press('Enter')
  await expect(scriptRow(page, 'Sprite')).toHaveText('scripts/Sprite.tsFrom wish')
  await expect(storedBox(page, 'Sprite')).toHaveValue('Hold still.')
  await expect
    .poll(() => sidecarOf(folders.scripts, 'Sprite.script.json')?.wish)
    .toEqual({ text: 'Hold still.', by: 'designer' })
  expect((await answerOf()).requests.at(-1)?.place).toMatchObject({
    kind: 'component-type',
    componentType: SPRITE_TYPE,
  })

  // Step 8: a stored wish that the agent wrote.
  await dockBox(page).fill('add a flame')
  await dockBox(page).press('Enter')
  await expect(turns(page).last()).toContainText('A flame is in the product.')
  await expect(storedBox(page, 'Sprite')).toBeEnabled()
  if (await backButton(page).isVisible()) {
    await backButton(page).click()
  }
  await openPanel(page, /^Flame/, 'Flame')
  await expect(panel(page, 'Flame')).toContainText('The agent wrote this wish.')
  await expect(storedBox(page, 'Flame')).toHaveValue('Flicker between orange and red.')
  await expect.poll(() => existsSync(join(folders.scripts, 'Flame.ts'))).toBe(true)

  // Step 9: a wish of the wish box locks the box of the panel.
  await dockBox(page).fill('wait')
  await dockBox(page).press('Enter')
  await expect(dock(page).getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect(storedBox(page, 'Flame')).toBeDisabled()
  await expect(panel(page, 'Flame')).toContainText('A wish runs.')
  await dock(page).getByRole('button', { name: 'Stop' }).click()
  await expect(dockBox(page)).toBeEnabled()
  await expect(storedBox(page, 'Flame')).toBeEnabled()

  expect(errors).toEqual([])
})

test('steps 10 and 11: a stored wish with HTML, and an error of the handler', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = watchErrors(page)
  const { folders } = await answerOf()
  await page.goto('/')

  // Step 10: each character of the stored wish shows as text.
  const sidecar = JSON.parse(await readWhenThere(folders.scripts, 'Color.script.json')) as {
    wish: { text: string; by: string }
  }
  sidecar.wish = { text: HTML, by: 'designer' }
  const before = await syncs('scripts/Color.script.json')
  writeFileSync(join(folders.scripts, 'Color.script.json'), `${JSON.stringify(sidecar, null, 2)}\n`)
  await syncs('scripts/Color.script.json', before + 1)
  await openPanel(page, /Counter, Color/, 'Color')
  await expect(storedBox(page, 'Color')).toHaveValue(HTML)
  const view = panel(page, 'Color')
  await expect(view.locator('img, script, a, strong, em')).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { injected?: unknown }).injected)).toBeUndefined()

  // Step 11: a handler that throws pauses the construct, and the panel shows the error.
  const code = [
    "import type { Handlers } from './Color.script.gen.js'",
    '',
    'export default {',
    "  'time/advance': () => {",
    "    throw new Error('Error: boom')",
    '  },',
    '} satisfies Handlers',
    '',
  ].join('\n')
  await handEdit(folders.scripts, 'Color.ts', code)
  await control(page, 'Run').click()
  await expect(scriptRow(page, 'Color')).toContainText('Error')
  await expect(view.getByText('Script error', { exact: true })).toBeVisible()
  await expect(view).toContainText('The script Color failed at the event time/advance: Error: boom')

  // The errors of the page are the error of the handler only.
  expect(errors.filter((text) => !text.includes('boom'))).toEqual([])
})

test('the panel at 320 by 720 pixels', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/')
  await openPanel(page, /Counter, Color/, 'Color')
  const widths = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
  expect(widths[0]).toBeLessThanOrEqual(widths[1] ?? 0)
  const parts = [
    panel(page, 'Color').getByRole('tablist', { name: 'Component type views' }),
    storedBox(page, 'Color'),
    makeWish(page, 'Color'),
  ]
  for (const part of parts) {
    await part.scrollIntoViewIfNeeded()
    await expect(part).toBeInViewport()
    const box = await part.boundingBox()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? Infinity) + (box?.width ?? Infinity)).toBeLessThanOrEqual(320)
  }
})
