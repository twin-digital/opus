/**
 * The server `--tasks`, the fake image service, the link client, and the page of the specs `tasks.*.guide.spec.ts`.
 * Each spec starts its own server in its own process group, on its own copy of the fixture `tasks-status` or
 * `tasks-milestone`. The spec `task-wish.guide.spec.ts` starts the server `--task-wish` in the same way.
 */
import { expect as baseExpect, test as baseTest, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync, watch } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { FAKE_IMAGE_PATH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { createSecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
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
export const CLIENT_MS = 30_000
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

/**
 * The components of `Generator` and `Trim` of the fixture `tasks-milestone`.
 */
export const G = 'c_2a7f4c19-8e53-4b06-9d12-c5e0a8f3b764'
export const T = 'c_e8b35d02-4a91-4f7c-a6e8-0d1c9b52f3a7'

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
   * The URL of the line `wishem: link at`.
   */
  linkUrl: () => string
  /**
   * Resolves when the output has a line that passes `check`: now, or later.
   */
  line: (check: (line: string) => boolean) => Promise<void>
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
  start: (fixture?: 'tasks-milestone') => Promise<TasksServer>
  /**
   * Starts the server `--task-wish` with the address of an image service.
   */
  startTaskWish: (service: string) => Promise<TasksServer>
  /**
   * Starts the fake image service of the test. `url` is the address of its image route.
   */
  startService: (key?: string) => Promise<{ service: FakeImageService; url: string; missing: string }>
  /**
   * Runs `scripts/link-rewind.ts` for a component, and gives its exit code and its lines.
   */
  rewind: (linkUrl: string, component: string) => Promise<{ code: number | null; lines: string[] }>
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

const spawnNode = (args: string[], children: ChildProcess[]) => {
  const child = spawn('node', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  children.push(child)
  return child
}

const startServer = async (
  mode: 'tasks' | 'task-wish',
  options: string[],
  children: ChildProcess[],
): Promise<TasksServer> => {
  const { port } = new URL(e2eUrl(mode))
  const child = spawnNode(['scripts/e2e-server.ts', `--${mode}`, '--port', port, ...options], children)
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
    linkUrl: () => {
      const url = /^wishem: link at (\S+)$/m.exec(output)?.[1]
      if (url === undefined) {
        throw new Error(`No line of the link:\n${output}`)
      }
      return url
    },
    line: async (check) => {
      let off: () => void = () => undefined
      const found = new Promise<void>((resolve) => {
        const read = () => {
          if (output.split('\n').some(check)) {
            resolve()
          }
        }
        // These listeners run after the listeners that add each chunk to `output`.
        child.stdout.on('data', read)
        child.stderr.on('data', read)
        off = () => {
          child.stdout.off('data', read)
          child.stderr.off('data', read)
        }
        read()
      })
      try {
        await within(found, 'line of the server', LINE_MS)
      } finally {
        off()
      }
    },
    stop: async () => {
      signalGroup(child, 'SIGTERM')
      await within(exit, 'stop of the server', STOP_MS)
    },
  }
}

const rewindClient = (linkUrl: string, component: string, children: ChildProcess[]) => {
  const child = spawnNode(['scripts/link-rewind.ts', '--url', linkUrl, '--component', component], children)
  let output = ''
  const onData = (chunk: Buffer) => {
    output += chunk.toString()
  }
  child.stdout.on('data', onData)
  child.stderr.on('data', onData)
  const done = new Promise<{ code: number | null; lines: string[] }>((resolve) => {
    child.once('close', (code) => {
      resolve({ code, lines: output.split('\n').filter((line) => line !== '') })
    })
  })
  return within(done, 'end of the link client', CLIENT_MS)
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
        start: (fixture) => {
          const option = fixture === undefined ? [] : ['--tasks-fixture', fixture]
          return startServer('tasks', ['--tasks-root', folder, ...option], children)
        },
        startTaskWish: (url) => startServer('task-wish', ['--service', url], children),
        startService: async (key = 'test-key') => {
          service = await within(startFakeImageService({ key }), 'start of the service', SERVICE_MS)
          return { service, url: `${service.url}${FAKE_IMAGE_PATH}`, missing: `${service.url}/missing` }
        },
        rewind: (linkUrl, component) => rewindClient(linkUrl, component, children),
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
 * Writes a key into the secret store of the server of this folder.
 */
export const writeKey = (folder: string, name: string, value: string) => {
  const store = createSecretStore({ file: join(folder, 'store', 'secrets.json') })
  return within(store.set(name, value), 'write of the key', FILE_MS)
}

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
 * Waits until the file holds a fact for the component: now, and after each change in its folder.
 */
export const factWritten = async (folder: string, component = C) => {
  let close: () => void = () => undefined
  const written = new Promise<void>((resolve) => {
    const check = () => {
      if (factsOf(folder)?.[component] !== undefined) {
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

/**
 * The view of a component.
 */
export const view = (page: Page, component: string) => page.locator(`[data-wishem-component="${component}"]`)

export const open = async (page: Page, component = C) => {
  await page.goto('/', { timeout: PAGE_MS })
  await expect(view(page, component).getByRole('status')).toBeVisible({ timeout: PAGE_MS })
}

/**
 * The view of the component of `Generator`.
 */
export const generator = (page: Page) => view(page, C)

/**
 * The badges, the error, and the refusal of the status of `Generator`.
 */
export const status = (page: Page) => generator(page).getByRole('status')

export const generate = (page: Page) => generator(page).getByRole('button', { name: 'Generate' }).click()

/**
 * Selects the model and the one entity of a type in the product panel.
 */
export const inspect = async (page: Page, model: 'Workbench' | 'Product', type: 'Generator' | 'Shot' | 'Trim') => {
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
