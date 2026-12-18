import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readPipelines } from '@thrashplay/wishem-image-pipeline'
import { readAssetSlots, slotFile } from '@thrashplay/wishem-trial-game'
import { RunError } from './config.js'
import { assetOfSlot, readCopy } from './made.js'
import { readRun } from './run.js'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')

const readOrUndefined = (file: string): Promise<Buffer | undefined> => readFile(file).catch(() => undefined)

/**
 * Writes the pictures of the slots of a run to `<work>/pictures/`: the slot file of each slot, and each output picture of
 * each stage of its pipeline. Removes the files of an earlier call first. Gives the files and one line for each slot or
 * picture that has no file. Rejects with a `RunError` when the folder is not a run or the run has no work folder.
 */
export const copyPictures = async (run: string): Promise<{ files: string[]; lines: string[] }> => {
  const facts = await readRun(run)
  if (facts.work === undefined) {
    throw new RunError('the run has no work folder; make the run again with init.')
  }
  const folder = join(facts.work, 'pictures')
  const slots =
    facts.slots === 'all' ? (await readAssetSlots(facts.project)).slots.map(({ name }) => name) : facts.slots
  const read = await readCopy(facts.project)
  const views = read === undefined ? [] : readPipelines(read.state)
  const blobs = join(facts.project, 'workbench', 'model', '.wishem', 'blobs')
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  const files: string[] = []
  const lines: string[] = []
  const put = async (file: string, bytes: Uint8Array): Promise<void> => {
    await mkdir(join(file, '..'), { recursive: true })
    await writeFile(file, bytes)
    files.push(file)
  }
  for (const slot of slots) {
    const bytes = await readOrUndefined(join(facts.project, slotFile(slot)))
    if (bytes === undefined) {
      lines.push(`pictures: ${slot} has no picture`)
    } else {
      await put(join(folder, `${slot}.png`), bytes)
    }
    const asset = read === undefined ? undefined : assetOfSlot(read.files, slot)
    const stages = views.find((view) => view.asset === asset)?.stages ?? []
    for (const [index, stage] of stages.entries()) {
      for (const [place, picture] of stage.output.entries()) {
        const where = `${slot} stage ${String(index + 1)} picture ${String(place + 1)}`
        const data = await readOrUndefined(join(blobs, picture.image))
        if (data === undefined) {
          lines.push(`pictures: ${where} has no bytes`)
        } else if (!data.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
          lines.push(`pictures: ${where} is not a PNG file`)
        } else {
          const name = slug(stage.name === '' ? stage.typeLabel : stage.name)
          await put(join(folder, slot, `${String(index + 1)}-${name}-${String(place + 1)}.png`), data)
        }
      }
    }
  }
  return { files, lines }
}
