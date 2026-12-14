import type { PipelineHost } from '@thrashplay/wishem-image-pipeline'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'

/**
 * The host that `runPlan` uses in the page. It sends each input with the input port. It copies no bytes: a plan with a
 * copy fails before its first input.
 */
export const pagePipelineHost = (input: InputPort | undefined): PipelineHost => ({
  submit: (message) => sendInput(input, message),
  copyBytes: () => Promise.reject(new Error('The page cannot copy bytes.')),
})
