// Proves that the packed library works in a foreign, freshly generated Angular app.
//
//   npm run test:consumer -- [--angular=22] [--library=<package>] [--dir=<path>] [--unmark] [playwright arguments]
//
//   --angular  version of @angular/cli that generates the apps
//   --library  test a published version instead of the working copy, e.g. angular2-image-gallery@next
//   --dir      run the tests against the apps of an earlier run instead of building new ones
//   --unmark   ignore the known bug markers, to see how those tests really fail
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { images } from './fixtures/images.mjs'
import { solidPng } from './fixtures/png.mjs'

const here = import.meta.dirname
const repo = path.dirname(here)

const { values: options, tokens } = parseArgs({
  options: {
    angular: { type: 'string', default: '22' },
    library: { type: 'string' },
    dir: { type: 'string' },
    unmark: { type: 'boolean', default: false },
  },
  strict: false,
  tokens: true,
})
const own = new Set(
  tokens.filter((t) => t.kind === 'option' && ['angular', 'library', 'dir', 'unmark'].includes(t.name)).map((t) => t.index)
)
const playwrightArgs = process.argv.slice(2).filter((_, index) => !own.has(index))

// npm hands its own configuration down to scripts, the generated apps must not see any of it
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toLowerCase().startsWith('npm_')))

/** never rejects, some of the steps are expected to fail and are checked by a test */
function exec(command, args, cwd) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: { ...env, CI: '1', NG_CLI_ANALYTICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    child.on('error', (error) => resolve({ code: -1, output: String(error) }))
    child.on('close', (code) => resolve({ code, output }))
  })
}

