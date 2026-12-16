import { expect as baseExpect, test, type Page } from '@playwright/test'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { surviveReload } from './survive-reload.js'
import { e2eUrl } from './e2e-urls.js'

// Steps 1 to 7 and 9 of "The test guide" of the change 877 (the wish box), and the dock height at 1280 by 720 pixels.
// The server `--wish-box` runs a scripted adapter. The tests use the page for each action and for each result, and read
// the files in the folders of the server. The expected time of each wait is less than 1 second locally. Each wait has
// its own limit of WAIT_MS (20 seconds, at least 18 times the local time). The guide test has about 70 waits, and its
// limit is 1500 seconds. The test of the dock height has about 70 waits (the 30 syncs run in parallel), and its limit is
// 1500 seconds.
test.describe.configure({ mode: 'serial' })
const WAIT_MS = 20_000
test.setTimeout(1_500_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const BASE = e2eUrl('wish-box')
const STAGE = 'section[aria-label="Stage"]'
const COLOR_FIRST = '#1d4ed8'
const COLOR_FLICKER = '#ff00aa'
// The part of the reply with HTML that shows as text. The mark `**bold**` of the reply shows as strong text.
const SHOWN = '<img src=x onerror="window.injected=1"><script>window.injected=2</script>'

interface Folders {
  model: string
  product: string
  scripts: string
  views: string
}

interface Request {
  text: string
  place: { kind: string }
  selection: string[]
  turns: { wish: string; reply: string }[]
  tools?: unknown
}

const answerOf = async (): Promise<{ folders: Folders; requests: Request[] }> =>
  (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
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
const box = (page: Page) => dock(page).getByRole('textbox', { name: 'Wish' })
const undoLast = (page: Page) => dock(page).getByRole('button', { name: 'Undo last wish' })
const turns = (page: Page) => dock(page).getByRole('log', { name: 'Conversation' }).locator('> div')
const lastTurn = (page: Page) => turns(page).last()

/**
 * Types a wish and presses Enter.
 */
const send = async (page: Page, text: string) => {
  await box(page).fill(text)
  await box(page).press('Enter')
}

/**
 * The text of a file of the folder.
 */
const read = (folder: string, name: string) => readFileSync(join(folder, name), 'utf8')

const stageColor = (page: Page) => page.locator(`${STAGE} [role="img"]`)

const control = (page: Page, name: string) =>
  page
    .getByRole('complementary', { name: 'Run' })
    .getByRole('toolbar', { name: 'Product controls' })
    .getByRole('button', { name, exact: true })

const status = (page: Page) =>
  page.getByRole('complementary', { name: 'Run' }).getByRole('status', { name: 'Run state' })

/**
 * Presses Run, and then Pause: the stage draws the views of the state.
 */
const runAndPause = async (page: Page) => {
  await control(page, 'Run').click()
  await expect(status(page)).toHaveText('Running')
  await control(page, 'Pause').click()
  await expect(status(page)).toHaveText('Paused')
}

test('steps 1 to 7 and 9: the wish box through the page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text())
    }
  })
  const { folders } = await answerOf()
  const countFirst = read(folders.scripts, 'Count.ts')
  await page.goto('/')

  // Step 1: the empty dock.
  await expect(dock(page)).toBeVisible()
  await expect(dock(page).getByText('No wishes yet. Type a wish below.')).toBeVisible()
  await expect(box(page)).toHaveValue('')
  await expect(undoLast(page)).toBeDisabled()

  // Step 2: a wish with the selected entity. The run starts and pauses first, so that the stage draws the state.
  await runAndPause(page)
  const colorBefore = (await stageColor(page).getAttribute('aria-label')) ?? ''
  expect(colorBefore).toMatch(/^Color #/)
  expect(colorBefore).not.toBe(`Color ${COLOR_FLICKER}`)
  await page.getByRole('button', { name: /^Counter, Color/ }).click()
  await send(page, 'make the color fill flicker')
  await expect(lastTurn(page)).toContainText('The color fill flickers.')
  await expect(
    lastTurn(page).locator('li', { hasText: 'The script Color picks a warm color two times a second.' }),
  ).toContainText('game')
  await expect(lastTurn(page)).toContainText('Assumptions')
  await expect(lastTurn(page)).toContainText('Two times a second.')
  await expect(stageColor(page)).toHaveAttribute('aria-label', `Color ${COLOR_FLICKER}`)
  const first = (await answerOf()).requests.at(-1)
  expect(first).toMatchObject({
    text: 'make the color fill flicker',
    place: { kind: 'wish-box' },
    selection: [`product:${SAMPLE_ENTITY}`],
    turns: [],
  })
  expect(first).not.toHaveProperty('tools')
  await expect(undoLast(page)).toBeEnabled()
  const countFlicker = read(folders.scripts, 'Count.ts')
  expect(countFlicker).toContain('count + 5')
  expect(countFlicker).not.toBe(countFirst)

  // Step 3: a wish that waits, and Stop.
  await send(page, 'wait')
  await expect(lastTurn(page).getByRole('list', { name: 'Tool calls' })).toHaveText('writeScript')
  await expect(dock(page).getByRole('button', { name: 'Stop' })).toBeVisible()
  const second = (await answerOf()).requests.at(-1)
  expect(second?.turns).toHaveLength(1)
  expect(second?.turns[0]?.wish).toBe('make the color fill flicker')
  expect(second?.turns[0]?.reply).toContain('[game]')
  await dock(page).getByRole('button', { name: 'Stop' }).click()
  await expect(lastTurn(page)).toContainText('Stopped')
  await expect(lastTurn(page)).toContainText('1 change stays. Undo removes it.')
  await expect(box(page)).toBeEnabled()
  expect(read(folders.scripts, 'Count.ts')).toContain('count + 10')

  // Step 4: two undos.
  await undoLast(page).click()
  await expect(lastTurn(page)).toContainText('Undone')
  await expect.poll(() => read(folders.scripts, 'Count.ts'), { timeout: WAIT_MS }).toBe(countFlicker)
  await undoLast(page).click()
  await expect(turns(page).first()).toContainText('Undone')
  await expect.poll(() => read(folders.scripts, 'Count.ts'), { timeout: WAIT_MS }).toBe(countFirst)
  await expect(stageColor(page)).toHaveAttribute('aria-label', `Color ${COLOR_FIRST}`)
  expect(existsSync(join(folders.scripts, 'Hold.ts'))).toBe(false)
  await expect(turns(page)).toHaveCount(2)
  await expect(turns(page).last()).toContainText('Undone')

  // Step 5: hand edits after a wish, the undo check, and Undo all.
  await send(page, 'make the color fill flicker')
  await expect(turns(page).last()).toContainText('The color fill flickers.')
  await expect(undoLast(page)).toBeEnabled()
  await handEdit(folders.scripts, 'Count.ts', '// hand edit 1\n')
  await undoLast(page).click()
  const check = dock(page).getByRole('group', { name: 'Later changes' })
  await expect(dock(page).getByText('The undo also removes later changes')).toBeVisible()
  await expect(check.getByText('product: scripts/Count.ts')).toHaveCount(1)
  await expect(check).toContainText('A copy of each code file stays in .wishem/replaced/.')
  expect(read(folders.scripts, 'Count.ts')).toBe('// hand edit 1\n')
  await handEdit(folders.scripts, 'Count.ts', '// hand edit 2\n')
  await dock(page).getByRole('button', { name: 'Undo all' }).click()
  await expect(dock(page).getByRole('button', { name: 'Undo all' })).toBeEnabled()
  await expect(dock(page).getByText('The undo also removes later changes')).toBeVisible()
  await expect(check.getByText('product: scripts/Count.ts')).toHaveCount(1)
  expect(read(folders.scripts, 'Count.ts')).toBe('// hand edit 2\n')
  await dock(page).getByRole('button', { name: 'Undo all' }).click()
  await expect(dock(page).getByText('The undo also removes later changes')).toHaveCount(0)
  await expect(box(page)).toBeFocused()
  await expect(lastTurn(page)).toContainText('Undone')
  await expect.poll(() => read(folders.scripts, 'Count.ts'), { timeout: WAIT_MS }).toBe(countFirst)
  const replaced = join(folders.product, '.wishem', 'replaced')
  // The folder shows before its files do, so the poll reads the copies.
  const handCopies = () =>
    existsSync(replaced) ?
      readdirSync(replaced, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'))
        .filter((text) => text.startsWith('// hand edit'))
    : []
  // Of the hand edits, the copies hold edit 2 only: the person overwrote edit 1.
  await expect.poll(handCopies, { timeout: WAIT_MS }).toEqual(['// hand edit 2\n'])

  // Step 6: a reply with HTML shows the HTML as text and the Markdown as formatted text.
  const images = await page.locator('img').count()
  const links = await page.locator('a').count()
  await send(page, 'show html')
  await expect(lastTurn(page)).toContainText(SHOWN)
  expect(await lastTurn(page).textContent()).toContain(SHOWN)
  expect(await lastTurn(page).textContent()).toContain('<a href="https://example.com">link</a>')
  await expect(dock(page).locator('img, script, a, b')).toHaveCount(0)
  await expect(lastTurn(page).locator('strong').first()).toHaveText('bold')
  const tags = await lastTurn(page).evaluate((element) =>
    [...element.querySelectorAll('*')].map((node) => node.tagName),
  )
  expect(tags.filter((tag) => !['DIV', 'SPAN', 'P', 'UL', 'LI', 'STRONG'].includes(tag))).toEqual([])
  expect(await page.evaluate(() => (window as unknown as { injected?: unknown }).injected)).toBeUndefined()
  expect(await page.locator('img').count()).toBe(images)
  expect(await page.locator('a').count()).toBe(links)

  // Step 7: no tags.
  await send(page, 'no tags')
  await expect(lastTurn(page)).toContainText('Done.')
  await expect(lastTurn(page)).toContainText('The agent did not tag its changes.')

  // Step 9: the scripted calls of the ring, and the undo.
  const assets = join(folders.product, 'assets')
  const count = await turns(page).count()
  await send(page, 'make me an iron ring sprite')
  await expect(lastTurn(page)).toContainText('The iron ring sprite is on the stage.')
  await expect(lastTurn(page).getByText('game', { exact: true })).toBeVisible()
  await expect.poll(() => existsSync(assets) && readdirSync(assets).length, { timeout: WAIT_MS }).toBeGreaterThan(0)
  const ring = page.locator(`${STAGE} img`)
  await expect(ring).toBeVisible()
  await expect.poll(() => surviveReload(() => ring.evaluate((image: HTMLImageElement) => image.naturalWidth))).toBe(64)
  await send(page, 'show html')
  await expect(lastTurn(page)).toContainText(SHOWN)
  await undoLast(page).click()
  await expect(turns(page).nth(-2)).toContainText('Undone')
  await expect(turns(page)).toHaveCount(count + 2)
  await expect(lastTurn(page)).toContainText(SHOWN)
  await expect(lastTurn(page)).not.toContainText('Undone')
  await expect.poll(() => !existsSync(assets) || readdirSync(assets).length === 0, { timeout: WAIT_MS }).toBe(true)
  await expect(ring).toHaveCount(0)

  expect(errors).toEqual([])
})

