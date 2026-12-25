import { defineConfig } from '@playwright/test'
import path from 'node:path'
import type { AppOptions } from './tests/helpers'

const dir = process.env.CONSUMER_DIR
if (!dir) {
  throw new Error('Run the consumer test with: npm run test:consumer')
}

const serve = (app: string, port: number) => ({
  command: `node serve.mjs "${path.join(dir, app, 'dist', app, 'browser')}" ${port}`,
  port, // not the url, the app that follows the README may have failed to build
})

/** the server that `ng new --ssr` generates: it renders the pages and serves the files of the app */
const serveRendered = (app: string, port: number) => ({
  command: `node "${path.join(dir, app, 'dist', app, 'server', 'server.mjs')}"`,
  port,
  // the server of Angular refuses requests for hosts it was not told about
  env: { PORT: String(port), NG_ALLOWED_HOSTS: 'localhost' },
})

/** tests that have an app of their own */
const ownApp = ['readme.spec.ts', 'ssr.spec.ts']

export default defineConfig<AppOptions>({
  testDir: 'tests',
  outputDir: path.join(dir, 'test-results'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 60_000, // generous, because test.fail() does not accept a timeout of the whole test as failure
  reporter: 'list',
  use: {
    browserName: 'chromium',
    viewport: { width: 1280, height: 720 },
    hasTouch: true,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'zoneless', testIgnore: ownApp, use: { zoneless: true, baseURL: 'http://localhost:4821' } },
    { name: 'zone', testIgnore: ownApp, use: { zoneless: false, baseURL: 'http://localhost:4822' } },
    { name: 'readme', testMatch: 'readme.spec.ts', use: { baseURL: 'http://localhost:4823' } },
    { name: 'ssr', testMatch: 'ssr.spec.ts', use: { baseURL: 'http://localhost:4824' } },
  ],
  webServer: [serve('zoneless', 4821), serve('zone', 4822), serve('readme', 4823), serveRendered('ssr', 4824)],
})
