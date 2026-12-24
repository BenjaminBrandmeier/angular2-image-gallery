import {
  appDoes,
  appShows,
  clickClose,
  drag,
  expect,
  expectViewerClosed,
  expectViewerShows,
  imageAtRest,
  imageInTheMiddle,
  mouseDrag,
  open,
  openViewer,
  openViewers,
  recordErrors,
  swipe,
  test,
  thumbnail,
} from './helpers'
import type { Page } from '@playwright/test'

// An app that binds `viewerIndex`. The scenario shows the app's value and the events it got, see harness/app.ts.

const index = (page: Page) => appShows(page, 'viewerIndex')
const changes = (page: Page) => appShows(page, 'viewerChange log')

/** long enough for a viewer to open if it was going to */
const settle = (page: Page) => page.waitForTimeout(500)

// ---- the app opens, moves and closes the viewer ----

test('viewer opens on the image the app starts with, as soon as the gallery has loaded its images', async ({ page }) => {
  await open(page, 'viewer-index&start=4')
  await expectViewerShows(page, 5)
  await expect(index(page)).toHaveText('4')
  await expect(changes(page)).toHaveText('true')

  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 6)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await expect(changes(page)).toHaveText('true false')
  await expect(page.getByRole('button', { name: 'Image 6 of 12' })).toBeFocused()
})

test('viewer opens on the image the app starts with if the app passes the images itself', async ({ page }) => {
  await open(page, 'viewer-index&images=4&start=2')
  await expectViewerShows(page, 3)
  await expect(changes(page)).toHaveText('true')
})

test('value that is set before the images are there opens the viewer when they arrive', async ({ page }) => {
  await open(page, 'viewer-index&images=late&start=2')
  await settle(page)
  await expectViewerClosed(page)
  await expect(changes(page)).toHaveText('')
  await expect(index(page)).toHaveText('2')

  await appDoes(page, 'images', [1, 2, 3, 4])
  await expectViewerShows(page, 3)
  await expect(changes(page)).toHaveText('true')
  await expect(index(page)).toHaveText('2')
})

test('app opens the viewer, moves it to another image and closes it', async ({ page }) => {
  await open(page, 'viewer-index')
  await expect(thumbnail(page, 1)).toBeVisible()
  await expect(index(page)).toHaveText('undefined')

  await appDoes(page, 'show', 5)
  await expectViewerShows(page, 6)
  await appDoes(page, 'show', 8)
  await expectViewerShows(page, 9)
  await expect(changes(page)).toHaveText('true')

  await appDoes(page, 'show', undefined)
  await expectViewerClosed(page)
  await expect(changes(page)).toHaveText('true false')

  await appDoes(page, 'show', 0)
  await expectViewerShows(page, 1)
  await appDoes(page, 'close')
  await expectViewerClosed(page)
  await expect(index(page)).toHaveText('undefined')
  await expect(changes(page)).toHaveText('true false true false')
})

test('app learns what the user does: opening, every way to another image and closing', async ({ page }) => {
  await open(page, 'viewer-index')
  await openViewer(page, 3)
  await expect(index(page)).toHaveText('2')

  await page.keyboard.press('ArrowRight')
  await expect(index(page)).toHaveText('3')
  await drag(page, -400)
  await expect(index(page)).toHaveText('4')
  await page.keyboard.press('Home')
  await expect(index(page)).toHaveText('0')
  await expectViewerShows(page, 1)

  await page.keyboard.press('Escape')
  await expect(index(page)).toHaveText('undefined')
  await expect(changes(page)).toHaveText('true false')
})

for (const [way, close] of [
  ['Escape', (page: Page) => page.keyboard.press('Escape')],
  ['its button', clickClose],
  ['Back', (page: Page) => page.goBack()],
  ['the app', (page: Page) => appDoes(page, 'show', undefined)],
  ['closeViewer()', (page: Page) => appDoes(page, 'close')],
] as const) {
  test(`viewerChange comes once for every opening and closing, closed by ${way}`, async ({ page }) => {
    await open(page, 'viewer-index')
    // opened by the user
    await openViewer(page, 3)
    await close(page)
    await expectViewerClosed(page)
    await expect(index(page)).toHaveText('undefined')
    await expect(changes(page)).toHaveText('true false')

    // opened by the app, and moved while it is open
    await appDoes(page, 'show', 6)
    await expectViewerShows(page, 7)
    await page.keyboard.press('ArrowRight')
    await appDoes(page, 'show', 1)
    await expectViewerShows(page, 2)
    await close(page)
    await expectViewerClosed(page)
    await settle(page)
    await expect(changes(page)).toHaveText('true false true false')
  })
}

