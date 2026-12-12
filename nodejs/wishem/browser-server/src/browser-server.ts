import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { hostname } from 'node:os'
import { join } from 'node:path'
import { idleWatcher } from './idle-watcher.js'
import { endMarkedProcesses } from './marked-processes.js'

const BROWSER_PORT = 3300
/**
 * The variable that marks each process of the command.
 */
const RUN_MARK = 'WISHEM_BROWSER_SERVER_RUN'
/**
 * Milliseconds between the signal to the command and SIGKILL.
 */
const CHILD_GRACE_MS = 15_000

/**
 * What a hook of `BrowserServerOptions` can use.
 */
export interface BrowserServerContext {
  /**
   * The name of the browser container.
   */
  container: string
  /**
   * Runs `docker`. Returns the output, or `undefined` when the command fails.
   */
  docker: (args: string[]) => string | undefined
  /**
   * Writes the message and ends the process with exit code 1.
   */
  fail: (message: string) => never
  /**
   * Polls until the check passes. Stops early when the container, or the process named by `processName`, is not running.
   * `processName` is text in the command line of a process that must stay in the container.
   */
  waitFor: (what: string, check: () => boolean, processName?: string) => Promise<void>
}

export interface BrowserServerOptions {
  /**
   * The folder of the package. The command runs here, and `@playwright/test` resolves from here.
   */
  packageDir: string
  /**
   * The name of the browser container. The default comes from the host name and `packageDir`.
   */
  container?: string
  /**
   * Runs after the Docker check and before the container starts, for example a test build.
   */
  prepare?: (context: Pick<BrowserServerContext, 'fail'>) => void
  /**
   * Runs after the browser server listens and before the command starts, for example to serve files in the container.
   */
  /**
   * Seconds without a client connection after which the container stops itself. Default: no limit.
   * A container with a limit also removes itself when it stops.
   */
  idleLimitSeconds?: number
  /**
   * Labels of the container.
   */
  labels?: Record<string, string>
  afterStart?: (context: BrowserServerContext) => Promise<void>
}

/**
 * Runs a command (the test runner) with the pinned Playwright browser. The command is `process.argv[2]`, with the
 * arguments after it.
 *
 * Starts the browser image on the Docker host and runs the command with `WISHEM_BROWSER_WS_ENDPOINT` set.
 * Removes the container on each exit path. Ends the process with the exit code of the command.
 */
