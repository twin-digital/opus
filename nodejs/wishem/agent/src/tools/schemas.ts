import { z } from 'zod'

export const guideSchema = z.object({
  topic: z.string().optional().describe('The name of a topic. Leave it out to get the list of topics.'),
})

export type GuideArgs = z.infer<typeof guideSchema>

export const targetSchema = z
  .enum(['workbench', 'product'])
  .describe('The part to use: "workbench" is the workbench, "product" is the product of the designer.')

export const querySchema = z.object({
  target: targetSchema,
  componentType: z.string().optional().describe('The ID of a component type. Limits the result to that type.'),
})

export type QueryArgs = z.infer<typeof querySchema>

export const readScriptSchema = z.object({
  target: targetSchema,
  name: z.string().describe('The name of a script, for example "Color".'),
})

export type ReadScriptArgs = z.infer<typeof readScriptSchema>

export const readViewSchema = z.object({
  target: targetSchema,
  name: z.string().describe('The name of a view, for example "AppBar".'),
})

export type ReadViewArgs = z.infer<typeof readViewSchema>
