import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Worker } from 'node:worker_threads'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { prepareChange } from './replace-file.js'

const REPLACES = 300
const WHOLE = /^(old|new) text [0-9]+$/

/**
 * A reader of the target path in a loop. It collects the code of each read that fails and each text that is not whole.
 */
const readerSource = `
const { workerData, parentPort } = require('node:worker_threads')
const fs = require('node:fs')
const flag = new Int32Array(workerData.flag)
const bad = []
let reads = 0
while (Atomics.load(flag, 0) === 0) {
  try {
    const text = fs.readFileSync(workerData.target, 'utf8')
    reads += 1
    if (!/^(old|new) text [0-9]+$/.test(text)) {
      bad.push('partial: ' + JSON.stringify(text))
    }
  } catch (error) {
    bad.push(error.code)
  }
}
parentPort.postMessage({ bad, reads })
`

describe('a replace of a file with a reader', () => {
  let root: string
  let target: string

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'replace-reader-'))
    target = path.join(root, 'Color.ts')
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  it.each([true, false])('holds a whole file at the path at each step (hard links: %s)', async (hardLinks) => {
    fs.writeFileSync(target, 'old text 0')
    const seen: string[] = []
    let current = 'old text 0'
    for (let index = 0; index < 5; index += 1) {
      const next = index % 2 === 0 ? `new text ${index}` : `old text ${index}`
      const prepared = await prepareChange({
        target,
        text: next,
        expected: current,
        hardLinks,
        onStep: (step) => {
          seen.push(`${step}:${fs.readFileSync(target, 'utf8')}`)
        },
      })
      expect(prepared.commit().result).toBe('done')
      current = next
    }
    expect(seen.length).toBeGreaterThan(5)
    expect(seen.every((entry) => WHOLE.test(entry.slice(entry.indexOf(':') + 1)))).toBe(true)
  })

  it('gives a reader in a loop no ENOENT during many replaces', async () => {
    fs.writeFileSync(target, 'old text 0')
    const flag = new SharedArrayBuffer(4)
    const worker = new Worker(readerSource, { eval: true, workerData: { flag, target } })
    const done = new Promise<{ bad: string[]; reads: number }>((resolve, reject) => {
      worker.once('message', resolve)
      worker.once('error', reject)
    })
    const view = new Int32Array(flag)
    try {
      let current = 'old text 0'
      for (let index = 0; index < REPLACES; index += 1) {
        const next = index % 2 === 0 ? `new text ${index}` : `old text ${index}`
        const prepared = await prepareChange({ target, text: next, expected: current, hardLinks: true })
        expect(prepared.commit().result).toBe('done')
        current = next
      }
    } finally {
      Atomics.store(view, 0, 1)
    }
    const { bad, reads } = await done
    expect(reads).toBeGreaterThan(0)
    expect(bad).toEqual([])
  })
})
