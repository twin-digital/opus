// A child program of the repair tests. It runs one change of a file and kills itself at a step.
import { keepMoved, makeReplacedFolder, prepareChange } from '../../dist/replace-file.js'

const { target, text, expected, killAt, modelFolder, role } = JSON.parse(process.argv[2])

const onStep = (step) => {
  if (step === killAt) {
    process.kill(process.pid, 'SIGKILL')
  }
}

const prepared = await prepareChange({ target, text, expected, hardLinks: true, onStep })
const result = prepared.commit()
if (result.result === 'done' && result.moved !== undefined) {
  keepMoved({ moved: result.moved, target, folder: makeReplacedFolder(modelFolder), role, modelFolder })
  onStep('kept')
}
