import { database } from './electron/database.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = fileURLToPath(new URL('.', import.meta.url))
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp'
}

const sendJson = (response, status, body) => {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(body))
}

export function createPosServer({
  distDir = join(appDir, 'dist'),
  dataDir = join(appDir, 'data'),
  desktop = false,
} = {}) {
  const db = desktop ? null : database(dataDir)

  return createServer(async (request, response) => {
  try {
    const host = request.headers.host
    if (![`127.0.0.1:${request.socket.localPort}`, `localhost:${request.socket.localPort}`].includes(host)) return sendJson(response,403,{})
    const url = new URL(request.url ?? '/', 'http://' + host)
    response.setHeader('X-Content-Type-Options','nosniff')
    response.setHeader('Cache-Control','no-store')
    if (desktop) response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if (url.pathname === '/api/store') {
      if (!db || (request.headers.origin && request.headers.origin !== 'http://' + host)) return sendJson(response,403,{})
      if (request.method === 'GET') return sendJson(response,200,db.read())
      if (request.method !== 'PUT' || request.headers.origin !== 'http://' + host ||
          !request.headers['content-type']?.startsWith('application/json')) return sendJson(response,405,{})
      let body = ''
      request.setEncoding('utf8')
      for await (const chunk of request) {
        body += chunk
        if (body.length > 64000000) return sendJson(response,413,{})
      }
      db.save(JSON.parse(body))
      return sendJson(response,200,{saved:true})
    }

    const requestedPath = url.pathname === '/' ? '/index.html' : url.pathname
    const safePath = normalize(requestedPath).replace(/^([/\\])+/, '')
    const filePath = join(distDir, safePath)
    
    let target = join(distDir, 'index.html')
    try {
      if (existsSync(filePath) && statSync(filePath).isFile()) {
        target = filePath
      }
    } catch {
      target = join(distDir, 'index.html')
    }

    try {
      response.writeHead(200, { 'Content-Type': mimeTypes[extname(target)] ?? 'application/octet-stream' })
      response.end(await readFile(target))
    } catch {
      response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
      response.end('The app has not been built yet. Run npm run build once.')
    }
  } catch (err) {
    console.error('Unhandled request error:', err)
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('Internal server error.')
  }
  })
}

export function startPosServer({ port = 4173, host = '127.0.0.1', ...options } = {}) {
  const server = createPosServer(options)
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} is already in use.`)
    } else {
      console.error('Server error:', err)
    }
  })
  server.listen(port, host, () => console.log(`Paul Drycleaners is ready at http://${host}:${port}`))
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) startPosServer()
