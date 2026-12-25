// Proves that the convert script of the packed library runs in a fresh Angular app on this platform. The consumer
// test does the same and more, but only on Linux. This one has no dependencies and runs on Linux, macOS and Windows.
//
//   node consumer-test/cli.mjs [tarball of the library, or the folder it is in] [--angular=22]
//
// Without a tarball it builds and packs the library of the working copy first.
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { images } from './fixtures/images.mjs'
import { solidPng } from './fixtures/png.mjs'

const repo = path.dirname(import.meta.dirname)
const { values: options, positionals } = parseArgs({ options: { angular: { type: 'string', default: '22' } }, allowPositionals: true })

// npm hands its own configuration down to scripts, the generated app must not see any of it
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toLowerCase().startsWith('npm_')))

/** Runs a command the way a user types it: through the shell, which finds npm and npx on every platform. */
function shell(command, cwd) {
  console.log(`\n> ${command}`)
  return execSync(command, {
    cwd,
    env: { ...env, CI: '1', NG_CLI_ANALYTICS: 'false' },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
}

function tarball(dir) {
  const given = positionals[0] && path.resolve(positionals[0])
  if (!given) {
    shell('npm run lib', repo)
    const [{ filename }] = JSON.parse(shell(`npm pack --json --pack-destination "${dir}"`, path.join(repo, 'dist/angular2-image-gallery')))
    return path.join(dir, filename)
  }
  if (!fs.statSync(given).isDirectory()) {
    return given
  }
  const packed = fs.readdirSync(given).filter((name) => name.endsWith('.tgz'))
  assert.equal(packed.length, 1, `${given} has to contain exactly one tarball, found: ${packed.join(', ') || 'none'}`)
  return path.join(given, packed[0])
}

/** how a file of each format starts */
const signatures = {
  avif: (file) => file.toString('latin1', 4, 12) === 'ftypavif',
  webp: (file) => file.toString('latin1', 0, 4) === 'RIFF' && file.toString('latin1', 8, 12) === 'WEBP',
  jpg: (file) => file.readUInt16BE(0) === 0xffd8,
  png: (file) => file.toString('latin1', 1, 4) === 'PNG',
}

/** Checks a gallery the script wrote: data.json lists the three test images in the expected sizes, and the files are what their names say. */
function expectGallery(web, name, extension, { originals = false } = {}) {
  const folder = `assets/img/gallery/${name && `${name}/`}`
  const text = fs.readFileSync(path.join(web, folder, 'data.json'), 'utf8')
  assert.ok(!text.includes('\\'), `${folder}data.json has no backslash`)
  const metadata = JSON.parse(text)
  assert.deepEqual(
    metadata.map(({ name }) => name),
    ['image01.png', 'image02.png', 'image03.png']
  )
  const raw = (width, height) => (originals ? [`raw ${width}x${height} png`] : [])
  assert.deepEqual(
    metadata.map(({ resolutions }) =>
      Object.entries(resolutions).map(([size, { path: file, width, height }]) => `${size} ${width}x${height} ${file.split('.').pop()}`)
    ),
    [
      [
        ...[
          'preview_xxs 563x375',
          'preview_xs 1152x768',
          'preview_s 1620x1080',
          'preview_m 2400x1600',
          'preview_l 3240x2160',
          'preview_xl 4320x2880',
        ].map((size) => `${size} ${extension}`),
        ...raw(4500, 3000),
      ],
      [`preview_xxs 250x375 ${extension}`, ...raw(250, 375)],
      [`preview_xxs 120x120 ${extension}`, ...raw(120, 120)],
    ]
  )
  for (const [index, { resolutions }] of metadata.entries()) {
    for (const [size, { path: file }] of Object.entries(resolutions)) {
      assert.ok(file.startsWith(`${folder}${size}/image0${index + 1}.`), file)
      assert.ok(signatures[file.split('.').pop()](fs.readFileSync(path.join(web, file))), `${file} is what its name says`)
    }
  }
  assert.equal(fs.existsSync(path.join(web, folder, 'raw')), originals, `${folder}raw`)
  console.log(
    `ok: ${folder}data.json and the ${metadata.reduce((sum, { resolutions }) => sum + Object.keys(resolutions).length, 0)} files it lists`
  )
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'angular2-image-gallery-cli-')) // outside of the repo, its node_modules must stay out of reach
console.log(`${process.platform} ${process.arch}, Node ${process.version}, in ${dir}`)
const library = tarball(dir)

shell(`npx --yes @angular/cli@${options.angular} new app --defaults --skip-git --skip-tests --skip-install`, dir)
const app = path.join(dir, 'app')
shell(`npm install --no-audit --no-fund "${library}"`, app)

// a large original, one that is exactly as large as the smallest size and one that is smaller than that
const photos = path.join(app, 'photos')
fs.mkdirSync(photos)
fs.copyFileSync(path.join(repo, 'consumer-test/fixtures/gallery/raw/image01.png'), path.join(photos, 'image01.png'))
fs.copyFileSync(path.join(repo, 'consumer-test/fixtures/gallery/preview_xxs/image02.png'), path.join(photos, 'image02.png'))
fs.writeFileSync(path.join(photos, 'image03.png'), solidPng(120, 120, images[2].color))
fs.writeFileSync(path.join(photos, 'notes.txt'), 'not an image')

const web = path.join(app, 'public')
const output = shell('npx angular2-image-gallery photos', app)
console.log(output)
assert.ok(output.includes(path.join('app', 'public', 'assets', 'img', 'gallery')), 'the script names the folder it wrote to')
assert.match(output, /Skipped, not supported:\s+notes\.txt/)
expectGallery(web, '', 'avif')

console.log(shell('npx angular2-image-gallery ./photos/ --gName=second --format webp --quality 70 --keep-originals -d', app))
expectGallery(web, 'second', 'webp', { originals: true })

// how the script was called up to version 21
console.log(shell(`node node_modules/angular2-image-gallery/convert.js "${photos}" --gName legacy --format=jpeg -n`, app))
expectGallery(web, 'legacy', 'jpg')

assert.ok(!fs.existsSync(path.join(app, 'src', 'assets')), 'nothing was written to src/assets')
// on Windows a folder may stay locked for a moment after the commands that worked in it
fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
console.log('\nThe convert script works on this platform.')
