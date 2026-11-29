import { GuideTopicError, listGuideTopics, readGuideTopic } from '../guide.js'
import type { GuideArgs } from './schemas.js'
import type { Tool } from './types.js'

export const guide: Tool<GuideArgs> = async (context, args) => {
  if (args.topic === undefined) {
    return { ok: true, value: { topics: await listGuideTopics(context.guideFolder) } }
  }
  try {
    const text = await readGuideTopic(args.topic, context.guideFolder)
    return { ok: true, value: { topic: args.topic, text }, text }
  } catch (error) {
    if (error instanceof GuideTopicError) {
      return { ok: false, text: error.message }
    }
    throw error
  }
}