export const runBrowserServer = async (options: BrowserServerOptions): Promise<void> => {
  const { packageDir } = options
  const require = createRequire(join(packageDir, 'package.json'))

  const { version } = JSON.parse(readFileSync(require.resolve('@playwright/test/package.json'), 'utf8')) as {
    version: string
  }
  const image = `mcr.microsoft.com/playwright:v${version}-noble`
  const container =
    options.container ??
    `wishem-playwright-${createHash('sha1').update(`${hostname()}:${packageDir}`).digest('hex').slice(0, 8)}`

  const log = (message: string) => {
    console.log(`browser-server: ${message}`)
  }

  const fail = (message: string): never => {
    console.error(`browser-server: ${message}`)
    process.exit(1)
  }

  const docker = (args: string[]) => {
    try {
      return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
    } catch {
      return undefined
    }
  }

  const [command, ...commandArgs] = process.argv.slice(2)
  if (!command) {
    fail('usage: node browser-server.ts <command> [args...]')
  }

  // Stop early, before any build, when the browser container cannot run.
  if (docker(['info', '--format', '{{.ServerVersion}}']) === undefined) {
    fail(
      'Docker is not available. The screenshot tests run only in the pinned\n' +
        'browser image. Start Docker, or let the pull request checks run the tests.',
    )
  }

  // Removes the browser container. Runs on every exit path.
  let cleanup: (() => void) | undefined = undefined
  let child: ChildProcess | undefined
  let killTimer: NodeJS.Timeout | undefined
  process.on('exit', () => {
    cleanup?.()
  })
  for (const [signal, code] of [
    ['SIGHUP', 129],
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const) {
    process.on(signal, () => {
      if (child) {
        child.kill(signal)
        killTimer ??= setTimeout(() => child?.kill('SIGKILL'), CHILD_GRACE_MS)
      } else {
        process.exit(code)
      }
    })
  }

  options.prepare?.({ fail })

  /**
   * Runs the command and exits with its exit code.
   */
  const run = (env: Record<string, string>) => {
    const markValue = randomBytes(8).toString('hex')
    const mark = `${RUN_MARK}=${markValue}`
    child = spawn(command, commandArgs, {
      cwd: packageDir,
      stdio: 'inherit',
      env: { ...process.env, ...env, [RUN_MARK]: markValue },
    })
    child.on('error', (error) => {
      fail(`cannot run "${command}": ${error.message}`)
    })
    child.on('exit', (code) => {
      clearTimeout(killTimer)
      // A process of the command that stays (a server) would hold its port.
      void endMarkedProcesses(mark).then(() => process.exit(code ?? 1))
    })
  }

  /**
   * The host that publishes the port of the browser server.
   */
  const browserHost = () => {
    if (process.env.WISHEM_BROWSER_HOST) {
      return process.env.WISHEM_BROWSER_HOST
    }
    const endpoint = process.env.DOCKER_HOST ?? docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'])
    if (endpoint && /^(ssh|tcp):\/\//.test(endpoint)) {
      return new URL(endpoint).hostname
    }
    return '127.0.0.1'
  }
  const host = browserHost()
  const isIpv6Loopback = host === '::1' || host === '[::1]'
  const isLoopback = isIpv6Loopback || host === 'localhost' || /^127(\.\d{1,3}){3}$/.test(host)
  const loopbackAddress =
    isIpv6Loopback ? '[::1]'
    : host === 'localhost' ? '127.0.0.1'
    : host
  const publish = isLoopback ? `${loopbackAddress}::${BROWSER_PORT}` : `${BROWSER_PORT}`
  const urlHost = isIpv6Loopback ? '[::1]' : host
  const secretPath = `/${randomBytes(16).toString('hex')}`

  const removeContainer = () => {
    docker(['rm', '-f', container])
  }
  removeContainer()
  cleanup = removeContainer

  const serverCommand = `npx -y playwright@${version} run-server --port ${String(BROWSER_PORT)} --host 0.0.0.0 --path ${secretPath}`
  const started = docker([
    'run',
    '-d',
    '--init',
    '--ipc=host',
    ...(options.idleLimitSeconds === undefined ? [] : ['--rm']),
    ...Object.entries(options.labels ?? {}).flatMap(([name, value]) => ['--label', `${name}=${value}`]),
    '--name',
    container,
    '-p',
    publish,
    image,
    '/bin/sh',
    '-c',
    options.idleLimitSeconds === undefined ?
      serverCommand
    : idleWatcher(serverCommand, BROWSER_PORT, options.idleLimitSeconds),
  ])
  if (started === undefined) {
    fail(`the browser container did not start. Run: docker run ${image}`)
  }
  log(`started ${image} as ${container}`)

  const waitFor = async (what: string, check: () => boolean, processName?: string) => {
    for (let attempt = 0; attempt < 120; attempt++) {
      if (check()) {
        return
      }
      if (docker(['inspect', '-f', '{{.State.Running}}', container]) === 'false') {
        fail(`the browser container stopped before ${what} started. See: docker logs ${container}`)
      }
      const processes = processName === undefined ? undefined : docker(['top', container])
      if (processName !== undefined && processes !== undefined && !processes.includes(processName)) {
        fail(`${processName} stopped before ${what} started.`)
      }
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    fail(`${what} did not start. See: docker logs ${container}`)
  }

  await waitFor('the browser server', () => (docker(['logs', container]) ?? '').includes('Listening on'))

  const port = docker(['port', container, `${BROWSER_PORT}/tcp`])
    ?.split('\n')[0]
    ?.split(':')
    .pop()
  if (!port) {
    fail('Docker gave no published port for the browser server.')
  }

  await options.afterStart?.({ container, docker, fail, waitFor })

  log(`the browser server is at ${host}:${port}`)
  run({ WISHEM_BROWSER_WS_ENDPOINT: `ws://${urlHost}:${port}${secretPath}` })
}
