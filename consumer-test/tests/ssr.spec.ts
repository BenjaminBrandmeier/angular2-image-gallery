import type { APIRequestContext } from '@playwright/test'
import {
  allImages,
  appShows,
  expect,
  expectViewerClosed,
  expectViewerShows,
  openViewer,
  recordErrors,
  test,
  visibleImages,
} from './helpers'

// An app with server-side rendering: a server renders the pages, the browser takes them over (hydration). A page
// that does not match what the server sent, or a gallery that needs a browser where there is none, shows up as an
// error: in the answer of the server or in the console.

/** the page as the server sends it, before any script has run */
async function fromServer(request: APIRequestContext, path: string) {
  const response = await request.get(path)
  expect(response.status()).toBe(200)
  return response.text()
}

/** Angular notes in the page whether it was rendered for this request ("ssr") or when the app was built ("ssg") */
const renderedBy = (html: string) => html.match(/ng-server-context="(\w+)"/)?.[1]

test('server renders pages with a gallery, for a request and when the app is built', async ({ request }) => {
  const perRequest = await fromServer(request, '/deep')
  expect(renderedBy(perRequest)).toBe('ssr')
  expect(perRequest).toContain('<gallery')

  const atBuildTime = await fromServer(request, '/gallery')
  expect(renderedBy(atBuildTime)).toBe('ssg')
  expect(atBuildTime).toContain('<gallery')
})

test('page rendered for a request shows the gallery and its viewer in the browser, without errors', async ({ page }) => {
  const errors = recordErrors(page)
  await page.goto('/deep')
  await expect.poll(() => visibleImages(page)).toEqual(allImages)

  await openViewer(page, 3)
  await page.goBack()
  await expectViewerClosed(page)
  await expect(page).toHaveURL(/\/deep$/)
  // Angular looks at the images once, a moment after the page has loaded (NG0913)
  await page.waitForTimeout(1000)
  expect(errors).toEqual([])
})

test('page rendered when the app was built shows the gallery and its viewer in the browser, without errors', async ({ page }) => {
  const errors = recordErrors(page)
  await page.goto('/gallery')
  // the gallery is below the first screen
  await openViewer(page, 3)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await page.waitForTimeout(1000)
  expect(errors).toEqual([])
})

test('link into the viewer opens it on a page that the server rendered', async ({ page, request }) => {
  expect(renderedBy(await fromServer(request, '/deep?image=4'))).toBe('ssr')

  const errors = recordErrors(page)
  await page.goto('/deep?image=4')
  await expectViewerShows(page, 5)
  await expect(appShows(page, 'shown image')).toHaveText('4')
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await expect(appShows(page, 'shown image')).toHaveText('undefined')
  expect(errors).toEqual([])
})
