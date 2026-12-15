import { appendFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { startFakeImageService } from './service.js'
import type { FakeImageService } from './service.js'

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

const fail = (message: string, code: number): never => {
  console.error(`fake-image-service: ${message}`)
  process.exit(code)
}

const parsePort = (value: string | undefined): number => {
  if (value === undefined) {
    return 0
  }
  const port = /^\d+$/.test(value) ? Number(value) : NaN
  return port <= 65535 ? port : fail(`the port is not correct: ${value}.`, 2)
}

const parseCount = (option: string, value: string | undefined, min: number): number | undefined => {
  if (value === undefined) {
    return undefined
  }
  const count = /^\d+$/.test(value) ? Number(value) : NaN
  return count >= min ? count : fail(`the value of ${option} is not correct: ${value}.`, 2)
}

const main = async () => {
  let values: {
    port?: string
    log?: string
    sequence?: boolean
    plain?: boolean
    job?: string
    'fail-at'?: string
    hold?: boolean
  }
  try {
    values = parseArgs({
      options: {
        port: { type: 'string' },
        log: { type: 'string' },
        sequence: { type: 'boolean' },
        plain: { type: 'boolean' },
        job: { type: 'string' },
        'fail-at': { type: 'string' },
        hold: { type: 'boolean' },
      },
    }).values
  } catch (error) {
    return fail(errorText(error), 2)
  }
  const key = process.env.WISHEM_FAKE_IMAGE_KEY ?? ''
  if (key === '') {
    return fail('set WISHEM_FAKE_IMAGE_KEY to the key.', 2)
  }
  const port = parsePort(values.port)
  const job = parseCount('--job', values.job, 0)
  const failAt = parseCount('--fail-at', values['fail-at'], 1)
  const { log, plain, hold } = values

  let service: FakeImageService | undefined
  let failed = false
  try {
    service = await startFakeImageService({
      key,
      port,
      images: values.sequence ? 'sequence' : 'same',
      ...(plain ? { plain } : {}),
      ...(job === undefined ? {} : { job }),
      ...(failAt === undefined ? {} : { failAt }),
      ...(hold ? { hold } : {}),
      onLog: (entry) => {
        if (log === undefined || failed) {
          return
        }
        let line: string
        try {
          line = JSON.stringify(entry)
        } catch {
          line = JSON.stringify({ ...entry, body: null })
        }
        try {
          appendFileSync(log, `${line}\n`)
        } catch (error) {
          failed = true
          void (service?.close() ?? Promise.resolve()).finally(() => fail(errorText(error), 1))
        }
      },
    })
  } catch (error) {
    return fail(errorText(error), 1)
  }

  const stop = () => {
    void service.close().then(() => process.exit(0))
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
  console.log(`fake-image-service: listening at ${service.url}`)
}

await main()