test('handlers of an app with zone.js run inside of its zone, whatever the user did', async ({ page, zoneless }) => {
  test.skip(zoneless, 'there is no zone')
  await open(page, 'viewer-index')
  await openViewer(page, 3)
  // pulling the zoomed image beyond its edge
  await page.mouse.dblclick(640, 360)
  await expect.poll(async () => (await imageInTheMiddle(page)).zoom).toBe(2.5)
  await imageAtRest(page)
  await mouseDrag(page, { x: 900, y: 360 }, { x: 400, y: 360 })
  await expect(index(page)).toHaveText('3')
  await expectViewerShows(page, 4)

  await page.keyboard.press('ArrowRight')
  await expect(index(page)).toHaveText('4')
  await drag(page, -400)
  await expect(index(page)).toHaveText('5')
  await page.mouse.wheel(1400, 0)
  await expect(index(page)).not.toHaveText('5')
  await page.keyboard.press('Home')
  await expect(index(page)).toHaveText('0')

  await page.goBack()
  await expectViewerClosed(page)
  await expect(changes(page)).toHaveText('true false')
  expect(await appShows(page, 'zone log').textContent()).toMatch(/^true( true){6,}$/)
})

test('swipe tells the app about the next image, inside of the zone', async ({ page, browserName, zoneless }) => {
  test.skip(browserName !== 'chromium', 'needs the browser to scroll for a finger')
  await open(page, 'viewer-index&start=4')
  await expectViewerShows(page, 5)
  await swipe(page, 'left')
  await expectViewerShows(page, 6)
  await expect(index(page)).toHaveText('5')
  if (!zoneless) {
    await expect(appShows(page, 'zone log')).toHaveText('true true')
  }
})

test('app with plain fields that is checked on every change detection follows the viewer without errors', async ({ page }) => {
  const errors = recordErrors(page)
  const fields = appShows(page, 'plain fields')
  await open(page, 'plain-fields&start=4')
  await expectViewerShows(page, 5)
  await expect(fields).toHaveText('image 4, open true, changes 1')

  await page.keyboard.press('ArrowRight')
  await expect(fields).toHaveText('image 5, open true, changes 1')
  await drag(page, -400)
  await expect(fields).toHaveText('image 6, open true, changes 1')
  await page.keyboard.press('Escape')
  await expect(fields).toHaveText('image , open false, changes 2')

  await openViewer(page, 2)
  await expect(fields).toHaveText('image 1, open true, changes 3')
  await page.goBack()
  await expect(fields).toHaveText('image , open false, changes 4')
  expect(errors).toEqual([])
})

// ---- values that are no index of the list ----

for (const [start, image, next] of [
  ['99', 12, '10'],
  ['Infinity', 12, '10'],
  ['4.5', 5, '3'],
] as const) {
  test(`value ${start} shows image ${image}, and stays what the app set until the user moves on`, async ({ page }) => {
    await open(page, `viewer-index&start=${start}`)
    await expectViewerShows(page, image)
    await expect(index(page)).toHaveText(start)
    await expect(changes(page)).toHaveText('true')

    await page.keyboard.press('ArrowLeft')
    await expectViewerShows(page, image - 1)
    await expect(index(page)).toHaveText(next)
  })
}

test('negative value shows the first image', async ({ page }) => {
  await open(page, 'viewer-index&start=-3')
  await expectViewerShows(page, 1)
  await expect(index(page)).toHaveText('-3')
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 2)
  await expect(index(page)).toHaveText('1')
})

test('value that is not a number leaves the viewer closed', async ({ page }) => {
  const errors = recordErrors(page)
  await open(page, 'viewer-index&start=NaN')
  await expect(thumbnail(page, 1)).toBeVisible()
  await settle(page)
  await expectViewerClosed(page)
  await expect(index(page)).toHaveText('NaN')
  await expect(changes(page)).toHaveText('')

  // and the gallery works as ever
  await openViewer(page, 3)
  await expect(index(page)).toHaveText('2')
  expect(errors).toEqual([])
})

// ---- the images change ----

test('viewer follows a list that changes while it is open', async ({ page }) => {
  await open(page, 'viewer-index&images=4&start=3')
  await expectViewerShows(page, 4)

  // shorter: the nearest image that is left
  await appDoes(page, 'images', [1, 2])
  await expectViewerShows(page, 2)
  await expect(index(page)).toHaveText('3')
  // as long as it was: back on the image the app asked for
  await appDoes(page, 'images', [1, 2, 3, 4])
  await expectViewerShows(page, 4)
  // other images: the one that has this index now
  await appDoes(page, 'images', [4, 3, 2, 1])
  await expectViewerShows(page, 1)
  await expect(changes(page)).toHaveText('true')
  await page.keyboard.press('ArrowLeft')
  await expectViewerShows(page, 2)
  await expect(index(page)).toHaveText('2')
})

