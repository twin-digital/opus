/**
 * The server `--tasks`, the fake image service, and the page of the specs `tasks.*.guide.spec.ts`.
 * Each spec starts its own server in its own process group, on its own copy of the fixture `tasks-status`.
 */
import { expect as baseExpect, test as baseTest, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync, watch } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { FAKE_IMAGE_PATH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { e2eUrl } from './e2e-urls.ts'

export const START_MS = 45_000
export const PAGE_MS = 15_000
export const STATUS_MS = 10_000
export const STOP_MS = 15_000
export const SERVICE_MS = 10_000
export const REQUEST_MS = 10_000
export const FILE_MS = 10_000
export const LINE_MS = 10_000
export const PLAY_MS = 20_000
export const BACK_MS = 10_000
// Each click, fill, read, and immediate expect (expected under 1 s).
export const QUICK_MS = 3000
export const TEST_MS = 300_000

export const expect = baseExpect.configure({ timeout: STATUS_MS })
export const quickExpect = baseExpect.configure({ timeout: QUICK_MS })

const root = join(import.meta.dirname, '..')

/**
 * The component of `Generator`.
 */
export const C = 'c_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'

export const INVALID_LINE = 'wishem: .wishem/tasks.json is not valid, so it is ignored'

const within = async <T>(promise: Promise<T>, what: string, ms: number): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`No ${what} in ${String(ms)} ms`))
    }, ms)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

export interface TasksServer {
  /**
   * The lines of the output until now.
   */
  lines: () => string[]
  /**
   * Stops the process group with SIGTERM, and waits for the exit.
   */
  stop: () => Promise<void>
}

export interface Tasks {
  /**
   * The folder of the project. Each start of one test uses it.
   */
  folder: string
  start: () => Promise<TasksServer>
  /**
   * Starts the fake image service of the test. `url` is the address of its image route.
   */
  startService: () => Promise<{ service: FakeImageService; url: string; missing: string }>
}

const signalGroup = (child: ChildProcess, signal: NodeJS.Signals) => {
  try {
    if (child.pid !== undefined) {
      process.kill(-child.pid, signal)
    }
  } catch {
    // The group is gone.
  }
}

const startServer = async (folder: string, children: ChildProcess[]): Promise<TasksServer> => {
  const { port } = new URL(e2eUrl('tasks'))
  const child = spawn('node', ['scripts/e2e-server.ts', '--tasks', '--tasks-root', folder, '--port', port], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
  children.push(child)
  let output = ''
  const exit = new Promise<void>((resolve) => {
    child.once('close', () => {
      resolve()
    })
  })
  const ready = new Promise<void>((resolve, reject) => {
    const onData = (chunk: Buffer) => {
      output += chunk.toString()
      if (/^wishem: workbench at \S+$/m.test(output)) {
        resolve()
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    void exit.then(() => {
      reject(new Error(`The server stopped:\n${output}`))
    })
  })
  await within(ready, 'start of the server', START_MS)
  return {
    lines: () => output.split('\n'),
    stop: async () => {
      signalGroup(child, 'SIGTERM')
      await within(exit, 'stop of the server', STOP_MS)
    },
  }
}

export const test = baseTest.extend<{ tasks: Tasks }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright needs the pattern.
  tasks: async ({}, use) => {
    const folder = await mkdtemp(join(root, '.e2e-tasks-'))
    const children: ChildProcess[] = []
    let service: FakeImageService | undefined
    try {
      await use({
        folder,
        start: () => startServer(folder, children),
        startService: async () => {
          service = await within(startFakeImageService({ key: 'test-key' }), 'start of the service', SERVICE_MS)
          return { service, url: `${service.url}${FAKE_IMAGE_PATH}`, missing: `${service.url}/missing` }
        },
      })
    } finally {
      for (const child of children) {
        if (child.exitCode === null && child.signalCode === null) {
          const closed = new Promise<void>((resolve) => {
            child.once('close', () => {
              resolve()
            })
          })
          signalGroup(child, 'SIGTERM')
          await within(closed, 'stop of the server', STOP_MS).catch(() => {
            signalGroup(child, 'SIGKILL')
          })
        }
        signalGroup(child, 'SIGKILL')
      }
      await service?.close()
      await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
  },
})

export const factsFile = (folder: string) => join(folder, 'workbench', 'model', '.wishem', 'tasks.json')

/**
 * The facts of the file, or `undefined` for no file or a text that is not JSON.
 */
export const factsOf = (folder: string): Record<string, unknown> | undefined => {
  try {
    return (JSON.parse(readFileSync(factsFile(folder), 'utf8')) as { facts: Record<string, unknown> }).facts
  } catch {
    return undefined
  }
}

/**
 * Waits until the file holds a fact for `Generator`: now, and after each change in its folder.
 */
export const factWritten = async (folder: string) => {
  let close: () => void = () => undefined
  const written = new Promise<void>((resolve) => {
    const check = () => {
      if (factsOf(folder)?.[C] !== undefined) {
        resolve()
      }
    }
    const watcher = watch(join(folder, 'workbench', 'model', '.wishem'), check)
    close = () => {
      watcher.close()
    }
    check()
  })
  try {
    await within(written, 'fact in the file', FILE_MS)
  } finally {
    close()
  }
}

/**
 * Waits for the next request of the service. Call it before the action that sends the request.
 */
export const requestOf = (service: FakeImageService) => {
  const next = service.nextRequest()
  return () => within(next, 'request at the service', REQUEST_MS)
}

export const open = async (page: Page) => {
  await page.goto('/', { timeout: PAGE_MS })
  await expect(generator(page).getByRole('status')).toBeVisible({ timeout: PAGE_MS })
}

/**
 * The view of the component of `Generator`.
 */
export const generator = (page: Page) => page.locator(`[data-wishem-component="${C}"]`)

/**
 * The badges, the error, and the refusal of the status of `Generator`.
 */
export const status = (page: Page) => generator(page).getByRole('status')

export const generate = (page: Page) => generator(page).getByRole('button', { name: 'Generate' }).click()

/**
 * Selects the model and the one entity of a type in the product panel.
 */
export const inspect = async (page: Page, model: 'Workbench' | 'Product', type: 'Generator' | 'Shot') => {
  await page.getByRole('combobox', { name: 'Model' }).click()
  await page.getByRole('option', { name: model }).click()
  await page.getByRole('button', { name: new RegExp(`^${type}`) }).click()
}

/**
 * Sets a string field in the inspector.
 */
export const setField = async (page: Page, type: 'Generator' | 'Shot', field: string, value: string) => {
  const box: Locator = page.getByRole('group', { name: type }).getByRole('textbox', { name: field })
  await box.fill(value)
  await box.press('Enter')
  await quickExpect(box).toHaveValue(value)
}
