// Regenerates the committed test images and their metadata: node consumer-test/fixtures/generate.mjs
import fs from 'node:fs'
import path from 'node:path'
import { images } from './images.mjs'
import { solidPng } from './png.mjs'

const root = path.join(import.meta.dirname, 'gallery')
const webPath = 'assets/img/gallery/'

// The names and heights the convert script has always used. These are images as it wrote them up to version 21:
// every image in all sizes, enlarged where it had to be, and its original as `raw`.
const resolutions = { preview_xxs: 375, preview_xs: 768, preview_s: 1080, preview_m: 1600, preview_l: 2160, preview_xl: 2880, raw: 3000 }

const metadata = images.map(({ name, color, ratio }, index) => {
  const entry = { name, date: `2024:01:${String(index + 1).padStart(2, '0')} 12:00:00`, resolutions: {} }
  for (const [resolution, height] of Object.entries(resolutions)) {
    const width = Math.round(height * ratio)
    fs.mkdirSync(path.join(root, resolution), { recursive: true })
    fs.writeFileSync(path.join(root, resolution, name), solidPng(width, height, color))
    entry.resolutions[resolution] = { path: `${webPath}${resolution}/${name}`, width, height }
  }
  // deliberately not the image color, otherwise a thumbnail that never loaded would look like a loaded one
  entry.dominantColor = '#cccccc'
  return entry
})

function writeMetadata(file, entries) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  fs.writeFileSync(path.join(root, file), JSON.stringify(entries))
}

writeMetadata('data.json', metadata)
writeMetadata('second/data.json', metadata.slice(4, 8)) // [galleryName]="'second'"
writeMetadata('custom.json', metadata.slice(8, 12)) // [metadataUri]
