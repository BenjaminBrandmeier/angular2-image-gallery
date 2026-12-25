// What becomes of the images: sizes, formats, orientation, metadata, and the files that cannot be converted.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import sharp from 'sharp'
import { convert, filesIn, formatOf, image, pixel, readMetadata, redLeftBlueRight, tempDir } from './helpers.mjs'

/** converts the folder `photos` of `dir` into its folder `out` */
const convertPhotos = (dir, ...args) => convert(dir, 'photos', '--outputDir', 'out', ...args)
const metadataOf = (dir, name) => readMetadata(path.join(dir, 'out')).find((entry) => entry.name === name)
const sizeOf = (dir, file) => fs.statSync(path.join(dir, 'out', file)).size

test('large image gets all six sizes and no copy of the original', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/large.jpg'), 4500, 3000)
  assert.equal((await convertPhotos(dir)).code, 0)

  const { resolutions } = metadataOf(dir, 'large.jpg')
  assert.deepEqual(
    Object.entries(resolutions).map(([name, { width, height }]) => [name, width, height]),
    [
      ['preview_xxs', 563, 375],
      ['preview_xs', 1152, 768],
      ['preview_s', 1620, 1080],
      ['preview_m', 2400, 1600],
      ['preview_l', 3240, 2160],
      ['preview_xl', 4320, 2880],
    ]
  )
  for (const [name, { path: file, width, height }] of Object.entries(resolutions)) {
    assert.equal(file, `assets/img/gallery/${name}/large.avif`)
    const written = await sharp(path.join(dir, 'out', name, 'large.avif')).metadata()
    assert.deepEqual([written.width, written.height], [width, height], `${name} has the size data.json says`)
  }
  assert.deepEqual(filesIn(path.join(dir, 'out')).length, 7, 'six images and data.json')
})

test('images are not enlarged: sizes above the image are left out, the last one has the size of the image', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/medium.png'), 1500, 1000)
  await image(path.join(dir, 'photos/exact.png'), 400, 768)
  assert.equal((await convertPhotos(dir)).code, 0)

  assert.deepEqual(metadataOf(dir, 'medium.png').resolutions, {
    preview_xxs: { path: 'assets/img/gallery/preview_xxs/medium.avif', width: 563, height: 375 },
    preview_xs: { path: 'assets/img/gallery/preview_xs/medium.avif', width: 1152, height: 768 },
    preview_s: { path: 'assets/img/gallery/preview_s/medium.avif', width: 1500, height: 1000 },
  })
  assert.deepEqual(Object.keys(metadataOf(dir, 'exact.png').resolutions), ['preview_xxs', 'preview_xs'])
  assert.deepEqual(metadataOf(dir, 'exact.png').resolutions.preview_xs, {
    path: 'assets/img/gallery/preview_xs/exact.avif',
    width: 400,
    height: 768,
  })
  assert.ok(!fs.existsSync(path.join(dir, 'out/preview_m')), 'no folder for a size that no image has')
})

test('image smaller than the smallest size is kept at its own size', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/tiny.png'), 120, 80)
  await image(path.join(dir, 'photos/dot.png'), 1, 1)
  assert.equal((await convertPhotos(dir)).code, 0)

  assert.deepEqual(metadataOf(dir, 'tiny.png').resolutions, {
    preview_xxs: { path: 'assets/img/gallery/preview_xxs/tiny.avif', width: 120, height: 80 },
  })
  const written = await sharp(path.join(dir, 'out/preview_xxs/tiny.avif')).metadata()
  assert.deepEqual([written.width, written.height], [120, 80])
  assert.deepEqual(Object.keys(metadataOf(dir, 'dot.png').resolutions), ['preview_xxs'])
})

