// Steps 2 to 9 of "The test guide" of the change 2333-image-asset-view, on its own server and on a new project.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'
import { selectTab } from './select-tab.js'
import { endServer } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const fixtures = join(import.meta.dirname, 'fixtures', 'import', 'drop')
const LAUNCHER = join(root, '..', 'workbench-archive', 'src', 'launcher', 'new-project.ts')

/**
 * The limits: the start of the server (expected under 10 s), its stop (expected under 2 s), a load of the page
 * (expected under 5 s), and each other wait and action (expected under 1 s).
 *
 * The test has 1 start, 1 stop with its kill, 2 loads, and at most 75 other waits and actions: 875 s. The test limit is
 * the sum plus 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const LOAD_MS = 30_000
const WAIT = 10_000
const TEST_MS = 1_050_000

test.use({
  // The spec starts its own server on this port.
  baseURL: e2eUrl('image-tab'),
  actionTimeout: WAIT,
  navigationTimeout: LOAD_MS,
  viewport: { width: 1440, height: 900 },
})
const expect = baseExpect.configure({ timeout: WAIT })

// The type `Pipeline` of the image pipeline and its fields.
const PIPELINE_TYPE = 'ct_6f6f96f8-e2a6-4397-812a-cabab2c244ae'
const PIPELINE_TARGET = 'fld_7cf102c1-6b94-4c96-a2e1-3e001012eae5'
const PIPELINE_WIDTH = 'fld_d56abcbb-f565-49b0-b3e4-27c20c5ac270'
const PIPELINE_HEIGHT = 'fld_2ba74cfe-77f6-4208-af09-0c87890642ed'

// The fields `width` and `height` of the type `Image` of a new project.
const IMAGE_WIDTH = 'fld_3d0f6c1e-9a7b-4e52-8c41-6b2f9d0a7e13'
const IMAGE_HEIGHT = 'fld_a4c82f57-1b3d-4c9e-95f0-7e6a1d2b8c44'

const MAGENTA = [255, 0, 255, 255]
const GREEN = [0, 255, 0, 255]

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

interface StoredComponent {
  id: string
  type: string
  fields: Record<string, unknown>
}

interface StoredModel {
  entities?: { id: string; components: StoredComponent[] }[]
  assets?: { id: string; components: StoredComponent[] }[]
}

const startServer = async (args: string[], started: Server[]): Promise<void> => {
  const { port } = new URL(e2eUrl('image-tab'))
  const child = spawn('node', ['scripts/start.ts', ...args, '--port', port, '--hub-port', '0', '--no-view-types'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
  let text = ''
  started.push({ child, output: () => text })
  let timer: NodeJS.Timeout | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`No start of the server in ${String(START_MS)} ms:\n${text}`))
      }, START_MS)
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        if (/^wishem: workbench at \S+$/m.test(text)) {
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
 * A JSON file of a model, or an empty value while the file is missing: a poll that throws does not try again.
 */
const readJson = async <T>(file: string): Promise<Partial<T>> =>
  JSON.parse(await readFile(file, 'utf8').catch(() => '{}')) as Partial<T>

const assetIdOf = async (productModel: string, path: string) => {
  const map = await readJson<{ files: { path: string; asset: string }[] }>(join(productModel, 'asset-files.json'))
  return map.files?.find((file) => file.path === path)?.asset
}

/**
 * The pipeline components of the workbench model that write into a component of the asset.
 */
const pipelinesOf = async (project: ProjectPaths, asset: string | undefined) => {
  const product = await readJson<StoredModel>(join(project.productModel, 'state.json'))
  const workbench = await readJson<StoredModel>(join(project.workbenchModel, 'state.json'))
  const targets = new Set(product.assets?.find(({ id }) => id === asset)?.components.map(({ id }) => id))
  return (workbench.entities ?? [])
    .flatMap(({ components }) => components)
    .filter((c) => c.type === PIPELINE_TYPE && targets.has(c.fields[PIPELINE_TARGET] as string))
}

const storedSizes = async (project: ProjectPaths, asset: string | undefined) => {
  const pipeline = (await pipelinesOf(project, asset)).at(0)
  const product = await readJson<StoredModel>(join(project.productModel, 'state.json'))
  const image = product.assets?.find(({ id }) => id === asset)?.components.at(0)
  return {
    pipeline: [pipeline?.fields[PIPELINE_WIDTH], pipeline?.fields[PIPELINE_HEIGHT]],
    image: [image?.fields[IMAGE_WIDTH], image?.fields[IMAGE_HEIGHT]],
  }
}

