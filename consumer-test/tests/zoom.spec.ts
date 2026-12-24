import {
  doubleTap,
  expect,
  expectViewerClosed,
  expectViewerShows,
  imageAtRest,
  imageInTheMiddle,
  mouseDrag,
  open,
  openViewer,
  pinch,
  recordErrors,
  swipe,
  test,
  touchDrag,
} from './helpers'
import type { Page } from '@playwright/test'

// Image 3 of the fixtures is a square: 720 px wide in the viewer, 1800 px after a double tap.

const zoom = async (page: Page) => (await imageInTheMiddle(page)).zoom

async function openZoomed(page: Page) {
  await open(page, 'default')
  await openViewer(page, 3)
  await doubleTap(page, { x: 640, y: 360 })
  await expect.poll(() => zoom(page)).toBe(2.5)
  await imageAtRest(page)
}

test('pinch zooms the image, pinching back makes it fit again', async ({ page }) => {
  const errors = recordErrors(page)
  await open(page, 'default')
  await openViewer(page, 3)
  expect(await zoom(page)).toBe(1)

  await pinch(page, 100, 300)
  await expect.poll(() => zoom(page)).toBe(3)
  await expectViewerShows(page, 3)
  // the page itself is not zoomed
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1)

  await pinch(page, 300, 60)
  await expect.poll(() => zoom(page)).toBe(1)
  await expectViewerShows(page, 3)
  // the browser complains there if it was not allowed to keep its hands off the fingers
  expect(errors).toEqual([])
})

test('pinching smaller than the screen or larger than six times springs back', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)
  await pinch(page, 300, 150)
  await expect.poll(() => zoom(page)).toBe(1)

  await pinch(page, 40, 600)
  await expect.poll(() => zoom(page)).toBe(6)
})

test('double tap zooms in on the tapped point and out again', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)
  const tap = { x: 800, y: 300 }
  const pointOfImage = async () => {
    const { x, y, width, height } = await imageInTheMiddle(page)
    return { x: (tap.x - x) / width, y: (tap.y - y) / height }
  }
  const before = await pointOfImage()

  await doubleTap(page, tap)
  await expect.poll(() => zoom(page)).toBe(2.5)
  await imageAtRest(page)
  const after = await pointOfImage()
  expect(after.x).toBeCloseTo(before.x, 2)
  expect(after.y).toBeCloseTo(before.y, 2)

  await doubleTap(page, tap)
  await expect.poll(() => zoom(page)).toBe(1)
})

test('single tap and two slow taps do not zoom', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)
  await touchDrag(page, { x: 640, y: 360 }, { x: 640, y: 360 })
  await page.waitForTimeout(600)
  await touchDrag(page, { x: 640, y: 360 }, { x: 640, y: 360 })
  await page.waitForTimeout(400)
  expect(await zoom(page)).toBe(1)
  await expectViewerShows(page, 3)
})

test('one finger moves a zoomed image in every direction, also diagonally', async ({ page }) => {
  await openZoomed(page)
  const start = await imageInTheMiddle(page)

  await touchDrag(page, { x: 640, y: 360 }, { x: 490, y: 260 }, { hold: 250 })
  await imageAtRest(page)
  const moved = await imageInTheMiddle(page)
  expect(moved.x - start.x).toBeCloseTo(-150, 0)
  expect(moved.y - start.y).toBeCloseTo(-100, 0)

  await touchDrag(page, { x: 600, y: 300 }, { x: 660, y: 390 }, { hold: 250 })
  await imageAtRest(page)
  const back = await imageInTheMiddle(page)
  expect(back.x - moved.x).toBeCloseTo(60, 0)
  expect(back.y - moved.y).toBeCloseTo(90, 0)
  expect(back.zoom).toBe(2.5)
  await expectViewerShows(page, 3)
})

