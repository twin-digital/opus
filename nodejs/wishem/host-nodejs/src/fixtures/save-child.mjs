// A child program of the process tests. `save`: saves files as a person does. `read`: reads a file in a loop.
import fs from 'node:fs'
import path from 'node:path'

const options = JSON.parse(process.argv[2])
const WAYS = ['inplace', 'rename', 'rmnew', 'handle']
const PERIOD = BigInt(options.periodNs ?? 2_000_000)

const spinUntil = (ns) => {
  while (process.hrtime.bigint() < ns) {
    // busy wait for a common start
  }
}

const attempt = (action) => {
  try {
    action()
    return { ok: true }
  } catch (error) {
    return { ok: false, code: error.code }
  }
}

const saveAll = (t0) => {
  const results = []
  let late = 0
  for (let round = 0; round < options.rounds; round += 1) {
    const way = WAYS[round % 4]
    const jitter = BigInt((-110 + ((round * 37) % 261)) * 1000)
    const start = t0 + BigInt(round) * PERIOD + jitter
    const file = path.join(options.dir, `R${String(round)}.ts`)
    const text = `save of round ${String(round)}`
    let fd
    if (way === 'handle') {
      spinUntil(start - 400_000n)
      attempt(() => {
        fd = fs.openSync(file, 'r+')
      })
    }
    if (process.hrtime.bigint() > start + 500_000n) {
      late += 1
    }
    spinUntil(start)
    const result = attempt(() => {
      if (way === 'inplace') {
        fs.writeFileSync(file, text)
      } else if (way === 'rename') {
        const tmp = path.join(options.dir, `.R${String(round)}.save`)
        fs.writeFileSync(tmp, text)
        fs.renameSync(tmp, file)
      } else if (way === 'rmnew') {
        fs.unlinkSync(file)
        fs.writeFileSync(file, text, { flag: 'wx' })
      } else {
        if (fd === undefined) {
          throw new Error('no handle')
        }
        fs.ftruncateSync(fd, 0)
        fs.writeSync(fd, text)
      }
    })
    if (fd !== undefined) {
      fs.closeSync(fd)
    }
    results.push({ round, way, text, ...result })
  }
  return { results, late }
}

const readLoop = async () => {
  const a = 'a'.repeat(options.size)
  const b = 'b'.repeat(options.size)
  const counts = { reads: 0, enoent: 0, bad: 0, badSample: '' }
  let stop = false
  process.on('message', (message) => {
    if (message.op === 'stop') {
      stop = true
    }
  })
  process.send({ op: 'ready' })
  while (!stop) {
    try {
      const text = fs.readFileSync(options.file, 'utf8')
      counts.reads += 1
      if (text !== a && text !== b) {
        counts.bad += 1
        counts.badSample = `${String(text.length)} bytes`
      }
    } catch (error) {
      if (error.code === 'ENOENT') {
        counts.enoent += 1
      } else {
        counts.bad += 1
        counts.badSample = String(error.code)
      }
    }
    await new Promise((resolve) => setImmediate(resolve))
  }
  process.send({ op: 'done', ...counts }, () => process.exit(0))
}

if (options.mode === 'read') {
  await readLoop()
} else {
  process.on('message', (message) => {
    if (message.op === 'start') {
      const done = saveAll(BigInt(message.t0))
      process.send({ op: 'done', ...done }, () => process.exit(0))
    }
  })
  process.send({ op: 'ready' })
}
