import { expect, test as base, type Page } from '@playwright/test'
import zlib from 'node:zlib'
import { images } from '../fixtures/images.mjs'

export const allImages = images.map((_, index) => index + 1)

export type AppOptions = { zoneless: boolean }

export const test = base.extend<AppOptions>({
  zoneless: [true, { option: true }],
})
export { expect }

/**
 * Marks a test for a bug that a later step of the modernization fixes. It has to fail until then, and as soon as
 * it passes the marker has to go.
 */
export function knownBug(step: number, reason: string, condition = true) {
  test.fail(condition && !process.env.UNMARK, `fixed by step ${step}: ${reason}`)
}

/** paths of all requests from now on */
export function recordRequests(page: Page): string[] {
  const paths: string[] = []
  page.on('request', (request) => paths.push(new URL(request.url()).pathname))
  return paths
}

/** numbers of the fixture images among the requested paths, in ascending order */
export const imagesIn = (paths: string[]) =>
  [...new Set(paths.map((path) => Number(path.match(/image(\d+)\.png$/)?.[1])).filter(Boolean))].sort((a, b) => a - b)

export const open = (page: Page, scenario: string) => page.goto(`/?scenario=${scenario}`)

// ---------------------------------------------------------------------------------------------------------------
// What the user sees. Only these helpers know how the gallery and the viewer are built.
// ---------------------------------------------------------------------------------------------------------------

/** fixture images that are loaded and visible in the page right now, e.g. [1, 2, 3] */
export const visibleImages = (page: Page): Promise<number[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll('img')]
      .filter((img) => {
        const { top, bottom, width, height } = img.getBoundingClientRect()
        return img.complete && img.naturalWidth > 0 && width > 0 && height > 0 && bottom > 0 && top < innerHeight && img.checkVisibility()
      })
      .map((img) => Number(img.currentSrc.match(/image(\d+)\.png$/)?.[1]))
      .filter(Boolean)
  )

/** works for thumbnails that are not loaded yet as well */
export const thumbnail = (page: Page, number: number) =>
  page
    .locator('gallery')
    .first()
    .locator('img')
    .nth(number - 1)

export const openViewer = async (page: Page, number: number) => {
  await thumbnail(page, number).click()
  await expectViewerShows(page, number)
}

/** left and right edge of the first row of thumbnails, in px from the left edge of the page */
export const firstRow = (page: Page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll('gallery img')].map((img) => img.getBoundingClientRect())
    const row = boxes.filter(({ top }) => top === boxes[0].top)
    return { left: Math.round(row[0].left), right: Math.round(row[row.length - 1].right) }
  })

/**
 * The pixels of the least sharp thumbnail file in relation to the device pixels it covers: 1 is as sharp as the
 * display, 0.5 half as sharp. 0 as long as a thumbnail is not loaded.
 */
export const sharpness = (page: Page) =>
  page.evaluate(async () => {
    const thumbnails = [...document.querySelectorAll('gallery img')].filter((img) => !img.currentSrc.startsWith('data:'))
    const ratios = thumbnails.map(async (img) => {
      if (!img.complete || !img.currentSrc) {
        return 0
      }
      // naturalWidth of the thumbnail itself is already divided by the density the browser picked the file for
      const file = new Image()
      file.src = img.currentSrc
      await file.decode()
      return file.naturalWidth / (img.getBoundingClientRect().width * devicePixelRatio)
    })
    return Math.min(...(await Promise.all(ratios)))
  })

/** how often the first thumbnail changes its width within the next 30 frames */
export const layoutChanges = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const thumbnail = document.querySelector('gallery img')!
        const widths: number[] = []
        const sample = () => {
          widths.push(thumbnail.getBoundingClientRect().width)
          if (widths.length < 30) {
            requestAnimationFrame(sample)
          } else {
            resolve(widths.filter((width, i) => i > 0 && width !== widths[i - 1]).length)
          }
        }
        sample()
      })
  )

/** height of the content of the page, also if it is lower than the window */
export const pageHeight = (page: Page) => page.evaluate(() => Math.ceil(document.documentElement.getBoundingClientRect().height))

/** the X in the upper right corner */
export const clickClose = (page: Page) => page.mouse.click(1247, 33)

/** the arrows below the gallery */
export const pageArrows = (page: Page) => page.locator('gallery img[src^="data:"]')
export const nextPage = (page: Page) => pageArrows(page).last().click()
export const previousPage = (page: Page) => pageArrows(page).first().click()

/** 0 means nothing is open, otherwise the number of the image in the middle of the screen */
async function imageInViewer(page: Page): Promise<number | string> {
  const corner = await pixel(page, 3, 3)
  if (corner.every((channel) => channel > 200)) {
    return 0
  }
  const center = await pixel(page, 640, 360)
  const image = images.findIndex(({ color }) => color.every((channel, i) => Math.abs(channel - center[i]) <= 3))
  return image === -1 ? `unknown color ${center}` : image + 1
}

export const expectViewerShows = (page: Page, number: number) =>
  expect.poll(() => imageInViewer(page), { message: `viewer shows image ${number}` }).toBe(number)

export const expectViewerClosed = (page: Page) => expect.poll(() => imageInViewer(page), { message: 'viewer is closed' }).toBe(0)

/** how many viewers are stacked in the middle of the screen */
export const openViewers = (page: Page) =>
  page.evaluate(
    () =>
      new Set(
        document
          .elementsFromPoint(innerWidth / 2, innerHeight / 2)
          .map((element) => element.closest('viewer'))
          .filter(Boolean)
      ).size
  )

/** real touch input, so it triggers gesture libraries as well as native scrolling */
export async function swipe(page: Page, direction: 'left' | 'right') {
  const session = await page.context().newCDPSession(page)
  const step = direction === 'left' ? -50 : 50
  let x = 640 - 4 * step
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: 360 }] })
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(12)
    x += step
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 360 }] })
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await session.detach()
}

/** color of a single pixel of a screenshot */
async function pixel(page: Page, x: number, y: number): Promise<number[]> {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } })
  const data: Buffer[] = []
  for (let offset = 8; offset < png.length; ) {
    const length = png.readUInt32BE(offset)
    if (png.toString('latin1', offset + 4, offset + 8) === 'IDAT') {
      data.push(png.subarray(offset + 8, offset + 8 + length))
    }
    offset += length + 12
  }
  // filter type, then red, green and blue
  return [...zlib.inflateSync(Buffer.concat(data)).subarray(1, 4)]
}
