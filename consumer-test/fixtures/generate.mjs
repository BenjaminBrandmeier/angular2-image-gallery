// Regenerates the committed test images and their metadata: node consumer-test/fixtures/generate.mjs
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { images } from './images.mjs'

const root = path.join(import.meta.dirname, 'gallery')
const webPath = 'assets/img/gallery/'

// same names and heights as in scripts/src/convert.ts
const resolutions = { preview_xxs: 375, preview_xs: 768, preview_s: 1080, preview_m: 1600, preview_l: 2160, preview_xl: 2880, raw: 3000 }

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(zlib.crc32(body))
  return Buffer.concat([length, body, checksum])
}

/** 1 bit per pixel with a one-color palette keeps even the largest variant at a few KB */
function solidPng(width, height, color) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 1 // bit depth
  header[9] = 3 // palette
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from(color)),
    chunk('IDAT', zlib.deflateSync(Buffer.alloc((Math.ceil(width / 8) + 1) * height), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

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