const tablist = (page: Page) => page.getByRole('tablist', { name: 'Workbench' })
const tab = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true })
const panel = (page: Page, name: string) => page.getByRole('tabpanel', { name, exact: true })
const stageList = (area: Locator) => area.getByRole('listbox', { name: 'Stages' })
const rows = (area: Locator) => stageList(area).locator('[role="option"]:not([data-earlier-item])')
const earlierItem = (area: Locator) => stageList(area).locator('[data-earlier-item]')
const row = (area: Locator, name: string) =>
  rows(area).filter({ has: area.page().locator('[data-row-name]').getByText(name, { exact: true }) })
// The controls of a row are over its middle: a click goes to the name.
const selectRow = (area: Locator, name: string) => row(area, name).locator('[data-row-name]').click()
const stagePanel = (area: Locator, name: string) => area.getByRole('group', { name, exact: true })

/**
 * The picture of the head of the tab `name`.
 */
const headPicture = (page: Page, name: string) =>
  panel(page, name).getByRole('heading', { level: 2, name, exact: true }).locator('xpath=../../../div[1]/img')

/**
 * The size and the pixels of the picture, or no value while it is not loaded.
 */
const pictureOf = (image: Locator) =>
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

const plain = (side: number, color: number[]) => ({
  width: side,
  height: side,
  pixels: Array.from({ length: side * side }, () => color).flat(),
})

/**
 * The picture `file` at (`left`, `top`) of a transparent picture of 8 by 8 pixels.
 */
const padded = async (page: Page, file: string, left: number, top: number) =>
  page.evaluate(
    async ({ base64, x, y }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${base64}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 8
      canvas.height = 8
      const context = canvas.getContext('2d')
      context?.drawImage(image, x, y)
      return { width: 8, height: 8, pixels: [...(context?.getImageData(0, 0, 8, 8).data ?? [])] }
    },
    { base64: (await readFile(join(fixtures, file))).toString('base64'), x: left, y: top },
  )

const chooseFile = async (page: Page, open: () => Promise<void>, file: string) => {
  const chooser = page.waitForEvent('filechooser', { timeout: WAIT })
  await open()
  await (await chooser).setFiles(join(fixtures, file), { timeout: WAIT })
}

/**
 * Keeps each text of the badge of the row Result that the page shows from now.
 */
const watchResultBadge = (area: Locator) =>
  stageList(area).evaluate((list) => {
    const seen: string[] = []
    ;(window as { resultBadges?: string[] }).resultBadges = seen
    const read = () => {
      const options = list.querySelectorAll('[role="option"]:not([data-earlier-item])')
      const text = Array.from(options).at(-1)?.querySelector('[data-row-badge]')?.textContent.trim() ?? ''
      if (seen.at(-1) !== text) {
        seen.push(text)
      }
    }
    read()
    new MutationObserver(read).observe(list, { subtree: true, childList: true, characterData: true })
  })

const resultBadges = (page: Page) => page.evaluate(() => (window as { resultBadges?: string[] }).resultBadges ?? [])

