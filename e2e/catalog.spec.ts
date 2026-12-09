import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('searches the catalogue and opens a listing with its application and calendar links', async ({ page }) => {
  await page.goto('/')
  await page.getByPlaceholder('Title, organization, or location').fill('backend')
  const result = page.getByRole('link', { name: 'Backend Engineering Intern' })
  await expect(result).toBeVisible()
  await expect(page.getByRole('link', { name: 'Nusantara Computing Scholarship' })).toHaveCount(0)
  await result.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Backend Engineering Intern' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Open application page/ })).toHaveAttribute(
    'href',
    'https://jobs.example.org/acme/backend-intern/apply',
  )
  await expect(page.getByRole('link', { name: 'Add deadline to calendar' })).toHaveAttribute(
    'href',
    `/calendar.ics?id=${'a'.repeat(24)}`,
  )
})

test('matches words in any order, description text and small typos, and keeps the search in the URL', async ({
  page,
}) => {
  const intern = page.getByRole('link', { name: 'Backend Engineering Intern' })
  const search = page.getByPlaceholder('Title, organization, or location')
  await page.goto('/')
  for (const query of ['jakarta backend', 'warehouse robots', 'backnd']) {
    await search.fill(query)
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(query)
    await expect(intern).toBeVisible()
    await expect(page.getByRole('link', { name: 'Nusantara Computing Scholarship' })).toHaveCount(0)
  }
  await page.reload()
  await expect(search).toHaveValue('backnd')
  await expect(intern).toBeVisible()
  await search.fill('quantum knitting')
  await expect(page.getByRole('heading', { name: 'No matching listings' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear search and filters' }).click()
  await expect(page.getByText('5 results')).toBeVisible()
})

test('filters by region on the server', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'International' }).click()
  await expect(page).toHaveURL(/region=international/)
  await expect(page.getByText('3 results', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Site Reliability Engineer' })).toBeVisible()
})

test('lists every open opportunity of an organization on its page', async ({ page }) => {
  await page.goto(`/opportunity/${'a'.repeat(24)}`)
  await page.getByRole('link', { name: 'Acme Robotics' }).click()
  await expect(page).toHaveURL(/\/company\/acme-robotics$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Acme Robotics' })).toBeVisible()
  await expect(page.getByText('2 verified opportunities open now.')).toBeVisible()
})

test('returns 404 for unknown listings and organizations', async ({ page }) => {
  expect((await page.goto(`/opportunity/${'f'.repeat(24)}`))?.status()).toBe(404)
  expect((await page.goto('/company/no-such-organization'))?.status()).toBe(404)
})

test('shows the latest crawl duration on the verification page', async ({ page }) => {
  await page.goto('/verification')
  await expect(page.getByText('Crawl duration')).toBeVisible()
})

test('narrows remote jobs to those open to candidates in Indonesia', async ({ page }) => {
  await page.goto('/full-time-jobs')
  await page.getByRole('button', { name: 'Remote', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Data Platform Engineer' })).toBeVisible()
  await page.getByRole('button', { name: 'Remote, open to Indonesia' }).click()
  await expect(page.getByRole('link', { name: 'Platform Engineer', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Data Platform Engineer' })).toBeHidden()
  await expect.poll(() => new URL(page.url()).searchParams.get('mode')).toBe('remote-indonesia')
})

test('remembers the dark mode choice across pages and reloads', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const toggle = page.getByRole('button', { name: 'Dark mode' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/verification')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(18, 22, 31)')
  await page.getByRole('button', { name: 'Dark mode' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no serious accessibility violations in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    for (const path of [
      '/',
      `/opportunity/${'a'.repeat(24)}`,
      '/company/acme-robotics',
      '/verification',
      '/assistant',
    ]) {
      await page.goto(path)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const serious = violations.filter((item) => item.impact === 'serious' || item.impact === 'critical')
      expect(serious.map((item) => `${path}: ${item.id}`)).toEqual([])
    }
  })
}