test('image rotated by its EXIF orientation is turned upright, in every size', async (t) => {
  const dir = tempDir(t)
  // stored 900 x 600 with "rotate 90° clockwise to show": upright it is 600 x 900 with red at the top
  await redLeftBlueRight(path.join(dir, 'photos/rotated.jpg'), 900, 600, 6)
  // stored upside down
  await redLeftBlueRight(path.join(dir, 'photos/flipped.jpg'), 900, 600, 3)
  assert.equal((await convertPhotos(dir, '--keep-originals')).code, 0)

  const { resolutions } = metadataOf(dir, 'rotated.jpg')
  assert.deepEqual(
    Object.entries(resolutions).map(([name, { width, height }]) => [name, width, height]),
    [
      ['preview_xxs', 250, 375],
      ['preview_xs', 512, 768],
      ['preview_s', 600, 900],
      ['raw', 600, 900], // the original is untouched, but a browser shows it upright
    ]
  )
  for (const name of ['preview_xxs', 'preview_xs', 'preview_s']) {
    const file = path.join(dir, 'out', name, 'rotated.avif')
    const { width, height, orientation } = await sharp(file).metadata()
    assert.deepEqual([width, height], [resolutions[name].width, resolutions[name].height])
    assert.equal(orientation, undefined, 'the orientation is in the pixels, not in the metadata')
    const [top, bottom] = [await pixel(file, width / 2, 20), await pixel(file, width / 2, height - 20)]
    assert.ok(top[0] > 200 && top[2] < 50, `${name}: red at the top, got ${top}`)
    assert.ok(bottom[2] > 200 && bottom[0] < 50, `${name}: blue at the bottom, got ${bottom}`)
  }

  const flipped = path.join(dir, 'out/preview_xxs/flipped.avif')
  assert.deepEqual(metadataOf(dir, 'flipped.jpg').resolutions.preview_xxs, {
    path: 'assets/img/gallery/preview_xxs/flipped.avif',
    width: 563,
    height: 375,
  })
  const [left, right] = [await pixel(flipped, 20, 100), await pixel(flipped, 540, 100)]
  assert.ok(left[2] > 200 && right[0] > 200, `blue on the left and red on the right, got ${left} and ${right}`)
})

// A photo as a phone takes it: where and when it was taken, by whom, in EXIF and XMP, with a color profile.
const secrets = ['Secret Street 12', 'Jane Doe', '51/1 30/1 3230/100', 'secret-xmp-marker']
const taken = '2021:08:15 14:30:00'
const phonePhoto = (file) =>
  sharp({ create: { width: 1200, height: 900, channels: 3, background: '#508c3c' } })
    .withExif({
      IFD0: { ImageDescription: secrets[0], Artist: secrets[1], Make: 'Phone Maker' },
      IFD2: { DateTimeOriginal: taken },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: secrets[2], GPSLongitudeRef: 'W', GPSLongitude: '0/1 7/1 4366/100' },
    })
    .withXmp(
      `<?xml version="1.0"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
        `<rdf:Description rdf:about="" xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="51,30.5N" exif:UserComment="${secrets[3]}"/>` +
        `</rdf:RDF></x:xmpmeta>`
    )
    .withIccProfile('p3')
    .toFile(file)

/** position of the GPS data in EXIF data, if it has any: the entry 0x8825 of its first list */
function gpsPointer(exif) {
  const tiff = exif.subarray(6)
  const littleEndian = tiff.toString('latin1', 0, 2) === 'II'
  const uint16 = (offset) => (littleEndian ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset))
  const uint32 = (offset) => (littleEndian ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset))
  const first = uint32(4)
  for (let i = 0; i < uint16(first); i++) {
    if (uint16(first + 2 + i * 12) === 0x8825) {
      return uint32(first + 2 + i * 12 + 8)
    }
  }
  return undefined
}

for (const format of ['avif', 'webp', 'jpeg']) {
  test(`GPS position and all other metadata of a photo do not end up in the ${format} files`, async (t) => {
    const dir = tempDir(t)
    fs.mkdirSync(path.join(dir, 'photos'))
    await phonePhoto(path.join(dir, 'photos/phone.jpg'))

    // the test image really has what must not get out
    const original = fs.readFileSync(path.join(dir, 'photos/phone.jpg'))
    const before = await sharp(original).metadata()
    assert.ok(gpsPointer(before.exif) > 0, 'the photo has a GPS position')
    assert.ok(before.xmp && before.icc, 'the photo has XMP data and a color profile')
    for (const secret of secrets.filter((secret) => !secret.includes('/'))) {
      assert.ok(original.includes(secret), `the photo contains "${secret}"`)
    }

    assert.equal((await convertPhotos(dir, '--format', format)).code, 0)
    const files = filesIn(path.join(dir, 'out'))
    assert.equal(files.length, 4, 'three sizes and data.json')
    for (const file of files) {
      const content = fs.readFileSync(path.join(dir, 'out', file))
      for (const secret of [...secrets, 'Phone Maker', 'Exif', 'xmpmeta']) {
        assert.ok(!content.includes(secret), `${file} does not contain "${secret}"`)
      }
      if (file !== 'data.json') {
        const { exif, xmp, iptc, icc, comments, orientation } = await sharp(content).metadata()
        assert.deepEqual([exif, xmp, iptc, icc, comments, orientation].filter(Boolean), [], `${file} has no metadata`)
      }
    }
    // the date stays, as text in data.json: -d sorts by it
    assert.equal(metadataOf(dir, 'phone.jpg').date, taken)

    // Without its color profile the image still has its colors: they were converted to sRGB, which is what a
    // browser assumes for an image without a profile. The photo is stored in Display P3, where the numbers differ.
    const stored = await sharp(original).keepIccProfile().raw().toBuffer()
    assert.ok(Math.abs(stored[0] - 0x50) > 8, `the photo is stored in another color space, red is ${stored[0]}`)
    const largest = files.find((file) => file.startsWith('preview_s/'))
    const shown = await pixel(path.join(dir, 'out', largest), 600, 450)
    for (const [channel, expected] of [0x50, 0x8c, 0x3c].entries()) {
      assert.ok(Math.abs(shown[channel] - expected) <= 4, `the image is still #508c3c, got ${shown}`)
    }
  })
}

