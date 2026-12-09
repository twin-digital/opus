import { existsSync, statSync } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { childProcessLauncher, projectLinks, runPlayTest } from '@thrashplay/wishem-construct-manager/node'
import type { PlayTestResult } from '@thrashplay/wishem-construct-manager/node'
import type { ProductConstructLauncher } from '@thrashplay/wishem-construct-manager/node'
import {
  checkExpectations,
  describeFailure,
  parseKeptPlayTest,
} from '@thrashplay/wishem-construct-manager/kept-play-test'
import { validateModel } from '@thrashplay/wishem-core'
import { readModelFolder, withSource } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import { readModelBytes } from '@thrashplay/wishem-host-nodejs/model-bytes'

const SUFFIX = '.playtest.json'
const INPUT = 'wishem-test'

export interface TestCommandOptions {
  /**
   * The product model folder.
   */
  product: string
  /**
   * The folder of the product scripts. Default: no script.
   */
  productScripts?: string
  /**
   * The folder of the kept play-tests. Default: `tests` next to the product model folder.
   */
  tests?: string
  /**
   * Ends the command: the run in progress closes its construct process, and no later play-test runs.
   */
  signal?: AbortSignal
  /**
   * Prints a line to the output.
   */
  out: (line: string) => void
  /**
   * Prints a line to the error output.
   */
  err: (line: string) => void
  /**
   * Gives the process ID of each construct process. For tests only.
   */
  onProcess?: (pid: number) => void
  /**
   * Gives each output line of a construct process. For tests only.
   */
  onLine?: (line: string) => void
}

/**
 * Gives the model, and the bytes entries and the reader of the bytes of the product. Writes no file.
 */
const readProduct = async (product: string, err: (line: string) => void) => {
  const read = await readModelFolder(product)
  const checked = read.data === undefined ? undefined : validateModel(read.data)
  if (checked?.ok !== true) {
    const problems = checked === undefined ? read.problems : withSource(checked.problems, read)
    problems.forEach((problem) => {
      err(formatProblem(problem))
    })
    return undefined
  }
  withSource(checked.warnings, read).forEach((warning) => {
    err(formatProblem(warning))
  })
  const bytes = await readModelBytes(product, checked.model)
  if (bytes.problems.length > 0) {
    bytes.problems.forEach((problem) => {
      err(formatProblem(problem))
    })
    return undefined
  }
  const hidden = createByteStore({ folder: product })
  const files = new Map<string, string>()
  for (const [file, hash] of [...bytes.byteFiles, ...bytes.files]) {
    files.set(hash, file)
  }
  const readBytes = async (hash: string): Promise<Uint8Array | undefined> => {
    const file = files.get(hash)
    const data = file === undefined ? undefined : await readFile(path.join(product, file)).catch(() => undefined)
    return data === undefined ? hidden.read(hash) : new Uint8Array(data)
  }
  return { model: checked.model, entries: bytes.entries, readBytes }
}

/**
 * A refused step names the problems of the hub in its text.
 */
const withProblemText = (result: PlayTestResult): PlayTestResult => {
  const { stopped } = result
  if (stopped?.reason !== 'refused' || stopped.problems === undefined || stopped.problems.length === 0) {
    return result
  }
  return { ...result, stopped: { ...stopped, text: stopped.problems.map((problem) => problem.message).join(' ') } }
}

/**
 * The names of the files `*.playtest.json` of a folder, in the order of the names. None for a folder that does not exist.
 */
const listTests = async (folder: string): Promise<string[]> => {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(SUFFIX))
    .map((entry) => entry.name)
    .sort((a, b) => {
      const [nameA, nameB] = [a.slice(0, -SUFFIX.length), b.slice(0, -SUFFIX.length)]
      return (
        nameA < nameB ? -1
        : nameA > nameB ? 1
        : 0
      )
    })
}

/**
 * The IDs of the components that the expectations read.
 */
const readOf = (expect: readonly { component: string }[]): string[] => [
  ...new Set(expect.map((item) => item.component)),
]

/**
 * Runs each kept play-test of the tests folder, one after the other, and prints one line for each. Gives the exit code:
 * `0` when each play-test passes, `1` when one fails or a file is not correct, `2` for a product folder that does not exist.
 */
export const runTestCommand = async (options: TestCommandOptions): Promise<number> => {
  const { out, err, signal } = options
  const product = path.resolve(options.product)
  const tests = path.resolve(options.tests ?? path.join(product, '..', 'tests'))
  const scripts = options.productScripts === undefined ? undefined : path.resolve(options.productScripts)

  const info = await stat(product).catch(() => undefined)
  if (!info?.isDirectory()) {
    err(`wishem: the product folder ${product} does not exist`)
    return 2
  }
  if (scripts !== undefined && !(existsSync(scripts) && statSync(scripts).isDirectory())) {
    err(`wishem: the product scripts folder ${scripts} does not exist`)
    return 1
  }

  const read = await readProduct(product, err)
  if (read === undefined) {
    err('wishem: the model is not correct, so no play-test ran')
    return 1
  }
  const files = await listTests(tests)
  if (files.length === 0) {
    out(`wishem: no kept play-test in ${tests}`)
    return 0
  }
  out(`wishem: ${String(files.length)} kept play-test${files.length === 1 ? '' : 's'} in ${tests}`)

  const links = scripts === undefined ? undefined : projectLinks(scripts)
  const launcher: ProductConstructLauncher = childProcessLauncher({
    ...(scripts === undefined ? {} : { productScripts: scripts }),
    ...(links === undefined ? {} : { links }),
    readBytes: read.readBytes,
  })
  const launch: ProductConstructLauncher = (start, hooks) =>
    launcher(start, {
      ...hooks,
      ...(options.onProcess === undefined ? {} : { onProcess: options.onProcess }),
      ...(options.onLine === undefined ? {} : { onLine: options.onLine }),
    })

  let passed = 0
  let failed = 0
  for (const [index, file] of files.entries()) {
    if (signal?.aborted === true) {
      break
    }
    const name = file.slice(0, -SUFFIX.length)
    const parsed = parseKeptPlayTest(name, await readFile(path.join(tests, file), 'utf8'), read.model)
    if (!parsed.ok) {
      failed += 1
      parsed.problems.forEach((problem) => {
        out(`FAIL ${file}: ${problem.path === '' ? '' : `${problem.path}: `}${problem.text}`)
      })
      continue
    }
    const { test } = parsed
    const run = await runPlayTest({
      launch,
      start: { id: `test-${String(index + 1)}`, model: read.model, bytes: read.entries, input: INPUT },
      steps: test.steps,
      read: readOf(test.expect),
      ...(signal === undefined ? {} : { signal }),
    }).catch((error: unknown) => {
      if (signal?.aborted === true) {
        return undefined
      }
      throw error
    })
    if (run === undefined) {
      break
    }
    const failures =
      run.ok ? checkExpectations(test, withProblemText(run.result), read.model).map(describeFailure) : [run.text]
    if (failures.length === 0) {
      passed += 1
      out(`pass ${name}`)
    } else {
      failed += 1
      failures.forEach((line) => {
        out(`FAIL ${name}: ${line}`)
      })
    }
  }
  if (signal?.aborted === true) {
    return 130
  }
  out(`wishem: ${String(passed)} passed, ${String(failed)} failed`)
  return failed === 0 ? 0 : 1
}
