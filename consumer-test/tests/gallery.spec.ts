import {
  allImages,
  expect,
  expectViewerShows,
  imagesIn,
  knownBug,
  nextPage,
  open,
  openViewers,
  previousPage,
  recordRequests,
  test,
  thumbnail,
  visibleImages,
} from './helpers'

test('thumbnails appear without scrolling', async ({ page, zoneless }) => {
  knownBug(1, 'thumbnails are not rendered until the next scroll or click', zoneless)
  await open(page, 'default')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
})

test('shows images without any inputs', async ({ page }) => {
  knownBug(1, 'the url of data.json is only determined in ngOnChanges')
  await open(page, 'no-inputs')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
})

test('[maxRowsPerPage] splits the gallery into pages', async ({ page, zoneless }) => {
  knownBug(1, 'thumbnails are not rendered until the next scroll or click', zoneless)
  await open(page, 'paging')
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
  await nextPage(page)
  await expect.poll(() => visibleImages(page)).toEqual([6, 7, 8, 9, 10])
  await previousPage(page)
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
})

test('[galleryName] and [metadataUri] load other images at runtime', async ({ page, zoneless }) => {
  knownBug(1, 'thumbnails are not rendered until the next scroll or click', zoneless)
  await open(page, 'switch-source')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)
  await page.getByRole('button', { name: 'second gallery' }).click()
  await expect.poll(() => visibleImages(page)).toEqual([5, 6, 7, 8])
  await page.getByRole('button', { name: 'custom metadata' }).click()
  await expect.poll(() => visibleImages(page)).toEqual([9, 10, 11, 12])
})

test('[lazyLoadGalleryImages]="false" loads all images right away', async ({ page, zoneless }) => {
  knownBug(1, 'thumbnails are not rendered until the next scroll or click', zoneless)
  const requests = recordRequests(page)
  await open(page, 'eager')
  await expect.poll(() => imagesIn(requests)).toEqual(allImages)
})

test('[lazyLoadGalleryImages]="true" loads images when they come into view', async ({ page, zoneless }) => {
  knownBug(1, 'thumbnails are not rendered until the next scroll or click', zoneless)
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

test('loads data.json exactly once, even if [flexImageSize] changes', async ({ page }) => {
  knownBug(1, 'loads twice at startup and again on every input change')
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
  knownBug(3, 'all galleries share one ImageService')
  await open(page, 'two-galleries')
  await thumbnail(page, 3).click()
  await expectViewerShows(page, 3)
  expect(await openViewers(page)).toBe(1)
})

test('thumbnails have accessible names and can be reached by keyboard', async ({ page }) => {
  knownBug(3, 'thumbnails are plain images')
  await open(page, 'default')
  await expect(page.getByRole('button', { name: 'Image 3 of 12' })).toBeVisible()
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab')
  }
  await expect(page.getByRole('button', { name: 'Image 3 of 12' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expectViewerShows(page, 3)
})
