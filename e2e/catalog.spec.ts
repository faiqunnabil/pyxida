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
  await page.getByRole('combobox', { name: 'Location' }).selectOption('international')
  await expect(page).toHaveURL(/region=international/)
  await expect(page.getByText('3 results', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Site Reliability Engineer' })).toBeVisible()
})

test('lists every open opportunity of an organization on its page', async ({ page }) => {
  await page.goto(`/opportunity/${'a'.repeat(24)}`)
  await page.getByRole('article').getByRole('link', { name: 'Acme Robotics' }).click()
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

test('lists seasonal programmes with sourced past rounds and calendar reminders', async ({ page, request }) => {
  await page.goto('/upcoming')
  await expect(page.getByRole('heading', { name: 'Upcoming programmes', level: 1 })).toBeVisible()
  const lpdp = page.getByRole('region', { name: 'LPDP scholarship' })
  await expect(lpdp.getByText(/Expected next: Batch 1 around/)).toBeVisible()
  await lpdp.getByText('Past rounds').click()
  await expect(lpdp.getByRole('link', { name: /source for Batch 1 2025/ })).toBeVisible()
  await expect(lpdp.getByRole('link', { name: /Remind me/ })).toHaveAttribute('href', '/upcoming.ics?programme=lpdp')
  await expect(page.getByRole('region', { name: 'MagangHub' }).getByRole('link', { name: /Remind me/ })).toHaveCount(0)
  const calendar = await request.get('/upcoming.ics?programme=lpdp')
  expect(calendar.headers()['content-type']).toContain('text/calendar')
  expect(await calendar.text()).toContain('SUMMARY:Expected: LPDP scholarship batch 1 opens')
  expect((await request.get('/upcoming.ics?programme=maganghub')).status()).toBe(404)
})

test('narrows remote jobs to those open to candidates in Indonesia', async ({ page }) => {
  await page.goto('/full-time-jobs')
  const arrangement = page.getByRole('combobox', { name: 'Work arrangements' })
  await arrangement.selectOption('remote')
  await expect(page.getByRole('link', { name: 'Data Platform Engineer' })).toBeVisible()
  await arrangement.selectOption('remote-indonesia')
  await expect(page.getByRole('link', { name: 'Platform Engineer', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Data Platform Engineer' })).toBeHidden()
  await expect.poll(() => new URL(page.url()).searchParams.get('mode')).toBe('remote-indonesia')
})

test('finds listings with Indonesian search words', async ({ page }) => {
  await page.goto('/internships?q=magang%20back%20end')
  await expect(page.getByRole('link', { name: 'Backend Engineering Intern' }).first()).toBeVisible()
})

test('narrows jobs to those that suit fresh graduates', async ({ page }) => {
  await page.goto('/full-time-jobs')
  await page.getByRole('combobox', { name: 'Experience' }).selectOption('entry')
  await expect(page.getByRole('link', { name: 'Platform Engineer', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Site Reliability Engineer' })).toBeHidden()
  await expect.poll(() => new URL(page.url()).searchParams.get('level')).toBe('entry')
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await expect.poll(() => new URL(page.url()).searchParams.get('level')).toBeNull()
  await expect(page.getByRole('link', { name: 'Site Reliability Engineer' })).toBeVisible()
})

test('saves listings in the browser and lists them with a calendar export', async ({ page }) => {
  await page.goto(`/opportunity/${'a'.repeat(24)}`)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/saved')
  await expect(page.getByRole('link', { name: 'Backend Engineering Intern' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add saved deadlines to calendar' })).toHaveAttribute(
    'href',
    `/calendar.ics?ids=${'a'.repeat(24)}`,
  )
  await page.getByRole('button', { name: 'Save Backend Engineering Intern' }).click()
  await expect(page.getByText('Nothing saved yet.')).toBeVisible()
})

test('suggests similar opportunities and describes the listing for link previews', async ({ page }) => {
  await page.goto(`/opportunity/${'a'.repeat(24)}`)
  const similar = page.getByRole('region', { name: 'Similar opportunities' })
  await expect(similar.getByRole('link', { name: 'Site Reliability Engineer' })).toBeVisible()
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    'Backend Engineering Intern | Acme Robotics',
  )
  await expect(page.getByRole('link', { name: /Report a problem/ })).toHaveAttribute(
    'href',
    /github\.com\/faiqunnabil\/pyxida\/issues\/new/,
  )
})

test('flags listings that close within three days', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Closes in 2 days')).toBeVisible()
})

test('feeds follow the search on the page', async ({ page, request }) => {
  await page.goto('/?region=international')
  await expect(page.getByRole('link', { name: 'RSS feed' })).toHaveAttribute('href', '/feed.xml?region=international')
  const feed = await (await request.get('/feed.xml?region=international')).text()
  expect(feed).toContain('Site Reliability Engineer')
  expect(feed).not.toContain('Backend Engineering Intern')
  expect((await request.get('/calendar.ics?category=nope')).status()).toBe(404)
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
      '/upcoming',
      '/id',
      `/id/opportunity/${'a'.repeat(24)}`,
      '/id/upcoming',
      '/id/verification',
    ]) {
      await page.goto(path)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const serious = violations.filter((item) => item.impact === 'serious' || item.impact === 'critical')
      expect(serious.map((item) => `${path}: ${item.id}`)).toEqual([])
    }
  })
}

test('serves the catalogue in Indonesian under /id and keeps the language while browsing', async ({ page }) => {
  await page.goto('/id')
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect(page).toHaveTitle('Pyxida | Peluang Terverifikasi')
  await expect(page.getByText('5 hasil')).toBeVisible()
  await page.getByPlaceholder('Judul, organisasi, atau lokasi').fill('backend')
  await expect.poll(() => new URL(page.url()).pathname).toBe('/id')
  await page.getByRole('link', { name: 'Backend Engineering Intern' }).click()
  await expect(page).toHaveURL(new RegExp(`/id/opportunity/${'a'.repeat(24)}$`))
  await expect(page.getByRole('link', { name: /Buka halaman pendaftaran/ })).toBeVisible()
  await expect(page.getByText(/^Magang ·/)).toBeVisible()
  await page.getByRole('link', { name: 'English' }).click()
  await expect(page).toHaveURL(new RegExp(`/opportunity/${'a'.repeat(24)}$`))
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('link', { name: /Open application page/ })).toBeVisible()
})

test('links each page to its Indonesian version and back', async ({ page }) => {
  await page.goto('/internships?region=international')
  const indonesian = page.getByRole('link', { name: 'Indonesia', exact: true })
  await expect(indonesian).toHaveAttribute('href', '/id/internships?region=international')
  await indonesian.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Magang' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Lokasi' })).toHaveValue('international')
  expect((await page.goto('/id/no-such-page'))?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible()
})
