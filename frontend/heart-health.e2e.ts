import { test, expect } from '@playwright/test'

test('Stage 6F Daily Heart Health Planner end-to-end journey', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))

  const email = 'planner-e2e@example.com'
  const password = crypto.randomUUID()
  const fill = (label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()

  // 1. Signed-out experience on /heart-health
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/heart-health')
  await expect(page.getByRole('heading', { name: 'My Daily Heart Health Plan' })).toBeVisible()
  await expect(page.getByText(/Sign in for live local advisories/i)).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('heart-health-signed-out.png'), fullPage: true })

  // 2. Register and save profile
  await page.goto('/register')
  await fill('Full name', 'Kamla Devi')
  await fill('Email address', email)
  await fill('Password', password)
  await fill('Confirm password', password)
  await page.getByRole('checkbox').check()
  await click('Create account')
  await expect(page.getByLabel('Age', { exact: true })).toBeVisible()
  await fill('Age', '68')
  await fill('City', 'Patna')
  await click('Continue')
  await page.getByText('High blood pressure', { exact: true }).click()
  await click('Continue')
  await click('Confirm and save')

  // 3. Dashboard -> Today's Heart Health Plan -> /heart-health
  await expect(page.getByRole('heading', { name: "Today's Heart Health Plan" })).toBeVisible({ timeout: 30000 })
  await page.getByRole('link', { name: 'View Daily Plan' }).click()
  await expect(page.getByRole('heading', { name: 'My Daily Heart Health Plan' })).toBeVisible()
  await expect(page.getByText(/Hello, Kamla Devi/i)).toBeVisible()
  await expect(page.getByText(/Today's Environmental Summary/i)).toBeVisible({ timeout: 30000 })

  // 4. Complete an activity & verify progress updates
  await page.getByRole('checkbox', { name: /Mark completed: Review today's environmental advisory/i }).click()
  await expect(page.getByText(/1 of 13 activities completed/i)).toBeVisible()

  // 5. Add custom activity
  await page.getByLabel('Activity name').fill('Evening warm water walk prep')
  await page.getByRole('button', { name: /Add to today's plan/i }).click()
  await expect(page.getByText('Evening warm water walk prep', { exact: true })).toBeVisible()
  await expect(page.getByText(/1 of 14 activities completed/i)).toBeVisible()

  // 6. Refresh page and verify persistence
  await page.reload()
  await expect(page.getByText(/1 of 14 activities completed/i)).toBeVisible()
  await expect(page.getByText('Evening warm water walk prep', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('heart-health-desktop.png'), fullPage: true })

  // 7. Navigate to Sunlight, Forecast, Wardrobe and return
  await page.getByRole('link', { name: /Open Sunlight Planner/i }).first().click()
  await expect(page.getByRole('heading', { name: 'Smart Sunlight Planner' })).toBeVisible()

  await page.goto('/heart-health')
  await page.getByRole('link', { name: /Compare walk times/i }).first().click()
  await expect(page.getByRole('heading', { name: 'Forecast and advisories' })).toBeVisible()

  await page.goto('/heart-health')
  await page.getByRole('link', { name: /Open Smart Winter Wardrobe/i }).first().click()
  await expect(page.getByRole('heading', { name: 'Smart Winter Wardrobe' })).toBeVisible()

  // 8. Responsive checks at 320, 375, 768, 1024, 1440
  await page.goto('/heart-health')
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBe(width)
  }
  await page.setViewportSize({ width: 375, height: 900 })
  await page.screenshot({ path: testInfo.outputPath('heart-health-mobile-375.png'), fullPage: true })

  // 9. Sign out
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('heading', { name: 'Plan ahead for winter heart health' })).toBeVisible()

  expect(errors).toEqual([])
})