async function must(command, args, cwd) {
  const { code, output } = await exec(command, args, cwd)
  if (code !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed in ${cwd}\n${output}`)
  }
  return output
}

async function packLibrary(dir) {
  await must('npm', ['run', 'lib'], repo)
  const [{ filename }] = JSON.parse(
    await must('npm', ['pack', '--json', '--pack-destination', dir], path.join(repo, 'dist/angular2-image-gallery'))
  )
  return path.join(dir, filename)
}

const generateApp = (dir, name, zoneless, ssr = false) =>
  must(
    'npx',
    // prettier-ignore
    ['--yes', `@angular/cli@${options.angular}`, 'new', name, '--defaults', '--skip-git', '--skip-tests', '--skip-install', `--zoneless=${zoneless}`, `--ssr=${ssr}`],
    dir
  )

const build = (app) => exec('npx', ['ng', 'build', '--configuration', 'development'], app)

// The commands and the templates are taken from the README, so README and tests cannot drift apart.
const readme = fs.readFileSync(path.join(repo, 'README.md'), 'utf8')
const find = (pattern) => readme.match(pattern) ?? fail(`README.md does not contain ${pattern}`)

/**
 * The router of the harness restores scroll positions, as many apps do. Such a router scrolls the page to the top
 * whenever it gets to see a step in the history that does not change the url. It also binds query parameters to
 * inputs, which the recipe of the README for links into the viewer builds on. The rest of the generated config
 * stays, it decides about zone.js.
 */
function configureRouter(app) {
  const file = path.join(app, 'src/app/app.config.ts')
  const config = fs.readFileSync(file, 'utf8')
  const router = 'provideRouter(routes)'
  if (!config.includes(router)) {
    fail(`${file} does not contain ${router}`)
  }
  fs.writeFileSync(
    file,
    "import { withComponentInputBinding, withInMemoryScrolling } from '@angular/router'\n" +
      config.replace(
        router,
        "provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }), withComponentInputBinding())"
      )
  )
}

/** The app the behavior tests run against. It does not install the peer dependencies, npm has to do that. */
async function createHarnessApp(dir, name, library) {
  const app = path.join(dir, name)
  await must('npm', ['install', '--no-audit', '--no-fund', library], app)

  for (const file of ['app.ts', 'app.routes.ts']) {
    fs.copyFileSync(path.join(here, 'harness', file), path.join(app, 'src/app', file))
  }
  fs.cpSync(path.join(here, 'fixtures/gallery'), path.join(app, 'public/assets/img/gallery'), { recursive: true })
  configureRouter(app)

  const { code, output } = await build(app)
  if (code !== 0) {
    throw new Error(`the ${name} app does not build\n${output}`)
  }
}

/**
 * An app with server-side rendering, as `ng new --ssr` generates it. Its pages are the routes of the harness: one is
 * rendered when the app is built, the others by its server for every request.
 */
async function createSsrApp(dir, name, library) {
  const app = path.join(dir, name)
  await must('npm', ['install', '--no-audit', '--no-fund', library], app)

  fs.copyFileSync(path.join(here, 'harness/app.routes.ts'), path.join(app, 'src/app/app.routes.ts'))
  for (const file of ['app.ts', 'app.routes.server.ts']) {
    fs.copyFileSync(path.join(here, 'harness/ssr', file), path.join(app, 'src/app', file))
  }
  fs.cpSync(path.join(here, 'fixtures/gallery'), path.join(app, 'public/assets/img/gallery'), { recursive: true })
  configureRouter(app)

  // renders the page that is rendered at build time, which is where a gallery that needs a browser fails first
  const { code, output } = await build(app)
  if (code !== 0) {
    throw new Error(`the ${name} app does not build\n${output}`)
  }
}

/**
 * The images the app that follows the README converts: a large original, one that is exactly as large as the
 * smallest size and one that is smaller than that.
 */
function writePhotos(dir) {
  fs.mkdirSync(dir)
  fs.copyFileSync(path.join(here, 'fixtures/gallery/raw/image01.png'), path.join(dir, 'image01.png'))
  fs.copyFileSync(path.join(here, 'fixtures/gallery/preview_xxs/image02.png'), path.join(dir, 'image02.png'))
  fs.writeFileSync(path.join(dir, 'image03.png'), solidPng(120, 120, images[2].color))
}

/** Follows the README to the letter: / shows the gallery without parameters, /?named the one with all of them. */
async function createReadmeApp(dir, name, library) {
  const [, ...installArgs] = find(/^npm install angular2-image-gallery.*$/m)[0].split(' ')
  const converts = [/^npx angular2-image-gallery (?!.*--gName).*$/m, /^npx angular2-image-gallery .*--gName.*$/m].map(
    (pattern) => find(pattern)[0]
  )
  const [defaultTemplate] = find(/<gallery \/>/)
  // the example with all parameters
  const [namedTemplate] = find(/<gallery\s+\[flexBorderSize\][\s\S]*?\/>/)

  const app = path.join(dir, name)
  const install = await exec(
    'npm',
    installArgs.map((arg) => (/^angular2-image-gallery(@|$)/.test(arg) ? library : arg)),
    app
  )

  fs.writeFileSync(
    path.join(app, 'src/app/app.ts'),
    `import { Component } from '@angular/core'
import { GalleryComponent } from 'angular2-image-gallery'

@Component({
  selector: 'app-root',
  imports: [GalleryComponent],
  template: \`@if (named) { ${namedTemplate} } @else { ${defaultTemplate} }\`,
})
export class App {
  named = location.search === '?named'
  yourImageIndex?: number
  yourNotificationFunction(event: boolean) {}
}
`
  )

  const photos = path.join(dir, 'photos')
  writePhotos(photos)
  // without the package npx would fetch the released one and run that
  const run = (command, ...args) =>
    install.code === 0 ? exec(command, args, app) : { code: -1, output: 'not run, the installation failed' }
  const convert = await Promise.all(
    converts.map((command) => run(...command.split(' ').map((arg) => (arg === '<path/to/your/images>' ? photos : arg))))
  )
  // how the script was called up to version 21, and still is in the scripts of existing apps
  const legacy = await run('node', 'node_modules/angular2-image-gallery/convert.js', photos, '--gName=legacy', '-d')

  const result = { app, install, convert, legacy, build: await build(app) }
  fs.writeFileSync(path.join(dir, 'readme.json'), JSON.stringify(result, null, 2))
}

function fail(message) {
  throw new Error(message)
}

async function createApps() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'angular2-image-gallery-consumer-')) // outside of the repo, its node_modules must stay out of reach
  console.log(`Creating Angular ${options.angular} apps in ${dir}`)
  const packed = options.library ?? packLibrary(dir)
  await generateApp(dir, 'zoneless', true) // alone, so that the others find @angular/cli in the npx cache
  await Promise.all([generateApp(dir, 'zone', false), generateApp(dir, 'readme', true), generateApp(dir, 'ssr', true, true), packed])
  const library = await packed
  await Promise.all([
    createHarnessApp(dir, 'zoneless', library),
    createHarnessApp(dir, 'zone', library),
    createReadmeApp(dir, 'readme', library),
    createSsrApp(dir, 'ssr', library),
  ])
  return dir
}

const dir = options.dir
  ? path.resolve(options.dir)
  : await createApps().catch((error) => {
      console.error(error.message)
      process.exit(1)
    })
const playwright = spawn('npx', ['playwright', 'test', '--config', here, ...playwrightArgs], {
  cwd: repo,
  stdio: 'inherit',
  env: { ...process.env, CONSUMER_DIR: dir, ...(options.unmark && { UNMARK: '1' }) },
})
playwright.on('close', (code) => {
  if (code === 0 && !options.dir) {
    fs.rmSync(dir, { recursive: true, force: true })
  } else {
    console.log(`\nRerun against the same apps: npm run test:consumer -- --dir=${dir}`)
  }
  process.exitCode = code ?? 1
})
