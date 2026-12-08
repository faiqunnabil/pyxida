import { z } from 'zod'

export const assistantInput = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(2_000) }))
    .min(1)
    .max(16)
    .refine((messages) => messages.at(-1)?.role === 'user', 'The last message must come from the user'),
})
export type AssistantInput = z.infer<typeof assistantInput>
export type AssistantReply = { reply: string; available: boolean }
