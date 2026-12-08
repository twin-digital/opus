// Usage: node scout-ab.mjs status | start <issue> --base <sha> | blind <issue> | reveal <issue> | record <issue> | cancel <issue> | summary [--post]
// Holds the state of the paired trial of the scout (#1082): 8 changes, each with planner A (with places) and planner B (no places).
// State: /workspace/.agent/wishem/scout-ab/state.json. Folder of a run: scout-ab/<issue>/ with a/ and b/.
// The folder of the judge is scout-ab/judge/<random id>/ and holds only X/ and Y/, then blind.json, reveal/, and scout.json.
// The places are scout-ab/<issue>/places.txt, else scout/<issue>-plan/places.txt. `cancel` removes a run that is not recorded.
// The key of X and Y is in scout-ab/keys/<issue>.json until `reveal`. `reveal` needs the blind judgement and writes its hash
// to keys/<issue>.blind.sha256 one time. `reveal` and `record` refuse a blind judgement that changed later.
// `blind` refuses a plan that holds a file places.txt, or the text "places.txt", "scout run", or "scout list".
// `record` reads the units and the times from token-log.mjs, writes comment.md, and posts it on #1082 (REST).
// Exit codes: 0 done, 1 refused, 2 usage error, 3 `status` when the trial is complete.
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes, randomInt } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execGh } from './rate-limit.mjs'
import { STATE_DIR } from './state-dir.mjs'

export const RUNS = 8
export const CRITERIA = ['issue', 'places', 'risks', 'scope', 'features']
/** The limits of the decision rule. They were set before the first run. */
export const RULE = { minGain: 1, maxExtraPct: 15, maxExtraMinutes: 15 }
const TRACKING_ISSUE = 1082
const USAGE =
  'usage: node scout-ab.mjs status | start <issue> --base <sha> | blind <issue> | reveal <issue> | record <issue> | cancel <issue> | summary [--post]'

const defaults = () => ({
  root: join(STATE_DIR, 'scout-ab'),
  scoutRoot: join(STATE_DIR, 'scout'),
  now: () => Date.now(),
  pickX: () => (randomInt(2) === 0 ? 'a' : 'b'),
  pickId: () => randomBytes(6).toString('hex'),
  tokenRows: (since) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [join(import.meta.dirname, 'token-log.mjs'), '--by', 'agent', '--json', '--since', since],
        { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
      ),
    ).rows,
  post: (body) => {
    execGh(
      ['api', '--method', 'POST', `repos/twin-digital/opus/issues/${TRACKING_ISSUE}/comments`, '-f', `body=${body}`],
      { env: { ...process.env, GH_ORG: 'twin-digital' }, stdio: ['ignore', 'ignore', 'pipe'] },
    )
  },
})

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`)
const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const mean = (values) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length)
const signed = (value, digits = 0) => `${value > 0 ? '+' : ''}${value.toFixed(digits)}`
const total = (scores) => CRITERIA.reduce((sum, name) => sum + scores[name], 0)
// Returns the files under a folder, as paths from the folder.
const filesUnder = (folder) =>
  readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)))

/** Returns the reason why a plan shows how it was made, or undefined. */
const leak = (folder) => {
  const files = filesUnder(folder)
  if (files.some((file) => file.endsWith('places.txt'))) return 'holds places.txt'
  const named = files.find((file) => /places\.txt|scout (run|list)/i.test(readFileSync(join(folder, file), 'utf8')))
  return named === undefined ? undefined : `names the scout (${named})`
}

const isScore = (value) => Number.isInteger(value) && value >= 1 && value <= 5

/** Returns the reason why a blind judgement is not valid, or undefined. */
const blindProblem = (blind) => {
  for (const label of ['X', 'Y']) {
    const bad = CRITERIA.find((name) => !isScore(blind?.scores?.[label]?.[name]))
    if (bad) return `the score "${bad}" of plan ${label} is not an integer from 1 to 5`
  }
  if (!['X', 'Y', 'tie'].includes(blind.winner)) return 'the winner is not X, Y, or tie'
  if (typeof blind.reasons !== 'string' || blind.reasons === '') return 'no reasons'
  return undefined
}

const scoutProblem = (scout) => {
  if (!Number.isInteger(scout?.effect) || scout.effect < -2 || scout.effect > 2) return 'the effect is not -2 to 2'
  const bad = ['used', 'missed', 'noise'].find((name) => !Number.isInteger(scout[name]) || scout[name] < 0)
  if (bad) return `"${bad}" is not a count`
  if (typeof scout.reasons !== 'string' || scout.reasons === '') return 'no reasons'
  return undefined
}

/** Sums the weighted units and the minutes from the first call to the last call of each group of agents of one issue. */
export const metricsOf = (rows, issue) => {
  const group = (pattern) => {
    const found = rows.filter((row) => pattern.test(row.key))
    const times = found.flatMap((row) => [Date.parse(row.first), Date.parse(row.last)]).filter(Number.isFinite)
    const minutes = times.length === 0 ? 0 : Math.round((Math.max(...times) - Math.min(...times)) / 60_000)
    return { units: Math.round(100 * found.reduce((sum, row) => sum + row.weighted, 0)) / 100, minutes }
  }
  const plannerA = group(new RegExp(`#${issue} AB planner A\\b`))
  const plannerB = group(new RegExp(`#${issue} AB planner B\\b`))
  const scout = group(new RegExp(`#${issue} scout\\b`))
  const judge = group(new RegExp(`#${issue} AB judge\\b`))
  const withScout = {
    units: Math.round(100 * (plannerA.units + scout.units)) / 100,
    minutes: plannerA.minutes + scout.minutes,
  }
  return { plannerA, plannerB, scout, judge, withScout, without: plannerB }
}