test('--keep-originals copies the original as it is, including its metadata', async (t) => {
  const dir = tempDir(t)
  fs.mkdirSync(path.join(dir, 'photos'))
  await phonePhoto(path.join(dir, 'photos/phone.jpg'))
  assert.equal((await convertPhotos(dir, '--keep-originals')).code, 0)

  const original = fs.readFileSync(path.join(dir, 'photos/phone.jpg'))
  assert.ok(fs.readFileSync(path.join(dir, 'out/raw/phone.jpg')).equals(original), 'the copy is the original, byte by byte')
  assert.ok(gpsPointer((await sharp(path.join(dir, 'out/raw/phone.jpg')).metadata()).exif) > 0, 'with its GPS position')
  const { resolutions } = metadataOf(dir, 'phone.jpg')
  assert.deepEqual(Object.keys(resolutions), ['preview_xxs', 'preview_xs', 'preview_s', 'raw'])
  assert.deepEqual(resolutions.raw, { path: 'assets/img/gallery/raw/phone.jpg', width: 1200, height: 900 })
  // and only the copy: the sizes are as clean as without the flag
  assert.ok(!fs.readFileSync(path.join(dir, 'out/preview_s/phone.avif')).includes(secrets[0]))
})

test('originals are not copied without --keep-originals', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/a.jpg'), 600, 400)
  assert.equal((await convertPhotos(dir)).code, 0)
  assert.ok(!fs.existsSync(path.join(dir, 'out/raw')))
  assert.ok(!('raw' in metadataOf(dir, 'a.jpg').resolutions))
})

test('--keep-originals leaves out originals that browsers cannot show, and says so', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/scan.tiff'), 600, 400)
  await image(path.join(dir, 'photos/shot.webp'), 600, 400)
  const { code, output } = await convertPhotos(dir, '--keep-originals')
  assert.equal(code, 0)
  assert.deepEqual(Object.keys(metadataOf(dir, 'scan.tiff').resolutions), ['preview_xxs', 'preview_xs'])
  assert.deepEqual(Object.keys(metadataOf(dir, 'shot.webp').resolutions), ['preview_xxs', 'preview_xs', 'raw'])
  assert.deepEqual(filesIn(path.join(dir, 'out/raw')), ['shot.webp'])
  assert.match(output, /cannot show.*scan\.tiff/)
})

test('AVIF is the default format', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/a.jpg'), 600, 400)
  assert.equal((await convertPhotos(dir)).code, 0)
  assert.equal(await formatOf(path.join(dir, 'out/preview_xxs/a.avif')), 'avif')
})

for (const [value, format, extension] of [
  ['avif', 'avif', 'avif'],
  ['webp', 'webp', 'webp'],
  ['jpeg', 'jpeg', 'jpg'],
  ['jpg', 'jpeg', 'jpg'],
  ['WebP', 'webp', 'webp'],
]) {
  test(`--format ${value} writes ${format} files ending in .${extension}`, async (t) => {
    const dir = tempDir(t)
    // every kind of file the script reads
    for (const name of ['a.jpg', 'b.jpeg', 'c.png', 'd.webp', 'e.avif', 'f.tif', 'g.tiff', 'h.gif', 'i.JPG']) {
      await image(path.join(dir, 'photos', name), 600, 400)
    }
    const { code, errors } = await convertPhotos(dir, '--format', value)
    assert.equal(code, 0, errors)
    const metadata = readMetadata(path.join(dir, 'out'))
    assert.deepEqual(
      metadata.map(({ name }) => name),
      ['a.jpg', 'b.jpeg', 'c.png', 'd.webp', 'e.avif', 'f.tif', 'g.tiff', 'h.gif', 'i.JPG']
    )
    for (const { name, resolutions } of metadata) {
      for (const [size, { path: file }] of Object.entries(resolutions)) {
        assert.equal(file, `assets/img/gallery/${size}/${name[0]}.${extension}`)
        assert.equal(await formatOf(path.join(dir, 'out', size, `${name[0]}.${extension}`)), format)
      }
    }
  })
}