test('viewer closes when the list becomes empty and opens again when images return', async ({ page }) => {
  await open(page, 'viewer-index&images=4&start=1')
  await expectViewerShows(page, 2)

  await appDoes(page, 'images', [])
  await expectViewerClosed(page)
  await expect(changes(page)).toHaveText('true false')
  await expect(index(page)).toHaveText('1')

  await appDoes(page, 'images', [3, 4])
  await expectViewerShows(page, 4)
  await expect(changes(page)).toHaveText('true false true')

  // "not there yet" is an empty list as well
  await appDoes(page, 'images', null)
  await expectViewerClosed(page)
  await appDoes(page, 'show', undefined)
  await appDoes(page, 'images', [1, 2])
  await settle(page)
  await expectViewerClosed(page)
  await expect(changes(page)).toHaveText('true false true false')
})

test('zoom ends when the image in the viewer is replaced by another one', async ({ page }) => {
  await open(page, 'viewer-index&images=4&start=2')
  await expectViewerShows(page, 3)
  await imageAtRest(page)
  await page.mouse.dblclick(640, 360)
  await expect.poll(async () => (await imageInTheMiddle(page)).zoom).toBe(2.5)

  await appDoes(page, 'images', [1, 2, 4, 3])
  await expectViewerShows(page, 4)
  await expect.poll(async () => (await imageInTheMiddle(page)).zoom).toBe(1)
})

// ---- where the viewer is ----

test('viewer that the app placed itself follows viewerIndex', async ({ page }) => {
  await open(page, 'viewer-index&viewer=external&start=4')
  await expectViewerShows(page, 5)
  expect(await openViewers(page)).toBe(1)
  await page.keyboard.press('ArrowRight')
  await expect(index(page)).toHaveText('5')
  await appDoes(page, 'show', 0)
  await expectViewerShows(page, 1)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await expect(index(page)).toHaveText('undefined')
  await expect(changes(page)).toHaveText('true false')
})

test('gallery without any viewer keeps the value and tells about it, for an app with a viewer of its own', async ({ page }) => {
  await open(page, 'viewer-index&viewer=none')
  await thumbnail(page, 3).click()
  await expect(index(page)).toHaveText('2')
  await expect(changes(page)).toHaveText('true')
  await settle(page)
  await expectViewerClosed(page)

  await appDoes(page, 'show', 7)
  await appDoes(page, 'show', undefined)
  await expect(changes(page)).toHaveText('true false')
})

test('two galleries have a viewer and a value each', async ({ page }) => {
  await open(page, 'two-viewer-indexes')
  await expect(thumbnail(page, 1)).toBeVisible()

  await appDoes(page, 'show', 4)
  await expectViewerShows(page, 5)
  expect(await openViewers(page)).toBe(1)
  await expect(appShows(page, 'second viewerIndex')).toHaveText('undefined')
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)

  // the second gallery has the images 5 to 8
  await appDoes(page, 'showSecond', 1)
  await expectViewerShows(page, 6)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 7)
  await expect(appShows(page, 'second viewerIndex')).toHaveText('2')
  await expect(index(page)).toHaveText('undefined')
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await expect(changes(page)).toHaveText('true false')
  await expect(appShows(page, 'second viewerChange log')).toHaveText('true false')
})

test('two galleries that both start in the viewer: the second one is on top, and the keys are for the one on top', async ({ page }) => {
  await open(page, 'two-viewer-indexes&start=2&start2=1')
  await expectViewerShows(page, 6)

  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 7)
  await expect(appShows(page, 'second viewerIndex')).toHaveText('2')
  await expect(index(page)).toHaveText('2')

  // Closed by the app. What Escape and Back close is up to the browser: Chromium takes dialogs that were opened
  // without the user as one.
  await appDoes(page, 'showSecond', undefined)
  await expectViewerShows(page, 3)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)
  await expect(index(page)).toHaveText('3')
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await expect(changes(page)).toHaveText('true false')
  await expect(appShows(page, 'second viewerChange log')).toHaveText('true false')
})

// ---- closing and opening in the same moment ----

