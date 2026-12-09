#!/usr/bin/env node
// The custom agents of the roles. Usage: node agents.mjs [<folder>]
// Prints the JSON for the argument `--agents` of the start command of the lead session, from the files of
// `flow/agents/` (or of <folder>). Exits 1 with one line for each fault, and prints no JSON then.
// One file `<role>.md` is one agent. Its frontmatter holds `name`, `description`, `model`, `tools` (a list), and
// optionally `shared` (a list of the files `shared/<name>.md`, whose text goes at the end of the role text).
// The body is the role text.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { list, parse } from './frontmatter.mjs'
import { AGENT_ROLES, ROLE_MODELS } from './role.mjs'

export const AGENTS_DIR = join(import.meta.dirname, '../flow/agents')
// The roles that only read: their agents have no tool that changes a file.
const READ_ONLY = /^ruling$|-review$/
const WRITE_TOOLS = ['Edit', 'Write', 'NotebookEdit']

/** Returns `{ agents, faults }`. `agents` maps each name to `{ description, prompt, tools, model }`. */
export const readAgents = (folder = AGENTS_DIR) => {
  const agents = {}
  const faults = []
  const names = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.md')) : []
  for (const file of names.sort()) {
    const fault = (text) => faults.push(`${file}: ${text}`)
    let doc
    try {
      doc = parse(readFileSync(join(folder, file), 'utf8'))
    } catch (error) {
      fault(error.message)
      continue
    }
    const { name, description, model, tools, shared } = doc.meta
    const toolList = list(tools)
    if (`${name}.md` !== file) fault('name is not the name of the file')
    if (!AGENT_ROLES.includes(name)) fault(`name is not in AGENT_ROLES of role.mjs (${AGENT_ROLES.join(', ')})`)
    else if (!ROLE_MODELS[name].includes(model))
      fault(`the role does not permit the model ${model} (permitted: ${ROLE_MODELS[name].join(', ')})`)
    if (!description) fault('no description')
    if (toolList.length === 0) fault('no tools')
    if (toolList.includes('Agent') && name !== 'sublead') fault('only the sublead has the tool Agent')
    if (READ_ONLY.test(name ?? '') && toolList.some((tool) => WRITE_TOOLS.includes(tool)))
      fault(`a read-only role has none of the tools ${WRITE_TOOLS.join(', ')}`)
    if (!doc.body) fault('no role text in the body')
    const parts = [doc.body]
    for (const part of list(shared)) {
      const path = join(folder, 'shared', `${part}.md`)
      if (/^[a-z][a-z0-9-]*$/.test(part) && existsSync(path)) parts.push(readFileSync(path, 'utf8').trim())
      else fault(`no shared file shared/${part}.md`)
    }
    agents[name] = { description, prompt: parts.join('\n\n'), tools: toolList, model }
  }
  for (const role of AGENT_ROLES) if (!(role in agents)) faults.push(`${role}.md: the file of this role does not exist`)
  return { agents, faults }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const { agents, faults } = readAgents(process.argv[2])
  if (faults.length > 0) {
    console.error(faults.map((fault) => `agents.mjs: ${fault}`).join('\n'))
    process.exit(1)
  }
  console.log(JSON.stringify(agents))
}
