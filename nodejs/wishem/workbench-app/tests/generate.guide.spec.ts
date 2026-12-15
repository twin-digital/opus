// Steps 4 to 10 of "The test guide" of the change 2335-generate-stage, on its own server and on a new project.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { startFakeImageService, type FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { e2eUrl } from './e2e-urls.js'
import { selectedTab, selectTab } from './select-tab.js'
import { endServer } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const fixtures = join(import.meta.dirname, 'fixtures', 'import', 'drop')
const LAUNCHER = join(root, '..', 'workbench-archive', 'src', 'launcher', 'new-project.ts')

/**
 * The limits: the start of the server (expected under 10 s), its stop (expected under 2 s), a load of the page
 * (expected under 5 s), a run of 4 pictures (expected under 3 s), and each other wait and action (expected under 1 s).
 *
 * The test has 1 start, 1 stop with its kill, 1 load, 4 runs, and at most 80 other waits and actions: 1,000 s. The test
 * limit is the sum plus 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const LOAD_MS = 30_000
const RUN_MS = 20_000
const WAIT = 10_000
const TEST_MS = 1_200_000

test.use({
  // The spec starts its own server on this port.
  baseURL: e2eUrl('generate'),
  actionTimeout: WAIT,
  navigationTimeout: LOAD_MS,
  viewport: { width: 1440, height: 900 },
})
const expect = baseExpect.configure({ timeout: WAIT })

// A test value of the key `pixellab`: the fake service checks it.
const KEY = 'fake-key-5f2c'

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

const startServer = async (args: string[], secrets: string, started: Server[]): Promise<void> => {
  const { port } = new URL(e2eUrl('generate'))
  const child = spawn('node', ['scripts/start.ts', ...args, '--port', port, '--hub-port', '0', '--no-view-types'], {
    cwd: root,
    env: { ...process.env, WISHEM_SECRETS_FILE: secrets },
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
  return [
    ...['--model', project.workbenchModel, '--views', project.workbenchViews, '--product', project.productModel],
    ...['--product-scripts', join(project.root, 'product', 'scripts')],
    ...['--product-views', project.productViews, '--product-tests', project.productTests],
    ...['--scripts', join(project.root, 'workbench', 'scripts')],
  ]
}

const panel = (page: Page, name: string) => page.getByRole('tabpanel', { name, exact: true })
const stageList = (area: Locator) => area.getByRole('listbox', { name: 'Stages' })
const rows = (area: Locator) => stageList(area).locator('[role="option"]:not([data-earlier-item])')
const row = (area: Locator, name: string) =>
  rows(area).filter({ has: area.page().locator('[data-row-name]').getByText(name, { exact: true }) })
// The controls of a row are over its middle: a click goes to the name.
const selectRow = (area: Locator, name: string) => row(area, name).locator('[data-row-name]').click()
const stagePanel = (area: Locator, name: string) => area.getByRole('group', { name, exact: true })
const picture = (area: Locator, label: string) =>
  area.locator('[data-picture]').filter({ has: area.page().getByText(label, { exact: true }) })

/**
 * The size and the pixels of the first picture of the locator, or no value while it is not loaded.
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
 * The picture of the head of the tab, which is the active picture of the asset.
 */
const headPicture = (area: Locator, _name: string) => area.locator('img').first()

const chooseFile = async (page: Page, open: () => Promise<void>, file: string) => {
  const chooser = page.waitForEvent('filechooser', { timeout: WAIT })
  await open()
  await (await chooser).setFiles(join(fixtures, file), { timeout: WAIT })
}

/**
 * The next request of the service, as it arrives. Call it before the action that sends it.
 */
const arrival = (service: FakeImageService) => service.nextRequest()

