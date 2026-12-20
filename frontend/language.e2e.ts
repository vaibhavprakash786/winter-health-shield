import { expect, test } from '@playwright/test'

test('public language, refresh, form validation and emergency access', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-IN')
  await expect(page.locator('header a[href="tel:112"]')).toBeVisible()
  await page.getByRole('button', { name: 'हिन्दी' }).press('Enter')
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN')
  await page.reload()
  await expect(page.getByText('अपने शहर की स्थिति देखें')).toBeVisible()
  await page.goto('/register')
  await page.getByRole('button', { name: 'खाता बनाएँ' }).click()
  await expect(page.getByText('पूरा नाम लिखें।')).toBeVisible()
  await page.goto('/emergency')
  await expect(page.locator('main a[href="tel:112"]')).toBeVisible()
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('h1')).toHaveText('Emergency assistance')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-IN')
})

test('bilingual responsive navigation and page widths', async ({ page }, info) => {
  await page.goto('/')
  for (const language of ['English', 'हिन्दी']) {
    await page.getByRole('button', { name: language }).click()
    const hi = language === 'हिन्दी'
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const path of ['/', '/login', '/emergency', '/heart-health', '/wardrobe']) {
        await page.goto(path)
        await expect(page.locator('html')).toHaveAttribute('lang', hi ? 'hi-IN' : 'en-IN')
        if (width < 1024) {
          const menu = page.getByRole('button', { name: hi ? 'मेन्यू' : 'Menu' })
          await menu.click()
          await expect(page.locator('header + div nav, #public-menu').first()).toBeVisible()
          await menu.press('Escape')
        }
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), language + path + width).toBeLessThanOrEqual(width)
        if ((width === 375 || width === 1440) && (path === '/' || path === '/emergency'))
          await page.screenshot({ path: info.outputPath((hi ? 'hi' : 'en') + '-' + width + (path === '/' ? '-home' : '-emergency') + '.png') })
      }
    }
  }
})
