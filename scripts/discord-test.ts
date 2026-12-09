import { discordConfig, postDiscord } from '../src/server/discord'

const discord = discordConfig()
for (const name of discord.invalid) console.error(`${name} is not a Discord webhook URL.`)
const purposes = new Map<string, string[]>()
if (discord.listings) purposes.set(discord.listings, ['new listings'])
if (discord.alerts) purposes.set(discord.alerts, [...(purposes.get(discord.alerts) ?? []), 'source alerts'])
if (!purposes.size) {
  console.error('Set DISCORD_WEBHOOK_URL in .env first.')
  process.exitCode = 1
}
for (const [url, uses] of purposes) {
  await postDiscord(url, {
    content: `Pyxida test message: this channel receives ${uses.join(' and ')}.`,
    allowed_mentions: { parse: [] },
  })
  console.log(`Sent a test message to the ${uses.join(' and ')} webhook.`)
}
