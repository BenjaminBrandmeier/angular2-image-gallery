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
  [...new Set(paths.map((path) => Number(path.match(/image(\d+)\.\w+$/)?.[1])).filter(Boolean))].sort((a, b) => a - b)

export const open = (page: Page, scenario: string) => page.goto(`/?scenario=${scenario}`)

/** Errors and warnings in the console of the page from now on, also the ones the browser itself reports there. */
export function recordErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    const text = message.text().split('\n')[0]
    if (['error', 'warning'].includes(message.type())) {
      errors.push(text)
    }
  })
  page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]))
  return errors
}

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
      .map((img) => Number(img.currentSrc.match(/image(\d+)\.\w+$/)?.[1]))
      .filter(Boolean)
  )

/**
 * Fixture images of the gallery that can be seen right now: they are loaded and nothing hides their middle. Other
 * than visibleImages() this leaves out the images that a box around the gallery cuts off.
 */
export const imagesInSight = (page: Page): Promise<number[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLImageElement>('gallery img')]
      .filter((img) => {
        const { left, top, width, height } = img.getBoundingClientRect()
        return img.complete && img.naturalWidth > 0 && document.elementFromPoint(left + width / 2, top + height / 2) === img
      })
      .map((img) => Number(img.currentSrc.match(/image(\d+)\.\w+$/)?.[1]))
  )

/**
 * Numbers of the fixture images in the gallery that are not shown as a whole: something hides their lower right
 * corner. The corner is taken 3px inside of the image, rows have always ended 1px before the right edge of the gallery.
 */
export const cutOffImages = (page: Page): Promise<number[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLImageElement>('gallery img')]
      .filter((img) => {
        // only the page is scrolled: scrollIntoView() would also scroll a row that hides a part of its images
        scrollBy(0, img.getBoundingClientRect().top - innerHeight / 2)
        const { right, bottom } = img.getBoundingClientRect()
        return document.elementFromPoint(right - 3, bottom - 3) !== img
      })
      .map((img) => Number(img.src.match(/image(\d+)\.\w+$/)?.[1]))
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

/** how bright a thumbnail is in relation to its image file: 1 as bright as the file, 0.5 half as bright */
export async function brightness(page: Page, number: number) {
  const box = (await thumbnail(page, number).boundingBox())!
  const shown = await pixel(page, Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2))
  const sum = (color: number[]) => color.reduce((a, b) => a + b)
  return Math.round((sum(shown) / sum(images[number - 1].color)) * 10) / 10
}

/**
 * What fades in the gallery from now on. The function it returns tells which properties the browser has begun to
 * change gradually since then, e.g. ['filter'], and nothing for changes that are there at once.
 */
export async function recordFading(page: Page) {
  type Fading = { fading: string[] }
  await page.evaluate(() => {
    const fading: string[] = ((window as unknown as Fading).fading = [])
    document.addEventListener('transitionrun', (event) => (event.target as Element).closest('gallery') && fading.push(event.propertyName))
  })
  return async () => {
    // the browser begins a transition with the frame after the one in which the style changed
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    return page.evaluate(() => (window as unknown as Fading).fading)
  }
}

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
export const pageArrows = (page: Page) => page.locator('gallery .pager')
/** the colors the two arrows are drawn in, e.g. ['rgb(0, 0, 0)', 'rgb(0, 0, 0)'] */
export const arrowColors = (page: Page) =>
  pageArrows(page)
    .locator('svg')
    .evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).fill))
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

/** resolves as soon as an image has taken the middle of the screen, while the viewer may still be on its way to it */
export const viewerReaches = (page: Page, number: number) =>
  expect.poll(() => imageInViewer(page), { message: `viewer reaches image ${number}`, intervals: [20] }).toBe(number)

type Harness = {
  show(index?: number): void
  showSecond(index?: number): void
  images(numbers: number[] | null): void
  close(): void
  remove(): void
  navigate(url: string): void
}

/**
 * Lets the app of the harness do something in its own code, with no user involved: `appDoes(page, 'show', 5)` sets
 * its value of `viewerIndex`, `'images'` replaces the images it passes to the gallery by the fixtures with these
 * numbers, `'close'` calls `closeViewer()`, `'remove'` takes the gallery of the scenario `removable` out of the page,
 * `'navigate'` lets the router go to another url.
 */
