/**
 * Rewinds a workbench to the input before the task mark of a component, then replays it, through the link.
 *
 * Usage: `node link-rewind.ts --component <id> [--url <link>]`. The default URL is `ws://127.0.0.1:4747/link`.
 * Exit code: 0 both rewinds are accepted, 1 a failure, 2 bad options.
 */
import { parseArgs } from 'node:util'
import { taskView, type Model } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel, type RemotePort } from '@thrashplay/wishem-hub'
import type { TasksPart } from '@thrashplay/wishem-update'
import { limitFrom } from './link-rewind-limit.ts'

const USAGE = 'Usage: node link-rewind.ts --component <id> [--url <link>]'
const DEFAULT_URL = 'ws://127.0.0.1:4747/link'
const LIMIT_MS = limitFrom(process.env)

/**
 * A failure that ends the client with its message and exit code 1.
 */
class Failure extends Error {}

const limited = <T>(promise: Promise<T>): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Failure(`no answer in ${String(LIMIT_MS / 1000)} s`))
    }, LIMIT_MS)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

const open = async (url: string, id: string) => {
  try {
    const channel = await webSocketChannel(new WebSocket(url))
    return await openLink(channel, [{ id, kind: 'input' }])
  } catch (error) {
    throw new Failure(`cannot open the link ${url}: ${messageOf(error)}`)
  }
}

/**
 * Sends one rewind and gives the sequence number of its input.
 */
const rewind = async (port: RemotePort, seq: number): Promise<number> => {
  const result = await limited(port.submit(hubInputs.rewind(seq)))
  if (!result.ok) {
    throw new Failure(`the rewind was refused: ${result.reason} ${JSON.stringify(result.problems)}`)
  }
  return result.seq
}

/**
 * Prints the fields and the task of the component.
 */
const report = (port: RemotePort, component: string) => {
  const { store, tasks } = port.read()
  const found = (store as Model).entities.flatMap((entity) => entity.components).find((item) => item.id === component)
  const { status, error, outOfDate } = taskView(tasks, component)
  console.log(`fields: ${JSON.stringify(found?.fields ?? {})}`)
  console.log(`task: ${JSON.stringify({ status, error, outOfDate })}`)
}

const run = async (url: string, component: string) => {
  const id = `rewinder-${String(process.pid)}`
  const link = await limited(open(url, id))
  const port = link.ports[id]
  const tasks = port.read().tasks as Partial<TasksPart> | undefined
  const entry = tasks !== undefined && Object.hasOwn(tasks, component) ? tasks[component] : undefined
  if (entry === undefined) {
    throw new Failure(`the component ${component} has no task entry`)
  }
  const before = entry.seq - 1
  const first = await rewind(port, before)
  console.log(`rewound to ${String(before)} (input ${String(first)})`)
  report(port, component)
  // The input before the first rewind holds the state to restore.
  const second = await rewind(port, first - 1)
  console.log(`replayed to ${String(first - 1)} (input ${String(second)})`)
  report(port, component)
  link.close()
}

const options = (): { url: string; component: string } | undefined => {
  try {
    const { values } = parseArgs({ options: { component: { type: 'string' }, url: { type: 'string' } } })
    const { component, url = DEFAULT_URL } = values
    return component === undefined || component === '' ? undefined : { component, url }
  } catch {
    return undefined
  }
}

const given = options()
if (given === undefined) {
  console.log(USAGE)
  process.exit(2)
}
try {
  await run(given.url, given.component)
  process.exit(0)
} catch (error) {
  console.log(`link-rewind: ${messageOf(error)}`)
  // A socket with no answer keeps the process.
  process.exit(1)
}
