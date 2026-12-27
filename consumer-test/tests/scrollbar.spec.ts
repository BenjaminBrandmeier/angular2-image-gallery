import { allImages, expect, imagesInSight, layoutChanges, open, pageHeight, test, visibleImages } from './helpers'

// scrollbars that take away width, as on Windows and Linux. Without this the browser of the tests draws none.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

test('settles if its own height makes the scrollbar of the page come and go', async ({ page }) => {
  await open(page, 'no-inputs')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)

  // A window that is a bit lower than the page: the scrollbar appears, the gallery gets narrower and with that lower,
  // the scrollbar disappears, the gallery gets wider and higher, the scrollbar appears, ...
  await page.setViewportSize({ width: 1280, height: (await pageHeight(page)) - 3 })
  await page.waitForTimeout(500)
  expect(await layoutChanges(page)).toBe(0)
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
})

test('settles if its own height makes the scrollbar of a box around it come and go', async ({ page }) => {
  await open(page, 'scroll-box')
  await expect.poll(() => imagesInSight(page)).toContain(1)

  // The box scrolls. Now it gets a bit higher than the gallery: its scrollbar disappears, the gallery gets wider and
  // with that higher than the box, the scrollbar appears, the gallery gets narrower and lower, the scrollbar disappears, ...
  await page.getByRole('button', { name: 'box a bit higher than the gallery' }).click()
  await page.waitForTimeout(500)
  expect(await layoutChanges(page)).toBe(0)
  await expect.poll(() => imagesInSight(page)).toEqual(allImages)
})
