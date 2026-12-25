import fs from 'node:fs'
import path from 'node:path'
import sharp, { type Sharp } from 'sharp'
import { dateTimeOriginal } from './exif.js'
import type { Format } from './options.js'

/** an entry of data.json */
export type ImageMetadata = {
  name: string
  date?: string
  alt?: string
  resolutions: { [resolution: string]: { path: string; width: number; height: number } }
  dominantColor?: string
}

/** The sizes of an image by their height in px. The names are the ones data.json has always had. */
export const sizes = [
  { name: 'preview_xxs', height: 375 },
  { name: 'preview_xs', height: 768 },
  { name: 'preview_s', height: 1080 },
  { name: 'preview_m', height: 1600 },
  { name: 'preview_l', height: 2160 },
  { name: 'preview_xl', height: 2880 },
]
/** the unchanged original files, only with --keep-originals */
export const originals = 'raw'

/**
 * The sizes an image of this height gets. It is never enlarged: the sizes above the image are left out, and the
 * first one that the image does not reach has the height of the image itself. So every image has at least one size,
 * and none loses resolution as long as it is not higher than the largest size.
 */
export function sizesFor(height: number): { name: string; height: number }[] {
  const smaller = sizes.filter((size) => size.height < height)
  const next = sizes[smaller.length]
  return next ? [...smaller, { name: next.name, height }] : smaller
}

const extensions: Record<Format, string> = { avif: 'avif', webp: 'webp', jpeg: 'jpg' }

/**
 * AVIF: effort is how hard the encoder searches for the smallest file, from 0 (fastest) to 9. Above 4 the files of
 * photos shrink by about a percent while the conversion takes three times as long.
 */
const avifEffort = 4

function encode(image: Sharp, format: Format, quality: number): Sharp {
  switch (format) {
    case 'avif':
      return image.avif({ quality, effort: avifEffort })
    case 'webp':
      return image.webp({ quality })
    case 'jpeg':
      // JPEG has no transparency
      return image.flatten({ background: '#ffffff' }).jpeg({ quality, mozjpeg: true })
  }
}

/** what the prebuilt sharp reads, by file extension */
const supported = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.tif', '.tiff', '.gif'])
// Most of them are TIFF files in disguise. sharp would read the small preview they carry and take it for the image.
// prettier-ignore
const cameraRaw = new Set(['.3fr', '.arw', '.cr2', '.cr3', '.crw', '.dcr', '.dng', '.erf', '.k25', '.kdc', '.mef', '.mos', '.mrw', '.nef', '.nrw', '.orf', '.pef', '.raf', '.raw', '.rw2', '.rwl', '.sr2', '.srf', '.srw', '.x3f'])
const notImages = new Set(['thumbs.db', 'desktop.ini'])
/** formats of an original that browsers show */
const shownByBrowsers = new Set(['jpeg', 'png', 'webp', 'gif'])

export type Source = {
  /** file name in the source folder, `name` in data.json */
  name: string
  file: string
  /** file name of the converted images without the extension */
  output: string
}
export type Skipped = { name: string; reason: string }

/** The files of a folder: the images to convert, and the files that are skipped because they cannot be converted. */
export function scan(dir: string): { images: Source[]; skipped: Skipped[] } {
  const names = fs
    .readdirSync(dir)
    // a link that leads nowhere has no file behind it
    .filter(
      (name) =>
        !name.startsWith('.') &&
        !notImages.has(name.toLowerCase()) &&
        fs.statSync(path.join(dir, name), { throwIfNoEntry: false })?.isFile()
    )
    .sort()
  const convertible = names.filter((name) => supported.has(path.extname(name).toLowerCase()))

  // a.jpg and a.png would both become a.avif
  const taken = new Set<string>()
  const baseNames = convertible.map((name) => path.parse(name).name.toLowerCase())
  const images = convertible.map((name, index) => {
    const unique = baseNames.indexOf(baseNames[index]) === baseNames.lastIndexOf(baseNames[index])
    let output = unique ? path.parse(name).name : name
    for (let i = 2; taken.has(output.toLowerCase()); i++) {
      output = `${name}-${i}`
    }
    taken.add(output.toLowerCase())
    return { name, file: path.join(dir, name), output }
  })

  const skipped = names
    .filter((name) => !convertible.includes(name))
    .map((name) => {
      const extension = path.extname(name).toLowerCase()
      const reason = cameraRaw.has(extension)
        ? 'camera raw file, export it as JPEG first'
        : extension === '.heic' || extension === '.heif'
        ? 'HEIC file, export it as JPEG first'
        : 'not a JPEG, PNG, WebP, AVIF, TIFF or GIF file'
      return { name, reason }
    })
  return { images, skipped }
}

