// Everything the tests of the convert script share. They run against the compiled script in scripts/build, in
// folders of the temp directory: the script must never get to see this repository as the app it converts for.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { run } from '../build/cli/run.js'

/** an empty folder that is removed when the test is over */
export function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'angular2-image-gallery-cli-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

const assets = {
  // what `ng new` has generated since Angular 18
  public: [{ glob: '**/*', input: 'public' }],
  // what it generated before
  'src/assets': ['src/favicon.ico', 'src/assets'],
}

/** An Angular app, as far as the script looks at it, that serves the given folders. Returns its folder. */
export function app(t, ...served) {
  const dir = tempDir(t)
  const workspace = { projects: { app: { architect: { build: { options: { assets: served.flatMap((folder) => assets[folder]) } } } } } }
  fs.writeFileSync(path.join(dir, 'angular.json'), JSON.stringify(workspace))
  served.forEach((folder) => fs.mkdirSync(path.join(dir, folder), { recursive: true }))
  return dir
}

/**
 * Writes an image of one color, the format follows the file name. `orientation` is the EXIF orientation, `exif`
 * and `xmp` are written as sharp takes them, `detail` adds noise so that the size of the file depends on the quality.
 */
export async function image(file, width, height, { color = '#3c78b4', orientation, exif, xmp, detail = false } = {}) {
  const noise = detail ? { noise: { type: 'gaussian', mean: 128, sigma: 40 } } : {}
  let picture = sharp({ create: { width, height, channels: 3, background: color, ...noise } })
  if (exif) {
    picture = picture.withExif(exif)
  }
  if (xmp) {
    picture = picture.withXmp(xmp)
  }
  if (orientation) {
    picture = picture.withMetadata({ orientation })
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  await picture.toFile(file)
  return file
}

/** an image whose left half is red and whose right half is blue, to see which way up it ends */
export async function redLeftBlueRight(file, width, height, orientation) {
  const pixels = Buffer.alloc(width * height * 3)
  for (let i = 0; i < width * height; i++) {
    pixels[i * 3 + (i % width < width / 2 ? 0 : 2)] = 255
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  await sharp(pixels, { raw: { width, height, channels: 3 } })
    .withMetadata({ orientation })
    .toFile(file)
  return file
}

/** red, green and blue of a pixel of an image file */
export async function pixel(file, x, y) {
  const { data, info } = await sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  return [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)]
}

/** Runs the script in a folder, as if it was called there. */
export async function convert(cwd, ...args) {
  const output = []
  const errors = []
  const code = await run(args, { cwd, log: (message) => output.push(message), error: (message) => errors.push(message) })
  return { code, output: output.join('\n'), errors: errors.join('\n') }
}

export const readMetadata = (galleryDir) => JSON.parse(fs.readFileSync(path.join(galleryDir, 'data.json'), 'utf8'))

/** all files below a folder, relative to it and with forward slashes, sorted */
export const filesIn = (dir) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort()

/** the format of an image file as sharp names it, AVIF is "heif" with the compression "av1" */
export async function formatOf(file) {
  const { format, compression } = await sharp(file).metadata()
  return format === 'heif' && compression === 'av1' ? 'avif' : format
}