/**
 * Applies the decision rule to the recorded runs. KEEP needs one of these:
 * the mean score of A is at least 1 point (of 25) above B, A wins more runs than B, and the mean extra cost of
 * "A + scout" is at most 15 % of the units of B and at most 15 minutes; or "A + scout" costs no more units and
 * no more minutes than B, and the mean score of A is not below B.
 */
export const decide = (runs) => {
  const gain = mean(runs.map((run) => run.scoreA - run.scoreB))
  const winsA = runs.filter((run) => run.winner === 'a').length
  const winsB = runs.filter((run) => run.winner === 'b').length
  const unitsWith = mean(runs.map((run) => run.metrics.withScout.units))
  const unitsWithout = mean(runs.map((run) => run.metrics.without.units))
  const extraMinutes = mean(runs.map((run) => run.metrics.withScout.minutes - run.metrics.without.minutes))
  const extraUnits = unitsWith - unitsWithout
  const extraPct = unitsWithout === 0 ? Infinity : (100 * extraUnits) / unitsWithout
  const better =
    gain >= RULE.minGain && winsA > winsB && extraPct <= RULE.maxExtraPct && extraMinutes <= RULE.maxExtraMinutes
  const cheaper = extraUnits <= 0 && extraMinutes <= 0 && gain >= 0
  return { verdict: better || cheaper ? 'KEEP' : 'REMOVE', gain, winsA, winsB, extraUnits, extraPct, extraMinutes }
}

const metricRows = (metrics) =>
  [
    ['Planner A', metrics.plannerA],
    ['Planner B', metrics.plannerB],
    ['Scout (all agents)', metrics.scout],
    ['Judge (fable, counted at the weight 1)', metrics.judge],
    ['A + scout', metrics.withScout],
    ['B', metrics.without],
  ].map(([name, value]) => `| ${name} | ${value.units.toFixed(1)} | ${value.minutes} |`)

