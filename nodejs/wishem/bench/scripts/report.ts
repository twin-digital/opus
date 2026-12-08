// Writes the report of the result files. Exit code 1: a missing case, or a limit 2 that is not valid.
import path from 'node:path'
import { parseArgs } from 'node:util'
import { writeReport } from '../src/report.ts'

const readOptions = () => {
  const { values } = parseArgs({ options: { in: { type: 'string' }, out: { type: 'string' } } })
  if (values.in === undefined || values.out === undefined) {
    throw new Error('give --in <folder> and --out <file>')
  }
  return { inDir: path.resolve(values.in), outFile: path.resolve(values.out), out: values.out }
}

let options: ReturnType<typeof readOptions>
try {
  options = readOptions()
} catch (error) {
  console.error(`bench: ${(error as Error).message}`)
  process.exit(2)
}

const { lines, exitCode, written } = await writeReport(options)
for (const line of lines) {
  console.log(`bench: ${line}`)
}
if (written) {
  console.log(`bench: wrote ${options.out}`)
}
process.exitCode = exitCode
