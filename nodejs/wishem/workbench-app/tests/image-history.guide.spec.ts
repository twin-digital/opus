// Steps 3 to 9 of "The test guide" of the change 2336-image-history, on its own server and on a new project.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'
import { selectTab } from './select-tab.js'
import { endServer } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const fixtures = join(import.meta.dirname, 'fixtures', 'import', 'drop')
const flipFixture = join(import.meta.dirname, 'fixtures', 'stage-type', 'Flip.ts')
const LAUNCHER = join(root, '..', 'workbench-archive', 'src', 'launcher', 'new-project.ts')

/**
 * The limits: the start of the server (expected under 10 s), its stop (expected under 2 s), a load of the page
 * (expected under 5 s), and each other wait and action (expected under 1 s).
 *
 * The test has 3 starts (the first makes the stage type Flip), 3 stops with their kills, 2 loads, and at most 90 other
 * waits and actions: 1,000 s. The test limit is the sum plus 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const LOAD_MS = 30_000
const WAIT = 10_000
const TEST_MS = 1_200_000

test.use({
  // The spec starts its own server on this port.
  baseURL: e2eUrl('image-history'),
  actionTimeout: WAIT,
  navigationTimeout: LOAD_MS,
  viewport: { width: 1440, height: 900 },
})
const expect = baseExpect.configure({ timeout: WAIT })

interface ProjectPaths {
  root: string
  workbenchModel: string
  workbenchViews: string
  productModel: string
  productViews: string
  productTests: string
}

interface Server {
  child: ChildProcess
  output: () => string
}

/**
 * Starts a script of the package and waits for the line `ready` in its output.
 */
const startScript = async (script: string[], ready: RegExp, started: Server[]): Promise<Server> => {
  const { port } = new URL(e2eUrl('image-history'))
  const child = spawn('node', [...script, '--port', port, '--hub-port', '0', '--no-view-types'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
  let text = ''
  const server = { child, output: () => text }
  started.push(server)
  let timer: NodeJS.Timeout | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`No start of the server in ${String(START_MS)} ms:\n${text}`))
      }, START_MS)
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        if (ready.test(text)) {
          resolve()
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      child.once('close', () => {
        reject(new Error(`The server stopped:\n${text}`))
      })
    })
  } finally {
    clearTimeout(timer)
  }
  return server
}

const stop = async (server: Server) => {
  await endServer(server.child, server.output, STOP_MS)
}

/**
 * A new project made by the code of the launcher of `wishem new`, with the arguments of `wishem workbench`.
 */
const newProjectIn = async (folder: string) => {
  // The launcher is not a dependency of this package, so the path is a value that TypeScript does not follow.
  const { newProject } = (await import(LAUNCHER)) as { newProject: (folder: string) => Promise<ProjectPaths> }
  const project = await newProject(join(folder, 'project'))
  const args = [
    ...['--model', project.workbenchModel, '--views', project.workbenchViews, '--product', project.productModel],
    ...['--product-scripts', join(project.root, 'product', 'scripts')],
    ...['--product-views', project.productViews, '--product-tests', project.productTests],
    ...['--scripts', join(project.root, 'workbench', 'scripts')],
  ]
  return { project, args }
}

/**
 * The calls that make the stage type Flip of the fixture of the change 2334-stage-types in the project.
 */
/**
 * The most states that the history file holds for one asset.
 */
const recordedStates = async (model: string): Promise<number> => {
  try {
    const file = JSON.parse(await readFile(join(model, '.wishem', 'pipeline-history.json'), 'utf8')) as {
      assets: Record<string, unknown[]>
    }
    return Math.max(0, ...Object.values(file.assets).map(({ length }) => length))
  } catch {
    return 0
  }
}

