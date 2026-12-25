// Where the images go: the folder of the app that is served as assets/img/gallery, unless --outputDir names another.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { app, convert, filesIn, image, readMetadata, tempDir } from './helpers.mjs'

const photo = (dir) => image(path.join(dir, 'photos/a.png'), 30, 20)

test('images go to public/ in an app that serves public/', async (t) => {
  const dir = app(t, 'public')
  await photo(dir)
  const { code, output } = await convert(dir, 'photos')
  assert.equal(code, 0)
  assert.deepEqual(filesIn(path.join(dir, 'public')), ['assets/img/gallery/data.json', 'assets/img/gallery/preview_xxs/a.avif'])
  assert.ok(!fs.existsSync(path.join(dir, 'src')))
  assert.ok(output.includes(path.join(dir, 'public/assets/img/gallery')), 'tells where the images went')
})

test('images go to src/assets/ in an app that serves src/assets/', async (t) => {
  const dir = app(t, 'src/assets')
  await photo(dir)
  assert.equal((await convert(dir, 'photos')).code, 0)
  assert.deepEqual(filesIn(path.join(dir, 'src')), ['assets/img/gallery/data.json', 'assets/img/gallery/preview_xxs/a.avif'])
  assert.ok(!fs.existsSync(path.join(dir, 'public')))
})

test('an app that serves both folders gets its images in public/', async (t) => {
  const dir = app(t, 'src/assets', 'public')
  await photo(dir)
  assert.equal((await convert(dir, 'photos')).code, 0)
  assert.ok(fs.existsSync(path.join(dir, 'public/assets/img/gallery/data.json')))
})

test('a gallery that exists in src/assets/ stays there, also if the app serves public/ as well', async (t) => {
  const dir = app(t, 'public', 'src/assets')
  fs.mkdirSync(path.join(dir, 'src/assets/img/gallery'), { recursive: true })
  await photo(dir)
  assert.equal((await convert(dir, 'photos')).code, 0)
  assert.ok(fs.existsSync(path.join(dir, 'src/assets/img/gallery/data.json')))
  assert.deepEqual(filesIn(path.join(dir, 'public')), [])
})

test('the app is found from a folder inside of it', async (t) => {
  const dir = app(t, 'public')
  await image(path.join(dir, 'src/app/photos/a.png'), 30, 20)
  assert.equal((await convert(path.join(dir, 'src/app'), 'photos')).code, 0)
  assert.ok(fs.existsSync(path.join(dir, 'public/assets/img/gallery/data.json')))
})

test('a folder without angular.json counts as the app if it has public/ or src/assets/', async (t) => {
  for (const [folder, other] of [
    ['public', 'src'],
    ['src/assets', 'public'],
  ]) {
    const dir = tempDir(t)
    fs.mkdirSync(path.join(dir, folder), { recursive: true })
    await photo(dir)
    assert.equal((await convert(dir, 'photos')).code, 0)
    assert.ok(fs.existsSync(path.join(dir, folder, folder === 'public' ? 'assets' : '', 'img/gallery/data.json')), folder)
    assert.ok(!fs.existsSync(path.join(dir, other, other === 'src' ? 'assets' : '')), `nothing in ${other}`)
  }
})

test('an angular.json that cannot be read does not stop the script', async (t) => {
  const dir = app(t, 'public')
  fs.writeFileSync(path.join(dir, 'angular.json'), '{ // not JSON')
  await photo(dir)
  assert.equal((await convert(dir, 'photos')).code, 0)
  assert.ok(fs.existsSync(path.join(dir, 'public/assets/img/gallery/data.json')))
})

test('a folder that does not look like an app is an error that names --outputDir, and nothing is written', async (t) => {
  const dir = tempDir(t)
  await photo(dir)
  const { code, errors } = await convert(dir, 'photos')
  assert.equal(code, 1)
  assert.match(errors, /--outputDir/)
  assert.deepEqual(filesIn(dir), ['photos/a.png'])
})

test('--gName puts the gallery into a folder of its own and into the paths', async (t) => {
  const dir = app(t, 'public')
  await photo(dir)
  for (const name of ['holiday', '0', '007']) {
    assert.equal((await convert(dir, 'photos', `--gName=${name}`)).code, 0)
    const [{ resolutions }] = readMetadata(path.join(dir, 'public/assets/img/gallery', name))
    assert.equal(resolutions.preview_xxs.path, `assets/img/gallery/${name}/preview_xxs/a.avif`)
    assert.ok(fs.existsSync(path.join(dir, 'public', resolutions.preview_xxs.path)))
  }
  assert.equal((await convert(dir, '--gName', 'separate', 'photos')).code, 0)
  assert.ok(fs.existsSync(path.join(dir, 'public/assets/img/gallery/separate/data.json')))
  assert.ok(!fs.existsSync(path.join(dir, 'public/assets/img/gallery/data.json')), 'no gallery without a name was written')
})

test('--outputDir replaces the folder as a whole, the name of the gallery is not added', async (t) => {
  const dir = tempDir(t)
  await photo(dir)
  for (const outputDir of ['out', 'out/', path.join(dir, 'out') + path.sep]) {
    fs.rmSync(path.join(dir, 'out'), { recursive: true, force: true })
    assert.equal((await convert(dir, 'photos', '--outputDir', outputDir, '--gName=holiday')).code, 0)
    assert.deepEqual(filesIn(path.join(dir, 'out')), ['data.json', 'preview_xxs/a.avif'])
    // the gallery still loads the images from the folder of its name
    assert.equal(readMetadata(path.join(dir, 'out'))[0].resolutions.preview_xxs.path, 'assets/img/gallery/holiday/preview_xxs/a.avif')
  }
})

test('--outputDir works in an app and leaves its assets alone', async (t) => {
  const dir = app(t, 'public')
  await photo(dir)
  assert.equal((await convert(dir, 'photos', '--outputDir=elsewhere')).code, 0)
  assert.deepEqual(filesIn(path.join(dir, 'public')), [])
  assert.ok(fs.existsSync(path.join(dir, 'elsewhere/data.json')))
})

test('--remoteBaseUrl replaces the start of the paths, with exactly one slash before the size', async (t) => {
  const dir = app(t, 'public')
  await photo(dir)
  for (const url of ['https://example.com/photos', 'https://example.com/photos/', 'https://example.com/photos//']) {
    assert.equal((await convert(dir, 'photos', '--remoteBaseUrl', url)).code, 0)
    const [{ resolutions }] = readMetadata(path.join(dir, 'public/assets/img/gallery'))
    assert.equal(resolutions.preview_xxs.path, 'https://example.com/photos/preview_xxs/a.avif')
  }
  assert.equal((await convert(dir, 'photos', '--remoteBaseUrl=/cdn', '--gName=holiday')).code, 0)
  const [{ resolutions }] = readMetadata(path.join(dir, 'public/assets/img/gallery/holiday'))
  assert.equal(resolutions.preview_xxs.path, '/cdn/preview_xxs/a.avif', 'the name of the gallery is not added to the url')
})

test('paths in data.json never have a backslash', async (t) => {
  const dir = app(t, 'public')
  await photo(dir)
  assert.equal((await convert(dir, path.join(dir, 'photos'), '--gName=holiday', '--keep-originals')).code, 0)
  const text = fs.readFileSync(path.join(dir, 'public/assets/img/gallery/holiday/data.json'), 'utf8')
  assert.ok(!text.includes('\\'))
})