const commentOf = (run, number, blind, scout, key) => {
  const planOf = (label) => (key[label] === 'a' ? 'A (with the scout)' : 'B (no scout)')
  const verdict =
    blind.winner === 'tie' ?
      `a tie, ${run.scoreA} points for A and ${run.scoreB} for B`
    : `plan ${planOf(blind.winner)} wins, ${Math.max(run.scoreA, run.scoreB)} to ${Math.min(run.scoreA, run.scoreB)} points`
  const scoreLine = (label) =>
    `| ${label} = ${planOf(label)} | ${CRITERIA.map((name) => blind.scores[label][name]).join(' | ')} | ${total(blind.scores[label])} |`
  return [
    `Scout A/B run ${number} of ${RUNS}: #${run.issue} (base ${run.base})`,
    '',
    `Blind judgement: ${verdict}.`,
    '',
    `| Plan | ${CRITERIA.join(' | ')} | total |`,
    `| --- | ${CRITERIA.map(() => '---').join(' | ')} | --- |`,
    scoreLine('X'),
    scoreLine('Y'),
    '',
    `Reasons of the judge: ${blind.reasons}`,
    '',
    `Judgement of the scout, after the key: effect ${signed(scout.effect)} (-2 to +2); places that the plan used or needed: ${scout.used}; places that the scout missed: ${scout.missed}; places that misled: ${scout.noise}. ${scout.reasons}`,
    '',
    '| Agents | weighted units | minutes |',
    '| --- | --- | --- |',
    ...metricRows(run.metrics),
  ].join('\n')
}

const summaryOf = (runs) => {
  const result = decide(runs)
  const line = (run) =>
    `| #${run.issue} | ${run.scoreA} | ${run.scoreB} | ${run.metrics.withScout.units.toFixed(1)} | ${run.metrics.without.units.toFixed(1)} | ${run.metrics.withScout.minutes} | ${run.metrics.without.minutes} | ${run.winner === 'tie' ? 'tie' : run.winner.toUpperCase()} | ${signed(run.scoutEffect)} |`
  const of = (pick) => mean(runs.map(pick))
  return [
    `Scout A/B summary: ${runs.length} runs`,
    '',
    '| Run | score A | score B | units A + scout | units B | minutes A + scout | minutes B | winner | scout effect |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...runs.map(line),
    `| Mean | ${of((run) => run.scoreA).toFixed(1)} | ${of((run) => run.scoreB).toFixed(1)} | ${of((run) => run.metrics.withScout.units).toFixed(1)} | ${of((run) => run.metrics.without.units).toFixed(1)} | ${of((run) => run.metrics.withScout.minutes).toFixed(0)} | ${of((run) => run.metrics.without.minutes).toFixed(0)} | A ${result.winsA}, B ${result.winsB}, tie ${runs.length - result.winsA - result.winsB} | ${signed(
      of((run) => run.scoutEffect),
      1,
    )} |`,
    '',
    `Mean units of the scout: ${of((run) => run.metrics.scout.units).toFixed(1)}. Mean units of the judge: ${of((run) => run.metrics.judge.units).toFixed(1)} (fable, counted at the weight 1; not in the comparison).`,
    '',
    `The rule (set before the first run): keep the scout for planners when the mean score of A is at least ${RULE.minGain} point of 25 above B, A wins more runs than B, and "A + scout" costs at most ${RULE.maxExtraPct} % more units and at most ${RULE.maxExtraMinutes} more minutes than B; or when "A + scout" costs no more units and no more minutes than B and the mean score of A is not below B.`,
    '',
    `Measured: score gain ${signed(result.gain, 1)}; extra units ${signed(result.extraUnits, 1)} (${signed(result.extraPct, 0)} %); extra minutes ${signed(result.extraMinutes, 0)}.`,
    '',
    `Verdict of the rule: ${result.verdict}`,
  ].join('\n')
}