const flipCalls = async (folder: string) => {
  const file = join(folder, 'flip-calls.json')
  const calls = [
    { tool: 'addStageType', arguments: { label: 'Flip', each: true, settings: [] } },
    {
      tool: 'writeScript',
      arguments: {
        target: 'workbench',
        name: 'Flip',
        code: await readFile(flipFixture, 'utf8'),
        sidecar: { componentType: '$1.componentType', stage: { each: true } },
        wish: 'Flips each picture left to right.',
      },
    },
  ]
  await writeFile(file, JSON.stringify(calls))
  return file
}

const assetPathOf = async (productModel: string, path: string) => {
  const map = JSON.parse(await readFile(join(productModel, 'asset-files.json'), 'utf8').catch(() => '{}')) as {
    files?: { path: string; asset: string }[]
  }
  return map.files?.find((file) => file.path === path)?.asset
}

const panel = (page: Page, name: string) => page.getByRole('tabpanel', { name, exact: true })
const stageList = (area: Locator) => area.getByRole('listbox', { name: 'Stages' })
const rows = (area: Locator) => stageList(area).getByRole('option')
const row = (area: Locator, name: string) =>
  rows(area).filter({ has: area.page().locator('[data-row-name]').getByText(name, { exact: true }) })
// The controls of a row are over its middle: a click goes to the name.
const selectRow = (area: Locator, name: string) => row(area, name).locator('[data-row-name]').click()
const stagePanel = (area: Locator, name: string) => area.getByRole('group', { name, exact: true })
const earlierItem = (area: Locator) => stageList(area).locator('[data-earlier-item]')
const earlierRows = (area: Locator) => area.getByRole('list', { name: 'Earlier states' }).getByRole('listitem')
const picture = (area: Locator, label: string) =>
  area.locator('[data-picture]').filter({ has: area.page().getByText(label, { exact: true }) })

/**
 * The picture of the head of the tab `name`.
 */
const headImage = (page: Page, name: string) =>
  panel(page, name).getByRole('heading', { level: 2, name, exact: true }).locator('xpath=../../../div[1]/img')

/**
 * The size and the pixels of the picture, or no value while it is not loaded.
 */
const pixelsOf = (image: Locator) =>
  image.evaluateAll((images) => {
    const found = (images as HTMLImageElement[]).at(0)
    if (!found?.complete || found.naturalWidth === 0) {
      return undefined
    }
    const canvas = document.createElement('canvas')
    canvas.width = found.naturalWidth
    canvas.height = found.naturalHeight
    const context = canvas.getContext('2d')
    context?.drawImage(found, 0, 0)
    return {
      width: canvas.width,
      height: canvas.height,
      pixels: [...(context?.getImageData(0, 0, canvas.width, canvas.height).data ?? [])],
    }
  })

/**
 * The picture `file`, turned left to right, at (`left`, `top`) of a transparent picture of 8 by 8 pixels.
 */
const paddedFlipped = async (page: Page, file: string, left: number, top: number) =>
  page.evaluate(
    async ({ base64, x, y }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${base64}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 8
      canvas.height = 8
      const context = canvas.getContext('2d')
      context?.translate(x + image.width, y)
      context?.scale(-1, 1)
      context?.drawImage(image, 0, 0)
      return { width: 8, height: 8, pixels: [...(context?.getImageData(0, 0, 8, 8).data ?? [])] }
    },
    { base64: (await readFile(join(fixtures, file))).toString('base64'), x: left, y: top },
  )

const chooseFile = async (page: Page, open: () => Promise<void>) => {
  const chooser = page.waitForEvent('filechooser', { timeout: WAIT })
  await open()
  await (await chooser).setFiles(join(fixtures, 'hero.png'), { timeout: WAIT })
}

/**
 * Keeps each text of the badges of the rows that the page shows from now.
 */
const watchBadges = (area: Locator) =>
  stageList(area).evaluate((list) => {
    const seen: string[] = []
    ;(window as { rowBadges?: string[] }).rowBadges = seen
    const read = () => {
      for (const badge of list.querySelectorAll('[data-row-badge]')) {
        seen.push(badge.textContent.trim())
      }
    }
    read()
    new MutationObserver(read).observe(list, { subtree: true, childList: true, characterData: true })
  })

