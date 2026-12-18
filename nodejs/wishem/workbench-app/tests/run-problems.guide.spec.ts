// Runs steps 1 to 7 of step 2 of the test guide of the change 1639-problems-panel-run on the server `--run-problems`.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'
import { writeOnce } from './write-script.js'

const fixture = join(import.meta.dirname, 'fixtures', 'run-problems')
const LINK = e2eLink('run-problems')

/**
 * The limits: each wait is 5 seconds (expected 1 second), a wait for a reload is 10 seconds (expected 3 seconds), and
 * a test is 90 seconds.
 */
const WAIT = 5_000
const RELOAD = 10_000
test.setTimeout(90_000)
const expect = baseExpect.configure({ timeout: WAIT })

const MISSING_FIELD = 'fld_33333333-3333-4333-8333-333333333333'
const REPAIRED_BOMB =
  "import type { Script } from '@thrashplay/wishem-scripts'\n\nexport default {\n  boom: () => undefined,\n} satisfies Script<Record<never, never>, 'boom'>\n"

interface Folders {
  model: string
  product: string
  scripts: string
  views: string
}
let folders: Folders
const original = { bomb: '', wait: '', definition: '' }
let throwLine = 0

const pathOf = {
  bomb: () => join(folders.scripts, 'Bomb.ts'),
  wait: () => join(folders.scripts, 'Wait.script.json'),
  definition: () => join(folders.product, 'definitions', 'wait.json'),
}

test.beforeAll(async () => {
  const answer = await fetch(`${e2eUrl('run-problems')}/__run-problems-folders`, {
    signal: AbortSignal.timeout(WAIT),
  })
  folders = (await answer.json()) as Folders
  original.bomb = await readFile(join(fixture, 'scripts', 'Bomb.ts'), 'utf8')
  original.wait = await readFile(join(fixture, 'scripts', 'Wait.script.json'), 'utf8')
  original.definition = await readFile(join(fixture, 'model', 'definitions', 'wait.json'), 'utf8')
  // The test reads the line of the throw from the file.
  const lines = original.bomb.split('\n')
  throwLine = lines.findIndex((line) => line.includes('throw')) + 1
  expect(lines[3]).toContain('throw')
  expect(throwLine).toBe(4)
})

const poll = async (check: () => boolean) => {
  await expect.poll(check, { timeout: WAIT, intervals: [25] }).toBe(true)
}

/**
 * Stops `play` through a client of the link.
 */
const stopPlay = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await port.submit(constructInputs.stop('play'))
      await poll(() => entry()?.status === 'stopped')
    }
  } finally {
    link.close()
  }
}

/**
 * Writes the original text of a fixture file when the file holds a different text.
 */
const restoreFile = async (path: string, text: string) => {
  if ((await readFile(path, 'utf8')) !== text) {
    await writeOnce(path, text)
  }
}

const restore = async () => {
  await stopPlay()
  await restoreFile(pathOf.bomb(), original.bomb)
  await restoreFile(pathOf.wait(), original.wait)
  await restoreFile(pathOf.definition(), original.definition)
}

test.beforeEach(async () => {
  await restore()
})

test.afterEach(async () => {
  await restore()
})

const area = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const control = (page: Page, name: string) =>
  area(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const version = async (page: Page) =>
  Number(await area(page).locator('[data-scripts-version]').getAttribute('data-scripts-version', { timeout: WAIT }))

/**
 * Runs `change`, and waits until the run bar shows the next version of the scripts.
 */
const reloadWith = async (page: Page, change: () => Promise<void>) => {
  const before = await version(page)
  await change()
  await expect(area(page).locator('[data-scripts-version]')).toHaveAttribute(
    'data-scripts-version',
    String(before + 1),
    { timeout: RELOAD },
  )
}

const tab = (page: Page) => page.getByRole('tab', { name: /^Problems/ })
const panel = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ })
const rows = (page: Page) => panel(page).getByRole('grid', { name: 'Problems' }).locator('tbody tr')
const cells = (row: Locator) => row.getByRole('gridcell')
const rowOf = (page: Page, text: string) => rows(page).filter({ hasText: text })

const openProblems = async (page: Page) => {
  await tab(page).click({ timeout: WAIT })
  await expect(tab(page)).toHaveAttribute('aria-selected', 'true')
}

/**
 * Step 7: no text of the panel holds a folder of the fixture, `file://`, or `   at`.
 */
