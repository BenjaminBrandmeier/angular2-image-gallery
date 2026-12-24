// Proves that the packed library works in a foreign, freshly generated Angular app.
//
//   npm run test:consumer -- [--angular=21] [--dir=<path>] [--unmark] [playwright arguments]
//
//   --angular  version of @angular/cli that generates the apps
//   --dir      run the tests against the apps of an earlier run instead of building new ones
//   --unmark   ignore the known bug markers, to see how those tests really fail
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

const here = import.meta.dirname
const repo = path.dirname(here)

const { values: options, tokens } = parseArgs({
  options: { angular: { type: 'string', default: '21' }, dir: { type: 'string' }, unmark: { type: 'boolean', default: false } },
  strict: false,
  tokens: true,
})
const own = new Set(tokens.filter((t) => t.kind === 'option' && ['angular', 'dir', 'unmark'].includes(t.name)).map((t) => t.index))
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

const generateApp = (dir, name, zoneless) =>
  must(
    'npx',
    // prettier-ignore
    ['--yes', `@angular/cli@${options.angular}`, 'new', name, '--defaults', '--skip-git', '--skip-tests', '--skip-install', `--zoneless=${zoneless}`],
    dir
  )

const build = (app) => exec('npx', ['ng', 'build', '--configuration', 'development'], app)

/** The app the behavior tests run against. Whatever goes beyond the README is listed here. */
async function createHarnessApp(dir, name, tarball) {
  const app = path.join(dir, name)
  await must('npm', ['install', '--no-audit', '--no-fund', tarball, 'hammerjs', `@angular/animations@${options.angular}`], app) // animations: step 1

  fs.copyFileSync(path.join(here, 'harness/app.ts'), path.join(app, 'src/app/app.ts'))
  fs.cpSync(path.join(here, 'fixtures/gallery'), path.join(app, 'public/assets/img/gallery'), { recursive: true }) // public/: step 1

  // keep the generated config, it decides about zone.js
  const configFile = path.join(app, 'src/app/app.config.ts')
  const config = fs.readFileSync(configFile, 'utf8')
  const extraProviders = `providers: [
    provideAnimations(), // step 1
    importProvidersFrom(HammerModule), // step 1, has no effect in the imports of a standalone component
`
  fs.writeFileSync(
    configFile,
    `import { importProvidersFrom } from '@angular/core'
import { HammerModule } from '@angular/platform-browser'
import { provideAnimations } from '@angular/platform-browser/animations'
${config.replace('providers: [', extraProviders)}`
  )

  const { code, output } = await build(app)
  if (code !== 0) {
    throw new Error(`the ${name} app does not build\n${output}`)
  }
}

/** Follows the README to the letter. The commands and the template are taken from it, so README and test cannot drift apart. */
async function createReadmeApp(dir, name, tarball) {
  const readme = fs.readFileSync(path.join(repo, 'README.md'), 'utf8')
  const find = (pattern) => readme.match(pattern)?.[0] ?? fail(`README.md does not contain ${pattern}`)
  const installArgs = find(/^npm install angular2-image-gallery.*$/m)
    .split(' ')
    .slice(1)
  const convertArgs = find(/^node node_modules\/angular2-image-gallery\/convert\.js.*$/m)
    .split(' ')
    .slice(1)
  const galleryName = find(/--gName=\w+/) // the template uses a named gallery
  const template = find(/<gallery\s[\s\S]*?<\/gallery>/)

  const app = path.join(dir, name)
  const install = await exec(
    'npm',
    installArgs.map((arg) => (arg === 'angular2-image-gallery' ? tarball : arg)),
    app
  )

  fs.writeFileSync(
    path.join(app, 'src/app/app.ts'),
    `import { Component } from '@angular/core'
import { HammerModule } from '@angular/platform-browser'
import { Angular2ImageGalleryModule } from 'angular2-image-gallery'

@Component({
  selector: 'app-root',
  imports: [Angular2ImageGalleryModule, HammerModule],
  template: \`${template}\`,
})
export class App {
  yourNotificationFunction(event: boolean) {}
}
`
  )

  const photos = path.join(dir, 'photos')
  fs.mkdirSync(photos)
  for (const image of ['image01.png', 'image02.png']) {
    fs.copyFileSync(path.join(here, 'fixtures/gallery/preview_xxs', image), path.join(photos, image))
  }
  if (!convertArgs.includes(galleryName)) {
    convertArgs.push(galleryName)
  }
  const convert = await exec(
    'node',
    convertArgs.map((arg) => (arg === '<path/to/your/images>' ? photos : arg)),
    app
  )

  const result = { app, install, convert, build: await build(app) }
  fs.writeFileSync(path.join(dir, 'readme.json'), JSON.stringify(result, null, 2))
}

function fail(message) {
  throw new Error(message)
}

async function createApps() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'angular2-image-gallery-consumer-')) // outside of the repo, its node_modules must stay out of reach
  console.log(`Creating Angular ${options.angular} apps in ${dir}`)
  const packed = packLibrary(dir)
  await generateApp(dir, 'zoneless', true) // alone, so that the others find @angular/cli in the npx cache
  await Promise.all([generateApp(dir, 'zone', false), generateApp(dir, 'readme', true), packed])
  const tarball = await packed
  await Promise.all([
    createHarnessApp(dir, 'zoneless', tarball),
    createHarnessApp(dir, 'zone', tarball),
    createReadmeApp(dir, 'readme', tarball),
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