export type Target = {
  /** folder the sizes are written to, each into a folder of its own */
  dir: string
  /** what the paths in data.json start with, ends with a slash */
  webPath: string
}
export type Conversion = { format: Format; quality: number; keepOriginals: boolean }
export type Converted = {
  metadata: ImageMetadata
  /** the files written, relative to the target folder and with forward slashes */
  files: string[]
  bytes: number
  /** false if the original was asked for but is in a format that browsers do not show */
  originalKept: boolean
}

/**
 * Writes all sizes of an image. The orientation the camera noted in the EXIF data is applied to the pixels, all
 * metadata is left behind: sharp writes none unless it is told to.
 */
export async function convertImage(source: Source, target: Target, conversion: Conversion): Promise<Converted> {
  // read into memory once: every size decodes it again, and no file stays open or locked
  const input = await fs.promises.readFile(source.file)
  // tolerates warnings of the decoder, as many cameras write files that are slightly off, but no damaged images
  const open = () => sharp(input, { failOn: 'error' }).autoOrient()
  const { autoOrient, exif, format, compression } = await sharp(input).metadata()

  const metadata: ImageMetadata = { name: source.name, date: dateTimeOriginal(exif), alt: undefined, resolutions: {} }
  const files: string[] = []
  let bytes = 0
  for (const size of sizesFor(autoOrient.height)) {
    const file = `${size.name}/${source.output}.${extensions[conversion.format]}`
    await fs.promises.mkdir(path.join(target.dir, size.name), { recursive: true })
    const written = await encode(resize(open(), autoOrient, size.height), conversion.format, conversion.quality).toFile(
      path.join(target.dir, file)
    )
    metadata.resolutions[size.name] = { path: target.webPath + file, width: written.width, height: written.height }
    files.push(file)
    bytes += written.size
  }

  const originalKept = shownByBrowsers.has(format) || (format === 'heif' && compression === 'av1')
  if (conversion.keepOriginals && originalKept) {
    const file = `${originals}/${source.name}`
    await fs.promises.mkdir(path.join(target.dir, originals), { recursive: true })
    await fs.promises.writeFile(path.join(target.dir, file), input)
    metadata.resolutions[originals] = { path: target.webPath + file, ...autoOrient }
    files.push(file)
    bytes += input.length
  }

  metadata.dominantColor = await averageColor(open())
  return { metadata, files, bytes, originalKept }
}

/**
 * Scales an image down to a height. The width is given as well: left to itself, sharp is a pixel off for some
 * images. The slower way of shrinking a JPEG while it is read avoids moiré patterns.
 */
function resize(image: Sharp, original: { width: number; height: number }, height: number): Sharp {
  if (height >= original.height) {
    return image
  }
  const width = Math.max(1, Math.round((original.width * height) / original.height))
  return image.resize({ width, height, fit: 'fill', fastShrinkOnLoad: false })
}

/** the color of the image if it had only one, e.g. "#7e8659". The gallery shows it until the image is loaded. */
async function averageColor(image: Sharp): Promise<string> {
  const { data, info } = await image
    .resize(16, 16, { fit: 'fill' })
    .flatten({ background: '#ffffff' })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true })
  const sums = [0, 0, 0]
  for (let i = 0; i < data.length; i += info.channels) {
    sums.forEach((_, channel) => (sums[channel] += data[i + channel]))
  }
  const pixels = data.length / info.channels
  return (
    '#' +
    sums
      .map((sum) =>
        Math.round(sum / pixels)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}
