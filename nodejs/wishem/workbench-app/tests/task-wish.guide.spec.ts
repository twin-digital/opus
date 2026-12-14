/**
 * Steps 2 to 7 of "The test guide" of the change 1358-tasks-guide in the page, with the server `--task-wish`.
 * Limits (expected): the service 10 s (1 s), the server 45 s (15 s), the page and the wish box 15 s each (3 s), the
 * reply 20 s (2 s), 5 status waits of 10 s (2 s), the saved key 10 s (1 s), the request 10 s (2 s), 3 log or file waits
 * of 10 s (1 s), the folders 10 s (under 1 s), the stop 15 s (3 s), 19 quick waits of 3 s (under 1 s),
 * and 7 changes of the tab (one of 10 s after the reply, six of 3 s; expected under 1 s): 315 s. The teardown: the stop
 * of a server 15 s (3 s), its kill 5 s (under 1 s), and the close of the service 10 s (under 1 s): 30 s. The sum is
 * 345 s, and the test timeout is 360 s.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FAKE_PNG_HASH } from '@thrashplay/wishem-fake-image-service'
import { selectTab } from './select-tab.js'
import { expect, FILE_MS, PAGE_MS, QUICK_MS, quickExpect, requestOf, STATUS_MS, test } from './tasks-support.js'

const KEY = 'fake-key-5f2c'
const REPLY_MS = 20_000
const SPEC_MS = 360_000
const MISSING = 'The secret "pixellab" is not in the secret store.'
const REPLY =
  'The component Picture asks the image service for a picture. Add the key of pixellab in the panel of Picture.'

test.use({ actionTimeout: QUICK_MS })

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)],
  )

test('steps 2 to 7: the wish, the failed task, the key, the picture, out of date, and no key in a file', async ({
  page,
  tasks,
}) => {
  test.setTimeout(SPEC_MS)
  const { service } = await tasks.startService(KEY)

  // Step 2.
  const server = await tasks.startTaskWish(service.url)
  await page.goto('/', { timeout: PAGE_MS })
  const dock = page.getByRole('complementary', { name: 'Wishes' })
  const box = dock.getByRole('textbox', { name: 'Wish' })
  await expect(box).toBeEnabled({ timeout: PAGE_MS })

  // Step 3: the wish.
  await box.fill('make a picture maker')
  await box.press('Enter')
  await expect(dock.getByRole('log', { name: 'Conversation' })).toContainText(REPLY, { timeout: REPLY_MS })
  const view = page.locator('[data-wishem-component]').filter({ has: page.getByRole('button', { name: 'Generate' }) })
  const status = view.getByRole('status')
  // The new tool has its own tab. The product panel is in the tab `Game`.
  const openTool = (limit = QUICK_MS) => selectTab(page, 'Picture', limit)
  const openGame = () => selectTab(page, 'Game', QUICK_MS)
  await openTool(STATUS_MS)
  await expect(status).toHaveText('Idle')
  await quickExpect(view).toContainText('a slime')
  const image = view.getByRole('img', { name: 'picture' })
  await quickExpect(image).toHaveCount(0)

  // The panel of the component type Picture.
  await openGame()
  await page.getByRole('combobox', { name: 'Model' }).click()
  await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click()
  const entity = page.getByRole('navigation', { name: 'Entities' }).getByRole('button', { name: /^Picture/ })
  await entity.click()
  await page.locator('[data-type-button]').first().click()
  const panel = page.getByRole('region', { name: 'Component type Picture' })
  await quickExpect(panel.getByText('Needs a key').first()).toBeVisible()

  // Step 4: no key, so the task fails with no request.
  await openTool()
  const generate = view.getByRole('button', { name: 'Generate' })
  await generate.click()
  await expect(status).toHaveText(`Failed${MISSING}`)
  await server.line((line) => line.endsWith(`failed: ${MISSING}`))
  expect(service.requests()).toEqual([])

  // Step 5: the key, and the picture. The service holds its answer until the view shows the work.
  await openGame()
  await panel.getByLabel('Key of pixellab', { exact: true }).fill(KEY)
  await panel.getByRole('button', { name: 'Save key of pixellab' }).click()
  await expect(panel.getByText('Needs a key')).toHaveCount(0)
  await openTool()
  service.hold()
  const sent = requestOf(service)
  await generate.click()
  await sent()
  await expect(status).toHaveText('Working')
  await quickExpect(view).toContainText('generate · Asking the service')
  service.release()
  await expect(status).toHaveText('Idle')
  await quickExpect(image).toHaveAttribute('src', new RegExp(FAKE_PNG_HASH))
  await quickExpect(image).not.toHaveJSProperty('naturalWidth', 0)
  await server.line((line) => /^wishem: the task generate of \S+ ended$/.test(line))
  expect(service.requests()).toHaveLength(1)
  expect(service.requests()[0]).toMatchObject({ auth: 'ok', status: 200 })

  // Step 6: a change of the description in the inspector.
  await openGame()
  await page.getByRole('button', { name: 'Back to the product panel' }).click()
  const description = page.getByRole('group', { name: 'Picture' }).getByRole('textbox', { name: 'description' })
  await description.fill('a bat')
  await description.press('Enter')
  await openTool()
  await expect(status).toHaveText('IdleOut of date')
  expect(service.requests()).toHaveLength(1)

  // Step 7: no file of a folder and no line holds the key, and the stop removes the folders.
  const response = await fetch(`${server.url}/__wish-requests`, { signal: AbortSignal.timeout(FILE_MS) })
  const { folders } = (await response.json()) as { folders: Record<'model' | 'product' | 'scripts' | 'views', string> }
  await expect
    .poll(() => readFileSync(join(folders.model, 'state.json'), 'utf8'), { timeout: FILE_MS })
    .toContain('a bat')
  const files = Object.values(folders).flatMap(filesUnder)
  expect(files).toEqual(
    expect.arrayContaining([join(folders.scripts, 'Picture.ts'), join(folders.views, 'Picture.tsx')]),
  )
  expect(files.filter((file) => readFileSync(file, 'utf8').includes('fake-key'))).toEqual([])
  await server.stop()
  expect(server.lines().filter((line) => line.includes('fake-key'))).toEqual([])
  expect(Object.values(folders).filter((folder) => existsSync(folder))).toEqual([])
})
