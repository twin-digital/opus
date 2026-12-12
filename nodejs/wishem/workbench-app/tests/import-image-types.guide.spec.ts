// Steps 1, 2, and 3.2 of "The test guide" of the change 1650-import-jpeg-webp, on its own servers (one at a time).
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { assetCount, dropFiles } from './import-support.js'
import { e2eUrl } from './e2e-urls.js'
import { endServer } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const sample = join(root, '..', 'sample-product')
const fixtures = join(import.meta.dirname, 'fixtures', 'image-types')
const LAUNCHER = join(root, '..', 'workbench-archive', 'src', 'launcher', 'new-project.ts')

/**
 * The limits: the start of a server (expected under 10 s), its stop (expected under 2 s), and each other wait
 * (expected under 1 s).
 *
 * Test 1 has 1 start and 1 stop with its kill (60 s) and 32 other waits (320 s). Test 2 has the same start and
 * stop (60 s) and 12 other waits (120 s). Test 3 has the same start and stop (60 s) and 22 other waits (220 s).
 * Each test limit is the sum plus 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const WAIT = 10_000

const expect = baseExpect.configure({ timeout: WAIT })

const GOLD = [0xc8, 0xa0, 0x30]
const TYPES = 'The product imports only image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, and audio/wav files.'
const IMAGE_TYPE_FILE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json'
const GIF = Buffer.from('GIF89a\u0001\u0000\u0001\u0000\u0000\u0000\u0000;', 'latin1')

const fixture = (name: string) => readFile(join(fixtures, name))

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

const startServer = async (args: string[], started: Server[]): Promise<Server> => {
  const { port } = new URL(e2eUrl('import-types'))
  const child = spawn('node', ['scripts/start.ts', ...args, '--port', port, '--hub-port', '0', '--no-view-types'], {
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
  return server
}

const stopAll = async (started: Server[]) => {
  for (const server of started.splice(0)) {
    await endServer(server.child, server.output, STOP_MS)
  }
}

/**
 * A new project made by the code of the launcher of `wishem new`, with the arguments of `wishem workbench`.
 */
