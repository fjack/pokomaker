import { designAssets } from './design-assets.mjs'
import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import maps from './src/terrain.json' with { type: 'json' }
const root = path.dirname(fileURLToPath(import.meta.url))
const serveDesign = designAssets(root, maps)
const dev = process.argv.includes('--dev'),
  port = Number(process.env.PORT || 5186)
const vite = dev
  ? await (await import('vite')).createServer({ server: { middlewareMode: true, hmr: false } })
  : null
const mime = {
  '.txt': 'text/plain; charset=utf-8',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
}
let share,
  guide,
  token,
  url,
  revision = 0,
  timer
function answer(res, v, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(v))
}
// Only the loopback server exposes local terrain. Keep it out of dist and the shared guide.
const terrain = maps.map(({ slug }) => {
  const dir = path.join(root, 'pokopia-assets', 'maps', slug)
  return { surface: path.join(dir, slug + '.json'), solid: path.join(dir, slug + '-solid.json') }
})
async function serveTerrain(res, route) {
  if (route === '/api/terrain') {
    return answer(res, terrain.map(({ surface, solid }) => ({
      surface: fs.existsSync(surface),
      solid: fs.existsSync(solid),
    })))
  }
  const match = /^\/api\/terrain\/(\d+)\/(surface|solid)$/.exec(route)
  const file = match && terrain[+match[1]]?.[match[2]]
  if (!file || !fs.existsSync(file)) return answer(res, { error: '本机没有这个版本的地表' }, 404)
  try {
    const project = JSON.parse(await fs.promises.readFile(file, 'utf8'))
    const { initial } = project.spaces.world
    if (project.map !== +match[1] || !initial) throw Error()
    return answer(res, initial)
  } catch {
    return answer(res, { error: '无法读取该区域的初始地表' }, 422)
  }
}
function serve(req, res, route) {
  const file = route === '/' ? 'index.html' : route.replace(/^\//, '')
  if (!/^(index\.html|logo\.svg|assets\/[\w.-]+|licenses\/(fredoka|nunito)\.txt)$/.test(file))
    return answer(res, null, 404)
  const f = path.join(root, 'dist', file)
  if (!fs.existsSync(f)) return answer(res, { error: '请先运行 npm run build' }, 404)
  res.setHeader('Content-Type', mime[path.extname(f)] || 'application/octet-stream')
  fs.createReadStream(f).pipe(res)
}
function close() {
  clearTimeout(timer)
  share?.close()
  share?.closeAllConnections()
  share = guide = url = token = undefined
}
async function json(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 12e6) throw Error('施工数据过大，请缩小本次施工范围')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}
function localIPs() {
  const lan = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/
  return Object.entries(networkInterfaces()).flatMap(([dev, addrs]) =>
    addrs
      .filter(
        (a) =>
          !a.internal &&
          a.family === 'IPv4' &&
          lan.test(a.address) &&
          !/^(utun|bridge|docker|tun|veth)/.test(dev),
      )
      .map((a) => a.address),
  )
}
async function openShare() {
  close()
  const ip = localIPs()[0]
  if (!ip) throw Error('未找到局域网 IPv4 地址，请连接 Wi-Fi 后重试')
  if (!fs.existsSync(path.join(root, 'dist/index.html'))) throw Error('请先构建手机版 npm run build')
  const key = (token = randomBytes(22).toString('hex'))
  share = http.createServer(async (req, res) => {
    try {
      const route = req.url.split('?')[0]
      res.setHeader('Referrer-Policy', 'no-referrer')
      if (!guide || key !== token) return answer(res, null, 403)
      if (route === '/s/' + key && req.method === 'GET') return serve(req, res, '/')
      if (route.startsWith('/assets/') || route === '/logo.svg') return serve(req, res, route)
      if (route !== '/data/' + key) return answer(res, null, 404)
      if (req.method === 'POST') {
        if (req.headers.origin !== new URL(url).origin) return answer(res, null, 403)
        const { id, checked } = await json(req)
        if (!guide?.pages.some((p) => p.id === id)) return answer(res, null, 409)
        guide.done = guide.done.filter((d) => d !== id)
        if (checked) guide.done.push(id)
        revision++
      }
      return answer(res, req.url.endsWith('?v=' + revision) ? { revision } : { revision, guide })
    } catch {
      answer(res, null, 400)
    }
  })
  await new Promise((ok, fail) => {
    share.once('error', fail)
    share.listen(0, ip, ok)
  })
  url = 'http://' + ip + ':' + share.address().port + '/s/' + token
  timer = setTimeout(close, 8 * 3600000)
  revision++
}
const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host
    if (!['localhost:' + port, '127.0.0.1:' + port].includes(host)) return answer(res, null, 403)
    const route = req.url.split('?')[0]
    if (route.startsWith('/api/')) {
      if (route.startsWith('/api/design/')) {
        if (req.method !== 'GET') return answer(res, null, 405)
        return await serveDesign(route, res, answer)
      }
      if (route === '/api/terrain' || route.startsWith('/api/terrain/')) {
        if (req.method !== 'GET') return answer(res, null, 405)
        return await serveTerrain(res, route)
      }
      if (req.method === 'POST') {
        if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json')
          return answer(res, null, 403)
        const data = await json(req)
        if (route === '/api/start') {
          await openShare()
          guide = data
        }
        if (route === '/api/stop') close()
        if (route === '/api/push' && share) {
          if (guide?.key === data.key && data._revision < revision)
            data.done = guide.done.filter((id) => data.pages.some((p) => p.id === id))
          guide = data
          revision++
        }
      }
      return answer(res, { url, revision, done: guide?.done, key: guide?.key })
    }
    if (vite) return vite.middlewares(req, res)
    serve(req, res, route)
  } catch (e) {
    answer(res, { error: e.message }, 400)
  }
})
server.listen(port, '127.0.0.1', () => console.log('pokomaker • http://127.0.0.1:' + port))