test('steps 2 to 9: the image tabs of a new project', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const folder = await mkdtemp(join(root, '.e2e-image-tab-'))
  const started: Server[] = []
  try {
    const { project, args } = await newProjectIn(folder)
    await startServer(args, started)
    await page.goto('/')

    await test.step('step 2: a new image asset opens in its tab', async () => {
      await panel(page, 'Game').getByRole('button', { name: 'Add image' }).click()
      await page.getByRole('menuitem', { name: 'New image asset...' }).click()
      const dialog = page.getByRole('dialog', { name: 'New image asset' })
      await dialog.getByRole('textbox', { name: 'Name' }).fill('block')
      await dialog.getByRole('button', { name: 'Create' }).click()

      await expect(tab(page, 'block')).toHaveAttribute('aria-selected', 'true')
      const area = panel(page, 'block')
      await expect.poll(() => pictureOf(headPicture(page, 'block')), { timeout: WAIT }).toEqual(plain(32, MAGENTA))
      await expect(rows(area).locator('[data-row-name]')).toHaveText(['Result'])
      await expect(area.getByRole('button', { name: /^Remove / })).toHaveCount(0)
    })

    let hero: string | undefined
    await test.step('step 3: an imported image has a pipeline with a File stage', async () => {
      await selectTab(page, 'Game')
      const game = panel(page, 'Game')
      await chooseFile(
        page,
        async () => {
          await game.getByRole('button', { name: 'Add image' }).click()
          await page.getByRole('menuitem', { name: 'Add image from file...' }).click()
        },
        'hero.png',
      )
      const option = game
        .getByRole('listbox', { name: 'Assets' })
        .getByRole('option')
        .filter({ has: page.locator('[data-asset-label]').getByText('hero', { exact: true }) })
      await option.click()
      await game.getByRole('button', { name: 'Edit image' }).click()

      await expect(tab(page, 'hero')).toHaveAttribute('aria-selected', 'true')
      await expect(rows(panel(page, 'hero')).locator('[data-row-name]')).toHaveText(['File', 'Result'])
      await expect
        .poll(async () => (hero = await assetIdOf(project.productModel, 'assets/hero.png')) ?? '', { timeout: WAIT })
        .not.toBe('')
      await expect.poll(async () => (await pipelinesOf(project, hero)).length, { timeout: WAIT }).toBe(1)
    })

    const area = panel(page, 'hero')
    const picture = () => pictureOf(headPicture(page, 'hero'))

    await test.step('step 4: the size of the result', async () => {
      await selectRow(area, 'Result')
      const result = stagePanel(area, 'Result')
      await watchResultBadge(area)
      await result.getByRole('textbox', { name: 'Width' }).fill('8')
      await result.getByRole('textbox', { name: 'Height' }).fill('8')
      await result.getByRole('textbox', { name: 'Height' }).press('Enter')

      await expect(area.getByText('8 × 8 px')).toBeVisible()
      await expect.poll(async () => (await resultBadges(page)).includes('Working'), { timeout: WAIT }).toBe(true)
      await expect(row(area, 'Result').locator('[data-row-badge]')).toHaveCount(0)
      await expect
        .poll(() => storedSizes(project, hero), { timeout: WAIT })
        .toEqual({ pipeline: [8, 8], image: [8, 8] })
    })

    // The ring of 3 by 1 pixels has its centre at the centre of 8 by 8 pixels.
    const ring = await padded(page, 'Gold Ring.png', 2, 3)

    await test.step('step 5: the File stage takes a different file', async () => {
      await selectRow(area, 'File')
      await chooseFile(
        page,
        () => stagePanel(area, 'File').getByRole('button', { name: 'Choose a file...' }).click(),
        'Gold Ring.png',
      )
      await expect.poll(picture, { timeout: WAIT }).toEqual(ring)
    })

    await test.step('step 6: the blank picture and its color', async () => {
      const on = area.getByRole('checkbox', { name: 'File on' })
      await on.click()
      await expect(on).not.toBeChecked()
      await expect.poll(picture, { timeout: WAIT }).toEqual(plain(8, MAGENTA))

      await selectRow(area, 'Result')
      const color = stagePanel(area, 'Result').getByRole('textbox', { name: 'Blank color' })
      await color.fill('#00ff00')
      await color.press('Enter')
      await expect.poll(picture, { timeout: WAIT }).toEqual(plain(8, GREEN))

      await on.click()
      await expect(on).toBeChecked()
      await expect.poll(picture, { timeout: WAIT }).toEqual(ring)
    })

    await test.step('step 7: a reload keeps the tabs and the selected stage', async () => {
      await selectRow(area, 'File')
      await expect(row(area, 'File')).toHaveAttribute('aria-selected', 'true')
      await page.reload()

      await expect(tab(page, 'hero')).toHaveAttribute('aria-selected', 'true', { timeout: LOAD_MS })
      await expect(tab(page, 'block')).toBeVisible()
      await expect(row(area, 'File')).toHaveAttribute('aria-selected', 'true')
      await expect(stagePanel(area, 'File')).toBeVisible()
    })

    await test.step('step 8: the close of a tab', async () => {
      await page.getByRole('button', { name: 'Close hero' }).click()
      await expect(tab(page, 'hero')).toHaveCount(0)
      await expect(tab(page, 'Packages')).toBeFocused()
    })

    await test.step('step 9: the arrows in a list of one row', async () => {
      await tab(page, 'block').click()
      const only = row(panel(page, 'block'), 'Result')
      // The close button, `Enlarged view`, and `Add step` are before the list.
      await expect(async () => {
        await page.keyboard.press('Tab')
        await expect(only).toBeFocused({ timeout: 100 })
      }).toPass({ timeout: WAIT })
      // The item `Earlier states` is below the only stage: the arrows stop at the edges of the list.
      const earlier = earlierItem(panel(page, 'block'))
      await page.keyboard.press('ArrowUp')
      await expect(only).toBeFocused()
      await expect(only).toHaveAttribute('aria-selected', 'true')
      await page.keyboard.press('ArrowDown')
      await expect(earlier).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await expect(earlier).toBeFocused()
      await page.keyboard.press('ArrowUp')
      await expect(only).toBeFocused()
      await expect(only).toHaveAttribute('aria-selected', 'true')
      await expect(rows(panel(page, 'block'))).toHaveCount(1)
    })
  } finally {
    for (const server of started.splice(0)) {
      await endServer(server.child, server.output, STOP_MS)
    }
    await rm(folder, { recursive: true, force: true })
  }
})