const newProjectIn = async (folder: string): Promise<string[]> => {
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

const names = async (folder: string) => readdir(folder).catch(() => [] as string[])

/**
 * The entries of `asset-files.json`, or none while the file is missing: a poll that throws does not try again.
 */
const assetMap = async (model: string) => {
  const text = await readFile(join(model, 'asset-files.json'), 'utf8').catch(() => '')
  return text === '' ? [] : (JSON.parse(text) as { files: { path: string; asset: string }[] }).files
}

const lines = (page: Page) => page.locator('[data-assets] [role="status"]:not(.sr-only) li')

/**
 * The natural size and the first pixel of each `img` that `selector` finds.
 */
const pictures = (page: Page, selector: string) =>
  page.evaluate((css) => {
    return [...document.querySelectorAll<HTMLImageElement>(css)].map((image) => {
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      const pixel: number[] = []
      if (image.naturalWidth > 0 && context !== null) {
        context.drawImage(image, 0, 0)
        pixel.push(...context.getImageData(0, 0, 1, 1).data)
      }
      return { width: image.naturalWidth, height: image.naturalHeight, pixel }
    })
  }, selector)

const isGold = (pixel: number[]) => GOLD.every((value, channel) => Math.abs((pixel[channel] ?? -999) - value) <= 12)

test('step 1: a JPEG and a WebP file in a new project', async ({ page }) => {
  test.setTimeout(456_000)
  const folder = await mkdtemp(join(root, '.e2e-import-types-'))
  const started: Server[] = []
  try {
    const args = await newProjectIn(folder)
    const model = args[args.indexOf('--product') + 1] ?? ''
    await startServer(args, started)
    await page.goto('/', { timeout: WAIT })
    await expect(page.getByRole('button', { name: 'Import files' })).toBeEnabled()

    await dropFiles(page, [
      { name: 'gold.jpg', type: 'image/jpeg', bytes: await fixture('gold.jpg') },
      { name: 'gold.webp', type: 'image/webp', bytes: await fixture('gold.webp') },
    ])
    await expect(lines(page)).toHaveText(['gold.jpgImported', 'gold.webpImported'])
    await expect.poll(() => assetCount(page), { timeout: WAIT }).toBe(2)
    await expect
      .poll(
        async () => (await pictures(page, '[data-assets] li img')).map((p) => [p.width, p.height, isGold(p.pixel)]),
        {
          timeout: WAIT,
        },
      )
      .toEqual([
        [8, 8, true],
        [8, 8, true],
      ])
    await expect.poll(() => names(join(model, 'assets')), { timeout: WAIT }).toEqual(['gold.jpg', 'gold.webp'])

    // The name `x.png` holds the bytes of a JPEG: the file gets the extension of its type.
    await dropFiles(page, [{ name: 'x.png', type: 'image/png', bytes: await fixture('gold-2.jpg') }])
    await expect(lines(page).last()).toHaveText('x.pngImported')
    await expect.poll(() => names(join(model, 'assets')), { timeout: WAIT }).toEqual(['gold.jpg', 'gold.webp', 'x.jpg'])
    // The server writes the map after it shows the line Imported.
    await expect
      .poll(async () => (await assetMap(model)).map((file) => file.path), { timeout: WAIT })
      .toContain('assets/x.jpg')

    // A GIF file gets the text with the list of the six types, and no file.
    const before = await names(join(model, 'assets'))
    await dropFiles(page, [{ name: 'ring.gif', type: 'image/gif', bytes: GIF }])
    await expect(lines(page).last()).toHaveText(`ring.gif${TYPES}`)
    expect(await names(join(model, 'assets'))).toEqual(before)
  } finally {
    await stopAll(started)
    await rm(folder, { recursive: true, force: true })
  }
})

test('step 2: a product that accepts only PNG refuses a JPEG file', async ({ page }) => {
  test.setTimeout(240_000)
  const folder = await mkdtemp(join(root, '.e2e-import-types-'))
  const started: Server[] = []
  try {
    const args = await newProjectIn(folder)
    const model = args[args.indexOf('--product') + 1] ?? ''
    const file = join(model, 'definitions', IMAGE_TYPE_FILE)
    const text = await readFile(file, 'utf8')
    expect(text).toContain('"image/*"')
    await writeFile(file, text.replace('"image/*"', '"image/png"'))
    await startServer(args, started)
    await page.goto('/', { timeout: WAIT })
    await expect(page.getByRole('button', { name: 'Import files' })).toBeEnabled()

    const assets = await names(join(model, 'assets'))
    const blobs = await names(join(model, '.wishem', 'blobs'))
    await dropFiles(page, [{ name: 'gold.jpg', type: 'image/jpeg', bytes: await fixture('gold.jpg') }])
    await expect(lines(page)).toHaveText([
      'gold.jpgThe product imports only image/png, audio/ogg, audio/mpeg, and audio/wav files.',
    ])
    expect(await names(join(model, 'assets'))).toEqual(assets)
    expect(await names(join(model, '.wishem', 'blobs'))).toEqual(blobs)
  } finally {
    await stopAll(started)
    await rm(folder, { recursive: true, force: true })
  }
})

test('step 3.2: the stage draws an imported JPEG image', async ({ page }) => {
  test.setTimeout(360_000)
  const folder = await mkdtemp(join(root, '.e2e-import-types-'))
  const started: Server[] = []
  try {
    const product = join(folder, 'model')
    const scripts = join(folder, 'scripts')
    const views = join(root, `.e2e-import-types-views-${String(Date.now())}`)
    await cp(join(sample, 'model'), product, { recursive: true })
    // The entity with a Sprite component and no value joins the model of the copy.
    const stateFile = join(product, 'state.json')
    const state = JSON.parse(await readFile(stateFile, 'utf8')) as { entities: unknown[] }
    const entity = JSON.parse(await readFile(join(root, 'tests', 'fixtures', 'type-panel', 'entity.json'), 'utf8'))
    await writeFile(stateFile, `${JSON.stringify({ ...state, entities: [...state.entities, entity] }, null, 2)}\n`)
    await cp(join(sample, 'scripts'), scripts, { recursive: true })
    try {
      // The views need the `node_modules` of the package, so the copy is in the package folder.
      await cp(join(sample, 'views', 'react'), views, {
        recursive: true,
        filter: (source) => !/\.test\.tsx?$/.test(source),
      })
      await startServer(['--product', product, '--product-scripts', scripts, '--product-views', views], started)
      await page.goto('/', { timeout: WAIT })
      await expect(page.getByRole('button', { name: 'Import files' })).toBeEnabled()

      await dropFiles(page, [{ name: 'gold.jpg', type: 'image/jpeg', bytes: await fixture('gold.jpg') }])
      await expect(lines(page).last()).toHaveText('gold.jpgImported')
      let id = ''
      await expect
        .poll(
          async () => {
            id = (await assetMap(product)).find((entry) => entry.path === 'assets/gold.jpg')?.asset ?? ''
            return id !== ''
          },
          { timeout: WAIT },
        )
        .toBe(true)
      await page.getByRole('navigation', { name: 'Entities' }).getByRole('button').last().click({ timeout: WAIT })
      await page.getByRole('combobox', { name: 'image' }).selectOption(id, { timeout: WAIT })
      await page.getByRole('button', { name: 'Run', exact: true }).click({ timeout: WAIT })
      await expect
        .poll(async () => (await pictures(page, 'section[aria-label="Stage"] img')).map((p) => [p.width, p.height]), {
          timeout: WAIT,
        })
        .toEqual([[8, 8]])
      const shown = (await pictures(page, 'section[aria-label="Stage"] img')).at(0)
      expect(isGold(shown?.pixel ?? [])).toBe(true)
    } finally {
      await stopAll(started)
      await rm(views, { recursive: true, force: true })
    }
  } finally {
    await stopAll(started)
    await rm(folder, { recursive: true, force: true })
  }
})
