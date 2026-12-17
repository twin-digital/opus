import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'
import { blocksOf } from '../tests/markdown-blocks.js'

const TOOLKIT = '@thrashplay/wishem-ui'
const SECTION = 'The toolkit of a workbench view'
const UI_INDEX = fileURLToPath(new URL('../../ui/src/index.ts', import.meta.url))
const FORBIDDEN_TAGS = new Set(['input', 'button', 'select', 'textarea', 'label'])
const RAW_COLOUR = /#[0-9a-f]{3,8}\b|rgba?\(/i

/**
 * The value exports of the toolkit, from the export lines of its barrel.
 */
const toolkitExports = async (): Promise<string[]> => {
  const text = await readFile(UI_INDEX, 'utf8')
  return [...text.matchAll(/^export \{ ([^}]+) \} from/gm)].flatMap((match) =>
    match[1].split(',').map((name) => name.trim()),
  )
}

const sectionOf = (text: string): string => {
  const start = text.indexOf(`## ${SECTION}`)
  if (start === -1) {
    return ''
  }
  const rest = text.slice(start + 3)
  const next = rest.search(/^## /m)
  return next === -1 ? rest : rest.slice(0, next)
}

const FIELD_CONTROLS = new Set(['TextInput', 'TextArea', 'Select'])

const lineOf = (source: ts.SourceFile, node: ts.Node): number =>
  source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1

const tagName = (node: ts.JsxOpeningLikeElement): string => node.tagName.getText()

const isElement = (node: ts.Node): node is ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment =>
  ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)

/**
 * The root JSX element that the default-export component returns, or undefined.
 */
const rootOf = (source: ts.SourceFile): ts.Node | undefined => {
  const components = new Map<string, ts.Node>()
  let exported: string | undefined
  const firstJsx = (node: ts.Node): ts.Node | undefined => {
    let found: ts.Node | undefined
    const walk = (child: ts.Node): void => {
      if (found !== undefined) {
        return
      }
      if (ts.isParenthesizedExpression(child) || ts.isBlock(child) || ts.isReturnStatement(child)) {
        ts.forEachChild(child, walk)
      } else if (isElement(child)) {
        found = child
      } else if (ts.isConditionalExpression(child)) {
        found = child
      } else if (ts.isArrowFunction(child) || ts.isFunctionExpression(child)) {
        return
      } else {
        ts.forEachChild(child, walk)
      }
    }
    walk(node)
    return found
  }
  for (const statement of source.statements) {
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const init = declaration.initializer
        if (ts.isIdentifier(declaration.name) && init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          const root = firstJsx(init.body)
          if (root) {
            components.set(declaration.name.text, root)
          }
        }
      }
    } else if (ts.isFunctionDeclaration(statement) && statement.name && statement.body) {
      const root = firstJsx(statement.body)
      if (root) {
        components.set(statement.name.text, root)
      }
    } else if (ts.isExportAssignment(statement) && ts.isIdentifier(statement.expression)) {
      exported = statement.expression.text
    }
  }
  return exported === undefined ? undefined : components.get(exported)
}

/**
 * The failures of the rules of the toolkit for one `tsx` block. One line for each failure.
 */