const expectNoLeak = async (page: Page) => {
  const text = (await panel(page).textContent({ timeout: WAIT })) ?? ''
  for (const part of [...Object.values(folders), 'file://', '   at', '.e2e-run-problems', '?load=']) {
    expect(text).not.toContain(part)
  }
}

const start = async (page: Page) => {
  await page.goto('/')
  await control(page, 'Run').click({ timeout: WAIT })
  await openProblems(page)
}

test('steps 1 to 4: a wait, a fault, the repair with Resume, a fault again, and Stop', async ({ page }) => {
  // Step 1.
  await start(page)
  const wait = rowOf(page, 'waits for the field')
  await expect(wait).toHaveCount(1)
  await expect(cells(wait).nth(0)).toHaveText('Warning')
  await expect(cells(wait).nth(1)).toContainText(
    `The script Wait waits for the field ${MISSING_FIELD} of the prop "missing".`,
  )
  await expect(cells(wait).nth(2)).toHaveText('Wait.script.json')
  await expect(cells(wait).nth(4)).toHaveText('Wait')
  await expect(tab(page)).toContainText('0 errors')
  await expect(rowOf(page, 'so the type Props has no member for it')).toHaveCount(1)
  await expect(tab(page)).toContainText('2 warnings')
  await expectNoLeak(page)

  // Step 2.
  const bomb = rowOf(page, 'Bomb.ts')
  await page.getByRole('button', { name: 'Throw', exact: true }).click({ timeout: WAIT })
  await expect(bomb).toHaveCount(1)
  await expect(cells(bomb).nth(0)).toHaveText('Error')
  await expect(cells(bomb).nth(1)).toHaveText('The script Bomb failed at the event boom: boom')
  await expect(cells(bomb).nth(2)).toHaveText('Bomb.ts')
  await expect(cells(bomb).nth(3)).toHaveText(String(throwLine))
  await expect(cells(bomb).nth(4)).toHaveText(/^Entity .+ · Bomb$/)
  await expect(tab(page)).toContainText('1 error')
  await expectNoLeak(page)

  // Step 3.
  await reloadWith(page, () => writeOnce(pathOf.bomb(), REPAIRED_BOMB))
  await control(page, 'Resume').click({ timeout: WAIT })
  await expect(bomb).toHaveCount(0)
  await expect(tab(page)).toContainText('0 errors')
  await expectNoLeak(page)

  // Step 4.
  await reloadWith(page, () => writeOnce(pathOf.bomb(), original.bomb))
  await page.getByRole('button', { name: 'Throw', exact: true }).click({ timeout: WAIT })
  await expect(bomb).toHaveCount(1)
  await expect(cells(bomb).nth(3)).toHaveText(String(throwLine))
  await expectNoLeak(page)
  await control(page, 'Stop').click({ timeout: WAIT })
  await expect(bomb).toHaveCount(0)
  await expect(wait).toHaveCount(0)
  await expectNoLeak(page)
})

test('step 5: the field comes back and the row of Wait leaves', async ({ page }) => {
  await start(page)
  const wait = rowOf(page, 'waits for the field')
  await expect(wait).toHaveCount(1)
  const definition = JSON.parse(original.definition) as { fields: unknown[] }
  const withField = {
    ...definition,
    fields: [...definition.fields, { id: MISSING_FIELD, label: 'Missing', type: 'string' }],
  }
  await writeOnce(pathOf.definition(), `${JSON.stringify(withField, null, 2)}\n`)
  await expect(wait).toHaveCount(0, { timeout: RELOAD })
  await expectNoLeak(page)
})

test('step 6: a task that fails gives a row, and Stop removes it', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Fail task', exact: true }).click({ timeout: WAIT })
  const job = rowOf(page, 'Job.ts')
  await expect(job).toHaveCount(1)
  await expect(cells(job).nth(0)).toHaveText('Error')
  await expect(cells(job).nth(1)).toHaveText('The task of the script Job failed: The task failed on purpose.')
  await expect(cells(job).nth(2)).toHaveText('Job.ts')
  await expect(cells(job).nth(4)).toHaveText(/^Entity .+ · Job$/)
  await expectNoLeak(page)
  await control(page, 'Stop').click({ timeout: WAIT })
  await expect(job).toHaveCount(0)
  await expectNoLeak(page)
})
