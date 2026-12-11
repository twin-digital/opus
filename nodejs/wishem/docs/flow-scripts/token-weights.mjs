// The weights of the weighted units: an estimate of the cost of a call, in millions of input tokens of a sonnet model.
// A model whose name has no key in MODEL_WEIGHTS gets the weight 1. The weights are a fit to the reports of the owner, not a price list.
export const MODEL_WEIGHTS = { fable: 7.5, opus: 5, sonnet: 1, haiku: 1 / 3 }
export const TOKEN_WEIGHTS = { input: 1, cacheWrite: 1.25, cacheRead: 0.1, output: 5 }
export const modelWeight = (model) =>
  Object.entries(MODEL_WEIGHTS).find(([name]) => String(model).includes(name))?.[1] ?? 1
