// How the script is called: its arguments, its exit code, and the file that npx and node start.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { app, convert, filesIn, image, tempDir } from './helpers.mjs'

const script = path.join(import.meta.dirname, '../build/convert.js')

test('--help and -h show the usage with every option and succeed', async (t) => {
  for (const flag of ['--help', '-h']) {
    const { code, output, errors } = await convert(tempDir(t), flag)
    assert.equal(code, 0)
    assert.equal(errors, '')
    for (const option of ['-n', '-d', '-c', '--gName', '--format', '--quality', '--keep-originals', '--outputDir', '--remoteBaseUrl']) {
      assert.ok(output.includes(option), `${option} is explained`)
    }
    assert.match(output, /^Usage: npx angular2-image-gallery <path\/to\/your\/images>/)
  }
})

for (const [title, args, message] of [
  ['no path', [], /No path specified/],
  ['two paths', ['photos', 'more'], /More than one path specified: photos, more/],
  ['an unknown option', ['photos', '--keep-original'], /Unknown option '--keep-original'/],
  ['an option without its value', ['photos', '--format'], /--format/],
  ['an unknown format', ['photos', '--format', 'png'], /Unknown format 'png'/],
  ['a quality that is too low', ['photos', '--quality', '0'], /Invalid quality '0'/],
  ['a quality that is too high', ['photos', '--quality', '101'], /Invalid quality '101'/],
  ['a quality that is not a whole number', ['photos', '--quality', '80.5'], /Invalid quality '80\.5'/],
  ['a quality that is not a number', ['photos', '--quality', 'high'], /Invalid quality 'high'/],
]) {
  test(`${title} is an error that shows the usage, and nothing is written`, async (t) => {
    const dir = app(t, 'public')
    await image(path.join(dir, 'photos/a.jpg'), 60, 40)
    const { code, output, errors } = await convert(dir, ...args)
    assert.equal(code, 1)
    assert.match(errors, message)
    assert.match(errors, /Usage: npx angular2-image-gallery/)
    assert.equal(output, '')
    assert.deepEqual(filesIn(path.join(dir, 'public')), [])
  })
}

test('a path that is not a folder is an error', async (t) => {
  const dir = app(t, 'public')
  await image(path.join(dir, 'photos/a.jpg'), 60, 40)
  for (const source of ['nowhere', 'photos/a.jpg']) {
    const { code, errors } = await convert(dir, source)
    assert.equal(code, 1)
    assert.ok(errors.includes(`${path.join(dir, source)} is not a folder`))
  }
  assert.deepEqual(filesIn(path.join(dir, 'public')), [])
})

test('the path may come before, between or after the options, relative or absolute', async (t) => {
  const dir = app(t, 'public')
  await image(path.join(dir, 'photos/a.jpg'), 60, 40)
  for (const args of [
    ['photos', '-d', '--gName', 'x'],
    ['-d', 'photos', '--gName', 'x'],
    ['-d', '--gName=x', path.join(dir, 'photos')],
    ['-d', '--gName=x', './photos/'],
  ]) {
    fs.rmSync(path.join(dir, 'public/assets'), { recursive: true, force: true })
    assert.equal((await convert(dir, ...args)).code, 0, args.join(' '))
    assert.ok(fs.existsSync(path.join(dir, 'public/assets/img/gallery/x/data.json')), args.join(' '))
  }
})

// From here on the compiled file itself runs, as npx and `node node_modules/angular2-image-gallery/convert.js` start it.

test('convert.js starts with a shebang, without it the command of the package does not run on Linux and macOS', () => {
  assert.match(fs.readFileSync(script, 'utf8'), /^#!\/usr\/bin\/env node\n/)
})

test('convert.js converts the images of the folder it is called in and exits with 0', async (t) => {
  const dir = app(t, 'public')
  await image(path.join(dir, 'photos/a.jpg'), 60, 40)
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, 'photos'], { cwd: dir, encoding: 'utf8' })
  assert.equal(status, 0, stderr)
  assert.equal(stderr, '')
  assert.match(stdout, /Converting 1 image to AVIF/)
  assert.deepEqual(filesIn(path.join(dir, 'public')), ['assets/img/gallery/data.json', 'assets/img/gallery/preview_xxs/a.avif'])
})

test('convert.js exits with 1 and writes to stderr when it is called wrongly or an image fails', async (t) => {
  const dir = app(t, 'public')
  const wrong = spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf8' })
  assert.equal(wrong.status, 1)
  assert.match(wrong.stderr, /No path specified/)
  assert.equal(wrong.stdout, '')

  await image(path.join(dir, 'photos/a.jpg'), 60, 40)
  fs.writeFileSync(path.join(dir, 'photos/broken.jpg'), 'broken')
  const failed = spawnSync(process.execPath, [script, 'photos'], { cwd: dir, encoding: 'utf8' })
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /Failed:\n {2}broken\.jpg: /)
  assert.match(failed.stdout, /1 image in 1 file/)
})

test('convert.js does not wait before or after its work', async (t) => {
  const dir = app(t, 'public')
  await image(path.join(dir, 'photos/a.jpg'), 60, 40)
  const started = Date.now()
  assert.equal(spawnSync(process.execPath, [script, 'photos'], { cwd: dir }).status, 0)
  // the old script slept two seconds per line of output, ten lines even for a single image
  assert.ok(Date.now() - started < 5000, `took ${Date.now() - started} ms`)
})