export const appDoes = <Action extends keyof Harness>(page: Page, action: Action, ...args: Parameters<Harness[Action]>) =>
  page.evaluate(
    ([action, args]) => {
      const { harness } = window as unknown as { harness: Record<string, (...args: unknown[]) => void> }
      harness[action](...args)
    },
    [action, args] as const
  )

/** what the app of the harness shows of its own state, e.g. its value of `viewerIndex` or the events it got */
export const appShows = (page: Page, what: string) => page.getByLabel(what, { exact: true })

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

/**
 * Real touch input, so it triggers gesture libraries as well as native scrolling. The finger moves 400 px in about
 * 100 ms and is lifted while it is still moving: it does not reach the middle of the screen, its speed has to do the rest.
 */
export const swipe = (page: Page, direction: 'left' | 'right' | 'up' | 'down') => touch(page, direction, 8)

/** like swipe(), but only 150 px far */
export const flick = (page: Page, direction: 'left' | 'right') => touch(page, direction, 3)

async function touch(page: Page, direction: 'left' | 'right' | 'up' | 'down', steps: number) {
  const session = await page.context().newCDPSession(page)
  const step = direction === 'left' || direction === 'up' ? -50 : 50
  const [stepX, stepY] = direction === 'left' || direction === 'right' ? [step, 0] : [0, step / 2]
  let [x, y] = [640 - (steps / 2) * stepX, 360 - (steps / 2) * stepY]
  // The browser gets the times with the events. Measured by itself, a busy machine would turn the swipe into a slow drag.
  let timestamp = Date.now() / 1000
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp })
  for (let i = 0; i < steps; i++) {
    await page.waitForTimeout(12)
    x += stepX
    y += stepY
    timestamp += 0.012
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }], timestamp })
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp })
  await session.detach()
}

type Finger = { x: number; y: number }

/**
 * Fingers on the touch screen. Every frame lists the fingers that are down, always in the same order, the last frame
 * lifts them or, with `cancel`, has the browser take them away.
 *
 * In Chromium this is real touch input, which also scrolls. The other browsers have no way to send that, there the
 * page gets events made by script that carry the fingers as touch events do: they reach the gestures of the viewer,
 * but the browser does not scroll.
 */
async function touchScreen(page: Page, frames: Finger[][], { pause = 12, hold = 0, cancel = false } = {}) {
  if (page.context().browser()?.browserType().name() !== 'chromium') {
    await page.evaluate(scriptedTouches, { frames, pause, hold, cancel })
    return
  }
  const session = await page.context().newCDPSession(page)
  let timestamp = Date.now() / 1000
  let down = 0
  for (const [i, fingers] of frames.entries()) {
    const type = fingers.length > down ? 'touchStart' : fingers.length < down ? 'touchEnd' : 'touchMove'
    const touchPoints = fingers.map((finger, id) => ({ ...finger, id }))
    await session.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp })
    down = fingers.length
    const last = i === frames.length - 1
    await page.waitForTimeout(last ? hold : pause)
    timestamp += (last ? hold : pause) / 1000
  }
  await session.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [], timestamp })
  await session.detach()
}

/** runs in the page */
async function scriptedTouches({ frames, pause, hold, cancel }: { frames: Finger[][]; pause: number; hold: number; cancel: boolean }) {
  type ScriptedTouch = { identifier: number; target: Element; clientX: number; clientY: number }
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  const targets: Element[] = []
  let down: ScriptedTouch[] = []
  // not a TouchEvent: WebKit does not let a script make one
  const send = (type: string, target: Element, touches: ScriptedTouch[], changedTouches: ScriptedTouch[]) => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperties(event, {
      touches: { value: touches },
      targetTouches: { value: touches },
      changedTouches: { value: changedTouches },
    })
    target.dispatchEvent(event)
  }
  for (const [i, fingers] of [...frames, []].entries()) {
    const touches = fingers.map(({ x, y }, identifier) => {
      // a finger belongs to the element it came down on
      targets[identifier] ??= document.elementFromPoint(x, y)!
      return { identifier, target: targets[identifier], clientX: x, clientY: y }
    })
    if (touches.length > down.length) {
      touches.slice(down.length).forEach((touch) => send('touchstart', touch.target, touches, [touch]))
    } else if (touches.length < down.length) {
      const lifted = down.slice(touches.length)
      lifted.forEach((touch) => send(cancel && !touches.length ? 'touchcancel' : 'touchend', touch.target, touches, [touch]))
      targets.length = touches.length
    } else if (touches.length) {
      send('touchmove', targets[0], touches, touches)
    }
    down = touches
    await wait(i === frames.length - 1 ? hold : pause)
  }
}

