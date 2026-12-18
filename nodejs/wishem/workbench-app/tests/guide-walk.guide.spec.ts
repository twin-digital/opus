/**
 * Does the steps of part 1 of `PROJECT-GUIDE.md` in a new project: the page of the server `--guide-walk`, with the
 * layout that `wishem new` writes. The test reads the steps from the guide, checks that each step names the labels
 * that the test uses, and types the code of the blocks `Player.ts` and `Player.tsx` of the guide into the editor.
 */
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { PROJECT_GUIDE_FILE } from '@thrashplay/wishem-agent/project-guide'
import { e2eUrl } from './e2e-urls.js'
import { endServer, FOLDER_LINE } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')

/**
 * The limits. Each is at least 3 times the expected time: the start of the server (expected under 10 s), the load of
 * the page and the reload after `New view` (expected 2 s), a wait for a result of the page (expected under 1 s), the
 * run of the product (expected 2 s), the game until the player takes the coin (expected 5 s), and the stop of the
 * server (expected under 2 s).
 *
 * The test has 1 start (90 s), 4 loads (120 s), 40 waits (400 s), 1 run (30 s), 1 game (60 s), and 1 stop with its
 * kill (15 s). Measured: the whole test takes 9.3 s to 11.1 s in 5 runs. Its limit is 840 seconds: the sum of 715 s plus 20 percent. Each wait is less than the limit of the test.
 */
const START_MS = 90_000
const READY_MS = 30_000
const WAIT_MS = 10_000
const RUN_MS = 30_000
const GAME_MS = 60_000
const STOP_MS = 15_000
const TEST_MS = 840_000

const expect = baseExpect.configure({ timeout: WAIT_MS })

const guide = readFileSync(PROJECT_GUIDE_FILE, 'utf8')

/**
 * The numbered steps of part 1 of the guide, one text for each step.
 */
const stepsOfPart1 = (text: string): string[] => {
  const start = text.indexOf('## Part 1: Make a game in the page')
  const end = text.indexOf('## Part 2: The files of the project')
  if (start < 0 || end < start) {
    throw new Error('The guide has no part 1 before part 2')
  }
  return text
    .slice(start, end)
    .split(/\r?\n/)
    .filter((line) => /^\d+\. /.test(line))
    .map((line) => line.replace(/^\d+\. /, ''))
}

/**
 * The text of the block after the line `File: \`<path>\`` in part 2.
 */
