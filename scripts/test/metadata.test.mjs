// data.json: what it contains, in which order, and what a new conversion keeps of the one before.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { convert, filesIn, image, readMetadata, tempDir } from './helpers.mjs'

const convertPhotos = (dir, ...args) => convert(dir, 'photos', '--outputDir', 'out', ...args)
const names = (dir) => readMetadata(path.join(dir, 'out')).map(({ name }) => name)
const taken = (date) => ({ exif: { IFD2: { DateTimeOriginal: date } } })

test('data.json describes every image the way the gallery reads it', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/b.jpg'), 600, 400, { color: '#808080', ...taken('2015:07:02 19:52:01') })
  await image(path.join(dir, 'photos/a.png'), 300, 500, { color: '#3cb44b' })
  assert.equal((await convertPhotos(dir)).code, 0)

  assert.deepEqual(readMetadata(path.join(dir, 'out')), [
    {
      name: 'a.png',
      resolutions: {
        preview_xxs: { path: 'assets/img/gallery/preview_xxs/a.avif', width: 225, height: 375 },
        preview_xs: { path: 'assets/img/gallery/preview_xs/a.avif', width: 300, height: 500 },
      },
      dominantColor: '#3cb44b',
    },
    {
      name: 'b.jpg',
      date: '2015:07:02 19:52:01',
      resolutions: {
        preview_xxs: { path: 'assets/img/gallery/preview_xxs/b.avif', width: 563, height: 375 },
        preview_xs: { path: 'assets/img/gallery/preview_xs/b.avif', width: 600, height: 400 },
      },
      dominantColor: '#808080',
    },
  ])
})

test('images are sorted by file name unless a flag says otherwise', async (t) => {
  const dir = tempDir(t)
  // by name: a, b, c, d. By date: c, a, d, and b without a date last. By color: grey, orange, green, blue.
  await image(path.join(dir, 'photos/a.jpg'), 60, 40, { color: '#0000ff', ...taken('2020:06:01 12:00:00') })
  await image(path.join(dir, 'photos/b.jpg'), 60, 40, { color: '#00ff00' })
  await image(path.join(dir, 'photos/c.jpg'), 60, 40, { color: '#808080', ...taken('2019:01:01 08:00:00') })
  await image(path.join(dir, 'photos/d.jpg'), 60, 40, { color: '#ff8000', ...taken('2020:06:01 12:00:01') })

  assert.equal((await convertPhotos(dir)).code, 0)
  assert.deepEqual(names(dir), ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'])
  assert.equal((await convertPhotos(dir, '-n')).code, 0)
  assert.deepEqual(names(dir), ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'])
  assert.equal((await convertPhotos(dir, '-d')).code, 0)
  assert.deepEqual(names(dir), ['c.jpg', 'a.jpg', 'd.jpg', 'b.jpg'])
  assert.equal((await convertPhotos(dir, '-c')).code, 0)
  assert.deepEqual(names(dir), ['c.jpg', 'd.jpg', 'b.jpg', 'a.jpg'])
})

test('alt texts written into data.json by hand survive a new conversion', async (t) => {
  const dir = tempDir(t)
  for (const name of ['a.jpg', 'b.jpg', 'c.jpg']) {
    await image(path.join(dir, 'photos', name), 60, 40)
  }
  assert.equal((await convertPhotos(dir)).code, 0)

  const file = path.join(dir, 'out/data.json')
  const edited = readMetadata(path.join(dir, 'out'))
  edited[0].alt = 'A lighthouse at dusk'
  edited[2].alt = 'Two "quoted" words & an umlaut: ö'
  fs.writeFileSync(file, JSON.stringify(edited))

  // another format, another order, one image gone and one new
  fs.rmSync(path.join(dir, 'photos/c.jpg'))
  await image(path.join(dir, 'photos/0.jpg'), 60, 40)
  await image(path.join(dir, 'photos/c.png'), 60, 40)
  assert.equal((await convertPhotos(dir, '--format=webp')).code, 0)
  assert.deepEqual(
    readMetadata(path.join(dir, 'out')).map(({ name, alt }) => [name, alt]),
    [
      ['0.jpg', undefined],
      ['a.jpg', 'A lighthouse at dusk'],
      ['b.jpg', undefined],
      ['c.png', undefined], // not the image the text was written for
    ]
  )
  assert.ok(!fs.readFileSync(file, 'utf8').includes('"alt": null'), 'images without a text have no alt at all')

  await image(path.join(dir, 'photos/c.jpg'), 60, 40)
  fs.writeFileSync(file, JSON.stringify(edited))
  assert.equal((await convertPhotos(dir)).code, 0)
  assert.equal(readMetadata(path.join(dir, 'out')).find(({ name }) => name === 'c.jpg').alt, 'Two "quoted" words & an umlaut: ö')
})

test('a data.json that cannot be read stops the conversion before anything is written', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/a.jpg'), 60, 40)
  fs.mkdirSync(path.join(dir, 'out'))
  for (const content of ['[{ "name": "a.jpg", "alt": "A lighthouse" },]', '{ "not": "a list" }', '']) {
    fs.writeFileSync(path.join(dir, 'out/data.json'), content)
    const { code, errors } = await convertPhotos(dir)
    assert.equal(code, 1)
    assert.match(errors, /data\.json exists, but/)
    assert.deepEqual(filesIn(path.join(dir, 'out')), ['data.json'])
    assert.equal(fs.readFileSync(path.join(dir, 'out/data.json'), 'utf8'), content)
  }
})

test('data.json of the old script is read for its alt texts', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/a.jpg'), 60, 40)
  fs.mkdirSync(path.join(dir, 'out'))
  // one line, all seven sizes, as the script wrote it up to version 21
  const old = [{ name: 'a.jpg', date: '2015:07:02 19:52:01', alt: 'From before', resolutions: { raw: { path: 'x', width: 1, height: 1 } } }]
  fs.writeFileSync(path.join(dir, 'out/data.json'), JSON.stringify(old))
  assert.equal((await convertPhotos(dir)).code, 0)
  const [entry] = readMetadata(path.join(dir, 'out'))
  assert.equal(entry.alt, 'From before')
  assert.deepEqual(Object.keys(entry.resolutions), ['preview_xxs'])
})