for (const pause of ['none', 'a microtask', 'a task', 'a frame', 'two frames', '20 ms', '60 ms', '150 ms', '300 ms']) {
  test(`viewer that the app closes and opens again after ${pause} shows the new image`, async ({ page }) => {
    await open(page, 'viewer-index&start=2')
    await expectViewerShows(page, 3)

    await page.evaluate(
      (pause) =>
        new Promise<void>((resolve) => {
          const { harness } = window as unknown as { harness: { show(index?: number): void } }
          const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
          const pauses: Record<string, () => Promise<unknown>> = {
            none: async () => {},
            'a microtask': () => Promise.resolve(),
            'a task': () => new Promise((resolve) => setTimeout(resolve)),
            'a frame': frame,
            'two frames': () => frame().then(frame),
          }
          harness.show(undefined)
          const wait = pauses[pause] ?? (() => new Promise((resolve) => setTimeout(resolve, parseInt(pause))))
          if (pause === 'none') {
            harness.show(7)
            resolve()
          } else {
            void wait().then(() => {
              harness.show(7)
              resolve()
            })
          }
        }),
      pause
    )

    await expectViewerShows(page, 8)
    await settle(page)
    await expectViewerShows(page, 8)
    await expect(index(page)).toHaveText('7')
    // as many openings as closings, plus the one that is still open
    expect(await changes(page).textContent()).toMatch(/^true( false true)?$/)
    await page.keyboard.press('ArrowRight')
    await expectViewerShows(page, 9)
  })
}

test('user who closes the viewer and clicks another image while it still fades out gets that image', async ({ page }) => {
  await open(page, 'viewer-index')
  await openViewer(page, 3)
  await page.keyboard.press('Escape')
  await thumbnail(page, 4).click()
  await expectViewerShows(page, 4)
  await settle(page)
  await expectViewerShows(page, 4)
  await expect(index(page)).toHaveText('3')
  await expect(changes(page)).toHaveText('true false true')
})

// ---- history: a viewer that the page opened by itself ----

test.describe('on a page that the user has not touched yet', () => {
  // A viewer that the user opened has its entry in the history right away. Whether the user did something lately
  // is what the browser tells, and to the browser the scripts of Playwright are the user, at moments no test can
  // choose. So its answer is fixed here to what it is on a page that was just opened: nobody was active.
  test.beforeEach(({ page }) =>
    page.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, 'userActivation', { get: () => ({ isActive: false, hasBeenActive: false }) })
    )
  )

  /** a page before the one with the viewer, so that Back has somewhere to go */
  async function startInViewer(page: Page) {
    await open(page, 'default')
    await expect(thumbnail(page, 1)).toBeVisible()
    await open(page, 'viewer-index&start=4')
    await expectViewerShows(page, 5)
  }

  test('viewer that the page opens by itself adds no entry to the history: Back leaves the page', async ({ page }) => {
    await startInViewer(page)
    await page.goBack()
    await expect(page).toHaveURL(/scenario=default$/)
  })

  test('Escape as the first thing closes a viewer that the page opened by itself, without an entry', async ({ page }) => {
    await startInViewer(page)
    await page.keyboard.press('Escape')
    await expectViewerClosed(page)
    await expect(page.getByRole('button', { name: 'Image 5 of 12' })).toBeFocused()
    await page.goBack()
    await expect(page).toHaveURL(/scenario=default$/)
  })

  for (const [what, act] of [
    ['a key', (page: Page) => page.keyboard.press('ArrowRight')],
    ['a click', (page: Page) => page.mouse.click(640, 360)],
    ['a tap', (page: Page) => page.touchscreen.tap(640, 360)],
    ['the wheel', (page: Page) => page.mouse.wheel(0, 100)],
  ] as const) {
    test(`after ${what} in a viewer that the page opened by itself, Back closes the viewer`, async ({ page }) => {
      await startInViewer(page)
      await page.mouse.move(640, 360)
      await act(page)
      await settle(page)

      await page.goBack()
      await expectViewerClosed(page)
      await expect(page).toHaveURL(/scenario=viewer-index/)
      await expect(index(page)).toHaveText('undefined')
      // its entry is gone, the next step leaves the page
      await page.goBack()
      await expect(page).toHaveURL(/scenario=default$/)
    })
  }

  test('viewer that a reload opens again is on the entry it had: Back closes it, the next Back leaves the page', async ({ page }) => {
    await startInViewer(page)
    await page.keyboard.press('ArrowRight')
    await expectViewerShows(page, 6)

    await page.reload()
    await expectViewerShows(page, 5)
    await page.keyboard.press('ArrowRight')
    await expectViewerShows(page, 6)
    await page.goBack()
    await expectViewerClosed(page)
    await expect(page).toHaveURL(/scenario=viewer-index/)
    await page.goBack()
    await expect(page).toHaveURL(/scenario=default$/)
  })

  test('after a swipe in a viewer that the page opened by itself, Back closes the viewer', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'needs the browser to scroll for a finger')
    await startInViewer(page)
    await swipe(page, 'left')
    await expectViewerShows(page, 6)

    await page.goBack()
    await expectViewerClosed(page)
    await expect(page).toHaveURL(/scenario=viewer-index/)
  })
})