test('--quality changes the size of the files, in every format', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/a.png'), 600, 400, { detail: true })
  for (const [format, extension] of [
    ['avif', 'avif'],
    ['webp', 'webp'],
    ['jpeg', 'jpg'],
  ]) {
    const sizes = []
    for (const quality of ['20', undefined, '95']) {
      const { code } = await convertPhotos(dir, '--format', format, ...(quality ? ['--quality', quality] : []))
      assert.equal(code, 0)
      sizes.push(sizeOf(dir, `preview_xxs/a.${extension}`))
    }
    const [low, standard, high] = sizes
    assert.ok(low < standard && standard < high, `${format}: ${low} < ${standard} < ${high}`)
  }
})

test('transparent image keeps its transparency, JPEG gets a white background', async (t) => {
  const dir = tempDir(t)
  fs.mkdirSync(path.join(dir, 'photos'))
  await sharp({ create: { width: 60, height: 40, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0 } } }).toFile(
    path.join(dir, 'photos/clear.png')
  )
  assert.equal((await convertPhotos(dir)).code, 0)
  assert.equal((await sharp(path.join(dir, 'out/preview_xxs/clear.avif')).metadata()).hasAlpha, true)
  assert.equal(metadataOf(dir, 'clear.png').dominantColor, '#ffffff')

  assert.equal((await convertPhotos(dir, '--format=jpeg')).code, 0)
  assert.deepEqual(await pixel(path.join(dir, 'out/preview_xxs/clear.jpg'), 30, 20), [255, 255, 255])
})

test('dominant color is the average color of the image', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/green.png'), 300, 200, { color: '#3cb44b' })
  await redLeftBlueRight(path.join(dir, 'photos/halves.png'), 300, 200, 1)
  fs.mkdirSync(path.join(dir, 'photos'), { recursive: true })
  await sharp({ create: { width: 30, height: 20, channels: 3, background: '#808080' } })
    .toColourspace('b-w')
    .toFile(path.join(dir, 'photos/grey.png'))
  assert.equal((await convertPhotos(dir)).code, 0)
  assert.equal(metadataOf(dir, 'green.png').dominantColor, '#3cb44b')
  assert.match(metadataOf(dir, 'halves.png').dominantColor, /^#(7f|80)00(7f|80)$/)
  assert.equal(metadataOf(dir, 'grey.png').dominantColor, '#808080')
})

test('files that are not supported are skipped and listed, the rest is converted and the script succeeds', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/good.jpg'), 600, 400)
  // a camera raw file is a TIFF file with a small preview in front, sharp alone would convert that preview
  await image(path.join(dir, 'photos/camera.tiff'), 160, 120)
  fs.renameSync(path.join(dir, 'photos/camera.tiff'), path.join(dir, 'photos/camera.NEF'))
  for (const name of ['camera.cr2', 'phone.HEIC', 'document.pdf', 'layers.psd', 'drawing.svg', 'notes.txt', 'noextension']) {
    fs.writeFileSync(path.join(dir, 'photos', name), 'not an image the script reads')
  }
  // neither images nor worth a word
  for (const name of ['.gitkeep', '.DS_Store', 'Thumbs.db', 'desktop.ini']) {
    fs.writeFileSync(path.join(dir, 'photos', name), '')
  }
  await image(path.join(dir, 'photos/subfolder/inside.jpg'), 600, 400)

  const { code, output, errors } = await convertPhotos(dir)
  assert.equal(code, 0)
  assert.equal(errors, '')
  assert.deepEqual(
    readMetadata(path.join(dir, 'out')).map(({ name }) => name),
    ['good.jpg']
  )
  assert.deepEqual(filesIn(path.join(dir, 'out')), ['data.json', 'preview_xxs/good.avif', 'preview_xs/good.avif'].sort())

  const listed = output.slice(output.indexOf('Skipped'))
  for (const name of ['camera.NEF', 'camera.cr2', 'phone.HEIC', 'document.pdf', 'layers.psd', 'drawing.svg', 'notes.txt', 'noextension']) {
    assert.ok(listed.includes(name), `${name} is listed`)
  }
  assert.match(listed, /camera\.NEF: camera raw file/)
  assert.match(listed, /phone\.HEIC: HEIC file/)
  for (const name of ['.gitkeep', '.DS_Store', 'Thumbs.db', 'desktop.ini', 'subfolder', 'inside.jpg']) {
    assert.ok(!output.includes(name), `${name} is not mentioned`)
  }
})