/** Returns `{ output, code }`. The overrides replace the folder, the clock, the choice of X, the token rows, and the post. */
export const scoutAb = (argv, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  const [command, ...rest] = argv
  const stateFile = join(deps.root, 'state.json')
  const state = existsSync(stateFile) ? readJson(stateFile) : { runs: [] }
  // A rename puts the new state in place in one step.
  const save = () => {
    mkdirSync(deps.root, { recursive: true })
    writeJson(`${stateFile}.tmp`, state)
    renameSync(`${stateFile}.tmp`, stateFile)
  }
  const recorded = state.runs.filter((run) => run.recorded)
  const no = (output) => ({ output: `scout-ab: ${output}`, code: 1 })

  if (command === 'status' && rest.length === 0) {
    if (recorded.length >= RUNS) {
      return { output: `AB complete: scout ${decide(recorded).verdict} for planners (rule of the trial)`, code: 3 }
    }
    return { output: `AB open: ${recorded.length} of ${RUNS} runs recorded; the next planner is a pair`, code: 0 }
  }
  if (command === 'summary' && rest.every((arg) => arg === '--post')) {
    if (recorded.length === 0) return { output: `scout-ab: 0 of ${RUNS} runs recorded`, code: 1 }
    const body = summaryOf(recorded)
    if (rest.includes('--post')) deps.post(body)
    return { output: body, code: 0 }
  }

  const issue = rest[0]
  if (!['start', 'blind', 'reveal', 'record', 'cancel'].includes(command) || !/^\d+$/.test(issue ?? '')) {
    return { output: USAGE, code: 2 }
  }
  const folder = join(deps.root, issue)
  const keyFile = join(deps.root, 'keys', `${issue}.json`)
  const hashFile = join(deps.root, 'keys', `${issue}.blind.sha256`)
  const judge = existsSync(keyFile) ? join(deps.root, 'judge', readJson(keyFile).id) : undefined
  const run = state.runs.find((entry) => entry.issue === issue)

  if (command === 'start') {
    const base = rest[1] === '--base' ? rest[2] : undefined
    if (!/^[0-9a-f]{7,40}$/.test(base ?? '') || rest.length !== 3) return { output: USAGE, code: 2 }
    if (run) return no(`#${issue} is in the trial already`)
    if (state.runs.length >= RUNS) return no(`the trial has its ${RUNS} runs`)
    for (const name of ['a', 'b']) mkdirSync(join(folder, name), { recursive: true })
    state.runs.push({ issue, base, started: new Date(deps.now()).toISOString() })
    save()
    return {
      output: [
        `AB run ${state.runs.length} of ${RUNS}: #${issue} at ${base}`,
        `planner A (with places): ${join(folder, 'a')}`,
        `planner B (no places): ${join(folder, 'b')}`,
        `scout run name: ${issue}-plan`,
      ].join('\n'),
      code: 0,
    }
  }
  if (rest.length !== 1) return { output: USAGE, code: 2 }
  if (!run) return no(`#${issue} is not in the trial: run start first`)

  if (command === 'cancel') {
    if (run.recorded) return no(`#${issue} is recorded already`)
    state.runs.splice(state.runs.indexOf(run), 1)
    save()
    const stamp = new Date(deps.now()).toISOString().replaceAll(/[:.]/g, '-')
    for (const file of [keyFile, hashFile]) {
      if (existsSync(file)) renameSync(file, file.replace(`${issue}.`, `${issue}.cancelled-${stamp}.`))
    }
    return { output: `AB run of #${issue} cancelled; the folder ${folder} stays`, code: 0 }
  }

  if (command === 'blind') {
    if (existsSync(keyFile)) return no(`#${issue} has a key already`)
    for (const name of ['a', 'b']) {
      if (readdirSync(join(folder, name)).length === 0) return no(`no plan in ${join(folder, name)}`)
      const shown = leak(join(folder, name))
      if (shown) return no(`the plan of planner ${name.toUpperCase()} ${shown}: remove it, then run blind again`)
    }
    const x = deps.pickX()
    const key = { X: x, Y: x === 'a' ? 'b' : 'a', id: deps.pickId() }
    const target = join(deps.root, 'judge', key.id)
    for (const label of ['X', 'Y']) cpSync(join(folder, key[label]), join(target, label), { recursive: true })
    mkdirSync(join(deps.root, 'keys'), { recursive: true })
    writeJson(keyFile, key)
    return { output: `judge folder: ${target} (plans X and Y); the judge writes blind.json there`, code: 0 }
  }

  if (!existsSync(keyFile)) return no(`#${issue} has no key: run blind first`)
  const blindFile = join(judge, 'blind.json')
  const readBlind = () => {
    try {
      const blind = readJson(blindFile)
      return { blind, problem: blindProblem(blind) }
    } catch {
      return { problem: 'the file is not JSON' }
    }
  }
  if (!existsSync(blindFile)) return no(`no blind judgement at ${blindFile}`)

  if (command === 'reveal') {
    const { problem } = readBlind()
    if (problem) return no(`blind judgement not valid: ${problem}`)
    const places = [join(folder, 'places.txt'), join(deps.scoutRoot, `${issue}-plan`, 'places.txt')].find((file) =>
      existsSync(file),
    )
    if (places === undefined) return no(`no places.txt in ${folder} or in ${join(deps.scoutRoot, `${issue}-plan`)}`)
    if (!existsSync(hashFile)) writeFileSync(hashFile, hashOf(blindFile), { flag: 'wx' })
    if (readFileSync(hashFile, 'utf8') !== hashOf(blindFile)) return no('the blind judgement changed after the reveal')
    mkdirSync(join(judge, 'reveal'), { recursive: true })
    const { X, Y } = readJson(keyFile)
    writeJson(join(judge, 'reveal', 'key.json'), { X, Y })
    cpSync(places, join(judge, 'reveal', 'places.txt'))
    return {
      output: `key and places for the judge: ${join(judge, 'reveal')}; the judge writes ${join(judge, 'scout.json')}`,
      code: 0,
    }
  }

  // record
  if (run.recorded) return no(`#${issue} is recorded already`)
  if (!existsSync(hashFile)) return no('run reveal first')
  if (hashOf(blindFile) !== readFileSync(hashFile, 'utf8')) return no('the blind judgement changed after the reveal')
  const { blind } = readBlind()
  let scout
  try {
    scout = readJson(join(judge, 'scout.json'))
  } catch {
    return no(`no JSON at ${join(judge, 'scout.json')}`)
  }
  const problem = scoutProblem(scout)
  if (problem) return no(`judgement of the scout not valid: ${problem}`)
  const key = readJson(keyFile)
  const labelOf = (plan) => (key.X === plan ? 'X' : 'Y')
  Object.assign(run, {
    scoreA: total(blind.scores[labelOf('a')]),
    scoreB: total(blind.scores[labelOf('b')]),
    winner: blind.winner === 'tie' ? 'tie' : key[blind.winner],
    adopted: key[blind.winner === 'tie' ? 'X' : blind.winner],
    scoutEffect: scout.effect,
    metrics: metricsOf(deps.tokenRows(run.started), issue),
    recorded: new Date(deps.now()).toISOString(),
  })
  const number = state.runs.indexOf(run) + 1
  const body = commentOf(run, number, blind, scout, key)
  writeFileSync(join(folder, 'comment.md'), `${body}\n`)
  save()
  const adopted = `the plan of planner ${run.adopted.toUpperCase()}`
  const first = `AB run ${number} of ${RUNS} recorded: ${run.winner === 'tie' ? `tie: ${adopted} is used` : `${adopted} wins`} (${join(folder, run.adopted)})`
  try {
    deps.post(body)
  } catch (error) {
    const why = String(error.stderr ?? error.message)
      .replaceAll(/\s+/g, ' ')
      .trim()
    return {
      output: `${first}\ncomment NOT posted on #${TRACKING_ISSUE} (${why}): post ${join(folder, 'comment.md')}`,
      code: 1,
    }
  }
  const done = state.runs.filter((entry) => entry.recorded).length
  return { output: done >= RUNS ? `${first}\nthe trial is complete: run summary --post` : first, code: 0 }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = scoutAb(process.argv.slice(2))
  console[code === 2 ? 'error' : 'log'](output)
  process.exit(code)
}
