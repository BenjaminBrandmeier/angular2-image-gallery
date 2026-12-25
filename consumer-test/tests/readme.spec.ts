import fs from 'node:fs'
import path from 'node:path'
import { clickClose, expect, expectViewerClosed, expectViewerShows, openViewer, swipe, test, visibleImages } from './helpers'

type Result = { code: number; output: string }
type Metadata = { name: string; resolutions: Record<string, { path: string; width: number; height: number }> }[]

// recorded by run.mjs while it followed the README
const { app, install, build, convert, legacy }: { app: string; install: Result; build: Result; convert: Result[]; legacy: Result } =
  JSON.parse(fs.readFileSync(path.join(process.env.CONSUMER_DIR!, 'readme.json'), 'utf8'))

/** the folder of the app that a new Angular app serves */
const web = path.join(app, 'public')

/** what the convert script makes of the three test images: the sizes of the large one, and the small ones as they are */
const sizes = [
  [
    'preview_xxs 563x375',
    'preview_xs 1152x768',
    'preview_s 1620x1080',
    'preview_m 2400x1600',
    'preview_l 3240x2160',
    'preview_xl 4320x2880',
  ],
  ['preview_xxs 250x375'],
  ['preview_xxs 120x120'],
]

/** Checks the gallery the convert script wrote into the app: its metadata and that the files are AVIF images. */
function expectGallery(name: string) {
  const folder = `assets/img/gallery/${name && `${name}/`}`
  const metadata: Metadata = JSON.parse(fs.readFileSync(path.join(web, folder, 'data.json'), 'utf8'))
  expect(metadata.map(({ name }) => name)).toEqual(['image01.png', 'image02.png', 'image03.png'])
  const written = metadata.map(({ resolutions }) =>
    Object.entries(resolutions).map(([size, { width, height }]) => `${size} ${width}x${height}`)
  )
  expect(written).toEqual(sizes)

  for (const [index, { resolutions }] of metadata.entries()) {
    for (const [size, { path: file }] of Object.entries(resolutions)) {
      expect(file).toBe(`${folder}${size}/image0${index + 1}.avif`)
      // an AVIF file says so in its first bytes
      expect(fs.readFileSync(path.join(web, file)).toString('latin1', 4, 12), file).toBe('ftypavif')
    }
  }
  expect(fs.existsSync(path.join(web, folder, 'raw')), 'originals are not copied').toBe(false)
}

test('installation following the README builds', () => {
  expect(install.code, install.output).toBe(0)
  expect(build.code, build.output).toBe(0)
})

test('convert script runs after the installation following the README and finds the folder the app serves', () => {
  for (const { code, output } of convert) {
    expect(code, output).toBe(0)
  }
  expectGallery('')
  expectGallery('yourGalleryName')
  expect(fs.existsSync(path.join(app, 'src/assets')), 'nothing was written to src/assets').toBe(false)
})

test('convert script still runs the way it was called up to version 21', () => {
  expect(legacy.code, legacy.output).toBe(0)
  expectGallery('legacy')
})

test('convert script does not end up in the bundle of the app', () => {
  expect(build.code, build.output).toBe(0)
  const bundle = fs
    .globSync('dist/readme/browser/**/*.js', { cwd: app })
    .map((file) => fs.readFileSync(path.join(app, file), 'utf8'))
    .join('\n')
  expect(bundle).toContain('viewerChange') // the gallery is in there
  expect(bundle).not.toContain('sharp')
  expect(bundle).not.toContain('keep-originals')
})

for (const [parameters, url] of [
  ['without', '/'],
  ['with all', '/?named'],
]) {
  test(`gallery ${parameters} parameters shows the converted images in the browser after following the README`, async ({ page }) => {
    expect(build.code, build.output).toBe(0)

    const errors: string[] = []
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text().split('\n')[0]))
    page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]))

    await page.goto(url)
    await expect.poll(() => visibleImages(page)).toEqual([1, 2, 3])
    await openViewer(page, 1)
    await swipe(page, 'left')
    await expectViewerShows(page, 2)
    await swipe(page, 'left')
    await expectViewerShows(page, 3)
    await clickClose(page)
    await expectViewerClosed(page)
    expect(errors).toEqual([])
  })
}
