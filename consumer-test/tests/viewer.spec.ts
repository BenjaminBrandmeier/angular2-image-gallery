import {
  allImages,
  clickClose,
  expect,
  expectViewerClosed,
  expectViewerShows,
  knownBug,
  open,
  openViewer,
  openViewers,
  recordRequests,
  swipe,
  thumbnail,
  test,
  visibleImages,
} from './helpers'

test('loads, opens, navigates by keyboard and swipe, closes with Escape and X', async ({ page }) => {
  await open(page, 'default')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)

  await openViewer(page, 3)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)
  await page.keyboard.press('ArrowLeft')
  await expectViewerShows(page, 3)
  await page.keyboard.press('End')
  await expectViewerShows(page, 12)
  await page.keyboard.press('Home')
  await expectViewerShows(page, 1)

  await swipe(page, 'left')
  await expectViewerShows(page, 2)
  await swipe(page, 'right')
  await expectViewerShows(page, 1)

  await page.keyboard.press('Escape')
  await expectViewerClosed(page)

  await openViewer(page, 7)
  await clickClose(page)
  await expectViewerClosed(page)
})

test('navigation reacts to the first key press', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)
})

test('(viewerChange) reports opening and closing', async ({ page }) => {
  await open(page, 'default')
  const log = page.getByLabel('viewerChange log')
  await openViewer(page, 3)
  await expect(log).toHaveText('true')
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await expect(log).toHaveText('true false')
})

test('[includeViewer]="false" works with a separately placed viewer', async ({ page }) => {
  await open(page, 'external-viewer')
  await openViewer(page, 3)
  expect(await openViewers(page)).toBe(1)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
})

test('no errors in the console', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text().split('\n')[0]))
  page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]))

  await open(page, 'default')
  await openViewer(page, 3)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(1000)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  expect(errors).toEqual([])
})

test('viewer loads the same files after the thumbnails were enlarged and reduced again', async ({ page }) => {
  const requestsOfViewer = async (resize: boolean) => {
    await open(page, 'image-size')
    await expect.poll(() => visibleImages(page)).toEqual(allImages)
    if (resize) {
      const height = async () => (await thumbnail(page, 1).boundingBox())?.height ?? 0
      const initial = await height()
      await page.getByRole('button', { name: 'large images' }).click()
      await expect.poll(height).toBeGreaterThan(375)
      await page.getByRole('button', { name: 'small images' }).click()
      await expect.poll(height).toBeCloseTo(initial, 0)
    }
    await page.waitForLoadState('networkidle')
    const requests = recordRequests(page)
    await openViewer(page, 3)
    await page.waitForLoadState('networkidle')
    return [...requests]
  }

  const fresh = await requestsOfViewer(false)
  const resized = await requestsOfViewer(true)
  // files that are in the cache already may be missing, but nothing else must be loaded
  expect(resized.filter((path) => !fresh.includes(path))).toEqual([])
})

test('closed viewer leaves arrow keys, Home and End to text fields', async ({ page }) => {
  await open(page, 'text-field')
  await expect(page.locator('gallery img').first()).toBeVisible()
  const field = page.getByLabel('text field')
  await field.pressSequentially('bc')
  await field.press('Home')
  await field.pressSequentially('a')
  await field.press('End')
  await field.pressSequentially('e')
  await field.press('ArrowLeft')
  await field.pressSequentially('d')
  await expect(field).toHaveValue('abcde')
})

test('closed viewer leaves Home and End to the page', async ({ page }) => {
  await open(page, 'text-field')
  await expect(page.locator('gallery img').first()).toBeVisible()
  await page.keyboard.press('End')
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
  await page.keyboard.press('Home')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
})

test('viewer is a dialog that keeps the focus and gives it back', async ({ page }) => {
  knownBug(4, 'the viewer is a plain div')
  await open(page, 'default')
  await openViewer(page, 3)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  for (let i = 0; i < 5; i++) {
    // the body has the focus while it is on its way through the browser's own controls
    const focusLeft = await page.evaluate(
      () => document.activeElement !== document.body && !document.activeElement?.closest('dialog, [role=dialog]')
    )
    expect(focusLeft, 'focus left the dialog').toBe(false)
    await page.keyboard.press('Tab')
  }
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await expect(page.getByRole('button', { name: 'Image 4 of 12' })).toBeFocused()
})

test('back button closes the viewer and stays on the page', async ({ page }) => {
  knownBug(4, 'the viewer does not touch the browser history')
  await open(page, 'previous-page')
  await open(page, 'default')
  await openViewer(page, 3)
  await page.goBack()
  await expect(page).toHaveURL(/scenario=default/)
  await expectViewerClosed(page)
  await expect(thumbnail(page, 3)).toBeVisible()
})

test('viewer shows images given by [images] and leaves them as they are', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text().split('\n')[0]))
  page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]))

  // the metadata of this scenario is frozen
  await open(page, 'images')
  await openViewer(page, 2)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 3)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  expect(errors).toEqual([])
})

test('viewer opens an image that lacks resolutions', async ({ page }) => {
  knownBug(4, 'the viewer reads all seven resolutions')
  await open(page, 'missing-resolutions')
  await openViewer(page, 1)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 2)
})
