import { McpServer } from '@modelcontextprotocol/server'
import type { CallToolResult } from '@modelcontextprotocol/server'
import type { z } from 'zod'
import { guide } from './tools/guide.js'
import { guideSchema, querySchema, readScriptSchema, readViewSchema } from './tools/schemas.js'
import { query } from './tools/query.js'
import { readScript, readView } from './tools/read-code.js'
import type { Tool, ToolContext, ToolResult } from './tools/types.js'

interface ToolDefinition<S extends z.ZodObject> {
  readonly name: string
  readonly description: string
  readonly schema: S
  readonly run: Tool<z.infer<S>>
  readonly readOnly?: boolean
}

const defineTool = <S extends z.ZodObject>(definition: ToolDefinition<S>): ToolDefinition<S> => definition

const TOOLS = [
  defineTool({
    name: 'guide',
    description:
      'Reads the guide of Wishem. With no topic, gives the list of topics. With a topic, gives the text of that topic.',
    schema: guideSchema,
    run: guide,
    readOnly: true,
  }),
  defineTool({
    name: 'query',
    description:
      'Reads the model of the workbench or of the product: the component types with their fields, scripts, and views, and the entities with their field values. The argument componentType limits the result to one component type.',
    schema: querySchema,
    run: query,
    readOnly: true,
  }),
  defineTool({
    name: 'readScript',
    description: 'Reads the code and the sidecar of a script of the workbench or of the product.',
    schema: readScriptSchema,
    run: readScript,
    readOnly: true,
  }),
  defineTool({
    name: 'readView',
    description: 'Reads the code and the sidecar of a view of the workbench or of the product.',
    schema: readViewSchema,
    run: readView,
    readOnly: true,
  }),
] as const

export const TOOL_NAMES: readonly string[] = TOOLS.map((tool) => tool.name)

const toCallToolResult = (result: ToolResult): CallToolResult => {
  if (result.ok) {
    return {
      content: [{ type: 'text', text: result.text ?? JSON.stringify(result.value) }],
      structuredContent: { ...result.value },
    }
  }
  return {
    content: [{ type: 'text', text: result.text }],
    ...(result.value === undefined ? {} : { structuredContent: { ...result.value } }),
    isError: true,
  }
}

const register = (server: McpServer, context: ToolContext, tool: ToolDefinition<z.ZodObject>) => {
  server.registerTool(
    tool.name,
    {
      description: tool.description,
      inputSchema: tool.schema,
      ...(tool.readOnly === true ? { annotations: { readOnlyHint: true } } : {}),
    },
    async (args) => toCallToolResult(await tool.run(context, args)),
  )
}

/** Registers each tool function on a new `McpServer`, with the context of one wish session. */
export const createMcpServer = (context: ToolContext): McpServer => {
  const server = new McpServer({ name: 'wishem-tools', version: '0.0.0' })
  for (const tool of TOOLS) {
    register(server, context, tool)
  }
  return server
}
