import fs from 'node:fs'
import path from 'node:path'
import { clickClose, expect, expectViewerClosed, expectViewerShows, knownBug, openViewer, swipe, test, visibleImages } from './helpers'

type Result = { code: number; output: string }

// recorded by run.mjs while it followed the README
const { app, install, build, convert }: { app: string; install: Result; build: Result; convert: Result } = JSON.parse(
  fs.readFileSync(path.join(process.env.CONSUMER_DIR!, 'readme.json'), 'utf8')
)

test('installation following the README builds', () => {
  knownBug(1, '@angular/animations is not declared as peer dependency')
  expect(install.code, install.output).toBe(0)
  expect(build.code, build.output).toBe(0)
})

test('convert script runs after the installation following the README', () => {
  knownBug(1, 'minimist and mkdirp are not declared as dependencies')
  expect(convert.code, convert.output).toBe(0)

  const [file] = fs.globSync('{public,src}/assets/img/gallery/**/data.json', { cwd: app })
  expect(file, 'data.json was written').toBeDefined()
  const web = path.join(app, file.split(path.sep)[0])
  const metadata = JSON.parse(fs.readFileSync(path.join(app, file), 'utf8'))
  expect(metadata.map(({ name }: { name: string }) => name)).toEqual(['image01.png', 'image02.png'])
  for (const { resolutions } of metadata) {
    expect(Object.keys(resolutions)).toHaveLength(7)
    for (const { path: file, width, height } of Object.values<{ path: string; width: number; height: number }>(resolutions)) {
      expect(fs.existsSync(path.join(web, file)), `${file} exists`).toBe(true)
      expect(width * height).toBeGreaterThan(0)
    }
  }
})

test('gallery works in the browser after following the README', async ({ page }) => {
  knownBug(1, 'does not build, and the README neither mentions public/ nor the providers for animations and Hammer')
  expect(build.code, build.output).toBe(0)

  const errors: string[] = []
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text().split('\n')[0]))
  page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]))

  await page.goto('/')
  await expect.poll(() => visibleImages(page)).toEqual([1, 2])
  await openViewer(page, 1)
  await swipe(page, 'left')
  await expectViewerShows(page, 2)
  await clickClose(page)
  await expectViewerClosed(page)
  expect(errors).toEqual([])
})
