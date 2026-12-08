import { fileURLToPath } from 'node:url'
import { hubInputs, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { openTestLink } from './test-link.js'

const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
/**
 * The limit of the connect and of each submit: at least 3 times the expected time of 1 second.
 */
const LIMIT_MS = 10_000

const within = <T>(what: string, promise: Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no ${what} in ${String(LIMIT_MS)} ms`))
    }, LIMIT_MS)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * A client of the link of a workbench with the fixture `project-views`. `mark` gives a position in the history.
 * `rewind` restores the state and the code of that position.
 */
export const openProjectViewsLink = async (url: string) => {
  const link = await within(
    'connect',
    webSocketChannel(new WebSocket(url)).then((channel) => openTestLink(channel, [{ id: 'guide', kind: 'input' }])),
  )
  const port: Port = link.ports.guide
  return {
    close: () => {
      link.close()
    },
    /**
     * A `set-field` that writes the title `Wishem` again. It gives the `seq` of the position.
     */
    mark: async () => {
      const result = await within(
        'mark',
        port.submit({
          type: 'store/set-field',
          payload: { component: APP_BAR_COMPONENT, field: TITLE, value: 'Wishem' },
        }),
      )
      if (!result.ok) {
        throw new Error(`The mark failed: ${JSON.stringify(result)}`)
      }
      return (result as { seq: number }).seq
    },
    rewind: async (seq: number) => {
      const result = await within('rewind', port.submit(hubInputs.rewind(seq)))
      if (!result.ok) {
        throw new Error(`The rewind to ${String(seq)} failed: ${JSON.stringify(result)}`)
      }
    },
  }
}

/**
 * The command line: `<link> mark` prints the `seq`, and `<link> rewind <seq>` rewinds.
 */
const main = async (args: (string | undefined)[]) => {
  const [url, command, argument] = args
  const valid = command === 'mark' || (command === 'rewind' && /^[0-9]+$/.test(argument ?? ''))
  if (url === undefined || !valid) {
    throw new Error('Usage: project-views-link.ts <link> mark | project-views-link.ts <link> rewind <seq>')
  }
  const client = await openProjectViewsLink(url)
  try {
    if (command === 'mark') {
      console.log(String(await client.mark()))
    } else {
      await client.rewind(Number(argument))
    }
  } finally {
    client.close()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error))
      process.exit(1)
    },
  )
}
