import type { Page } from '@playwright/test'
import {
  allImages,
  appDoes,
  appShows,
  clickClose,
  drag,
  expect,
  expectViewerClosed,
  expectViewerShows,
  flick,
  imagesIn,
  open,
  openViewer,
  openViewers,
  recordErrors,
  recordRequests,
  sharpnessInViewer,
  swipe,
  thumbnail,
  test,
  viewerReaches,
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
  await open(page, 'missing-resolutions')
  await openViewer(page, 1)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 2)
})

test.describe('with a mouse', () => {
  // a touch screen as the main input has no arrows, a finger swipes
  test.use({ hasTouch: false })

  test('viewer has buttons with names for closing and for the next and the previous image', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 2)
    const previous = page.getByRole('button', { name: 'Previous image' })
    const next = page.getByRole('button', { name: 'Next image' })

    await next.click()
    await expectViewerShows(page, 3)
    await previous.click()
    await expectViewerShows(page, 2)
    await previous.click()
    await expectViewerShows(page, 1)
    await expect(previous).toBeDisabled()
    await expect(next).toBeEnabled()

    await page.keyboard.press('End')
    await expectViewerShows(page, 12)
    await expect(next).toBeDisabled()

    await page.getByRole('button', { name: 'Close' }).click()
    await expectViewerClosed(page)
  })
})

test('dragging with the mouse moves on to the neighbouring image, a short drag springs back', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)

  await drag(page, -400)
  await expectViewerShows(page, 4)
  await drag(page, 400)
  await expectViewerShows(page, 3)

  await drag(page, -100, { pause: 60 })
  await page.waitForTimeout(800)
  await expectViewerShows(page, 3)

  // a click is no drag, and the keyboard still works after it
  await page.mouse.click(640, 360)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)
})

test('mouse wheel and keyboard do not scroll the page behind the open viewer', async ({ page }) => {
  await open(page, 'text-field')
  await openViewer(page, 3)
  const position = await page.evaluate(() => scrollY)

  await page.mouse.move(640, 360)
  await page.mouse.wheel(0, 600)
  for (const key of ['PageDown', 'Space', 'ArrowDown']) {
    await page.keyboard.press(key)
  }
  await page.waitForTimeout(500)

  expect(await page.evaluate(() => scrollY)).toBe(position)
  await expectViewerShows(page, 3)
})

test('vertical swipe does not scroll the page behind the open viewer', async ({ page }) => {
  await open(page, 'text-field')
  await openViewer(page, 3)
  const position = await page.evaluate(() => scrollY)

  await swipe(page, 'up')
  await page.waitForTimeout(500)

  expect(await page.evaluate(() => scrollY)).toBe(position)
  await expectViewerShows(page, 3)
})

test('viewer loads the image it shows and its neighbours, not the whole gallery', async ({ page }) => {
  await open(page, 'default')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  await page.waitForLoadState('networkidle')

  const requests = recordRequests(page)
  await openViewer(page, 6)
  await page.waitForLoadState('networkidle')
  expect(imagesIn(requests)).toContain(6)
  expect(imagesIn(requests).filter((image) => image < 5 || image > 7)).toEqual([])

  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 7)
  await expect.poll(() => imagesIn(requests)).toContain(8)
})

test('closing on an image of another page of the gallery shows that page and focuses the image', async ({ page }) => {
  await open(page, 'paging')
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
  await openViewer(page, 2)
  await page.keyboard.press('End')
  await expectViewerShows(page, 12)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)

  await expect(page.getByRole('button', { name: 'Image 12 of 12' })).toBeFocused()
  await expect.poll(() => visibleImages(page)).toEqual([11, 12])
})

