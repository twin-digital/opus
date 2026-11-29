import { z } from 'zod'

export const guideSchema = z.object({
  topic: z.string().optional().describe('The name of a topic. Leave it out to get the list of topics.'),
})

export type GuideArgs = z.infer<typeof guideSchema>
