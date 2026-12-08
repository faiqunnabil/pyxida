import { createServerFn } from '@tanstack/react-start'
import { assistantInput } from './assistant-input'

export const getCatalog = createServerFn({ method: 'GET' }).handler(async () => {
  const { readCatalog } = await import('./server/db')
  return readCatalog()
})

export const getVerificationOverview = createServerFn({ method: 'GET' }).handler(async () => {
  const { readVerificationOverview } = await import('./server/db')
  return readVerificationOverview()
})

export const askAssistant = createServerFn({ method: 'POST' })
  .validator(assistantInput)
  .handler(async ({ data }) => {
    const [{ answerQuestion }, { readCatalog }] = await Promise.all([
      import('./server/assistant'),
      import('./server/db'),
    ])
    return answerQuestion(data.messages, (await readCatalog()).items)
  })