const seenBadges = (page: Page) => page.evaluate(() => (window as { rowBadges?: string[] }).rowBadges ?? [])

/**
 * Selects the asset `hero` in `Game` and presses `Edit image`.
 */
const editHero = async (page: Page) => {
  await selectTab(page, 'Game')
  const game = panel(page, 'Game')
  await game
    .getByRole('listbox', { name: 'Assets' })
    .getByRole('option')
    .filter({ has: page.locator('[data-asset-label]').getByText('hero', { exact: true }) })
    .click()
  await game.getByRole('button', { name: 'Edit image' }).click()
  await expect(panel(page, 'hero')).toBeVisible()
}

test('steps 3 to 9: the earlier states of an image', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const folder = await mkdtemp(join(root, '.e2e-image-history-'))
  const started: Server[] = []
  try {
    const { project, args } = await newProjectIn(folder)
    // The first start makes the stage type Flip with the tools of the workbench, and ends.
    const setup = await startScript(
      ['scripts/call-tools.ts', '--calls', await flipCalls(folder), '--answer', 'allow', ...args],
      /^wishem: the calls are done$/m,
      started,
    )
    expect(setup.output()).not.toMatch(/: error: /)
    await stop(setup)
    let server = await startScript(['scripts/start.ts', ...args], /^wishem: workbench at \S+$/m, started)
    await page.goto('/')

    let area: Locator = page.locator('never')
    let original: Awaited<ReturnType<typeof pixelsOf>>
    let originalSource: string | null = null
    let listed = 0
    await test.step('step 3: a new image has no earlier state', async () => {
      await selectTab(page, 'Game')
      await chooseFile(page, async () => {
        await panel(page, 'Game').getByRole('button', { name: 'Add image' }).click()
        await page.getByRole('menuitem', { name: 'Add image from file...' }).click()
      })
      await editHero(page)
      area = panel(page, 'hero')
      await expect(rows(area).locator('[data-row-name]')).toHaveText(['File', 'Result'])
      await expect(earlierItem(area)).toHaveText(/^Earlier states/)
      await expect.poll(() => pixelsOf(headImage(page, 'hero')), { timeout: WAIT }).toBeDefined()
      original = await pixelsOf(headImage(page, 'hero'))
      originalSource = await headImage(page, 'hero').getAttribute('src')
      await earlierItem(area).click()
      await expect(area.getByText('No earlier states. Each change of this image adds one.')).toBeVisible()
    })

    await test.step('step 4: a hand edit of the asset file is the newest state', async () => {
      await expect.poll(() => assetPathOf(project.productModel, 'assets/hero.png'), { timeout: WAIT }).toBeDefined()
      // One step: a temporary file next to the target, and a rename.
      const temporary = join(project.productModel, 'assets', '.ring.tmp')
      await writeFile(temporary, await readFile(join(fixtures, 'Gold Ring.png')))
      await rename(temporary, join(project.productModel, 'assets', 'hero.png'))
      await expect.poll(() => headImage(page, 'hero').getAttribute('src'), { timeout: WAIT }).not.toBe(originalSource)
      await expect(earlierRows(area)).toHaveCount(1, { timeout: WAIT })
      // The history records the new state after the push. A next change before that skips the state.
      await expect.poll(() => recordedStates(project.workbenchModel), { timeout: WAIT }).toBe(2)
      // The one row shows the picture of hero.png.
      await expect(earlierRows(area).last().locator('img')).toHaveAttribute('src', originalSource ?? '')
    })

    await test.step('step 5: a stage Flip and the size 8 by 8 make three earlier states', async () => {
      await area.getByRole('button', { name: 'Add step' }).click()
      await page.getByRole('menuitem', { name: 'Flip', exact: true }).click()
      await expect(rows(area).locator('[data-row-name]')).toHaveText(['File', 'Flip', 'Result'])
      await selectRow(area, 'Result')
      const result = stagePanel(area, 'Result')
      await result.getByRole('textbox', { name: 'Width' }).fill('8')
      await result.getByRole('textbox', { name: 'Height' }).fill('8')
      await result.getByRole('textbox', { name: 'Height' }).press('Enter')
      await expect(area.getByText('8 × 8 px')).toBeVisible()
      await earlierItem(area).click()
      await expect(earlierRows(area)).toHaveCount(3, { timeout: WAIT })
      await expect(earlierRows(area).first()).toContainText('Flip added')
    })

    await test.step('step 6: a restore of the first state gives back hero.png with no run', async () => {
      await watchBadges(area)
      listed = await earlierRows(area).count()
      await earlierRows(area)
        .last()
        .getByRole('button', { name: /^Restore the state of / })
        .click()
      await expect.poll(() => pixelsOf(headImage(page, 'hero')), { timeout: WAIT }).toEqual(original)
      await expect(rows(area).locator('[data-row-name]')).toHaveText(['File', 'Result'])
      await selectRow(area, 'Result')
      const result = stagePanel(area, 'Result')
      await expect(result.getByRole('textbox', { name: 'Width' })).toHaveValue('')
      await expect(result.getByRole('textbox', { name: 'Height' })).toHaveValue('')
      expect(await seenBadges(page)).not.toContain('Working')
    })

    await test.step('step 7: after a restart, a restore gives back the flipped ring of 8 by 8 pixels', async () => {
      await stop(server)
      server = await startScript(['scripts/start.ts', ...args], /^wishem: workbench at \S+$/m, started)
      await page.reload()
      await editHero(page)
      area = panel(page, 'hero')
      await earlierItem(area).click()
      await expect(earlierRows(area)).toHaveCount(listed, { timeout: WAIT })
      await expect
        .poll(
          () =>
            earlierRows(area)
              .locator('img')
              .evaluateAll((images) => images.map((image) => (image as HTMLImageElement).naturalWidth > 0)),
          { timeout: WAIT },
        )
        .toEqual(Array.from({ length: listed }, () => true))
      await earlierRows(area)
        .first()
        .getByRole('button', { name: /^Restore the state of / })
        .click()
      await expect(rows(area).locator('[data-row-name]')).toHaveText(['File', 'Flip', 'Result'])
      const flipped = await paddedFlipped(page, 'Gold Ring.png', 2, 3)
      await expect.poll(() => pixelsOf(headImage(page, 'hero')), { timeout: WAIT }).toEqual(flipped)
    })

    await test.step('step 8: a picture of Flip becomes its own asset', async () => {
      await selectRow(area, 'Flip')
      const first = area.locator('[data-picture]').first()
      await expect(first).toBeVisible()
      await first.getByRole('button', { name: /^Menu of / }).click()
      await page.getByRole('menuitem', { name: 'Make its own asset' }).click()
      await selectTab(page, 'Game')
      await expect(panel(page, 'Game').getByRole('listbox', { name: 'Assets' }).getByRole('option')).toHaveCount(2)
    })

    await test.step('step 9: the garbage collect has nothing to remove', async () => {
      await editHero(page)
      area = panel(page, 'hero')
      await earlierItem(area).click()
      await area.getByRole('button', { name: 'Collect garbage...' }).click()
      const dialog = page.getByRole('dialog', { name: 'Collect garbage' })
      await expect(dialog).toContainText('Nothing to remove.')
      await dialog.getByRole('button', { name: 'Close' }).click()
      await expect(dialog).toHaveCount(0)
      await expect(
        earlierRows(area)
          .first()
          .getByRole('button', { name: /^Restore the state of / }),
      ).toBeEnabled()
      await selectRow(area, 'Flip')
      await expect(picture(area, 'Flip 1.1')).toBeVisible()
    })
  } finally {
    for (const server of started.splice(0).reverse()) {
      await stop(server)
    }
    await rm(folder, { recursive: true, force: true })
  }
})