test('broken images are listed as failed, the rest is converted and the script fails', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/good.jpg'), 600, 400)
  await image(path.join(dir, 'photos/cut.jpg'), 600, 400, { detail: true })
  const complete = fs.readFileSync(path.join(dir, 'photos/cut.jpg'))
  fs.writeFileSync(path.join(dir, 'photos/cut.jpg'), complete.subarray(0, complete.length / 2))
  fs.writeFileSync(path.join(dir, 'photos/text.jpg'), 'this is not a JPEG file')
  fs.writeFileSync(path.join(dir, 'photos/empty.png'), '')

  const { code, output, errors } = await convertPhotos(dir)
  assert.equal(code, 1)
  assert.match(errors, /Failed:/)
  for (const name of ['cut.jpg', 'text.jpg', 'empty.png']) {
    assert.match(errors, new RegExp(`${name}: \\S+`), `${name} is listed with a reason`)
  }
  assert.ok(!errors.includes('good.jpg'))
  assert.deepEqual(
    readMetadata(path.join(dir, 'out')).map(({ name }) => name),
    ['good.jpg']
  )
  assert.deepEqual(
    filesIn(path.join(dir, 'out')),
    ['data.json', 'preview_xs/good.avif', 'preview_xxs/good.avif'],
    'nothing is left of the broken ones'
  )
  assert.match(output, /1 image in 2 files/)
})

test('a folder in which nothing can be converted fails and leaves an existing data.json alone', async (t) => {
  const dir = tempDir(t)
  fs.mkdirSync(path.join(dir, 'out'))
  fs.writeFileSync(path.join(dir, 'out/data.json'), '[]')

  fs.mkdirSync(path.join(dir, 'photos'))
  const empty = await convertPhotos(dir)
  assert.equal(empty.code, 1)
  assert.match(empty.errors, /No images found/)

  fs.writeFileSync(path.join(dir, 'photos/camera.cr2'), 'raw')
  const unsupported = await convertPhotos(dir)
  assert.equal(unsupported.code, 1)
  assert.match(unsupported.errors, /No images found[\s\S]*camera\.cr2: camera raw file/)

  fs.writeFileSync(path.join(dir, 'photos/broken.jpg'), 'broken')
  const broken = await convertPhotos(dir)
  assert.equal(broken.code, 1)
  assert.match(broken.errors, /broken\.jpg[\s\S]*was not written/)

  assert.equal(fs.readFileSync(path.join(dir, 'out/data.json'), 'utf8'), '[]')
})

test('images with the same name and different extensions do not overwrite each other', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/same.jpg'), 300, 200, { color: '#ff0000' })
  await image(path.join(dir, 'photos/same.png'), 300, 200, { color: '#0000ff' })
  await image(path.join(dir, 'photos/Same.webp'), 300, 200, { color: '#00ff00' })
  await image(path.join(dir, 'photos/other.jpg'), 300, 200)
  assert.equal((await convertPhotos(dir)).code, 0)

  assert.deepEqual(filesIn(path.join(dir, 'out/preview_xxs')), ['Same.webp.avif', 'other.avif', 'same.jpg.avif', 'same.png.avif'])
  assert.equal(metadataOf(dir, 'same.jpg').resolutions.preview_xxs.path, 'assets/img/gallery/preview_xxs/same.jpg.avif')
  const [red, blue] = [
    await pixel(path.join(dir, 'out/preview_xxs/same.jpg.avif'), 9, 9),
    await pixel(path.join(dir, 'out/preview_xxs/same.png.avif'), 9, 9),
  ]
  assert.ok(red[0] > 200 && blue[2] > 200, `each file shows its own image, got ${red} and ${blue}`)
})

test('file names with blanks and special characters are kept', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/my holiday (1) äö.jpg'), 300, 200)
  assert.equal((await convertPhotos(dir)).code, 0)
  assert.equal(
    metadataOf(dir, 'my holiday (1) äö.jpg').resolutions.preview_xxs.path,
    'assets/img/gallery/preview_xxs/my holiday (1) äö.avif'
  )
  assert.ok(fs.existsSync(path.join(dir, 'out/preview_xxs/my holiday (1) äö.avif')))
})