test('steps 4 to 10: a Generate stage makes, refines, and stops', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const folder = await mkdtemp(join(root, '.e2e-generate-'))
  const started: Server[] = []
  const service = await startFakeImageService({ key: KEY, images: 'sequence' })
  try {
    const secrets = join(folder, 'secrets.json')
    await writeFile(secrets, JSON.stringify({ version: 1, secrets: { pixellab: KEY } }), { mode: 0o600 })
    await startServer(await newProjectIn(folder), secrets, started)
    await page.goto('/')

    // The panel button of the run: `Generate`, with the price when the stage gives one.
    const generate = (area: Locator) =>
      stagePanel(area, 'Generate').getByRole('button', { name: /^Generate(?: · .*)?$/ })
    let name = ''
    let firstPixels: Awaited<ReturnType<typeof pixelsOf>>
    let area: Locator = page.locator('never')

    await test.step('step 4: Generate image... opens a new asset with a Generate stage', async () => {
      await panel(page, 'Game').getByRole('button', { name: 'Add image' }).click()
      await page.getByRole('menuitem', { name: 'Generate image...' }).click()
      // The tab shows the name `Image` for a moment, then the name of the new asset.
      await expect.poll(() => selectedTab(page), { timeout: WAIT }).toMatch(/^image-/)
      name = await selectedTab(page)
      area = panel(page, name)
      await expect(rows(area).locator('[data-row-name]')).toHaveText(['Generate', 'Result'])
      const first = await pixelsOf(headPicture(area, name))
      await expect
        .poll(() => pixelsOf(headPicture(area, name)), { timeout: WAIT })
        .toMatchObject({ pixels: expect.arrayContaining([255, 0, 255, 255]) })
      expect(first).toBeDefined()
    })

    await test.step('step 5: four pictures from the fake service, and a cost', async () => {
      await selectRow(area, 'Generate')
      const stage = stagePanel(area, 'Generate')
      const address = stage.getByRole('textbox', { name: 'service', exact: true })
      await address.fill(`${service.url}/v2`)
      await address.press('Enter')
      await stage.getByRole('textbox', { name: 'Prompt', exact: true }).fill('a red ship')
      await stage.getByRole('textbox', { name: 'Prompt', exact: true }).press('Enter')
      const count = stage.getByRole('textbox', { name: 'Number of pictures', exact: true })
      await count.fill('4')
      await count.press('Enter')

      await generate(area).click()
      for (const label of ['Generate 1.1', 'Generate 1.2', 'Generate 1.3', 'Generate 1.4']) {
        await expect(picture(area, label)).toBeVisible({ timeout: RUN_MS })
        await expect(area.getByRole('checkbox', { name: `${label} in the output` })).toBeChecked()
      }
      expect(service.requests().map(({ path }) => path)).toEqual(
        Array.from({ length: 4 }, () => '/v2/create-image-pixen'),
      )
      firstPixels = await pixelsOf(picture(area, 'Generate 1.1').locator('img'))
      expect(firstPixels).toBeDefined()
      await expect.poll(() => pixelsOf(headPicture(area, name)), { timeout: WAIT }).toEqual(firstPixels)
      await expect(area.locator('p').filter({ hasText: /^Cost\s+\$0\.32$/ })).toBeVisible()
    })

    await test.step('step 6: three pictures leave the output, and Result has one input', async () => {
      for (const label of ['Generate 1.2', 'Generate 1.3', 'Generate 1.4']) {
        const box = area.getByRole('checkbox', { name: `${label} in the output` })
        await box.click()
        await expect(box).not.toBeChecked()
      }
      await selectRow(area, 'Result')
      await expect(stagePanel(area, 'Result').locator('[data-result-input]')).toHaveCount(1)
      await expect.poll(() => pixelsOf(headPicture(area, name)), { timeout: WAIT }).toEqual(firstPixels)
    })

    let before = 0
    let followed: string | null = null
    await test.step('step 7: a reference picture goes to generate-image-v2', async () => {
      await selectTab(page, 'Game')
      await chooseFile(
        page,
        async () => {
          await panel(page, 'Game').getByRole('button', { name: 'Add image' }).click()
          await page.getByRole('menuitem', { name: 'Add image from file...' }).click()
        },
        'hero.png',
      )
      const option = panel(page, 'Game')
        .getByRole('listbox', { name: 'Assets' })
        .getByRole('option')
        .filter({ has: page.locator('[data-asset-label]').getByText('hero', { exact: true }) })
      await expect(option).toBeVisible()
      await selectTab(page, name)

      await selectRow(area, 'Generate')
      const references = stagePanel(area, 'References')
      await references.getByRole('button', { name: 'Add a reference' }).click()
      await page.getByRole('menuitem', { name: 'An image asset...' }).click()
      const dialog = page.getByRole('dialog', { name: 'Add an image asset' })
      await dialog.getByRole('button', { name: /hero/ }).click()
      await expect(references.getByRole('textbox', { name: 'Name of hero' })).toBeVisible()
      followed = await references.locator('img').first().getAttribute('src')

      // The service has 8 different pictures: steps 7 and 9 make one each, and step 10 makes two.
      const count = stagePanel(area, 'Generate').getByRole('textbox', { name: 'Number of pictures', exact: true })
      await count.fill('1')
      await count.press('Enter')
      before = service.requests().length
      await generate(area).click()
      await expect(picture(area, 'Generate 2.1')).toBeVisible({ timeout: RUN_MS })
      const sent = service.requests().slice(before)
      expect(sent.map(({ path }) => path)).toEqual(['/v2/generate-image-v2'])
      const body = sent[0]?.body as { reference_images: { usage_description: string }[] }
      expect(body.reference_images.map(({ usage_description }) => usage_description)).toEqual(['hero'])
    })

    await test.step('step 8: a new picture of hero makes Generate out of date', async () => {
      await selectTab(page, 'Game')
      await panel(page, 'Game')
        .getByRole('listbox', { name: 'Assets' })
        .getByRole('option')
        .filter({ has: page.locator('[data-asset-label]').getByText('hero', { exact: true }) })
        .click()
      await panel(page, 'Game').getByRole('button', { name: 'Edit image' }).click()
      const hero = panel(page, 'hero')
      await selectRow(hero, 'File')
      await chooseFile(
        page,
        () => stagePanel(hero, 'File').getByRole('button', { name: 'Choose a file...' }).click(),
        'Gold Ring.png',
      )
      await selectTab(page, name)
      await expect(row(area, 'Generate').locator('[data-row-badge]')).toHaveText('Out of date', { timeout: WAIT })
      await expect
        .poll(() => stagePanel(area, 'References').locator('img').first().getAttribute('src'), { timeout: WAIT })
        .not.toBe(followed)
    })

    await test.step('step 9: Refine sends edit-images-v2', async () => {
      await selectRow(area, 'Generate')
      before = service.requests().length
      await area.getByRole('checkbox', { name: 'Refine from Generate 2.1' }).check()
      await area.getByRole('textbox', { name: 'Instructions', exact: true }).fill('longer wings')
      await area.getByRole('button', { name: 'Refine', exact: true }).click()
      await expect(area.locator('[data-picture]').filter({ hasText: 'from Generate 2.1' })).toHaveCount(1, {
        timeout: RUN_MS,
      })
      const sent = service.requests().slice(before)
      expect(sent.map(({ path }) => path)).toEqual(['/v2/edit-images-v2'])
      const body = sent[0]?.body as { method: string; description: string; edit_images: unknown[] }
      expect(body).toMatchObject({ method: 'edit_with_text', description: 'longer wings' })
      expect(body.edit_images).toHaveLength(1)
      expect(body).not.toHaveProperty('reference_images')
    })

    await test.step('step 10: Stop after the second picture keeps two pictures', async () => {
      const count = stagePanel(area, 'Generate').getByRole('textbox', { name: 'Number of pictures', exact: true })
      await count.fill('4')
      await count.press('Enter')
      const pictures = area.locator('[data-picture]')
      const earlier = await pictures.count()
      service.hold()
      let next = arrival(service)
      await generate(area).click()
      await next
      for (let second = 0; second < 2; second++) {
        next = arrival(service)
        service.release()
        service.hold()
        await next
      }
      await area.getByRole('button', { name: 'Stop', exact: true }).click()
      await expect(
        stagePanel(area, 'Generate').getByText('2 of 4 pictures were made: The task was stopped.'),
      ).toBeVisible({ timeout: RUN_MS })
      await expect(pictures).toHaveCount(earlier + 2)
    })
  } finally {
    service.release()
    for (const server of started.splice(0)) {
      await endServer(server.child, server.output, STOP_MS)
    }
    await service.close()
    await rm(folder, { recursive: true, force: true })
  }
})