test('zoomed image glides on after a quick drag and stops at its edge', async ({ page }) => {
  await openZoomed(page)
  const start = await imageInTheMiddle(page)

  await touchDrag(page, { x: 700, y: 360 }, { x: 580, y: 360 })
  await imageAtRest(page)
  const glided = await imageInTheMiddle(page)
  // further than the 120 px of the finger, but not beyond the edge: 1800 px of image in 1280 px of screen
  expect(start.x - glided.x).toBeGreaterThan(130)
  expect(start.x - glided.x).toBeLessThanOrEqual(260)
  await expectViewerShows(page, 3)
})

test('pulling a zoomed image beyond its edge moves on to the next image, nothing stays zoomed', async ({ page }) => {
  await openZoomed(page)

  await touchDrag(page, { x: 900, y: 360 }, { x: 480, y: 360 }, { hold: 250 })
  await expectViewerShows(page, 4)
  await expect.poll(() => zoom(page)).toBe(1)

  await page.keyboard.press('ArrowLeft')
  await expectViewerShows(page, 3)
  await expect.poll(() => zoom(page)).toBe(1)
})

test('short pull beyond the edge of a zoomed image springs back', async ({ page }) => {
  await openZoomed(page)
  // 260 px to the edge and 40 px beyond it
  await touchDrag(page, { x: 900, y: 360 }, { x: 600, y: 360 }, { hold: 250 })
  await imageAtRest(page)
  await expectViewerShows(page, 3)
  expect(await zoom(page)).toBe(2.5)
  expect(640 - (await imageInTheMiddle(page)).x).toBeCloseTo(260, 0)
})

test('zoom ends when the viewer moves on to another image by keyboard', async ({ page }) => {
  await openZoomed(page)
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)
  await expect.poll(() => zoom(page)).toBe(1)
  await page.keyboard.press('ArrowLeft')
  await expectViewerShows(page, 3)
  await expect.poll(() => zoom(page)).toBe(1)

  // and a zoomed viewer closes like any other
  await imageAtRest(page)
  await doubleTap(page, { x: 640, y: 360 })
  await expect.poll(() => zoom(page)).toBe(2.5)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
  await openViewer(page, 3)
  expect(await zoom(page)).toBe(1)
})

test('viewer that is opened again while it still fades out shows the image as it fits', async ({ page }) => {
  const errors = recordErrors(page)
  await openZoomed(page)
  await page.keyboard.press('Escape')
  // the focus is back on the thumbnail, Enter opens its image again
  await page.keyboard.press('Enter')
  await expectViewerShows(page, 3)
  expect(await zoom(page)).toBe(1)
  expect(errors).toEqual([])

  await doubleTap(page, { x: 640, y: 360 })
  await expect.poll(() => zoom(page)).toBe(2.5)
})

test('pinch that the browser takes away in the middle leaves the viewer usable', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)

  await pinch(page, 100, 300, { cancel: true })
  await imageAtRest(page)
  // whatever the zoom is now, it is one the image can have, and the next gestures work
  const zoomed = await zoom(page)
  expect(zoomed).toBeGreaterThanOrEqual(1)
  expect(zoomed).toBeLessThanOrEqual(6)
  await doubleTap(page, { x: 640, y: 360 })
  await expect.poll(() => zoom(page)).toBe(zoomed > 1 ? 1 : 2.5)

  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)
  await expect.poll(() => zoom(page)).toBe(1)
})

test('drag of a zoomed image that the browser takes away puts the image back and moves nowhere', async ({ page }) => {
  await openZoomed(page)
  // far beyond the right edge of the image
  await touchDrag(page, { x: 900, y: 360 }, { x: 400, y: 300 }, { cancel: true })
  await imageAtRest(page)
  await expectViewerShows(page, 3)
  const { zoom: zoomed, x } = await imageInTheMiddle(page)
  expect(zoomed).toBe(2.5)
  expect(640 - x).toBeCloseTo(260, 0)

  await doubleTap(page, { x: 640, y: 360 })
  await expect.poll(() => zoom(page)).toBe(1)
})

