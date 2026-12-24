import fs from 'node:fs'
import path from 'node:path'
import { clickClose, expect, expectViewerClosed, expectViewerShows, openViewer, swipe, test, visibleImages } from './helpers'

type Result = { code: number; output: string }

// recorded by run.mjs while it followed the README
const { app, install, build, convert }: { app: string; install: Result; build: Result; convert: Result[] } = JSON.parse(
  fs.readFileSync(path.join(process.env.CONSUMER_DIR!, 'readme.json'), 'utf8')
)

test('installation following the README builds', () => {
  expect(install.code, install.output).toBe(0)
  expect(build.code, build.output).toBe(0)
})

test('convert script runs after the installation following the README', () => {
  for (const { code, output } of convert) {
    expect(code, output).toBe(0)
  }

  const web = path.join(app, 'public')
  const files = fs.globSync('assets/img/gallery/**/data.json', { cwd: web })
  expect(files, 'one data.json per gallery').toHaveLength(convert.length)
  for (const file of files) {
    const metadata = JSON.parse(fs.readFileSync(path.join(web, file), 'utf8'))
    expect(metadata.map(({ name }: { name: string }) => name)).toEqual(['image01.png', 'image02.png'])
    for (const { resolutions } of metadata) {
      expect(Object.keys(resolutions)).toHaveLength(7)
      for (const { path: file, width, height } of Object.values<{ path: string; width: number; height: number }>(resolutions)) {
        expect(fs.existsSync(path.join(web, file)), `${file} exists`).toBe(true)
        expect(width * height).toBeGreaterThan(0)
      }
    }
  }
})

for (const [parameters, url] of [
  ['without', '/'],
  ['with all', '/?named'],
]) {
  test(`gallery ${parameters} parameters works in the browser after following the README`, async ({ page }) => {
    expect(build.code, build.output).toBe(0)

    const errors: string[] = []
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text().split('\n')[0]))
    page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]))

    await page.goto(url)
    await expect.poll(() => visibleImages(page)).toEqual([1, 2])
    await openViewer(page, 1)
    await swipe(page, 'left')
    await expectViewerShows(page, 2)
    await clickClose(page)
    await expectViewerClosed(page)
    expect(errors).toEqual([])
  })
}
