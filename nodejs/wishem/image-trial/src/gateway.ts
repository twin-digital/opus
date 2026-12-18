import { appendFile, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { join } from 'node:path'
import { timingSafeEqual } from 'node:crypto'
import { secretStoreFile, SecretStoreError, userSecretReader } from '@thrashplay/wishem-host-nodejs/secret-store'
import { readAssetSlots, slotFile } from '@thrashplay/wishem-trial-game'
import { RunError, type RunLimits } from './config.js'
import { createPricer, usdText } from './price.js'
import { readRun, type RunFacts } from './run.js'

/**
 * One line of `private/gateway.jsonl`: one image request. The line of a read of a job that gives a cost holds the change
 * of the cost of the job (the cost of the answer minus the reserved price).
 */
export interface GatewayLine {
  at: string
  method: string
  path: string
  status: number
  asset?: string
  slot?: string
  price?: number
  cost?: number
  refused?: string
}

/**
 * The options of `startGateway`. `key`, `clock`, and `timeoutMs` are for tests.
 */
export interface GatewayOptions {
  run: string
  port?: number
  imageService?: string
  key?: string
  clock?: () => number
  timeoutMs?: number
}

const PRIVATE = 'private'
const DEFAULT_SERVICE = 'https://api.pixellab.ai'
const SERVICE_TIMEOUT_MS = 300_000
const BODY_LIMIT = 1024 * 1024
const MINUTE_MS = 60_000
const JOB_PATH = /^\/v2\/background-jobs\/[^/]+$/

const missing = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'

const readOrNull = async (file: string): Promise<string | null> =>
  readFile(file, 'utf8').catch((error: unknown) => {
    if (missing(error)) {
      return null
    }
    throw error
  })

const isTable = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Reads a record file of lines of JSON. Rejects with the file and the number of a line that is not a table.
 */
export const readJsonLines = async (file: string): Promise<Record<string, unknown>[]> => {
  const text = await readOrNull(file)
  if (text === null) {
    return []
  }
  const lines: Record<string, unknown>[] = []
  const rows = text.split('\n')
  for (const [index, row] of rows.entries()) {
    if (row === '') {
      continue
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(row)
    } catch {
      throw new RunError(`${file}:${String(index + 1)} is not correct.`)
    }
    if (!isTable(parsed)) {
      throw new RunError(`${file}:${String(index + 1)} is not correct.`)
    }
    lines.push(parsed)
  }
  return lines
}

/**
 * Reads the record of the image requests of a run.
 */
export const readGatewayRecord = async (run: string): Promise<readonly GatewayLine[]> =>
  (await readJsonLines(join(run, PRIVATE, 'gateway.jsonl'))) as unknown as GatewayLine[]

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return !(typeof error === 'object' && error !== null && 'code' in error && error.code === 'ESRCH')
  }
}

/**
 * Takes the lock file of the run. A lock of a process that is gone is removed.
 */
const takeLock = async (file: string): Promise<void> => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await writeFile(file, `${String(process.pid)}\n`, { flag: 'wx', mode: 0o600 })
      return
    } catch (error) {
      if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'EEXIST') {
        throw error
      }
    }
    const pid = Number.parseInt((await readOrNull(file)) ?? '', 10)
    if (Number.isInteger(pid) && pid > 0 && isAlive(pid)) {
      throw new RunError(`the run has a gateway (process ${String(pid)}).`)
    }
    await rm(file, { force: true })
  }
  throw new RunError('the run has a gateway.')
}

/**
 * Reads the image service key from the secret store of the user.
 */
export const readKey = async (): Promise<string> => {
  const file = secretStoreFile()
  try {
    const pixellab = (await userSecretReader()(['pixellab'])).pixellab as string | undefined
    if (pixellab === undefined) {
      throw new RunError(`the secret "pixellab" is not in the secret store ${file}.`)
    }
    return pixellab
  } catch (error) {
    if (error instanceof SecretStoreError) {
      throw new RunError(error.message)
    }
    throw error
  }
}

const sameText = (left: string, right: string): boolean => {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

const readBody = async (request: IncomingMessage): Promise<Buffer | undefined> => {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const part = chunk as Buffer
    size += part.length
    if (size > BODY_LIMIT) {
      return undefined
    }
    chunks.push(part)
  }
  return Buffer.concat(chunks)
}

interface Located {
  asset?: string
  slot?: string
}

/**
 * The asset whose components hold the target component, and the slot whose file is the file of that asset.
 */
const locate = async (facts: RunFacts, target: string): Promise<Located> => {
  const model = join(facts.project, 'product', 'model')
  const stateText = await readOrNull(join(model, 'state.json'))
  if (stateText === null) {
    return {}
  }
  const state = JSON.parse(stateText) as { assets?: { id?: string; components?: { id?: string }[] }[] }
  const asset = state.assets?.find(({ components }) => (components ?? []).some(({ id }) => id === target))?.id
  if (asset === undefined) {
    return {}
  }
  const filesText = await readOrNull(join(model, 'asset-files.json'))
  const files =
    filesText === null ? [] : ((JSON.parse(filesText) as { files?: { path: string; asset: string }[] }).files ?? [])
  const slots = (await readAssetSlots(facts.project).catch(() => ({ slots: [] }))).slots
    .map(({ name }) => name)
    .filter((name) => facts.slots === 'all' || facts.slots.includes(name))
  const slot = slots.find((name) =>
    files.some((file) => file.asset === asset && `product/model/${file.path}` === slotFile(name)),
  )
  return slot === undefined ? { asset } : { asset, slot }
}

