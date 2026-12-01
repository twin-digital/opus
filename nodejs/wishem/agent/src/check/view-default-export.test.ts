import { describe, expect, it } from 'vitest'
import { viewProbe } from './view-default-export.js'
import { countHead, checkView } from './view-test-support.js'

const TIMEOUT = 30_000
const GENERATED = "import type { Props } from './Count.view.gen.ts'\n"
const TOOLS = "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\n"

describe('viewProbe', () => {
  it('names the code file, the generated file, and the wishem rule', () => {
    const text = viewProbe('Count')
    expect(text).toContain("import View from './Count.tsx'")
    expect(text).toContain("from './Count.view.gen.ts'")
    expect(text).toContain('export const check: ComponentType<')
  })
})

describe('the default export of a view', () => {
  it(
    'accepts each form of the prop wishem',
    () => {
      const forms = ['', 'wishem: ViewTools', 'wishem: ViewTools<Record<string, never>>', 'wishem: ViewTools<Values>']
      for (const form of forms) {
        const code = `${countHead(form)}const V = ({ count }: P) => <p>{count}</p>\nexport default V\n`
        expect({ form, problems: checkView(code).problems }).toEqual({ form, problems: [] })
      }
    },
    TIMEOUT,
  )

  it(
    'refuses a wrong Values',
    () => {
      for (const form of ['wishem: ViewTools<{ count: string }>', 'wishem: ViewTools<{ total: number }>']) {
        const code = `${countHead(form)}const V = ({ count }: P) => <p>{count}</p>\nexport default V\n`
        const result = checkView(code)
        expect(result.problems).toHaveLength(1)
        expect(result.problems[0]).toMatchObject({ file: 'Count.tsx', code: 'TS2322', line: 5 })
      }
    },
    TIMEOUT,
  )

  it(
    'accepts a view with no props and a view with a class component',
    () => {
      expect(checkView('export default () => <p>a</p>\n').problems).toEqual([])
      const component =
        "import { Component } from 'react'\n" +
        TOOLS +
        'export default class V extends Component<{ count: number | undefined; wishem: ViewTools }> {\n  render() {\n    return <p>{this.props.count}</p>\n  }\n}\n'
      expect(checkView(component).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'treats a class component like a function for the prop wishem',
    () => {
      const cls = (props: string) =>
        `import { Component } from 'react'\n${TOOLS}` +
        `export default class V extends Component<${props}> {\n  render() {\n    return <p>a</p>\n  }\n}\n`
      const accepted = [
        '{ count: number | undefined }',
        '{ count: number | undefined; wishem: ViewTools }',
        '{ count: number | undefined; wishem: ViewTools<Record<string, never>> }',
        '{}',
      ]
      for (const props of accepted) {
        expect({ props, problems: checkView(cls(props)).problems }).toEqual({ props, problems: [] })
      }
      const refused = checkView(cls('{ count: string | undefined }')).problems
      expect(refused[0]).toMatchObject({ code: 'TS2322' })
    },
    TIMEOUT,
  )

  it(
    'refuses a class component with a wrong Values in wishem',
    () => {
      const code =
        "import { Component } from 'react'\n" +
        TOOLS +
        'export default class V extends Component<{ count: number | undefined; wishem: ViewTools<{ count: string }> }> {\n  render() {\n    return <p>a</p>\n  }\n}\n'
      expect(checkView(code).problems[0]).toMatchObject({ code: 'TS2322' })
    },
    TIMEOUT,
  )

  it(
    'refuses a prop with no undefined at the default export',
    () => {
      const code = `${TOOLS}const V = ({ count }: { count: number; wishem: ViewTools }) => <p>{count}</p>\nexport default V\n`
      const [problem, ...rest] = checkView(code).problems
      expect(rest).toEqual([])
      expect(problem).toMatchObject({ file: 'Count.tsx', code: 'TS2322', line: 3, column: 1 })
    },
    TIMEOUT,
  )

  it(
    'refuses a required prop that the map does not have',
    () => {
      const code = `${TOOLS}const V = ({ total }: { total: number; wishem: ViewTools }) => <p>{total}</p>\nexport default V\n`
      expect(checkView(code).problems[0]).toMatchObject({ code: 'TS2322' })
    },
    TIMEOUT,
  )

  it(
    'refuses a wrong result',
    () => {
      const code = 'const V = () => ({ a: 1 })\nexport default V\n'
      expect(checkView(code).problems[0]).toMatchObject({ file: 'Count.tsx', code: 'TS2322', line: 2 })
    },
    TIMEOUT,
  )

  it(
    'refuses memo and forwardRef with the text of the page',
    () => {
      const message = 'Count.tsx: the default export is not a function. memo and forwardRef give an object.'
      const memo = "import { memo } from 'react'\nexport default memo(() => <p>a</p>)\n"
      expect(checkView(memo).problems).toEqual([{ file: 'Count.tsx', message, line: 2, column: 1 }])
      const forward =
        "import { forwardRef } from 'react'\nexport default forwardRef<HTMLDivElement>((_p, ref) => <div ref={ref} />)\n"
      expect(checkView(forward).problems[0]?.message).toBe(message)
    },
    TIMEOUT,
  )

  it(
    'refuses code with no default export',
    () => {
      const result = checkView('export const V = () => <p>a</p>\n')
      expect(result.problems).toEqual([
        {
          file: 'Count.tsx',
          message: 'Count.tsx: the default export is not a function. memo and forwardRef give an object.',
        },
      ])
    },
    TIMEOUT,
  )

  it(
    'gives no default export problem when the code has a problem',
    () => {
      const result = checkView(`${TOOLS}const V = (): number => 'a'\nexport default V\n`)
      expect(result.problems.map((problem) => problem.code)).toEqual(['TS2322'])
      expect(result.problems[0]?.line).toBe(2)
    },
    TIMEOUT,
  )

  it(
    'gives the types and the props of the sidecar',
    () => {
      const result = checkView(`${GENERATED}export default (_p: Props) => <p>a</p>\n`)
      expect(result.problems).toEqual([])
      expect(result.types).toContain('checkView')
    },
    TIMEOUT,
  )
})
