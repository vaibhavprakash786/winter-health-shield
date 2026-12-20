import { expect, test } from '@playwright/test'

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['camera'],
})

test('Chrome simulated camera captures, retakes and releases a real video stream', async ({ page }) => {
  await page.goto('/wardrobe')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const video = page.locator('video')
  expect(await page.evaluate(async () => ({
    secure: window.isSecureContext,
    permission: (await navigator.permissions.query({ name: 'camera' })).state,
  }))).toEqual({ secure: true, permission: 'granted' })
  await expect(video).toBeHidden()
  for (const start of ['Open camera', 'Retake photo']) {
    await button(start).click()
    await expect(button('Capture photo')).toBeVisible()
    const track = await video.evaluateHandle((v: HTMLVideoElement) => (v.srcObject as MediaStream).getVideoTracks()[0]!)
    expect(await video.evaluate((v: HTMLVideoElement) =>
      v.videoWidth > 0 && v.videoHeight > 0 && !v.paused && v.muted && v.playsInline &&
      (v.srcObject as MediaStream).getAudioTracks().length === 0)).toBe(true)
    await button('Capture photo').click()
    expect(await track.evaluate(t => t.readyState)).toBe('ended')
    await expect(page.getByRole('img', { name: 'Captured outfit photo' })).toBeVisible()
    expect(await page.locator('canvas').evaluate((c: HTMLCanvasElement) =>
      c.width > 0 && c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((n, i) => i % 4 !== 3 && n > 0)
    )).toBe(true)
  }
  await button('Use this photo').click()
  await expect(page.getByAltText('Your selected outfit preview')).toBeVisible()
  await expect(button('Send photo for analysis')).toHaveCount(0)
  await page.getByLabel('Jacket', { exact: true }).selectOption('Confirmed')
  await expect(page.getByLabel('Jacket', { exact: true })).toHaveValue('Confirmed')
  await button('Remove photo').click()
  await page.setViewportSize({ width: 320, height: 720 })
  await button('Open camera').click()
  await expect(button('Capture photo')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await expect(video).toBeInViewport()
  await expect(button('Capture photo')).toBeInViewport()
  await page.screenshot({ path: test.info().outputPath('simulated-camera.png') })
  await button('Close camera').click()
  await expect(video).toBeHidden()
})
