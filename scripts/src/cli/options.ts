import { parseArgs } from 'node:util'

export type Format = 'avif' | 'webp' | 'jpeg'
export type Sorting = 'name' | 'date' | 'color'

export type Options = {
  /** folder with the images to convert, as it was typed */
  source: string
  sorting: Sorting
  galleryName?: string
  outputDir?: string
  remoteBaseUrl?: string
  format: Format
  quality: number
  keepOriginals: boolean
}

export const defaultFormat: Format = 'avif'
/** the quality scales of the formats are not comparable, so every format has a default of its own */
export const defaultQuality: Record<Format, number> = { avif: 60, webp: 80, jpeg: 85 }

export const usage = `Usage: npx angular2-image-gallery <path/to/your/images> [options]

Converts the images of a folder into the sizes the gallery needs and writes them,
together with data.json, into the assets of your Angular app.

Options:
  -n                     sort the images by file name (default)
  -d                     sort the images by the date they were taken
  -c                     sort the images by color (experimental)
  --gName <name>         name of the gallery, for apps with more than one gallery
  --format <format>      avif (default), webp or jpeg
  --quality <1-100>      quality of the converted images, by default ${Object.entries(defaultQuality)
    .map(([format, quality]) => `${quality} for ${format}`)
    .join(', ')}
  --keep-originals       also copy the original files as they are, including their metadata
  --outputDir <path>     write to this folder instead of the assets of the app
  --remoteBaseUrl <url>  url the images are loaded from, if the app does not serve them itself
  -h, --help             show this help`

/** a mistake in how the command was called, reported together with the usage */
export class UsageError extends Error {}

export function parseOptions(args: string[]): Options | 'help' {
  let parsed
  try {
    parsed = parseArgs({
      args,
      options: {
        n: { type: 'boolean', short: 'n' },
        d: { type: 'boolean', short: 'd' },
        c: { type: 'boolean', short: 'c' },
        gName: { type: 'string' },
        outputDir: { type: 'string' },
        remoteBaseUrl: { type: 'string' },
        format: { type: 'string' },
        quality: { type: 'string' },
        'keep-originals': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
      allowPositionals: true,
    })
  } catch (error) {
    // Node explains how to pass a positional argument that starts with a dash, the first sentence says what is wrong
    throw new UsageError((error as Error).message.split('. ')[0].replace(/\.$/, ''))
  }
  const { values, positionals } = parsed
  if (values.help) {
    return 'help'
  }
  if (positionals.length === 0) {
    throw new UsageError('No path specified')
  }
  if (positionals.length > 1) {
    throw new UsageError(`More than one path specified: ${positionals.join(', ')}`)
  }

  const format = values.format === undefined ? defaultFormat : parseFormat(values.format)
  return {
    source: positionals[0],
    // the same precedence as ever
    sorting: values.d ? 'date' : values.n ? 'name' : values.c ? 'color' : 'name',
    galleryName: values.gName || undefined,
    outputDir: values.outputDir || undefined,
    remoteBaseUrl: values.remoteBaseUrl || undefined,
    format,
    quality: values.quality === undefined ? defaultQuality[format] : parseQuality(values.quality),
    keepOriginals: !!values['keep-originals'],
  }
}

function parseFormat(value: string): Format {
  const format = value.toLowerCase() === 'jpg' ? 'jpeg' : value.toLowerCase()
  if (format !== 'avif' && format !== 'webp' && format !== 'jpeg') {
    throw new UsageError(`Unknown format '${value}', use avif, webp or jpeg`)
  }
  return format
}

function parseQuality(value: string): number {
  const quality = Number(value)
  if (!/^\d+$/.test(value) || quality < 1 || quality > 100) {
    throw new UsageError(`Invalid quality '${value}', use a whole number from 1 to 100`)
  }
  return quality
}
