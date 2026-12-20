import { expect, test } from '@playwright/test'

test('keyboard display controls persist, follow the OS and keep emergency calling available', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  const header = page.locator('header')
  const trigger = page.getByRole('button', { name: 'Display settings' })
  await expect(header).toHaveCSS('background-color', 'rgb(23, 35, 52)')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await trigger.press('Enter')
  const panel = page.getByRole('dialog')
  await expect(panel.getByRole('link')).toHaveAttribute('href', 'tel:112')
  await panel.getByRole('radio', { name: 'System' }).press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(panel.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await panel.getByLabel('Larger text').press('Space')
  await panel.getByLabel('Reduce motion').press('Space')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await page.reload()
  await expect(header).toHaveCSS('background-color', 'rgb(23, 35, 52)')
  await expect(page.locator('html')).toHaveCSS('font-size', '19px')
  await expect(trigger).toHaveCSS('transition-duration', '0s')
  await page.goto('/emergency')
  await expect(page.locator('main a[href="tel:112"]')).toBeVisible()
  await trigger.click()
  await panel.getByText('System', { exact: true }).click()
  await panel.getByRole('button', { name: 'Done' }).click()
  await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

test('Hindi large type and reduced OS motion reflow in both layouts', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    localStorage.setItem('whs.language', 'hi-IN')
    localStorage.setItem('whs.display', JSON.stringify({ large: true }))
  })
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    for (const path of ['/', '/emergency']) {
      await page.goto(path)
      const trigger = page.getByRole('button', { name: 'स्क्रीन की सेटिंग' })
      await expect(trigger).toHaveCSS('transition-duration', '0s')
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), path + width).toBeLessThanOrEqual(width)
      await trigger.click()
      const panel = page.getByRole('dialog')
      await expect(panel.getByText('बड़े अक्षर')).toBeVisible()
      await expect(panel.getByRole('link', { name: '112 पर कॉल करें' })).toBeVisible()
      expect.soft(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      await page.keyboard.press('Escape')
    }
  }
})

test('blocked storage still allows temporary changes', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Disabled') } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Display settings' }).click()
  await page.getByText('Dark', { exact: true }).click()
  await expect(page.getByText('Changes apply until you reload.')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
