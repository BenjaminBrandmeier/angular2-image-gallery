import { expect, expectViewerShows, open, openViewer, sameScreenshot, test, visibleImages } from './helpers'
import type { Page } from '@playwright/test'

// the arrows of the viewer are for the mouse
test.use({ hasTouch: false })

/** the gallery and the viewer with the mouse and the keyboard at their buttons, one screenshot per state */
async function screenshots(page: Page, scenario: string) {
  const shots: Record<string, Buffer> = {}
  const shoot = async (state: string) => {
    // hover and focus styles fade in
    await page.waitForTimeout(700)
    shots[state] = await page.screenshot()
  }

  await open(page, scenario)
  await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3, 4, 5])
  await page.waitForLoadState('networkidle')
  await shoot('gallery')
  await page.getByRole('button', { name: 'Image 2 of 12' }).hover()
  await shoot('mouse above an image')
  await page.getByRole('button', { name: 'Next page' }).hover()
  await shoot('mouse above the arrow to the next page')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await shoot('focus on an image')
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab')
  }
  await shoot('focus on the arrow to the next page')

  await openViewer(page, 2)
  await page.waitForLoadState('networkidle')
  await page.mouse.move(640, 600)
  await shoot('viewer')
  await page.getByRole('button', { name: 'Next image' }).hover()
  await shoot('mouse above the arrow to the next image')
  await page.getByRole('button', { name: 'Close' }).hover()
  await shoot('mouse above the close button')
  await page.mouse.move(640, 600)
  // the images come first, then the buttons
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await shoot('focus on the close button')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await shoot('focus on the arrow to the next image')
  await page.keyboard.press('Enter')
  await expectViewerShows(page, 3)
  return shots
}

test('gallery and viewer look the same in an app that styles all buttons', async ({ page }) => {
  // generous: twice through both, with a pause before every screenshot
  test.slow()
  const plain = await screenshots(page, 'paging')
  const styled = await screenshots(page, 'app-button-styles')

  for (const state of Object.keys(plain)) {
    expect(sameScreenshot(plain[state], styled[state]), state).toBe(true)
  }
  // the screenshots are of something: a focus ring and a hover style are there at all
  expect(sameScreenshot(plain['gallery'], plain['focus on an image'])).toBe(false)
  expect(sameScreenshot(plain['viewer'], plain['mouse above the close button'])).toBe(false)
})
