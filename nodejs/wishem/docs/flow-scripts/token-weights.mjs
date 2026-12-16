// The weights of the weighted units: an estimate of the usage that a call takes, in millions of input tokens of a sonnet model.
// The flow scripts use them for units, pace, and savings. 1% of the weekly usage is about 6.9 units.
export const MODEL_WEIGHTS = { fable: 5, opus: 1.4, sonnet: 1, haiku: 0.05 }
export const TOKEN_WEIGHTS = { input: 1, cacheWrite: 1.4, cacheRead: 0.02, output: 5 }
export const modelWeight = (model) =>
  Object.entries(MODEL_WEIGHTS).find(([name]) => String(model).includes(name))?.[1] ?? 1