const blockOf = (text: string, path: string): string => {
  const lines = text.split(/\r?\n/)
  const marker = lines.findIndex((line) => line === `File: \`${path}\``)
  const open = lines.findIndex((line, index) => index > marker && /^```\S*$/.test(line))
  const close = lines.findIndex((line, index) => index > open && line === '```')
  if (marker < 0 || open < 0 || close < 0) {
    throw new Error(`The guide has no block for ${path}`)
  }
  return lines.slice(open + 1, close).join('\n')
}

interface Server {
  child: ChildProcess
  output: () => string
}

const startServer = async (started: Server[]): Promise<Server> => {
  const { port } = new URL(e2eUrl('guide-walk'))
  const child = spawn('node', ['scripts/e2e-server.ts', '--guide-walk', '--port', port], {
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

/**
 * The folder of the project that the server made.
 */
const projectOf = (server: Server): string => {
  const folder = server
    .output()
    .split('\n')
    .filter((line) => line.startsWith(FOLDER_LINE))
    .map((line) => line.slice(FOLDER_LINE.length))
    .find((path) => basename(path).startsWith('.e2e-guide-walk-'))
  if (folder === undefined) {
    throw new Error('The server did not name the folder of the project')
  }
  return join(folder, 'my-game')
}

const FIELDS = ['x', 'move', 'coinX', 'score']

const panel = (page: Page) => page.getByRole('region', { name: 'Component type Player', exact: true })
const runArea = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => page.locator('section[aria-label="Stage"]')
const editor = (page: Page, path: string) => panel(page).getByRole('textbox', { name: `Code of ${path}`, exact: true })

/**
 * Replaces the text of the editor with `text`, and saves it with Ctrl+S.
 */
const typeCode = async (page: Page, path: string, text: string) => {
  await editor(page, path).click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(text)
  await page.keyboard.press('Control+S')
  await expect(panel(page).locator('[data-code-status]')).toHaveText('Saved.')
}

/**
 * Runs `act`, and waits until the page has loaded again and the panel shows.
 */
const reloaded = async (page: Page, act: () => Promise<void>) => {
  await page.evaluate(() => {
    Reflect.set(window, '__guideWalkMark', true)
  })
  await act()
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, '__guideWalkMark') === true).catch(() => true), {
      timeout: READY_MS,
      message: 'the page loads again',
    })
    .toBe(false)
  await expect(panel(page)).toBeVisible({ timeout: READY_MS })
}

interface Step {
  /**
   * Each label that the text of the step must name in code quotes.
   */
  labels: string[]
  act: (page: Page, project: string) => Promise<void>
}

const left = (button: Locator) => button.evaluate((element) => Number.parseFloat((element as HTMLElement).style.left))

const STEPS: Step[] = [
  {
    labels: ['wishem workbench', 'Create entity'],
    act: async (page) => {
      await page.goto('/', { timeout: READY_MS })
      await expect(page.getByText('No entities yet.')).toBeVisible({ timeout: READY_MS })
      await expect(page.getByRole('button', { name: 'Create entity', exact: true })).toBeVisible()
    },
  },
  {
    labels: ['Create entity'],
    act: async (page) => {
      await page.getByRole('button', { name: 'Create entity', exact: true }).click()
      await expect(page.locator('[data-entity-row]')).toHaveCount(1)
      await expect(page.getByRole('heading', { name: 'No components', exact: true })).toBeVisible()
    },
  },
  {
    labels: ['New component type', 'Label', 'Create'],
    act: async (page) => {
      await page.getByRole('button', { name: 'New component type', exact: true }).click()
      await page.getByRole('textbox', { name: 'Label', exact: true }).fill('Player')
      await page.getByRole('button', { name: 'Create', exact: true }).click()
      await expect(panel(page)).toBeVisible()
      await expect(panel(page)).toContainText('No fields')
    },
  },
  {
    labels: ['Add field', 'Label', 'Type', 'number', 'Add'],
    act: async (page) => {
      const area = panel(page)
      for (const label of FIELDS) {
        await area.getByRole('button', { name: 'Add field', exact: true }).click()
        await area.getByRole('textbox', { name: 'Label', exact: true }).fill(label)
        await area.getByRole('combobox', { name: 'Type', exact: true }).click()
        await page.getByRole('option', { name: 'number', exact: true }).click()
        await area.getByRole('button', { name: 'Add', exact: true }).click()
        await expect(area.getByText(`${label} · number`, { exact: true })).toBeVisible()
      }
    },
  },
  {
    labels: ['Back to the product panel', 'Component type', 'Add component'],
    act: async (page) => {
      await page.getByRole('button', { name: 'Back to the product panel' }).click()
      await page.locator('[data-entity-row]').first().click()
      await page.getByRole('combobox', { name: 'Component type', exact: true }).click()
      await page.getByRole('option', { name: 'Player', exact: true }).click()
      await page.getByRole('button', { name: 'Add component', exact: true }).click()
      await expect(page.locator('fieldset[data-component]')).toHaveCount(1)
      await expect(page.locator('fieldset[data-component]')).toContainText('Player')
    },
  },
  {
    labels: ['Player', 'Code', 'New script'],
    act: async (page) => {
      await page.locator('fieldset[data-component]').getByRole('button', { name: 'Player', exact: true }).click()
      await expect(panel(page)).toBeVisible()
      await panel(page).getByRole('tab', { name: 'Code' }).click()
      await panel(page).getByRole('button', { name: 'New script', exact: true }).click()
      await expect(panel(page).locator('[data-new-status]')).toHaveText('Made scripts/Player.ts.')
      await expect(editor(page, 'scripts/Player.ts')).toBeFocused()
    },
  },
  {
    labels: ['Ctrl+A', 'Ctrl+S', 'Saved.'],
    act: async (page, project) => {
      const code = blockOf(guide, 'product/scripts/Player.ts')
      await typeCode(page, 'scripts/Player.ts', code)
      await expect
        .poll(() => readFileSync(join(project, 'product', 'scripts', 'Player.ts'), 'utf8').trim())
        .toBe(code.trim())
    },
  },
  {
    labels: ['New view', 'Ctrl+A', 'Ctrl+S', 'Saved.'],
    act: async (page, project) => {
      await reloaded(page, () => panel(page).getByRole('button', { name: 'New view', exact: true }).click())
      await expect(panel(page).locator('[data-new-status]')).toHaveText('Made views/Player.tsx.')
      const code = blockOf(guide, 'product/views/react/Player.tsx')
      await typeCode(page, 'views/Player.tsx', code)
      await expect
        .poll(() => readFileSync(join(project, 'product', 'views', 'react', 'Player.tsx'), 'utf8').trim())
        .toBe(code.trim())
    },
  },
  {
    labels: ['Back to the product panel', 'Run', 'Product controls'],
    act: async (page) => {
      await page.getByRole('button', { name: 'Back to the product panel' }).click()
      await page.reload({ timeout: READY_MS })
      await runArea(page)
        .getByRole('toolbar', { name: 'Product controls' })
        .getByRole('button', { name: 'Run', exact: true })
        .click()
      await expect(runArea(page).getByRole('status', { name: 'Run state' })).toHaveText('Running', {
        timeout: RUN_MS,
      })
      await expect(stage(page).getByText('Score 0', { exact: true })).toBeVisible({ timeout: RUN_MS })
      await expect(stage(page).getByRole('button', { name: 'Player', exact: true })).toBeVisible()
      await expect(stage(page).getByText('Coin', { exact: true })).toBeVisible()
    },
  },
  {
    labels: ['ArrowRight', 'Score 1'],
    act: async (page) => {
      const player = stage(page).getByRole('button', { name: 'Player', exact: true })
      await stage(page).click()
      await expect(player).toBeFocused()
      const start = await left(player)
      await page.keyboard.down('ArrowRight')
      try {
        await expect.poll(() => left(player), { timeout: GAME_MS }).toBeGreaterThan(start)
        await expect(stage(page).getByText(/^Score [1-9]\d*$/)).toBeVisible({ timeout: GAME_MS })
      } finally {
        await page.keyboard.up('ArrowRight')
      }
    },
  },
]

test('the steps of part 1 of the guide make a game that the arrow keys play', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const started: Server[] = []
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    const texts = stepsOfPart1(guide)
    expect(texts, 'the steps of part 1').toHaveLength(STEPS.length)
    texts.forEach((text, index) => {
      for (const label of STEPS[index].labels) {
        expect(text, `step ${String(index + 1)} names \`${label}\``).toContain(`\`${label}\``)
      }
    })
    const server = await startServer(started)
    const project = projectOf(server)
    for (const [index, step] of STEPS.entries()) {
      await test.step(`step ${String(index + 1)}: ${texts[index]}`, () => step.act(page, project))
    }
    expect(errors).toEqual([])
  } finally {
    for (const { child, output } of started) {
      await endServer(child, output, STOP_MS)
    }
  }
})
