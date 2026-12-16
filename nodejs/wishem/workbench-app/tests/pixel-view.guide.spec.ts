// Runs the steps 1 to 6 of the test guide of the change 2284-asset-pixel-view on its own server `--asset-list`.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { copyFileSync, renameSync } from 'node:fs'
import { basename, join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'
import { endServer, FOLDER_LINE, runEach, signalGroup } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const fixtures = join(import.meta.dirname, 'fixtures', 'pixel-view')
const DOT = join(fixtures, 'dot-8.png')
const GRID = join(fixtures, 'grid-48.png')
const WIDE = join(fixtures, 'wide-80.png')

const TIMES = '×'
const LIMIT_TEXT = `The pixel view shows images up to 64 ${TIMES} 64 px.`

/**
 * The limits: the start of a server (expected under 10 s), its stop (expected under 2 s), and each other wait (expected
 * under 1 s).
 *
 * The test has 1 start (45 s), 1 stop (15 s), 1 cleanup stop with its kill (20 s), and fewer than 70 other waits
 * (700 s). Its limit is 936 seconds: the sum of 780 s plus 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const WAIT = 10_000
const TEST_MS = 936_000

const expect = baseExpect.configure({ timeout: WAIT })

interface Server {
  child: ChildProcess
  output: () => string
}

const startServer = async (started: Server[]): Promise<Server> => {
  const { port } = new URL(e2eUrl('pixel-view'))
  const args = ['scripts/e2e-server.ts', '--asset-list', '--port', port]
  const child = spawn('node', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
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

/**
 * The product folder `P` of the run: the folder of the line `e2e-server: new folder <path>` that ends in
 * `.e2e-asset-list-product-<id>`.
 */
const productFolder = (output: string) => {
  const folder = output
    .split('\n')
    .filter((line) => line.startsWith(FOLDER_LINE))
    .map((line) => line.slice(FOLDER_LINE.length).trim())
    .find((path) => basename(path).startsWith('.e2e-asset-list-product-'))
  if (folder === undefined) {
    throw new Error(`No product folder in the output of the server:\n${output}`)
  }
  return folder
}

/**
 * Rejects when `promise` does not settle in `WAIT` ms.
 */
const within = async <T>(name: string, promise: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timeout of ${String(WAIT)} ms while waiting for: ${name}`))
        }, WAIT)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox({ timeout: WAIT })
  if (!box) {
    throw new Error('The element has no box.')
  }
  return box
}

/**
 * The zoom of the grid, the zoom that the grid area gives for an image of this size, and the width of the grid.
 */
const zoomOf = (grid: Locator, width: number, height: number) =>
  grid.evaluate(
    (element, size) => {
      // The room for the grid is the grid area less 14 px.
      const room = (element.parentElement?.parentElement?.clientWidth ?? 0) - 14
      const expected = Math.max(4, Math.min(32, Math.floor(room / size.width), Math.floor(512 / size.height)))
      return { zoom: Number(element.getAttribute('data-pixel-zoom')), expected, width: element.clientWidth }
    },
    { width, height },
    { timeout: WAIT },
  )

/**
 * Waits until the grid has the zoom of the grid area. Gives that zoom and the width of the grid.
 */
const settledZoom = async (grid: Locator, width: number, height: number) => {
  await expect
    .poll(async () => {
      const found = await zoomOf(grid, width, height)
      return found.zoom - found.expected
    })
    .toBe(0)
  return zoomOf(grid, width, height)
}

/**
 * The color of the screen at a point of the viewport.
 */
const colorAt = async (page: Page, x: number, y: number) => {
  const clip = { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1 }
  const shot = await page.screenshot({ clip, scale: 'css', timeout: WAIT })
  return within(
    'the color of a screenshot',
    page.evaluate(async (data) => {
      const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const context = new OffscreenCanvas(1, 1).getContext('2d')
      context?.drawImage(bitmap, 0, 0)
      return Array.from(context?.getImageData(0, 0, 1, 1).data.slice(0, 3) ?? [])
    }, shot.toString('base64')),
  )
}

/**
 * The viewport and each ancestor that clips the element on the left or on the right.
 */
const clippedBy = (locator: Locator) =>
  locator.evaluate(
    (element) => {
      const box = element.getBoundingClientRect()
      const found: string[] = []
      if (box.left < -0.5 || box.right > document.documentElement.clientWidth + 0.5) {
        found.push('viewport')
      }
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        const outer = parent.getBoundingClientRect()
        const clips = getComputedStyle(parent).overflowX !== 'visible'
        if (clips && (box.left < outer.left - 0.5 || box.right > outer.right + 0.5)) {
          found.push(`${parent.tagName} ${parent.className}`)
        }
      }
      return found
    },
    undefined,
    { timeout: WAIT },
  )

const keep = (page: Page) =>
  within(
    'the flag on the window',
    page.evaluate(() => {
      ;(window as unknown as { kept: boolean }).kept = true
    }),
  )

const isKept = (page: Page) =>
  within(
    'the flag on the window',
    page.evaluate(() => (window as unknown as { kept?: boolean }).kept),
  )

/**
 * A hand edit of the asset file: a temporary file, then a rename.
 */
const save = (file: string, image: string) => {
  copyFileSync(image, `${file}.tmp`)
  renameSync(`${file}.tmp`, file)
}

test('steps 1 to 6: the pixel view of an asset', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const started: Server[] = []
  try {
    // Step 1: the server and its product folder.
    const server = await startServer(started)
    const folder = productFolder(server.output())

    // Step 2: the pixel view of an 8 by 8 image below the header.
    await page.goto('/', { timeout: WAIT })
    const assets = page.locator('section[aria-label="Assets"]')
    const chooser = page.waitForEvent('filechooser', { timeout: WAIT })
    await page.getByRole('button', { name: 'Add image' }).click({ timeout: WAIT })
    await page.getByRole('menuitem', { name: 'Add image from file...' }).click({ timeout: WAIT })
    await (await chooser).setFiles(DOT, { timeout: WAIT })
    await assets.getByRole('option', { name: /^dot-8\b/ }).click({ timeout: WAIT })
    const inspector = page.locator('section[aria-label="dot-8"]')
    const view = inspector.locator('[data-pixel-view]')
    const label = view.locator('[data-pixel-label]')
    const grid = view.locator('[data-pixel-zoom]')
    const image = view.locator('img')
    const columns = view.locator('[data-pixel-col]')
    const rows = view.locator('[data-pixel-row]')
    await expect(label.locator('span')).toHaveText(['Pixel view', `8 ${TIMES} 8 px`])
    await expect(label).toHaveCSS('text-transform', 'uppercase')
    const header = await boxOf(inspector.locator('dl').first().locator('..'))
    expect((await boxOf(view)).y).toBeGreaterThanOrEqual(header.y + header.height)
    const eight = ['0', '1', '2', '3', '4', '5', '6', '7']
    await expect(columns).toHaveText(eight)
    await expect(rows).toHaveText(eight)
    await expect(view.locator('[data-pixel-line="col"]')).toHaveCount(7)
    await expect(view.locator('[data-pixel-line="row"]')).toHaveCount(7)
    await expect(image).toHaveJSProperty('naturalWidth', 8)
    await expect(image).toBeVisible()
    const { zoom } = await settledZoom(grid, 8, 8)
    // The red square is below the number 5 and beside the number 7.
    await view.locator('[data-pixel-row="7"]').scrollIntoViewIfNeeded({ timeout: WAIT })
    const column = await boxOf(view.locator('[data-pixel-col="5"]'))
    const row = await boxOf(view.locator('[data-pixel-row="7"]'))
    const picture = await boxOf(image)
    const x = column.x + column.width / 2
    const y = row.y + row.height / 2
    expect(Math.floor((x - picture.x) / zoom)).toBe(5)
    expect(Math.floor((y - picture.y) / zoom)).toBe(7)
    await expect
      .poll(async () => {
        const [red, green, blue] = await colorAt(page, x, y)
        return red > 200 && green < 60 && blue < 60
      })
      .toBe(true)
    // The square to its left is white.
    expect(Math.min(...(await colorAt(page, x - zoom, y)))).toBeGreaterThan(240)

    // Step 3: a 48 by 48 image in the same asset file, with no reload.
    await keep(page)
    const file = join(folder, 'assets', 'dot-8.png')
    save(file, GRID)
    await expect(label.locator('span').nth(1)).toHaveText(`48 ${TIMES} 48 px`)
    await expect(image).toHaveJSProperty('naturalWidth', 48)
    await expect(image).toHaveCSS('image-rendering', 'pixelated')
    await expect(columns.first()).toHaveText('0')
    await expect(columns.last()).toHaveText('47')
    const numbers = (await within('the column numbers', columns.allTextContents())).map(Number)
    expect(numbers.slice(1, -1).filter((number) => number % 4 !== 0)).toEqual([])
    const full = await settledZoom(grid, 48, 48)
    expect(full.width % 48).toBe(0)
    expect(full.width).toBeGreaterThanOrEqual(192)
    expect(await isKept(page)).toBe(true)

    // Step 4: an image over the limit has no grid.
    save(file, WIDE)
    await expect(label.locator('span').nth(1)).toHaveText(`80 ${TIMES} 16 px`)
    await expect(view.getByText(LIMIT_TEXT, { exact: true })).toBeVisible()
    await expect(grid).toHaveCount(0)
    await expect(image).toHaveCount(0)
    expect(await isKept(page)).toBe(true)

    // Step 5: at 390 pixels, the full grid is in the inspector.
    save(file, GRID)
    await expect(label.locator('span').nth(1)).toHaveText(`48 ${TIMES} 48 px`)
    await within('the viewport', page.setViewportSize({ width: 390, height: 844 }))
    await expect(image).toHaveJSProperty('naturalWidth', 48)
    const last = view.locator('[data-pixel-col="47"]')
    await expect(last).toHaveText('47')
    await settledZoom(grid, 48, 48)
    for (const part of [grid, last]) {
      await expect.poll(() => clippedBy(part)).toEqual([])
      const outer = await boxOf(inspector)
      const box = await boxOf(part)
      expect(box.x).toBeGreaterThanOrEqual(outer.x)
      expect(box.y).toBeGreaterThanOrEqual(outer.y)
      expect(box.x + box.width).toBeLessThanOrEqual(outer.x + outer.width)
      expect(box.y + box.height).toBeLessThanOrEqual(outer.y + outer.height)
    }
    const area = grid.locator('xpath=../..')
    expect(await area.evaluate((e) => e.scrollWidth - e.clientWidth, undefined, { timeout: WAIT })).toBe(0)
    expect(
      await page.locator('html').evaluate((e) => e.scrollWidth - e.clientWidth, undefined, { timeout: WAIT }),
    ).toBe(0)
    expect(await isKept(page)).toBe(true)

    // Step 6: Ctrl+C ends the process.
    const closed = new Promise<boolean>((resolve) => {
      server.child.once('close', () => {
        resolve(true)
      })
    })
    signalGroup(server.child, 'SIGINT')
    let timer: NodeJS.Timeout | undefined
    const late = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => {
        resolve(false)
      }, STOP_MS)
    })
    try {
      expect(await Promise.race([closed, late]), server.output()).toBe(true)
    } finally {
      clearTimeout(timer)
    }
  } finally {
    await runEach(
      started.map(
        ({ child, output }) =>
          () =>
            endServer(child, output, STOP_MS),
      ),
    )
  }
})