test('files of an earlier conversion are reported and not deleted', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/a.jpg'), 600, 400)
  await image(path.join(dir, 'photos/b.jpg'), 600, 400)
  assert.equal((await convertPhotos(dir, '--format=jpeg', '--keep-originals')).code, 0)
  const before = filesIn(path.join(dir, 'out'))
  assert.equal(before.length, 7)
  fs.mkdirSync(path.join(dir, 'out/elsewhere'))
  fs.writeFileSync(path.join(dir, 'out/elsewhere/keep.txt'), 'not in a folder of the script')

  const first = await convertPhotos(dir)
  assert.equal(first.code, 0)
  assert.match(first.output, /6 files in .* are not part of this gallery/)
  assert.match(first.output, /preview_xxs\/: 2 files/)
  assert.match(first.output, /raw\/: 2 files/)
  assert.match(first.output, /raw\/ has copies of the original files/)
  assert.ok(!first.output.includes('elsewhere'))
  for (const file of [...before, 'elsewhere/keep.txt']) {
    assert.ok(fs.existsSync(path.join(dir, 'out', file)), `${file} is still there`)
  }

  // nothing to report once they are gone
  for (const file of before.filter((file) => file !== 'data.json')) {
    fs.rmSync(path.join(dir, 'out', file))
  }
  const second = await convertPhotos(dir)
  assert.ok(!second.output.includes('not part of this gallery'))
})

test('the output says what was converted, where it went and how long it took', async (t) => {
  const dir = tempDir(t)
  await image(path.join(dir, 'photos/a.jpg'), 600, 400)
  await image(path.join(dir, 'photos/b.jpg'), 60, 40)
  const { code, output, errors } = await convertPhotos(dir, '--format=webp', '--quality=70', '-d')
  assert.equal(code, 0)
  assert.equal(errors, '')
  assert.match(output, /Converting 2 images to WEBP, quality 70/)
  assert.ok(output.includes(path.join(dir, 'photos')))
  assert.ok(output.includes(path.join(dir, 'out')))
  assert.match(output, /\[1\/2\] [ab]\.jpg {2}\d files?, \d+ kB/)
  assert.match(output, /2 images in 3 files, \d+ kB, converted in \d+\.\d s/)
  assert.match(output, /sorted by date/)
})
