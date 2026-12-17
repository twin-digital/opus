/**
 * The server `--tasks`, the fake image service, the link client, and the page of the specs `tasks.*.guide.spec.ts`.
 * Each spec starts its own server in its own process group, on its own copy of the fixture `tasks-status`,
 * `tasks-milestone`, `motion`, or `run-asset`. The spec `task-wish.guide.spec.ts` starts the server `--task-wish` in the same way.
 */
import { expect as baseExpect, test as baseTest, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync, watch } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { FAKE_IMAGE_PATH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { createSecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import { freePorts } from './free-port.ts'
import { selectedTab, selectTab } from './select-tab.ts'
import { endServer, runEach, signalGroup } from './server-cleanup.ts'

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
   * The URL of the page: the `baseURL` of the test.
   */
  url: string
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
  /**
   * The port of the page for the servers of this test. Each test has its own port.
   */
  port: number
  start: (fixture?: 'tasks-milestone' | 'motion' | 'run-asset') => Promise<TasksServer>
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

interface Started {
  child: ChildProcess
  output: () => string
}

const spawnNode = (args: string[], started: Started[]) => {
  const child = spawn('node', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let text = ''
  const onData = (chunk: Buffer) => {
    text += chunk.toString()
  }
  child.stdout.on('data', onData)
  child.stderr.on('data', onData)
  const output = () => text
  started.push({ child, output })
  return { child, output }
}

const startServer = async (
  mode: 'tasks' | 'task-wish',
  port: number,
  options: string[],
  started: Started[],
): Promise<TasksServer> => {
  const { child, output } = spawnNode(
    ['scripts/e2e-server.ts', `--${mode}`, '--port', String(port), ...options],
    started,
  )
  const exit = new Promise<void>((resolve) => {
    child.once('close', () => {
      resolve()
    })
  })
  const ready = new Promise<void>((resolve, reject) => {
    // This listener runs after the listener that adds each chunk to the output.
    const onData = () => {
      if (/^wishem: workbench at \S+$/m.test(output())) {
        resolve()
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    void exit.then(() => {
      reject(new Error(`The server stopped:\n${output()}`))
    })
  })
  await within(ready, 'start of the server', START_MS)
  return {
    url: `http://127.0.0.1:${String(port)}`,
    lines: () => output().split('\n'),
    linkUrl: () => {
      const url = /^wishem: link at (\S+)$/m.exec(output())?.[1]
      if (url === undefined) {
        throw new Error(`No line of the link:\n${output()}`)
      }
      return url
    },
    line: async (check) => {
      let off: () => void = () => undefined
      const found = new Promise<void>((resolve) => {
        const read = () => {
          if (output().split('\n').some(check)) {
            resolve()
          }
        }
        // These listeners run after the listeners that add each chunk to the output.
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

const rewindClient = (linkUrl: string, component: string, started: Started[]) => {
  const { child, output } = spawnNode(['scripts/link-rewind.ts', '--url', linkUrl, '--component', component], started)
  const done = new Promise<{ code: number | null; lines: string[] }>((resolve) => {
    child.once('close', (code) => {
      resolve({
        code,
        lines: output()
          .split('\n')
          .filter((line) => line !== ''),
      })
    })
  })
  return within(done, 'end of the link client', CLIENT_MS)
}

export const test = baseTest.extend<{ tasks: Tasks; port: number }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright needs the pattern.
  port: async ({}, use) => {
    const [port] = await freePorts(1)
    await use(port)
  },
  baseURL: async ({ port }, use) => {
    await use(`http://127.0.0.1:${String(port)}`)
  },
  tasks: async ({ port }, use) => {
    const folder = await mkdtemp(join(root, '.e2e-tasks-'))
    const started: Started[] = []
    let service: FakeImageService | undefined
    try {
      await use({
        folder,
        port,
        start: (fixture) => {
          const option = fixture === undefined ? [] : ['--tasks-fixture', fixture]
          return startServer('tasks', port, ['--tasks-root', folder, ...option], started)
        },
        startTaskWish: (url) => startServer('task-wish', port, ['--service', url], started),
        startService: async (key = 'test-key') => {
          service = await within(startFakeImageService({ key }), 'start of the service', SERVICE_MS)
          return { service, url: `${service.url}${FAKE_IMAGE_PATH}`, missing: `${service.url}/missing` }
        },
        rewind: (linkUrl, component) => rewindClient(linkUrl, component, started),
      })
    } finally {
      await runEach([
        ...started.map(
          ({ child, output }) =>
            () =>
              endServer(child, output, STOP_MS),
        ),
        () => service && within(service.close(), 'close of the service', SERVICE_MS),
        () => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
      ])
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
  await selectTab(page, component === T ? 'Trim' : 'Generator', PAGE_MS)
  await quickExpect(view(page, component).getByRole('status')).toBeVisible()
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
 * Runs the body on the tab `Game`, which holds the product panel, and selects the tab of before.
 */
const onGameTab = async (page: Page, body: () => Promise<void>) => {
  const before = await selectedTab(page, QUICK_MS)
  await selectTab(page, 'Game', QUICK_MS)
  await body()
  await selectTab(page, before, QUICK_MS)
}

/**
 * Selects the model and the one entity of a type in the product panel.
 */
export const inspect = async (
  page: Page,
  model: 'Workbench (tools)' | 'Game',
  type: 'Ball' | 'Generator' | 'Shot' | 'Trim',
) => {
  await onGameTab(page, async () => {
    await page.getByRole('combobox', { name: 'Model' }).click()
    await page.getByRole('option', { name: model, exact: true }).click()
    await page
      .getByRole('navigation', { name: 'Entities' })
      .getByRole('button', { name: new RegExp(`^${type}`) })
      .click()
  })
}

/**
 * Sets a string field in the inspector.
 */
export const setField = async (page: Page, type: 'Generator' | 'Shot', field: string, value: string) => {
  await onGameTab(page, async () => {
    const box: Locator = page.getByRole('group', { name: type }).getByRole('textbox', { name: field })
    await box.fill(value)
    await box.press('Enter')
    await quickExpect(box).toHaveValue(value)
  })
}
