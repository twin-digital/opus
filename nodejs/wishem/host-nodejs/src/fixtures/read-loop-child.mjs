// A child program of the process tests. It reads a sidecar and its code file in a loop and counts a sidecar with no code file.
import fs from 'node:fs'
import path from 'node:path'

const options = JSON.parse(process.argv[2])
const code = path.join(options.dir, options.code)
const sidecar = path.join(options.dir, options.sidecar)
let bad = 0
let reads = 0
let running = true

process.on('message', (message) => {
  if (message === 'stop') {
    running = false
  }
})

process.send({ ready: true })

const loop = () => {
  if (!running) {
    process.send({ bad, reads })
    process.disconnect()
    return
  }
  for (let round = 0; round < 200; round += 1) {
    if (fs.existsSync(sidecar) && !fs.existsSync(code)) {
      bad += 1
    }
    reads += 1
  }
  setImmediate(loop)
}
loop()
