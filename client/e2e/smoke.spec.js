import { expect, test } from '@playwright/test'

const PARK = '/plan?toLat=22.24571&toLng=114.17458&toName=Ocean+Park'
const cards = (page) => page.getByRole('link', { name: /to / }).filter({ hasText: 'm walk' })
const sideways = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('home lists buses nearby with times', async ({ page }) => {
  await page.goto('/')
  await expect(cards(page).nth(2)).toBeVisible()
  for (const card of (await cards(page).all()).slice(0, 3)) {
    await expect(card.locator('.countdown, .countdown-remark').first()).toContainText(/\w/)
  }
})

test('a searched route opens with a stop, its fare and a timetable', async ({ page }) => {
  await page.goto('/search')
  await page.getByRole('combobox').fill('1a')
  await page.getByRole('option', { name: /^1A / }).first().click()
  await expect(page.locator('.stop-button[aria-expanded="true"]')).toBeVisible()
  await expect(page.getByText(/Fare from here|Fare not available/)).toBeVisible()
  await page.getByRole('button', { name: 'Timetable' }).click()
  await expect(page.getByRole('heading', { name: 'Saturday' })).toBeVisible()
})

test('a destination and a place can be searched', async ({ page }) => {
  await page.goto('/search')
  await page.getByRole('combobox').fill('airport')
  await expect(page.getByRole('heading', { name: 'Routes', exact: true })).toBeVisible()
  await page.getByRole('combobox').fill('ocean park')
  await expect(page.getByRole('heading', { name: 'Places' })).toBeVisible()
})

test('a citybus route loads its stops', async ({ page }) => {
  await page.goto('/route/CTB/1/O/1')
  await expect(page.locator('.stop-button').nth(3)).toBeVisible()
})

test('a journey to Ocean Park is planned', async ({ page }) => {
  await page.goto(PARK)
  const none = page.getByText(/No buses running now/)
  await expect(page.locator('.journey').first().or(none)).toBeVisible()
  // Only buses running now are offered, so late at night there may be nothing to open.
  if (await none.isVisible()) return
  await expect(page.locator('.journey').first()).toContainText('min')
  await expect(page.locator('.journey').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Board at/).first()).toBeVisible()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
})

test('a destination is picked by place name', async ({ page }) => {
  await page.goto('/plan')
  await page.getByRole('link', { name: /^To / }).click()
  await page.getByRole('combobox').fill('ocean park')
  await page
    .getByRole('button', { name: /Ocean Park/i })
    .first()
    .click()
  await expect(page).toHaveURL(/\/plan\?.*toName=/)
  await expect(page.getByRole('link', { name: /^To / })).toContainText(/Ocean Park/i)
})

test('a saved stop survives a reload', async ({ page }) => {
  await page.goto('/route/KMB/1A/O/1?stop=2')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.goto('/saved')
  await page.reload()
  await expect(page.getByRole('link', { name: /1A/ })).toBeVisible()
})

test('no page scrolls sideways', async ({ page }) => {
  for (const path of ['/', '/search', '/route/KMB/1A/O/1', '/saved', PARK, '/notices']) {
    await page.goto(path)
    // The map's worker script never reports as finished, so the network is never idle.
    await page.waitForLoadState('load')
    await page.waitForTimeout(2000)
    expect(await sideways(page), path).toBeLessThanOrEqual(0)
  }
})

test.describe('on a phone set to Hong Kong Chinese', () => {
  test.use({ locale: 'zh-HK' })

  test('opens in traditional Chinese, with bus times in Chinese', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-HK')
    await expect(page.getByRole('link', { name: '附近' })).toBeVisible()
    const card = page.getByRole('link', { name: /往/ }).filter({ hasText: '步行' }).first()
    await expect(card).toBeVisible()
    await expect(card.locator('.countdown, .countdown-remark').first()).toContainText(
      /分鐘|即將|班次|\d/,
    )
  })

  test('a route page shows Chinese stop names and the timetable days', async ({ page }) => {
    await page.goto('/route/KMB/1A/O/1')
    await expect(page.locator('.stop-button[aria-expanded="true"]')).toContainText(/[一-鿿]/)
    await page.getByRole('button', { name: '時間表' }).click()
    await expect(page.getByRole('heading', { name: '星期六' })).toBeVisible()
  })

  test('the language is chosen in settings and remembered', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: '設定' }).click()
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.getByRole('link', { name: 'Nearby' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('link', { name: 'Nearby' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })
})
