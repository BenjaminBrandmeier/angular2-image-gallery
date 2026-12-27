import {
  allImages,
  arrowColors,
  brightness,
  cutOffImages,
  expect,
  expectViewerShows,
  firstRow,
  imagesIn,
  imagesInSight,
  layoutChanges,
  nextPage,
  open,
  openViewers,
  pageArrows,
  previousPage,
  recordErrors,
  recordFading,
  recordRequests,
  sharpness,
  test,
  thumbnail,
  visibleImages,
} from './helpers'

test('thumbnails appear without scrolling', async ({ page }) => {
  await open(page, 'default')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
})

test('shows images without any inputs', async ({ page }) => {
  await open(page, 'no-inputs')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
})

test('shows no arrows as long as there are no images', async ({ page }) => {
  await page.route('**/data.json', () => {}) // never answers
  const request = page.waitForRequest('**/data.json')
  await open(page, 'no-inputs')
  await request
  await expect(pageArrows(page)).toHaveCount(0)
})

test('last row is scaled down if its images are too wide for the gallery, none of them is cut off', async ({ page }) => {
  // The gallery is 560px wide. At the height it aims at, the two images of its last row are 12px wider than that.
  await page.setViewportSize({ width: 656, height: 720 })
  await open(page, 'no-inputs')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  expect(await cutOffImages(page)).toEqual([])
})

test('[maxRowsPerPage] splits the gallery into pages', async ({ page }) => {
  await open(page, 'paging')
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
  await nextPage(page)
  await expect.poll(() => visibleImages(page)).toEqual([6, 7, 8, 9, 10])
  await previousPage(page)
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
})

test('[galleryName] and [metadataUri] load other images at runtime', async ({ page }) => {
  await open(page, 'switch-source')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  await page.getByRole('button', { name: 'second gallery' }).click()
  await expect.poll(() => visibleImages(page)).toEqual([5, 6, 7, 8])
  await page.getByRole('button', { name: 'custom metadata' }).click()
  await expect.poll(() => visibleImages(page)).toEqual([9, 10, 11, 12])
})

test('[lazyLoadGalleryImages]="false" loads all images right away', async ({ page }) => {
  const requests = recordRequests(page)
  await open(page, 'eager')
  await expect.poll(() => imagesIn(requests)).toEqual(allImages)
})

test('[lazyLoadGalleryImages]="true" loads images when they come into view', async ({ page }) => {
  const requests = recordRequests(page)
  await open(page, 'lazy')
  await expect.poll(() => visibleImages(page)).toContain(1)
  await page.waitForLoadState('networkidle')
  // the last image is several screens away, even the native lazy loading of the browser must not load it yet
  expect(imagesIn(requests)).not.toContain(12)

  await page.mouse.move(640, 360)
  await page.mouse.wheel(0, 20_000)
  await expect.poll(() => visibleImages(page)).toContain(12)
})

test('images that are in sight from the start are not loaded lazily, Angular has nothing to warn about', async ({ page }) => {
  const errors = recordErrors(page)
  await open(page, 'default')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  // Angular looks at the images once, a moment after the page has loaded (NG0913)
  await page.waitForLoadState('load')
  await page.waitForTimeout(1000)
  expect(errors).toEqual([])
})

test('loads data.json exactly once, even if [flexImageSize] changes', async ({ page }) => {
  const requests = recordRequests(page)
  await open(page, 'resize')
  const height = async () => (await thumbnail(page, 1).boundingBox())?.height ?? 0
  await page.waitForLoadState('networkidle')
  const before = await height()
  expect(before).toBeGreaterThan(0)
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'larger images' }).click()
  }
  await expect.poll(height).toBeGreaterThan(before)
  await page.waitForLoadState('networkidle')
  expect(requests.filter((path) => path.endsWith('/data.json'))).toHaveLength(1)
})

test('two galleries: a click opens one viewer', async ({ page }) => {
  await open(page, 'two-galleries')
  await thumbnail(page, 3).click()
  await expectViewerShows(page, 3)
  expect(await openViewers(page)).toBe(1)
})

test('thumbnails have accessible names and can be reached by keyboard', async ({ page }) => {
  await open(page, 'default')
  await expect(page.getByRole('button', { name: 'Image 3 of 12' })).toBeVisible()
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab')
  }
  await expect(page.getByRole('button', { name: 'Image 3 of 12' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expectViewerShows(page, 3)
})

test('thumbnails fade to a darker look under the mouse and with the focus of the keyboard', async ({ page }) => {
  await open(page, 'default')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  const fading = await recordFading(page)

  await thumbnail(page, 3).hover()
  await expect.poll(fading).toEqual(['filter'])
  await expect.poll(() => brightness(page, 3)).toBe(0.5)

  await page.keyboard.press('Tab')
  await expect.poll(fading).toEqual(['filter', 'filter'])
  await expect.poll(() => brightness(page, 1)).toBe(0.5)
})

test.describe('for users who prefer reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('thumbnails have their darker look at once, under the mouse and with the focus of the keyboard', async ({ page }) => {
    await open(page, 'default')
    await expect.poll(() => visibleImages(page)).toEqual(allImages)
    const fading = await recordFading(page)

    // the darker look first: once it is there, a transition that leads to it has begun
    await thumbnail(page, 3).hover()
    await expect.poll(() => brightness(page, 3)).toBe(0.5)
    expect(await fading()).toEqual([])

    await page.keyboard.press('Tab')
    await expect.poll(() => brightness(page, 1)).toBe(0.5)
    expect(await fading()).toEqual([])
  })
})