test('keyboard zooms in and out by steps, and back to the whole image', async ({ page }) => {
  await open(page, 'default')
  await openViewer(page, 3)

  await page.keyboard.press('+')
  await expect.poll(() => zoom(page)).toBe(1.5)
  await page.keyboard.press('=')
  await expect.poll(() => zoom(page)).toBe(2.25)
  // around the middle of the screen
  expect((await imageInTheMiddle(page)).x).toBeCloseTo(640, 0)
  await page.keyboard.press('-')
  await expect.poll(() => zoom(page)).toBe(1.5)
  await page.keyboard.press('0')
  await expect.poll(() => zoom(page)).toBe(1)

  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('+')
  }
  await expect.poll(() => zoom(page)).toBe(6)
  // the arrow keys still lead to the next image, which is not zoomed
  await page.keyboard.press('ArrowRight')
  await expectViewerShows(page, 4)
  await expect.poll(() => zoom(page)).toBe(1)
  await page.keyboard.press('Escape')
  await expectViewerClosed(page)
})

test.describe('with real touch input', () => {
  // these need the browser to scroll for the fingers, which only Chromium can be told to do
  test.skip(({ browserName }) => browserName !== 'chromium')

  test('swipe moves on after zooming in and out again', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 3)
    await pinch(page, 100, 300)
    await expect.poll(() => zoom(page)).toBe(3)
    await pinch(page, 300, 60)
    await expect.poll(() => zoom(page)).toBe(1)

    await swipe(page, 'left')
    await expectViewerShows(page, 4)
    await swipe(page, 'right')
    await expectViewerShows(page, 3)
  })

  /** one finger drags the carousel `distance` px to the left, then a second finger comes down and both move apart */
  async function lateSecondFinger(page: Page, distance: number) {
    const session = await page.context().newCDPSession(page)
    let timestamp = Date.now() / 1000
    const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) => {
      await session.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp })
      await page.waitForTimeout(12)
      timestamp += 0.012
    }
    const first = 900 - distance
    await send('touchStart', [{ x: 900, y: 360, id: 0 }])
    for (let i = 1; i <= 5; i++) {
      await send('touchMove', [{ x: 900 - (distance * i) / 5, y: 360, id: 0 }])
    }
    await send('touchStart', [
      { x: first, y: 360, id: 0 },
      { x: first - 200, y: 360, id: 1 },
    ])
    for (let i = 1; i <= 6; i++) {
      await send('touchMove', [
        { x: first + i * 20, y: 360, id: 0 },
        { x: first - 200 - i * 20, y: 360, id: 1 },
      ])
    }
    await send('touchEnd', [])
    await session.detach()
    await imageAtRest(page)
  }

  test('second finger that comes while the carousel is on its way does not zoom, the viewer stays usable', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 3)
    // a third of the way to the next image
    await lateSecondFinger(page, 400)

    expect(await zoom(page)).toBe(1)
    // the carousel came to rest on an image, whichever of the two it is
    await page.keyboard.press('Home')
    await expectViewerShows(page, 1)
    await swipe(page, 'left')
    await expectViewerShows(page, 2)
    await doubleTap(page, { x: 640, y: 360 })
    await expect.poll(() => zoom(page)).toBe(2.5)
    await page.keyboard.press('Escape')
    await expectViewerClosed(page)
  })

  test('second finger that comes right after the first one still starts a pinch', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 3)
    // the first finger has moved the carousel a little already
    await lateSecondFinger(page, 60)

    await expectViewerShows(page, 3)
    expect(await zoom(page)).toBeGreaterThan(1.5)
    await doubleTap(page, { x: 640, y: 360 })
    await expect.poll(() => zoom(page)).toBe(1)
    await imageAtRest(page)
    await swipe(page, 'left')
    await expectViewerShows(page, 4)
  })

  test('swipe on a zoomed image moves the image, not the carousel', async ({ page }) => {
    await openZoomed(page)
    const start = await imageInTheMiddle(page)
    // 100 px: not as far as the edge of the image
    await touchDrag(page, { x: 690, y: 360 }, { x: 590, y: 360 }, { hold: 250 })
    await imageAtRest(page)
    await expectViewerShows(page, 3)
    expect(start.x - (await imageInTheMiddle(page)).x).toBeCloseTo(100, 0)
  })
})

