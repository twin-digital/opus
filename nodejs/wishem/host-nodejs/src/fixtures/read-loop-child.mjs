// A worker thread of the tests. It reads a sidecar and its code file in a loop and counts a sidecar with no code file.
import fs from 'node:fs'
import path from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'

const { dir, code: codeName, sidecar: sidecarName, shared } = workerData
const code = path.join(dir, codeName)
const sidecar = path.join(dir, sidecarName)
// Slot 0 counts the finished rounds, slot 1 counts the bad reads, slot 2 is the stop flag.
const state = new Int32Array(shared)

const loop = () => {
  if (Atomics.load(state, 2) === 1) {
    parentPort.postMessage('stopped')
    return
  }
  for (let round = 0; round < 200; round += 1) {
    if (fs.existsSync(sidecar) && !fs.existsSync(code)) {
      Atomics.add(state, 1, 1)
    }
  }
  Atomics.add(state, 0, 1)
  Atomics.notify(state, 0)
  setImmediate(loop)
}
loop()
