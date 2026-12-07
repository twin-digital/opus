import {
  checkScripts,
  createLookups,
  createRandom,
  errorText,
  isTask,
  parseScriptSidecar,
  task,
  taskNames,
  taskOptions,
  taskWarnings,
} from '../src/index.js'

export const consumer = [
  checkScripts,
  createLookups,
  createRandom,
  errorText,
  isTask,
  parseScriptSidecar,
  task((_props, { signal }) => {
    void signal.aborted
    return Promise.resolve(undefined)
  }),
  taskNames,
  taskOptions,
  taskWarnings,
]
