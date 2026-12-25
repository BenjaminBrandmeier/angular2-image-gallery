import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { convertImage, originals, scan, sizes, type Converted, type ImageMetadata, type Source } from './images.js'
import { parseOptions, usage, UsageError, type Format, type Options } from './options.js'
import { sortImages } from './sort.js'
import { defaultGalleryDir, findAppRoot } from './target.js'

export type Io = {
  /** the folder the command was called in */
  cwd: string
  log: (message: string) => void
  error: (message: string) => void
}

/** something the user has to fix before the conversion can run */
class Problem extends Error {}

/** Runs the command line, returns the exit code. */
export async function run(args: string[], io: Partial<Io> = {}): Promise<number> {
  const { cwd, log, error }: Io = { cwd: process.cwd(), log: console.log, error: console.error, ...io }
  try {
    const options = parseOptions(args)
    if (options === 'help') {
      log(usage)
      return 0
    }
    return await convert(options, cwd, log, error)
  } catch (problem) {
    if (problem instanceof UsageError) {
      error(`${problem.message}\n\n${usage}`)
      return 1
    }
    if (problem instanceof Problem) {
      error(problem.message)
      return 1
    }
    throw problem
  }
}

async function convert(options: Options, cwd: string, log: Io['log'], error: Io['error']): Promise<number> {
  const started = Date.now()
  const source = path.resolve(cwd, options.source)
  if (!fs.statSync(source, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Problem(`${source} is not a folder`)
  }
  const target = { dir: targetDir(options, cwd), webPath: webPath(options) }
  const metadataFile = path.join(target.dir, 'data.json')

  const { images, skipped } = scan(source)
  if (images.length === 0) {
    throw new Problem([`No images found in ${source}`, ...list('Not supported', skipped)].join('\n'))
  }
  const altTexts = existingAltTexts(metadataFile)

  log(`Converting ${count(images.length, 'image')} to ${options.format.toUpperCase()}, quality ${options.quality}`)
  log(`  from ${source}`)
  log(`  to   ${target.dir}`)
  log(`  the gallery loads them from ${target.webPath}\n`)

  const converted: Converted[] = []
  const failed: { name: string; reason: string }[] = []
  await inParallel(images, parallelImages(options.format), async (image: Source) => {
    try {
      const result = await convertImage(image, target, options)
      result.metadata.alt = altTexts.get(image.name)
      converted.push(result)
      const done = String(converted.length + failed.length).padStart(String(images.length).length)
      log(`[${done}/${images.length}] ${image.name}  ${count(result.files.length, 'file')}, ${megabytes(result.bytes)}`)
    } catch (problem) {
      failed.push({ name: image.name, reason: (problem as Error).message.split('\n')[0] })
    }
  })

  if (converted.length > 0) {
    const metadata = sortImages(
      converted.map(({ metadata }) => metadata),
      options.sorting
    )
    fs.writeFileSync(metadataFile, JSON.stringify(metadata, null, 2) + '\n')
    const files = converted.flatMap(({ files }) => files)
    const bytes = converted.reduce((sum, { bytes }) => sum + bytes, 0)
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    log(`\n${count(converted.length, 'image')} in ${count(files.length, 'file')}, ${megabytes(bytes)}, converted in ${seconds} s`)
    log(`Metadata, sorted by ${options.sorting}: ${metadataFile}`)

    const notKept = converted.filter(({ originalKept }) => options.keepOriginals && !originalKept).map(({ metadata }) => metadata.name)
    if (notKept.length > 0) {
      log(`\nOriginals that browsers cannot show are not copied: ${notKept.join(', ')}`)
    }
    const leftOver = leftOvers(target.dir, new Set(files))
    if (leftOver.length > 0) {
      log(
        `\n${count(leftOver.length, 'file')} in ${target.dir} ${leftOver.length === 1 ? 'is' : 'are'} not part of this gallery, ` +
          `left over from an earlier conversion. Nothing is deleted for you:`
      )
      log(summary(leftOver))
      if (leftOver.some((file) => file.startsWith(`${originals}/`))) {
        log(`  ${originals}/ has copies of the original files, including their metadata such as the place they were taken at`)
      }
    }
  }
  if (skipped.length > 0) {
    log(['', ...list('Skipped, not supported', skipped)].join('\n'))
  }
  if (failed.length > 0) {
    error(['', ...list('Failed', failed)].join('\n'))
  }
  if (converted.length === 0) {
    error(`\nNo image could be converted, ${metadataFile} was not written`)
  }
  return failed.length > 0 ? 1 : 0
}

/** --outputDir replaces the folder as a whole, the name of the gallery is not added to it */
function targetDir({ outputDir, galleryName }: Options, cwd: string): string {
  if (outputDir) {
    return path.resolve(cwd, outputDir)
  }
  const appRoot = findAppRoot(cwd)
  const gallery = defaultGalleryDir(appRoot)
  if (!gallery) {
    throw new Problem(
      `Cannot tell where your app keeps its assets: ${appRoot} has neither an angular.json that lists them nor a folder public/ or src/assets/.\n` +
        `Run the command in the folder of your app, or name the folder to write to with --outputDir.`
    )
  }
  return galleryName ? path.join(gallery, galleryName) : gallery
}

/** A url, not a path of the file system: always with forward slashes. --remoteBaseUrl replaces it as a whole. */
function webPath({ remoteBaseUrl, galleryName }: Options): string {
  if (remoteBaseUrl) {
    return remoteBaseUrl.replace(/\/*$/, '/')
  }
  return `assets/img/gallery/${galleryName ? `${galleryName}/` : ''}`
}

/**
 * `alt` texts are written into data.json by hand, a new conversion must not lose them. They belong to the name of
 * the original file.
 */
function existingAltTexts(metadataFile: string): Map<string, string> {
  if (!fs.existsSync(metadataFile)) {
    return new Map()
  }
  try {
    const existing: ImageMetadata[] = JSON.parse(fs.readFileSync(metadataFile, 'utf8'))
    return new Map(existing.filter(({ name, alt }) => name && typeof alt === 'string' && alt).map(({ name, alt }) => [name, alt!]))
  } catch {
    throw new Problem(
      `${metadataFile} exists, but it cannot be read as the metadata of a gallery.\n` +
        `Repair or delete it: the conversion replaces the file and would lose the alt texts in it.`
    )
  }
}

/** files in the folders of the sizes that this conversion did not write */
function leftOvers(dir: string, written: Set<string>): string[] {
  return [...sizes.map(({ name }) => name), originals].flatMap((folder) =>
    fs.existsSync(path.join(dir, folder))
      ? fs
          .readdirSync(path.join(dir, folder))
          .map((name) => `${folder}/${name}`)
          .filter((file) => !written.has(file))
      : []
  )
}

/** "  raw/: 42 files", one line per folder */
function summary(files: string[]): string {
  const folders = new Map<string, number>()
  for (const file of files) {
    const folder = file.split('/')[0]
    folders.set(folder, (folders.get(folder) ?? 0) + 1)
  }
  return [...folders].map(([folder, files]) => `  ${folder}/: ${count(files, 'file')}`).join('\n')
}

/**
 * How many images are converted at the same time, and sets the threads sharp uses for each of them. The AVIF
 * encoder spreads its work over these threads, and it is what takes memory: about half a GB for every large image
 * it is working on. So AVIF gets fewer images with more threads each, the other formats the four images that libuv
 * has threads for. Small machines convert one image after the other.
 */
function parallelImages(format: Format): number {
  const cores = os.availableParallelism()
  const images = Math.max(1, Math.min(format === 'avif' ? 2 : 4, cores, Math.floor(os.totalmem() / 2 ** 31)))
  sharp.concurrency(Math.max(1, Math.min(8, Math.floor(cores / images))))
  return images
}

async function inParallel<Item>(items: Item[], limit: number, task: (item: Item) => Promise<void>): Promise<void> {
  const queue = [...items]
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      await task(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
}

const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? '' : 's'}`

const megabytes = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} kB` : `${(bytes / 1e6).toFixed(1)} MB`)

const list = (title: string, entries: { name: string; reason: string }[]) =>
  entries.length ? [`${title}:`, ...entries.map(({ name, reason }) => `  ${name}: ${reason}`)] : []
