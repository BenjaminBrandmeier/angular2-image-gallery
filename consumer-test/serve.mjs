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
  '.ico': 'image/x-icon',
}

http
  .createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost')
    const file = path.join(directory, pathname.endsWith('/') ? `${pathname}index.html` : pathname)
    fs.readFile(file, (error, content) => {
      response.writeHead(error ? 404 : 200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' })
      response.end(error ? 'not found' : content)
    })
  })
  .listen(Number(port), 'localhost')