/**
 * The group of `slot` in `limits.groups`, or undefined.
 */
const groupOf = (limits: RunLimits, slot: string): string | undefined =>
  Object.entries(limits.groups ?? {}).find(([, slots]) => slots.includes(slot))?.[0]

interface Reserved {
  asset?: string
  slot?: string
  price: number
}

/**
 * Starts the gateway of a run. It holds the lock of the run until `close`.
 */
export const startGateway = async (options: GatewayOptions): Promise<{ url: string; close(): Promise<void> }> => {
  const facts = await readRun(options.run)
  const folder = join(options.run, PRIVATE)
  const key = options.key ?? (await readKey())
  const tokenText = await readOrNull(join(folder, 'secrets.json'))
  const token = (JSON.parse(tokenText ?? '{}') as { secrets?: { pixellab?: string } }).secrets?.pixellab
  if (token === undefined) {
    throw new RunError(`${options.run} has no token`)
  }
  const clock = options.clock ?? Date.now
  const service = (options.imageService ?? DEFAULT_SERVICE).replace(/\/+$/, '')
  const timeoutMs = options.timeoutMs ?? SERVICE_TIMEOUT_MS
  const recordFile = join(folder, 'gateway.jsonl')
  const lockFile = join(folder, 'gateway.lock')

  await takeLock(lockFile)
  let server: Server | undefined
  try {
    const price = await createPricer()
    const spent = { run: 0, slots: new Map<string, number>() }
    const add = (slot: string | undefined, cost: number): void => {
      spent.run += cost
      if (slot !== undefined) {
        spent.slots.set(slot, (spent.slots.get(slot) ?? 0) + cost)
      }
    }
    for (const line of await readGatewayRecord(options.run)) {
      if (typeof line.cost === 'number') {
        add(line.slot, line.cost)
      }
    }
    const jobs = new Map<string, Reserved>()
    const write = async (line: GatewayLine): Promise<void> => {
      await appendFile(recordFile, `${JSON.stringify(line)}\n`, { mode: 0o600 })
    }
    const stamp = (): string => new Date(clock()).toISOString()

    const send = (response: ServerResponse, status: number, body: Buffer | string, type = 'application/json') => {
      response.writeHead(status, { 'content-type': type })
      response.end(body)
    }
    const refuse = async (
      response: ServerResponse,
      line: Pick<GatewayLine, 'method' | 'path' | 'asset' | 'slot' | 'price'>,
      reason: string,
    ): Promise<void> => {
      await write({ at: stamp(), ...line, status: 402, refused: reason })
      send(response, 402, JSON.stringify({ detail: reason }))
    }

    const limitReason = (kind: string, limit: number, used: number, cost: number): string | undefined =>
      used + cost - limit > 1e-9 ?
        `The limit of ${kind} is ${usdText(limit)}: ${usdText(used)} is spent, and this request can cost ${usdText(cost)}.`
      : undefined

    const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
      const method = request.method ?? 'GET'
      const url = new URL(request.url ?? '/', 'http://127.0.0.1')
      const { pathname } = url
      if (!pathname.startsWith('/v2/')) {
        send(response, 404, JSON.stringify({ detail: 'Not Found' }))
        return
      }
      const given = request.headers.authorization ?? ''
      if (!sameText(given, `Bearer ${token}`)) {
        send(response, 401, JSON.stringify({ detail: 'Invalid API token' }))
        return
      }
      const body = await readBody(request)
      if (body === undefined) {
        send(response, 413, JSON.stringify({ detail: 'Request too large' }))
        return
      }
      const isRead = method === 'GET'
      if (!isRead && method !== 'POST') {
        send(response, 405, JSON.stringify({ detail: 'Method Not Allowed' }))
        return
      }
      const base = { method, path: pathname }
      let reserved: Reserved | undefined
      let job: Reserved | undefined
      if (isRead) {
        job = JOB_PATH.test(pathname) ? jobs.get(pathname.split('/').pop() ?? '') : undefined
      } else {
        const targetHeader = request.headers['x-wishem-target']
        const target = typeof targetHeader === 'string' && targetHeader !== '' ? targetHeader : undefined
        let parsed: unknown
        try {
          parsed = JSON.parse(body.toString('utf8'))
        } catch {
          parsed = undefined
        }
        const cost = price(pathname.slice('/v2/'.length), parsed)
        const located: Located = target === undefined ? {} : await locate(facts, target)
        const named = { ...base, ...located, price: cost }
        const stateText = await readOrNull(join(folder, 'state.json'))
        const startedAt = (JSON.parse(stateText ?? '{}') as { startedAt?: string }).startedAt
        if (startedAt === undefined) {
          await refuse(response, { ...named }, 'The run has not started.')
          return
        }
        if (clock() - Date.parse(startedAt) > facts.limits.minutes * MINUTE_MS) {
          await refuse(response, named, 'The time of the run ended.')
          return
        }
        const slotReason =
          located.slot === undefined ?
            undefined
          : limitReason(`the slot ${located.slot}`, facts.limits.slotUsd, spent.slots.get(located.slot) ?? 0, cost)
        if (slotReason !== undefined) {
          await refuse(response, named, slotReason)
          return
        }
        const group = located.slot === undefined ? undefined : groupOf(facts.limits, located.slot)
        const groupReason =
          group === undefined || facts.limits.groupUsd === undefined ?
            undefined
          : limitReason(
              `the group ${group}`,
              facts.limits.groupUsd,
              (facts.limits.groups?.[group] ?? []).reduce((sum, slot) => sum + (spent.slots.get(slot) ?? 0), 0),
              cost,
            )
        if (groupReason !== undefined) {
          await refuse(response, named, groupReason)
          return
        }
        const runReason = limitReason('the run', facts.limits.runUsd, spent.run, cost)
        if (runReason !== undefined) {
          await refuse(response, named, runReason)
          return
        }
        if (target === undefined) {
          await refuse(response, named, 'The request names no target.')
          return
        }
        reserved = { ...located, price: cost }
        add(located.slot, cost)
      }

      const headers: Record<string, string> = { authorization: `Bearer ${key}` }
      const type = request.headers['content-type']
      if (typeof type === 'string') {
        headers['content-type'] = type
      }
      let answer: { status: number; type: string; body: Buffer }
      try {
        const forwarded = await fetch(`${service}${pathname}${url.search}`, {
          method,
          headers,
          ...(isRead ? {} : { body }),
          signal: AbortSignal.timeout(timeoutMs),
        })
        answer = {
          status: forwarded.status,
          type: forwarded.headers.get('content-type') ?? 'application/json',
          body: Buffer.from(await forwarded.arrayBuffer()),
        }
      } catch (error) {
        const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
        const status = timedOut ? 504 : 502
        const text = timedOut ? 'The image service did not answer.' : 'The image service is not reachable.'
        let cost: number | undefined
        if (reserved !== undefined) {
          cost = timedOut ? reserved.price : 0
          add(reserved.slot, cost - reserved.price)
        }
        await write({ at: stamp(), ...base, status, ...(reserved ?? {}), ...(cost === undefined ? {} : { cost }) })
        send(response, status, JSON.stringify({ detail: text }))
        return
      }

      let parsedAnswer: unknown
      try {
        parsedAnswer = JSON.parse(answer.body.toString('utf8'))
      } catch {
        parsedAnswer = undefined
      }
      const table = isTable(parsedAnswer) ? parsedAnswer : {}
      const usage = isTable(table.usage) ? table.usage : {}
      const usd = typeof usage.usd === 'number' && Number.isFinite(usage.usd) ? usage.usd : undefined
      let line: GatewayLine
      if (reserved !== undefined) {
        const cost = usd ?? reserved.price
        add(reserved.slot, cost - reserved.price)
        if (typeof table.background_job_id === 'string') {
          jobs.set(table.background_job_id, reserved)
        }
        line = { at: stamp(), ...base, status: answer.status, ...reserved, cost }
      } else {
        line = { at: stamp(), ...base, status: answer.status }
        if (job !== undefined) {
          line = {
            ...line,
            ...(job.asset === undefined ? {} : { asset: job.asset }),
            ...(job.slot === undefined ? {} : { slot: job.slot }),
          }
          if (usd !== undefined && table.status === 'completed') {
            const change = usd - job.price
            add(job.slot, change)
            line.cost = change
            jobs.delete(pathname.split('/').pop() ?? '')
          }
        }
      }
      await write(line)
      send(response, answer.status, answer.body, answer.type)
    }

    server = createServer((request, response) => {
      handle(request, response).catch(() => {
        if (!response.headersSent) {
          send(response, 500, JSON.stringify({ detail: 'The gateway failed.' }))
        } else {
          response.destroy()
        }
      })
    })
    const listening = server
    await new Promise<void>((resolve, reject) => {
      listening.once('error', reject)
      listening.listen(options.port ?? facts.gatewayPort, '127.0.0.1', resolve)
    })
    const address = listening.address()
    const port = typeof address === 'object' && address !== null ? address.port : 0
    let closed = false
    return {
      url: `http://127.0.0.1:${String(port)}`,
      close: async () => {
        if (closed) {
          return
        }
        closed = true
        await new Promise<void>((resolve) => {
          listening.close(() => {
            resolve()
          })
          listening.closeAllConnections()
        })
        await rm(lockFile, { force: true })
      },
    }
  } catch (error) {
    server?.close()
    await rm(lockFile, { force: true })
    throw error
  }
}