test('closing on an image that is far down the page scrolls there and focuses the image', async ({ page }) => {
  await open(page, 'lazy')
  await openViewer(page, 1)
  await page.keyboard.press('End')
  await expectViewerShows(page, 12)
  await clickClose(page)
  await expectViewerClosed(page)

  await expect(page.getByRole('button', { name: 'Image 12 of 12' })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Image 12 of 12' })).toBeInViewport({ ratio: 1 })
  // the page stays there
  await page.waitForTimeout(500)
  await expect(page.getByRole('button', { name: 'Image 12 of 12' })).toBeInViewport({ ratio: 1 })
})

test('app closes the viewer with closeViewer() of the gallery', async ({ page }) => {
  // the app of this scenario calls closeViewer() a moment after the viewer was opened
  await open(page, 'close-by-code')
  await openViewer(page, 3)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)

  await expectViewerClosed(page)
  await expect(page.getByLabel('viewerChange log')).toHaveText('true false')
  await expect(page.getByRole('button', { name: 'Image 4 of 12' })).toBeFocused()
  // and the next viewer works like the first
  await openViewer(page, 5)
  await expectViewerClosed(page)
  await expect(page.getByLabel('viewerChange log')).toHaveText('true false true false')
})

// ---- the viewer goes away while it is still on its way to the next image ----

for (const [how, close] of [
  ['Escape', (page: Page) => page.keyboard.press('Escape')],
  ['its button', (page: Page) => clickClose(page)],
  ['the Back button', (page: Page) => page.goBack()],
  ['the app', (page: Page) => appDoes(page, 'show', undefined)],
] as const) {
  test(`viewer that is closed by ${how} while it moves on to the next image leaves nothing in the console`, async ({ page }) => {
    const errors = recordErrors(page)
    await open(page, 'removable')
    await openViewer(page, 3)
    await page.keyboard.press('ArrowRight')
    await viewerReaches(page, 4)
    await close(page)
    await expectViewerClosed(page)
    // the viewer leaves the page a moment after it was closed, and the browser was still scrolling it
    await page.waitForTimeout(600)
    expect(errors).toEqual([])

    await openViewer(page, 2)
    await expect(appShows(page, 'viewerIndex')).toHaveText('1')
  })
}

test('gallery that is taken out of the page while its viewer moves on to the next image takes the viewer with it', async ({ page }) => {
  const errors = recordErrors(page)
  await open(page, 'removable')
  await openViewer(page, 3)
  await page.keyboard.press('ArrowRight')
  await viewerReaches(page, 4)
  await appDoes(page, 'remove')
  await expectViewerClosed(page)
  // nothing is left above the page
  await page.getByRole('button', { name: 'button of the page' }).click()
  await expect(appShows(page, 'clicks')).toHaveText('1')
  await page.waitForTimeout(600)
  expect(errors).toEqual([])
})

test('on a touch screen the arrows are out of sight, but there for screen readers and for a keyboard', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)
  const next = page.getByRole('button', { name: 'Next image' })
  await expect(next).toBeAttached()
  await expect(page.getByRole('button', { name: 'Previous image' })).toBeAttached()
  // too small to be seen or touched
  expect((await next.boundingBox())?.width).toBeLessThanOrEqual(1)

  // the keyboard reaches them after the images, the close button and the arrow to the previous image
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab')
  }
  await expect(next).toBeFocused()
  expect((await next.boundingBox())?.width).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Enter')
  await expectViewerShows(page, 4)
})

test('quick short flick moves on to the next image', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)
  await flick(page, 'left')
  await expectViewerShows(page, 4)
  // the image has to come to rest: a flick that catches it on its way does not get far
  await page.waitForTimeout(700)
  await flick(page, 'right')
  await expectViewerShows(page, 3)
})

test.describe('on a display with two device pixels per px', () => {
  test.use({ deviceScaleFactor: 2 })

  test('image in the viewer is about as sharp as the display', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 3)
    await expect.poll(() => sharpnessInViewer(page)).toBeGreaterThan(0.7)
  })
})

test.describe('for users who prefer reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('viewer opens, navigates by keyboard and mouse and closes', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 3)
    await page.keyboard.press('ArrowRight')
    await expectViewerShows(page, 4)
    await drag(page, -400)
    await expectViewerShows(page, 5)
    await page.keyboard.press('Home')
    await expectViewerShows(page, 1)
    await page.keyboard.press('Escape')
    await expectViewerClosed(page)
  })
})
