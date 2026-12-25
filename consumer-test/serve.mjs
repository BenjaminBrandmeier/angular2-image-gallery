// Minimal static file server: node serve.mjs <directory> <port>
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const [directory, port] = process.argv.slice(2)
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
}

http
  .createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost')
    // a path without a file name is a route of the app, the page is the same for all of them
    const file = path.join(directory, path.extname(pathname) ? pathname : 'index.html')
    fs.readFile(file, (error, content) => {
      response.writeHead(error ? 404 : 200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' })
      response.end(error ? 'not found' : content)
    })
  })
  .listen(Number(port), 'localhost')
