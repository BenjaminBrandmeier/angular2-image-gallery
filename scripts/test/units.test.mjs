import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dateTimeOriginal } from '../build/cli/exif.js'
import { sizesFor } from '../build/cli/images.js'
import { parseOptions } from '../build/cli/options.js'
import { hue, rgb, sortImages } from '../build/cli/sort.js'

const heights = (height) => sizesFor(height).map((size) => `${size.name} ${size.height}`)

test('an image gets the sizes below its own height and one of its own height', () => {
  assert.deepEqual(heights(1000), ['preview_xxs 375', 'preview_xs 768', 'preview_s 1000'])
  assert.deepEqual(heights(1543), ['preview_xxs 375', 'preview_xs 768', 'preview_s 1080', 'preview_m 1543'])
})

test('an image as high as a size gets that size once', () => {
  assert.deepEqual(heights(768), ['preview_xxs 375', 'preview_xs 768'])
  assert.deepEqual(heights(2880).at(-1), 'preview_xl 2880')
  assert.equal(heights(2880).length, 6)
})

test('an image smaller than the smallest size gets one size, its own', () => {
  assert.deepEqual(heights(120), ['preview_xxs 120'])
  assert.deepEqual(heights(1), ['preview_xxs 1'])
})

test('an image higher than the largest size ends with the largest size', () => {
  assert.deepEqual(heights(4912), [
    'preview_xxs 375',
    'preview_xs 768',
    'preview_s 1080',
    'preview_m 1600',
    'preview_l 2160',
    'preview_xl 2880',
  ])
})

/** EXIF data with the camera settings in a list of their own, as cameras write it */
function exif({ littleEndian, date, header = true }) {
  const tiff = Buffer.alloc(100)
  const uint16 = (value, offset) => (littleEndian ? tiff.writeUInt16LE(value, offset) : tiff.writeUInt16BE(value, offset))
  const uint32 = (value, offset) => (littleEndian ? tiff.writeUInt32LE(value, offset) : tiff.writeUInt32BE(value, offset))
  const entry = (offset, tag, type, count, value) => {
    uint16(tag, offset)
    uint16(type, offset + 2)
    uint32(count, offset + 4)
    uint32(value, offset + 8)
  }
  tiff.write(littleEndian ? 'II' : 'MM', 0, 'latin1')
  uint16(42, 2)
  uint32(8, 4) // the first list starts at 8
  uint16(2, 8) // and has two entries
  entry(10, 0x0112, 3, 1, 1) // orientation
  entry(22, 0x8769, 4, 1, 40) // the camera settings start at 40
  uint16(1, 40)
  entry(42, date ? 0x9003 : 0x829a, 2, 20, 60) // the date, or else the exposure time, is at 60
  tiff.write(`${date ?? ''}\0`, 60, 'latin1')
  return header ? Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]) : tiff
}

test('date of an image is read from EXIF data in both byte orders, with and without the header', () => {
  const date = '2015:07:02 19:52:01'
  assert.equal(dateTimeOriginal(exif({ littleEndian: true, date })), date)
  assert.equal(dateTimeOriginal(exif({ littleEndian: false, date })), date)
  assert.equal(dateTimeOriginal(exif({ littleEndian: true, date, header: false })), date)
})

test('an image without a date, without EXIF data or with damaged EXIF data has no date', () => {
  assert.equal(dateTimeOriginal(exif({ littleEndian: true })), undefined)
  assert.equal(dateTimeOriginal(undefined), undefined)
  assert.equal(dateTimeOriginal(Buffer.alloc(0)), undefined)
  assert.equal(dateTimeOriginal(Buffer.from('Exif\0\0II*\0\xff\xff\xff\xff', 'latin1')), undefined)
  assert.equal(dateTimeOriginal(exif({ littleEndian: true, date: '2015:07:02 19:52:01' }).subarray(0, 50)), undefined)
})

test('hue of a color is its place on the color wheel', () => {
  assert.equal(hue(rgb('#ff0000')), 0)
  assert.equal(hue(rgb('#00ff00')), 1 / 3)
  assert.equal(hue(rgb('#0000ff')), 2 / 3)
  assert.equal(hue(rgb('#ff00ff')), 5 / 6)
  assert.equal(hue(rgb('#808080')), 0)
})

const names = (images) => images.map(({ name }) => name)

test('sorting by color keeps every image, also the ones between purple and red', () => {
  const images = [
    { name: 'pink', dominantColor: '#ff0080' }, // hue 0.92, beyond the last of the eight steps of the old script
    { name: 'grey', dominantColor: '#808080' },
    { name: 'green', dominantColor: '#00c000' },
    { name: 'dark green', dominantColor: '#004000' },
    { name: 'blue', dominantColor: '#0000ff' },
    { name: 'none' },
  ]
  // green is the third step: steps with an odd number go from dark to bright
  assert.deepEqual(names(sortImages(images, 'color')), ['grey', 'none', 'dark green', 'green', 'blue', 'pink'])
})

test('sorting by date puts images without a date last and keeps the order of the names among equals', () => {
  const images = [
    { name: 'd', date: '2020:01:01 10:00:00' },
    { name: 'c' },
    { name: 'b', date: '2019:12:31 23:59:59' },
    { name: 'a' },
    { name: 'e', date: '2020:01:01 10:00:00' },
  ]
  assert.deepEqual(names(sortImages(images, 'date')), ['b', 'd', 'e', 'a', 'c'])
  assert.deepEqual(names(sortImages(images, 'name')), ['a', 'b', 'c', 'd', 'e'])
})

test('sorting flags keep their precedence: date, then name, then color', () => {
  assert.equal(parseOptions(['x']).sorting, 'name')
  assert.equal(parseOptions(['x', '-c']).sorting, 'color')
  assert.equal(parseOptions(['x', '-c', '-n']).sorting, 'name')
  assert.equal(parseOptions(['x', '-cnd']).sorting, 'date')
})