test('arrows are buttons with names that can be used by keyboard', async ({ page }) => {
  await open(page, 'paging')
  const previous = page.getByRole('button', { name: 'Previous page' })
  const next = page.getByRole('button', { name: 'Next page' })
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
  await expect(previous).toBeDisabled()

  await next.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => visibleImages(page)).toEqual([6, 7, 8, 9, 10])
  await expect(previous).toBeEnabled()
  await page.keyboard.press('Enter')
  await expect.poll(() => visibleImages(page)).toEqual([11, 12])
  await expect(next).toBeDisabled()
})

test('arrows have the color of the text around the gallery, so they can be seen on a dark page', async ({ page }) => {
  await open(page, 'dark-page')
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
  expect(await arrowColors(page)).toEqual(['rgb(238, 238, 238)', 'rgb(238, 238, 238)'])

  // and stay black where the text is black
  await open(page, 'paging')
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
  expect(await arrowColors(page)).toEqual(['rgb(0, 0, 0)', 'rgb(0, 0, 0)'])
})

test('[images] shows the given images without loading a metadata file', async ({ page }) => {
  const requests = recordRequests(page)
  await open(page, 'images')
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4])
  await page.waitForLoadState('networkidle')
  expect(requests.filter((path) => path.endsWith('.json'))).toEqual([])
})

test('[images] with the async pipe stays empty and loads nothing until the images are there', async ({ page }) => {
  const requests = recordRequests(page)
  await open(page, 'images-async')
  const deliver = page.getByRole('button', { name: 'deliver images' })
  await expect(deliver).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(await visibleImages(page)).toEqual([])
  expect(requests.filter((path) => path.endsWith('.json'))).toEqual([])

  await deliver.click()
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4])
  await page.waitForLoadState('networkidle')
  expect(requests.filter((path) => path.endsWith('.json'))).toEqual([])
})

test('thumbnails are named after the alt text in the metadata', async ({ page }) => {
  await open(page, 'images')
  await expect(page.getByRole('button', { name: 'A green portrait' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Image 3 of 4' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Image 2 of 4' })).toHaveCount(0)
})

test('shows images that lack resolutions', async ({ page }) => {
  await open(page, 'missing-resolutions')
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4])
})

test('deprecated Angular2ImageGalleryModule still provides gallery and viewer', async ({ page }) => {
  await open(page, 'module')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  await thumbnail(page, 3).click()
  await expectViewerShows(page, 3)
})

test('fills the width of its container, also after only the container changed', async ({ page }) => {
  await open(page, 'container')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  // the page has the same space on both sides
  const { left, right } = await firstRow(page)
  expect(right).toBe(1280 - left)
  await page.getByRole('button', { name: 'narrow container' }).click()
  await expect.poll(() => firstRow(page)).toEqual({ left, right: left + 600 })
})

// the page has a space of 48px on both sides, the sidebar is 200px wide
for (const { scenario, name, left } of [
  { scenario: 'sidebar', name: 'next to a sidebar in a flex container', left: 248 },
  { scenario: 'grid', name: 'in a grid', left: 48 },
]) {
  test(`keeps the width it is given ${name}, and follows the window`, async ({ page }) => {
    await open(page, scenario)
    await expect.poll(() => visibleImages(page)).toEqual(allImages)
    // it used to get wider with every frame
    await page.waitForTimeout(500)
    expect(await layoutChanges(page)).toBe(0)
    expect(await firstRow(page)).toEqual({ left, right: 1280 - 48 })

    await page.setViewportSize({ width: 900, height: 720 })
    await expect.poll(() => firstRow(page)).toEqual({ left, right: 900 - 48 })
  })
}

test('can be scrolled to its last image in a box with a fixed height that it is the direct child of', async ({ page }) => {
  await open(page, 'scroll-box')
  await expect.poll(() => imagesInSight(page)).toContain(1)
  expect(await imagesInSight(page)).not.toContain(12)

  // the wheel turns above the box, which is 300px high
  await page.mouse.move(640, 200)
  await page.mouse.wheel(0, 20_000)
  await expect.poll(() => imagesInSight(page)).toContain(12)
})

test('follows the window if it gets a little narrower and then as wide as before', async ({ page }) => {
  await open(page, 'no-inputs')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  const { left, right } = await firstRow(page)
  await page.setViewportSize({ width: 1270, height: 720 })
  await expect.poll(() => firstRow(page)).toEqual({ left, right: right - 10 })
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect.poll(() => firstRow(page)).toEqual({ left, right })
})

test.describe('on a display with two device pixels per px', () => {
  test.use({ deviceScaleFactor: 2 })

  test('large thumbnails are about as sharp as the display', async ({ page }) => {
    await open(page, 'eager')
    // the browser may pick a file that is a little smaller than the display, but not one of half its sharpness
    await expect.poll(() => sharpness(page)).toBeGreaterThan(0.7)
  })
})
