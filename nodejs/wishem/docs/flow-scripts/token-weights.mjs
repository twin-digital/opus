// The weights of the weighted units: an estimate of the cost of a call, in millions of input tokens of a sonnet model.
// The weight of fable is the weight of opus (5) times 1.7, the price ratio of the token mix of the last 24 h. The other weights are not refit.
export const MODEL_WEIGHTS = { fable: 8.5, opus: 5, sonnet: 1, haiku: 1 / 3 }
export const TOKEN_WEIGHTS = { input: 1, cacheWrite: 1.25, cacheRead: 0.1, output: 5 }
export const modelWeight = (model) =>
  Object.entries(MODEL_WEIGHTS).find(([name]) => String(model).includes(name))?.[1] ?? 1