/** two fingers left and right of the middle of the screen, `from` px apart, that move until they are `to` px apart */
export function pinch(page: Page, from: number, to: number, { cancel = false } = {}) {
  const fingers = (distance: number) => [
    { x: 640 - distance / 2, y: 360 },
    { x: 640 + distance / 2, y: 360 },
  ]
  const frames = [fingers(from).slice(0, 1), fingers(from)]
  for (let i = 1; i <= 10; i++) {
    frames.push(fingers(from + ((to - from) * i) / 10))
  }
  return touchScreen(page, frames, { hold: 30, cancel })
}

/** a finger that goes down at `from`, moves to `to` and rests there for `hold` ms before it is lifted */
export function touchDrag(page: Page, from: Finger, to: Finger, { hold = 0, cancel = false } = {}) {
  const frames = [[from]]
  for (let i = 1; i <= 8; i++) {
    frames.push([{ x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }])
  }
  return touchScreen(page, frames, { hold, cancel })
}

export async function doubleTap(page: Page, at: Finger) {
  await touchScreen(page, [[at]], { hold: 30 })
  await page.waitForTimeout(80)
  await touchScreen(page, [[at]], { hold: 30 })
}

/**
 * The image the viewer shows: how many times as large as it fits (1 is not zoomed), where its center is on the
 * screen and how large it is there.
 */
export const imageInTheMiddle = (page: Page) =>
  page.evaluate(() => {
    const img = document.querySelector<HTMLImageElement>('dialog .slide:not([aria-hidden]) img')!
    const { left, top, width, height } = img.getBoundingClientRect()
    return { zoom: Math.round((width / img.offsetWidth) * 100) / 100, x: left + width / 2, y: top + height / 2, width, height }
  })

/** resolves when the image in the viewer has not moved for a few frames, also not by its own momentum */
export const imageAtRest = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = ''
        let still = 0
        const frame = () => {
          const img = document.querySelector('dialog .slide:not([aria-hidden]) img')
          const { left, top, width } = img?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0 }
          const now = [left, top, width].join()
          still = now === last ? still + 1 : 0
          last = now
          if (still >= 10) {
            resolve()
          } else {
            requestAnimationFrame(frame)
          }
        }
        frame()
      })
  )

/**
 * Moves the mouse with its button down from one point to another and holds it there for a moment. With `cancel` the
 * browser takes the mouse away before the button is released (`pointercancel`), as it does when the system steps in.
 */
export async function mouseDrag(page: Page, from: Finger, to: Finger, { cancel = false } = {}) {
  type Pointers = { mousePointer?: number }
  await page.evaluate(() =>
    addEventListener('pointerdown', (event) => ((window as Pointers).mousePointer = event.pointerId), { capture: true, once: true })
  )
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8)
    await page.waitForTimeout(12)
  }
  await page.waitForTimeout(250)
  if (cancel) {
    await page.evaluate(({ x, y }) => {
      const event = new PointerEvent('pointercancel', { pointerId: (window as Pointers).mousePointer, pointerType: 'mouse', bubbles: true })
      document.elementFromPoint(x, y)!.dispatchEvent(event)
    }, to)
  }
  await page.mouse.up()
}

/** moves the mouse with its button down, starting in the middle of the screen, by `distance` px to the right */
export async function drag(page: Page, distance: number, { pause = 12 } = {}) {
  await page.mouse.move(640, 360)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) {
    await page.waitForTimeout(pause)
    await page.mouse.move(640 + (distance * i) / 8, 360)
  }
  await page.mouse.up()
}

/**
 * The pixels of the image file in the middle of the screen in relation to the device pixels it covers: 1 is as sharp
 * as the display, 0.5 half as sharp. 0 as long as it is not loaded.
 */
export const sharpnessInViewer = (page: Page) =>
  page.evaluate(async () => {
    const img = document.elementsFromPoint(innerWidth / 2, innerHeight / 2).find((element) => element instanceof HTMLImageElement)
    if (!img?.complete || !img.currentSrc) {
      return 0
    }
    // naturalWidth of the image itself is already divided by the density the browser picked the file for
    const file = new Image()
    file.src = img.currentSrc
    await file.decode()
    return file.naturalWidth / (img.getBoundingClientRect().width * devicePixelRatio)
  })

/** whether two screenshots show the same, pixel by pixel */
export const sameScreenshot = (a: Buffer, b: Buffer) => a.equals(b)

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