export const toolkitFailures = (text: string, name: string): string[] => {
  const source = ts.createSourceFile(`${name}.tsx`, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const failures: string[] = []
  const root = rootOf(source)
  const opening =
    root === undefined ? undefined
    : ts.isJsxElement(root) ? root.openingElement
    : ts.isJsxSelfClosingElement(root) ? root
    : undefined
  if (opening === undefined || tagName(opening) !== 'Panel') {
    failures.push(`${name}: the root of the default export is not a Panel`)
  } else if (
    !opening.attributes.properties.some(
      (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === 'title',
    )
  ) {
    failures.push(`${name}:${String(lineOf(source, opening))}: the root Panel has no title`)
  }
  const walk = (node: ts.Node): void => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = tagName(node)
      if (FORBIDDEN_TAGS.has(tag)) {
        failures.push(`${name}:${String(lineOf(source, node))}: the element ${tag} is not allowed`)
      }
    }
    if (ts.isJsxElement(node) && tagName(node.openingElement) === 'Field') {
      const children = node.children.filter(isElement)
      if (children.length !== 1) {
        failures.push(`${name}:${String(lineOf(source, node))}: a Field has not one control`)
      }
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = tagName(node)
      const element = ts.isJsxOpeningElement(node) ? node.parent : node
      const container = element.parent
      const inField = ts.isJsxElement(container) && tagName(container.openingElement) === 'Field'
      if (FIELD_CONTROLS.has(tag) && !inField) {
        failures.push(`${name}:${String(lineOf(source, node))}: the control ${tag} is not in a Field`)
      }
      const label = node.attributes.properties.find(
        (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === 'aria-label',
      )
      if (inField && label !== undefined) {
        failures.push(`${name}:${String(lineOf(source, label))}: a control in a Field has an aria-label`)
      }
    }
    if (ts.isJsxAttribute(node)) {
      const attribute = node.name.getText()
      if (attribute === 'style') {
        failures.push(`${name}:${String(lineOf(source, node))}: the attribute style is not allowed`)
      } else if (attribute === 'className' && RAW_COLOUR.test(node.initializer?.getText() ?? '')) {
        failures.push(`${name}:${String(lineOf(source, node))}: a className has a raw colour`)
      }
    }
    ts.forEachChild(node, walk)
  }
  walk(source)
  return failures
}

const importsToolkit = (text: string): boolean => text.includes(`from '${TOOLKIT}'`)

const topics = async (): Promise<{ name: string; text: string }[]> => {
  const files = (await readdir(GUIDE_FOLDER)).filter((file) => file.endsWith('.md')).sort()
  return Promise.all(
    files.map(async (file) => ({
      name: file.replace(/\.md$/, ''),
      text: await readFile(join(GUIDE_FOLDER, file), 'utf8'),
    })),
  )
}

const GOOD = `import { Panel, Button } from '${TOOLKIT}'

const View = () => (
  <Panel title='Title'>
    <Button>Go</Button>
  </Panel>
)

export default View`

describe('the toolkit section of the topic view-api', () => {
  it('names each value export of the toolkit, and no other component in its table', async () => {
    const text = (await topics()).find((topic) => topic.name === 'view-api')?.text ?? ''
    const section = sectionOf(text)
    expect(section, `the section "${SECTION}"`).not.toBe('')
    const exports = await toolkitExports()
    expect(exports.length).toBeGreaterThan(10)
    for (const name of exports) {
      expect(section, name).toContain(`\`${name}\``)
    }
    const rows = [...section.matchAll(/^\| `([A-Za-z]+)`/gm)].map((match) => match[1])
    expect(rows.filter((row) => !exports.includes(row))).toEqual([])
  })

  it('says that a view of the target product has no toolkit', async () => {
    const section = sectionOf((await topics()).find((topic) => topic.name === 'view-api')?.text ?? '')
    expect(section).toContain('A view of the target `product` has no toolkit')
  })

  it('has a rule for the preview of an image', async () => {
    const section = sectionOf((await topics()).find((topic) => topic.name === 'view-api')?.text ?? '')
    expect(section).toContain(
      "- Show the preview of an image with `Thumbnail` and `size='large'`. It does not smooth the pixels. An image with a width or a height of more than 126 pixels becomes smaller, and that preview does not show each pixel. Do not use `img` for this preview.",
    )
  })

  it('has a rule for the fixed and absolute elements of a view', async () => {
    const section = sectionOf((await topics()).find((topic) => topic.name === 'view-api')?.text ?? '')
    expect(section).toContain(
      '- The page contains and clips each element of a view with `position: fixed` or `position: absolute`. A `fixed` element is not fixed to the window. The line of the app bar has a maximum height of 30 percent of the window. A view in a tab is in a box with the height of the tab or of its content. The part of an element that is above or left of its box cannot be reached with a scroll. Do not give such an element a `bottom` or `right` anchor if it can be larger than its box. Anchor it with `top` and `left`.',
    )
  })
})

describe('the tsx blocks of the guide that import the toolkit', () => {
  it('follow the rules of the toolkit', async () => {
    const failures: string[] = []
    let checked = 0
    for (const topic of await topics()) {
      for (const block of blocksOf(topic.text)) {
        if (block.language !== 'tsx' || !importsToolkit(block.text)) {
          continue
        }
        checked += 1
        failures.push(...toolkitFailures(block.text, `${topic.name}.md:${String(block.line)}`))
      }
    }
    expect(checked).toBeGreaterThan(0)
    expect(failures).toEqual([])
  })

  it('call wishem.setField only in a block of view-api that imports the toolkit', async () => {
    const text = (await topics()).find((topic) => topic.name === 'view-api')?.text ?? ''
    const bad = blocksOf(text)
      .filter((block) => block.language === 'tsx' && block.text.includes('wishem.setField'))
      .filter((block) => !importsToolkit(block.text))
      .map((block) => `view-api.md:${String(block.line)}`)
    expect(bad).toEqual([])
  })
})

describe('toolkitFailures', () => {
  it('passes a good block', () => {
    expect(toolkitFailures(GOOD, 'good')).toEqual([])
  })

  it('fails a block with an input element', () => {
    const text = GOOD.replace('<Button>Go</Button>', '<input />')
    expect(toolkitFailures(text, 'bad').join('\n')).toContain('the element input is not allowed')
  })

  it('fails a block with a style attribute', () => {
    const text = GOOD.replace('<Button>', `<Button style={{ margin: 0 }}>`)
    expect(toolkitFailures(text, 'bad').join('\n')).toContain('the attribute style is not allowed')
  })

  it('fails a block with a div root', () => {
    const text = GOOD.replace("<Panel title='Title'>", '<div>').replace('</Panel>', '</div>')
    expect(toolkitFailures(text, 'bad').join('\n')).toContain('not a Panel')
  })

  it('fails a Panel with no title and a raw colour', () => {
    expect(toolkitFailures(GOOD.replace(" title='Title'", ''), 'bad').join('\n')).toContain('has no title')
    const text = GOOD.replace('<Button>', `<Button className='bg-[#fff]'>`)
    expect(toolkitFailures(text, 'bad').join('\n')).toContain('raw colour')
  })

  it('fails a control that has an aria-label in a Field, or that is not in a Field', () => {
    const field = `import { Panel, Field, TextInput } from '${TOOLKIT}'

const View = () => (
  <Panel title='Title'>
    <Field label='Prompt'>
      <TextInput />
    </Field>
  </Panel>
)

export default View`
    expect(toolkitFailures(field, 'good')).toEqual([])
    const labelled = field.replace('<TextInput />', "<TextInput aria-label='Prompt' />")
    expect(toolkitFailures(labelled, 'bad').join('\n')).toContain('a control in a Field has an aria-label')
    const outside = field
      .replace('<TextInput />', '')
      .replace('</Field>', "</Field>\n    <TextInput aria-label='Prompt' />")
    const failures = toolkitFailures(outside, 'bad').join('\n')
    expect(failures).toContain('the control TextInput is not in a Field')
    expect(failures).toContain('a Field has not one control')
  })
})
