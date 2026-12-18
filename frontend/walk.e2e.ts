import { test, expect } from '@playwright/test'

for (const width of [375, 1440]) {
  test('engine through the forecast at ' + width, async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height: 900 })
    const checkWidth = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.goto('/')
    await checkWidth()
    await page.screenshot({ path: info.outputPath('home.png') })
    await page.goto('/login')
    await page.getByText('Use demo account').click()
    await page.getByLabel('Age', { exact: true }).fill('72')
    await page.getByLabel('City', { exact: true }).fill('Patna')
    await page.getByText('Continue', { exact: true }).click()
    await page.getByText('High blood pressure', { exact: true }).click()
    await page.getByText('Continue', { exact: true }).click()
    await page.getByText('Confirm and save').click()
    await expect(page.getByRole('meter', { name: 'US AQI' })).toBeVisible()
    await checkWidth()
    await page.getByRole('main').getByText('Forecast and advisories').click()
    await expect(page.getByLabel('Usual start')).toBeVisible()
    await page.getByLabel('Alternative').selectOption({ label: '10:00' })
    await checkWidth()
    await page.screenshot({ path: info.outputPath('forecast.png'), fullPage: true })
    for (const scenario of ['routine', 'cold', 'pollution']) {
      const response = page.waitForResponse(r => r.url().endsWith('/api/advisories'))
      await page.getByLabel('Data source').selectOption(scenario)
      expect((await response).ok()).toBeTruthy()
      await expect(page.getByLabel('Usual start')).toBeVisible()
    }
    if (width === 1440) {
      await page.getByLabel('Data source').selectOption('live')
      await expect(page.getByText('Live lookup - Patna')).toBeVisible({ timeout: 30000 })
      await expect(page.getByText('Air quality forecast')).toBeVisible()
    }
    expect(errors).toEqual([])
  })
}
