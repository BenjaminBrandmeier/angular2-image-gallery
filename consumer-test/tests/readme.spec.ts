import fs from 'node:fs'
import path from 'node:path'
import { expect, knownBug, test } from './helpers'

type Result = { code: number; output: string }

// recorded by run.mjs while it followed the README
const { app, install, build, convert }: { app: string; install: Result; build: Result; convert: Result } = JSON.parse(
  fs.readFileSync(path.join(process.env.CONSUMER_DIR!, 'readme.json'), 'utf8')
)

test('installation following the README builds', () => {
  knownBug(1, '@angular/animations is not declared as peer dependency')
  expect(install.code, install.output).toBe(0)
  expect(build.code, build.output).toBe(0)
})

test('convert script runs after the installation following the README', () => {
  knownBug(1, 'minimist and mkdirp are not declared as dependencies')
  expect(convert.code, convert.output).toBe(0)

  const web = ['public', 'src']
    .map((folder) => path.join(app, folder))
    .find((folder) => fs.existsSync(path.join(folder, 'assets/img/gallery/data.json')))
  expect(web, 'data.json was written').toBeDefined()
  const metadata = JSON.parse(fs.readFileSync(path.join(web!, 'assets/img/gallery/data.json'), 'utf8'))
  expect(metadata.map(({ name }: { name: string }) => name)).toEqual(['image01.png', 'image02.png'])
  for (const { resolutions } of metadata) {
    expect(Object.keys(resolutions)).toHaveLength(7)
    for (const { path: file, width, height } of Object.values<{ path: string; width: number; height: number }>(resolutions)) {
      expect(fs.existsSync(path.join(web!, file)), `${file} exists`).toBe(true)
      expect(width * height).toBeGreaterThan(0)
    }
  }
})
