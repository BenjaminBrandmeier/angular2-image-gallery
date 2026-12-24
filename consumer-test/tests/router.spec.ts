import { expect, expectViewerClosed, expectViewerShows, open, openViewer, test, thumbnail } from './helpers'

// An app with the Angular Router and two routes. Its router restores scroll positions.

/** start page -> other page -> gallery page, with the viewer open */
async function openViewerOnGalleryPage(page: import('@playwright/test').Page) {
  await open(page, 'router')
  await page.getByRole('link', { name: 'other page' }).click()
  await expect(page.getByRole('paragraph').filter({ hasText: 'other page' })).toBeVisible()
  await page.getByRole('link', { name: 'gallery page' }).click()
  await expect(page.getByText('gallery page number 1')).toBeVisible()
  await expect(page).toHaveURL(/\/gallery$/)
  // the gallery is below the first screen
  await openViewer(page, 3)
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0)
}

/** what the router did since the gallery page was there, e.g. ['NavigationSkipped', 'Scroll'] */
async function routerEventsSince(page: import('@playwright/test').Page, before: string) {
  const log = (await page.getByLabel('router log').textContent()) ?? ''
  expect(log.startsWith(before)).toBe(true)
  return log.slice(before.length).trim().split(' ').filter(Boolean)
}

/** The router may notice the step in the history, as a navigation to the url it is on that it skips. More would be a navigation. */
const noNavigation = ['NavigationSkipped', 'Scroll']

test('back button closes the viewer on a routed page, without the router navigating', async ({ page }) => {
  await openViewerOnGalleryPage(page)
  const log = page.getByLabel('router log')
  // the router is done with the navigation to the gallery page
  await expect(log).toHaveText(/Scroll$/)
  const events = (await log.textContent())!
  const position = await page.evaluate(() => scrollY)

  await page.goBack()
  await expectViewerClosed(page)
  await expect(page).toHaveURL(/\/gallery$/)
  await expect(page.getByText('gallery page number 1')).toBeVisible()
  await expect(thumbnail(page, 3)).toBeInViewport()
  // gives the router time to react
  await page.waitForTimeout(700)
  expect(await page.evaluate(() => scrollY)).toBe(position)
  expect(noNavigation).toEqual(expect.arrayContaining(await routerEventsSince(page, events)))

  // the entry of the viewer is gone: Back leaves the page now
  await page.goBack()
  await expect(page).toHaveURL(/\/other$/)
  await expect(page.getByRole('paragraph').filter({ hasText: 'other page' })).toBeVisible()
})

test('viewer closed by Escape leaves no entry in the history and the page where it was', async ({ page }) => {
  await openViewerOnGalleryPage(page)
  const log = page.getByLabel('router log')
  await expect(log).toHaveText(/Scroll$/)
  const events = (await log.textContent())!
  const position = await page.evaluate(() => scrollY)

  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await page.waitForTimeout(700)
  expect(await page.evaluate(() => scrollY)).toBe(position)
  expect(noNavigation).toEqual(expect.arrayContaining(await routerEventsSince(page, events)))
  await expect(page.getByRole('button', { name: 'Image 3 of 12' })).toBeFocused()

  await page.goBack()
  await expect(page).toHaveURL(/\/other$/)
})

test('going back several pages at once closes the viewer and lets the router follow', async ({ page }) => {
  await openViewerOnGalleryPage(page)

  // from the entry of the viewer past the gallery page to the other page
  await page.evaluate(() => history.go(-2))
  await expect(page).toHaveURL(/\/other$/)
  await expect(page.getByRole('paragraph').filter({ hasText: 'other page' })).toBeVisible()
  await expectViewerClosed(page)

  // and the gallery page works when it is visited again
  await page.getByRole('link', { name: 'gallery page' }).click()
  await expect(page.getByText('gallery page number 2')).toBeVisible()
  await openViewer(page, 5)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 6)
})

test('link of the app works while the viewer was opened and closed before', async ({ page }) => {
  await openViewerOnGalleryPage(page)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)

  await page.getByRole('link', { name: 'other page' }).click()
  await expect(page).toHaveURL(/\/other$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/gallery$/)
  await expect(page.getByText('gallery page number 2')).toBeVisible()
})
