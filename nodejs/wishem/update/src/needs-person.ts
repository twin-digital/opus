import type { LoadedScript } from '@thrashplay/wishem-scripts'

/**
 * True for a script that costs money: it declares a secret, or its sidecar has `model: true`. Only an action of a
 * person starts the task of such a script.
 */
export const needsPerson = (script: Pick<LoadedScript, 'secrets' | 'model'>): boolean =>
  (script.secrets?.length ?? 0) > 0 || script.model === true
