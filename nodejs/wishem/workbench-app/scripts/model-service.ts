// The model service of the workbench process: the model host of the tasks with `model: true`.
import { isAbsolute } from 'node:path'
import { createModelHost, readCriteriaFile, type ModelHost } from '@thrashplay/wishem-construct-manager/node'
import { judgeFixedTexts } from '@thrashplay/wishem-image-pipeline/node'

export class ModelServiceError extends Error {}

export interface ModelServiceOptions {
  /**
   * The variables `WISHEM_JUDGE_CRITERIA`, `WISHEM_MODEL_COMMAND`, and `WISHEM_MODEL_LOG`. Default: `process.env`.
   */
  env?: Readonly<Record<string, string | undefined>>
  log: (line: string) => void
}

/**
 * Starts the model host. `WISHEM_JUDGE_CRITERIA` names the file of the criteria (an absolute path). The host gets the
 * fixed texts of the judge, `WISHEM_MODEL_COMMAND` as its command, and `WISHEM_MODEL_LOG` as its log. Throws a
 * `ModelServiceError` for a criteria file that is not an absolute path or that cannot be read.
 */
export const startModelService = async (options: ModelServiceOptions): Promise<ModelHost> => {
  const env = options.env ?? process.env
  const file = env.WISHEM_JUDGE_CRITERIA ?? ''
  let criteria: string | undefined
  if (file !== '') {
    if (!isAbsolute(file)) {
      throw new ModelServiceError('WISHEM_JUDGE_CRITERIA is not an absolute path.')
    }
    try {
      criteria = await readCriteriaFile(file)
    } catch {
      throw new ModelServiceError('The criteria file cannot be read.')
    }
    options.log('wishem: the model service has criteria')
  }
  const command = env.WISHEM_MODEL_COMMAND ?? ''
  const log = env.WISHEM_MODEL_LOG ?? ''
  return createModelHost({
    fixedTexts: await judgeFixedTexts(),
    ...(criteria === undefined ? {} : { criteria }),
    ...(command === '' ? {} : { command: [command] }),
    ...(log === '' ? {} : { log }),
  })
}