test.describe('with a mouse', () => {
  test.use({ hasTouch: false })

  test('double click zooms in on the pointer and out again', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 3)
    await page.mouse.dblclick(800, 300)
    await expect.poll(() => zoom(page)).toBe(2.5)
    await page.waitForTimeout(800)
    await page.mouse.dblclick(800, 300)
    await expect.poll(() => zoom(page)).toBe(1)
  })

  test('ctrl and the wheel zoom at the pointer, the wheel alone moves the zoomed image', async ({ page }) => {
    const errors = recordErrors(page)
    await open(page, 'default')
    await openViewer(page, 3)
    await page.mouse.move(640, 360)
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -100)
    await page.keyboard.up('Control')
    await expect.poll(() => zoom(page)).toBeGreaterThan(2)
    const zoomed = await imageInTheMiddle(page)

    await page.mouse.wheel(40, 60)
    await expect.poll(async () => (await imageInTheMiddle(page)).y).toBeCloseTo(zoomed.y - 60, 0)
    expect((await imageInTheMiddle(page)).x).toBeCloseTo(zoomed.x - 40, 0)
    await expectViewerShows(page, 3)

    // to the side: the image moves, the carousel stays
    await page.mouse.wheel(100, 0)
    await expect.poll(async () => (await imageInTheMiddle(page)).x).toBeCloseTo(zoomed.x - 140, 0)
    await imageAtRest(page)
    expect((await imageInTheMiddle(page)).x).toBeCloseTo(zoomed.x - 140, 0)

    await page.keyboard.down('Control')
    await page.mouse.wheel(0, 400)
    await page.keyboard.up('Control')
    await expect.poll(() => zoom(page)).toBe(1)
    // the wheel was the viewer's alone: the browser neither zoomed the page nor complained
    expect(await page.evaluate(() => innerWidth)).toBe(1280)
    expect(errors).toEqual([])
  })

  test('mouse drags a zoomed image, and beyond its edge on to the next image', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 3)
    await page.mouse.dblclick(640, 360)
    await expect.poll(() => zoom(page)).toBe(2.5)
    await imageAtRest(page)
    const start = await imageInTheMiddle(page)

    await mouseDrag(page, { x: 700, y: 360 }, { x: 600, y: 410 })
    await imageAtRest(page)
    const moved = await imageInTheMiddle(page)
    expect(moved.x - start.x).toBeCloseTo(-100, 0)
    expect(moved.y - start.y).toBeCloseTo(50, 0)
    await expectViewerShows(page, 3)

    await mouseDrag(page, { x: 700, y: 360 }, { x: 400, y: 360 })
    await expectViewerShows(page, 4)
    await expect.poll(() => zoom(page)).toBe(1)
  })

  test('mouse drag of a zoomed image that the browser takes away puts the image back and moves nowhere', async ({ page }) => {
    await open(page, 'default')
    await openViewer(page, 3)
    await page.mouse.dblclick(640, 360)
    await expect.poll(() => zoom(page)).toBe(2.5)
    await imageAtRest(page)

    // far beyond the right edge of the image: let go there, the viewer would move on
    await mouseDrag(page, { x: 900, y: 360 }, { x: 400, y: 300 }, { cancel: true })
    await imageAtRest(page)
    await expectViewerShows(page, 3)
    const back = await imageInTheMiddle(page)
    expect(back.zoom).toBe(2.5)
    expect(640 - back.x).toBeCloseTo(260, 0)

    // the next drag works as if nothing had happened
    await mouseDrag(page, { x: 700, y: 360 }, { x: 800, y: 360 })
    await imageAtRest(page)
    expect((await imageInTheMiddle(page)).x - back.x).toBeCloseTo(100, 0)
    await expectViewerShows(page, 3)
  })
})