test('a long conversation and an undo check of 30 items at 1280 by 720', async ({ page }) => {
  const { folders } = await answerOf()
  await page.goto('/')
  await expect(dock(page)).toBeVisible()
  expect(page.viewportSize()).toEqual({ width: 1280, height: 720 })

  // The conversation holds more turns than fit, and the last wish with changes is the flicker.
  for (let turn = 1; turn <= 4; turn += 1) {
    const before = await turns(page).count()
    await send(page, 'show html')
    await expect(turns(page)).toHaveCount(before + 1)
    await expect(lastTurn(page)).toContainText(SHOWN)
  }
  const before = await turns(page).count()
  await send(page, 'make the color fill flicker')
  await expect(turns(page)).toHaveCount(before + 1)
  await expect(lastTurn(page)).toContainText('The color fill flickers.')
  const log = dock(page).getByRole('log', { name: 'Conversation' })
  const overflow = await log.evaluate((element) => [element.scrollHeight, element.clientHeight])
  expect(overflow[0]).toBeGreaterThan(overflow[1] ?? 0)

  // 30 later changes: one hand-made code file each.
  const names = Array.from({ length: 30 }, (_, index) => `Pad${String(index + 1).padStart(2, '0')}.ts`)
  for (const name of names) {
    writeFileSync(join(folders.scripts, name), `// hand file ${name}\n`)
  }
  await Promise.all(names.map((name) => syncs(`scripts/${name}`, 1)))
  await expect(undoLast(page)).toBeEnabled()
  await undoLast(page).click()

  const group = dock(page).getByRole('group', { name: 'Later changes' })
  const title = dock(page).getByText('The undo also removes later changes')
  const cancel = dock(page).getByRole('button', { name: 'Cancel' })
  const undoAll = dock(page).getByRole('button', { name: 'Undo all' })
  await expect(title).toBeVisible()
  await expect(group.getByRole('listitem').filter({ hasText: 'product: scripts/Pad' })).toHaveCount(30)

  // The region is at most 360 pixels high. The check shows its title and buttons in full inside the region.
  const region = await dock(page).boundingBox()
  expect(region?.height).toBeLessThanOrEqual(360)
  for (const part of [title, cancel, undoAll]) {
    await expect(part).toBeInViewport({ ratio: 1 })
    const inner = await part.boundingBox()
    expect(inner?.y).toBeGreaterThanOrEqual(region?.y ?? Infinity)
    expect((inner?.y ?? Infinity) + (inner?.height ?? Infinity)).toBeLessThanOrEqual(
      (region?.y ?? 0) + (region?.height ?? 0),
    )
  }
  // The list scrolls, and the conversation is hidden.
  const scroll = await group.evaluate((element) => {
    element.scrollTop = element.scrollHeight
    return { scrollable: element.scrollHeight > element.clientHeight, top: element.scrollTop }
  })
  expect(scroll.scrollable).toBe(true)
  expect(scroll.top).toBeGreaterThan(0)
  await expect(log).toBeHidden()
  // The product panel and the stage stay in the viewport.
  await expect(page.getByRole('navigation', { name: 'Entities' })).toBeInViewport()
  await expect(page.locator(STAGE)).toBeInViewport()

  // The tab order with the check open.
  await undoLast(page).focus()
  const focused = () =>
    page.evaluate(() => {
      const element = document.activeElement
      return element?.getAttribute('aria-label') ?? element?.textContent.trim() ?? ''
    })
  const order: string[] = [await focused()]
  for (let tab = 0; tab < 4; tab += 1) {
    await page.keyboard.press('Tab')
    order.push(await focused())
  }
  expect(order).toEqual(['Undo last wish', 'Later changes', 'Cancel', 'Undo all', 'Wish'])

  // Cancel closes the check.
  await cancel.click()
  await expect(title).toHaveCount(0)
})
