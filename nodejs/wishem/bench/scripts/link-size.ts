// Prints the largest link message of a tick for each case. Exit code 1 when a case is not below its limit.
import { linkSizeCases, linkSizeLine, measureLinkSize } from '../src/link-size.ts'

for (const entry of linkSizeCases) {
  const { largest } = await measureLinkSize(entry)
  console.log(linkSizeLine(entry, largest))
  if (largest >= entry.limit) {
    process.exitCode = 1
  }
}
