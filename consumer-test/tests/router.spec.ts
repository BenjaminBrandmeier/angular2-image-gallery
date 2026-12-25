import {
  appDoes,
  appShows,
  expect,
  expectViewerClosed,
  expectViewerShows,
  open,
  openViewer,
  recordErrors,
  test,
  thumbnail,
  viewerReaches,
} from './helpers'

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

test('app that leaves the page of the gallery while its viewer moves on to the next image gets the other page, and nothing in the console', async ({
  page,
}) => {
  const errors = recordErrors(page)
  await openViewerOnGalleryPage(page)
  await page.keyboard.press('ArrowRight')
  await viewerReaches(page, 4)
  await appDoes(page, 'navigate', '/other')
  await expect(page.getByRole('paragraph').filter({ hasText: 'other page' })).toBeVisible()
  await expectViewerClosed(page)
  await page.waitForTimeout(600)
  expect(errors).toEqual([])
})

// The recipe of the README for links that lead straight into the viewer: the router binds ?image= to an input of the
// page, and that is where viewerIndex starts.

test('link with an image in its url opens the viewer on that image, and it closes like any other', async ({ page }) => {
  await page.goto('/deep?scenario=router&image=4')
  await expectViewerShows(page, 5)
  await expect(appShows(page, 'shown image')).toHaveText('4')

  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 6)
  await expect(appShows(page, 'shown image')).toHaveText('5')
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await expect(appShows(page, 'shown image')).toHaveText('undefined')
  // the url is the link that was opened, the page does not rewrite it
  await expect(page).toHaveURL(/image=4$/)
})

test('link of the app to another image moves on to it, and Back leads to the link before', async ({ page }) => {
  await page.goto('/deep?scenario=router&image=4')
  await expectViewerShows(page, 5)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)

  await page.getByRole('link', { name: 'link to the eighth image' }).click()
  await expectViewerShows(page, 8)
  await expect(page).toHaveURL(/image=7$/)
  // the entry of the viewer first, then the one of the link
  await page.goBack()
  await expectViewerClosed(page)
  await expect(page).toHaveURL(/image=7$/)
  await page.goBack()
  await expect(page).toHaveURL(/image=4$/)
  await expectViewerShows(page, 5)
})

test('link with something else than a number in its url shows the gallery', async ({ page }) => {
  const errors = recordErrors(page)
  await page.goto('/deep?scenario=router&image=abc')
  await expect(thumbnail(page, 1)).toBeVisible()
  await page.waitForTimeout(500)
  await expectViewerClosed(page)
  await expect(appShows(page, 'shown image')).toHaveText('NaN')
  expect(errors).toEqual([])
})
